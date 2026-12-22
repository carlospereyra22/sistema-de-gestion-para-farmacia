import type { Avance } from "./avance-copia";
import type { CatalogProduct } from "./api";
import {
  copiaAlDia,
  guardarAlDia,
  olvidarCopiasEnMemoria,
  type ListaPorPartes,
} from "./copia-por-partes";

// Catálogo por partes en la PC (SISTEMA-74). El servidor divide el catálogo en
// 256 partes, cada una con una versión que resume su contenido. La PC guarda
// cada parte en IndexedDB y, al actualizar, pide sólo las versiones (unos KB)
// y vuelve a bajar únicamente las partes que cambiaron. Con 60.000 productos el
// catálogo entero pesa ~46 MB; editar un producto baja ~200 KB.
//
// También es la copia sin conexión del catálogo: sin internet se arma con las
// partes guardadas.

/** Producto de una parte: categoría y laboratorio van por id. */
export type ProductoDeParte = Omit<
  CatalogProduct,
  "category" | "laboratory"
> & {
  categoryId: string | null;
  laboratoryId: string | null;
};

type Categoria = { id: string; name: string; path: string };
type Laboratorio = { id: string; name: string };

export type Diccionario = {
  version: string;
  categorias: Categoria[];
  laboratorios: Laboratorio[];
};

export type VersionesDelCatalogo = {
  partes: Record<string, string>;
  diccionario: { version: string } & Partial<Omit<Diccionario, "version">>;
};

export type PartesDelCatalogo = {
  versiones: Record<string, string | null>;
  productos: ProductoDeParte[];
};

/** De dónde salen las versiones y las partes (la API; en los tests, un doble). */
export type FuenteDelCatalogo = {
  versiones(diccionario?: string): Promise<VersionesDelCatalogo>;
  partes(partes: string[]): Promise<PartesDelCatalogo>;
};

/** Las claves van bajo el usuario: se borran con el resto de su copia. */
const prefijo = (alcance: string, org: string, branchId?: string) =>
  `${alcance}|catalogo|${org}|${branchId ?? "organizacion"}|`;

const parteDe = (id: string) => id.slice(0, 2).toLowerCase();

/** Arma el catálogo como lo devuelve el listado completo, ordenado por nombre. */
export async function armarCatalogo(
  partes: Iterable<ProductoDeParte[]> | AsyncIterable<ProductoDeParte[]>,
  diccionario?: Pick<Diccionario, "categorias" | "laboratorios">,
): Promise<CatalogProduct[]> {
  const categorias = new Map(
    (diccionario?.categorias ?? []).map((c) => [c.id, c]),
  );
  const laboratorios = new Map(
    (diccionario?.laboratorios ?? []).map((l) => [l.id, l]),
  );
  // El orden completo puede bloquear cientos de ms al perder internet.
  // Ordenar bloques chicos e intercalarlos por pares permite seguir usando
  // el menú. Sólo se entrega el arreglo cuando está completamente ordenado.
  const porNombre = new Intl.Collator("es");
  const comparar = (a: CatalogProduct, b: CatalogProduct) =>
    porNombre.compare(a.name, b.name) || a.id.localeCompare(b.id);
  const pausa = () => new Promise<void>((resolver) => setTimeout(resolver, 0));
  let inicio = performance.now();
  let bloques: CatalogProduct[][] = [];
  let bloque: CatalogProduct[] = [];
  for await (const parte of partes) {
    for (const { categoryId, laboratoryId, ...producto } of parte) {
      bloque.push({
        ...producto,
        category: (categoryId && categorias.get(categoryId)) || null,
        laboratory: (laboratoryId && laboratorios.get(laboratoryId)) || null,
      });
      if (bloque.length === 2048) {
        bloques.push(bloque.sort(comparar));
        bloque = [];
        if (performance.now() - inicio >= 10) {
          await pausa();
          inicio = performance.now();
        }
      }
    }
  }
  if (bloque.length) bloques.push(bloque.sort(comparar));
  while (bloques.length > 1) {
    const siguientes: CatalogProduct[][] = [];
    for (let i = 0; i < bloques.length; i += 2) {
      const a = bloques[i]!,
        b = bloques[i + 1];
      if (!b) {
        siguientes.push(a);
        continue;
      }
      const salida: CatalogProduct[] = new Array(a.length + b.length);
      let izq = 0,
        der = 0;
      for (let n = 0; n < salida.length; n++) {
        salida[n] =
          der === b.length ||
          (izq < a.length && comparar(a[izq]!, b[der]!) <= 0)
            ? a[izq++]!
            : b[der++]!;
        if (n % 4096 === 0 && performance.now() - inicio >= 10) {
          await pausa();
          inicio = performance.now();
        }
      }
      siguientes.push(salida);
    }
    bloques = siguientes;
  }
  return bloques[0] ?? [];
}

/**
 * Catálogo al día, bajando sólo lo que cambió (`copia-por-partes.ts`). Si hay
 * una actualización en curso para el mismo catálogo, espera esa. Mientras nada
 * cambie devuelve la misma lista (la pantalla no se redibuja).
 */
export function catalogoAlDia(
  alcance: string,
  organizationId: string,
  branchId: string | undefined,
  fuente: FuenteDelCatalogo,
): Promise<CatalogProduct[]> {
  return copiaAlDia(
    listaDelCatalogo(alcance, organizationId, branchId, fuente),
  );
}

/** La copia de la PC al día, sin armarla (SISTEMA-180). Dice si cambió. */
export function guardarCatalogoAlDia(
  alcance: string,
  organizationId: string,
  branchId: string | undefined,
  fuente: FuenteDelCatalogo,
  avance?: Avance,
): Promise<boolean> {
  return guardarAlDia(
    listaDelCatalogo(alcance, organizationId, branchId, fuente),
    { avance },
  );
}

function listaDelCatalogo(
  alcance: string,
  organizationId: string,
  branchId: string | undefined,
  fuente: FuenteDelCatalogo,
): ListaPorPartes<ProductoDeParte, Diccionario, CatalogProduct[]> {
  return {
    base: prefijo(alcance, organizationId, branchId),
    versiones: async (guardado) => {
      const versiones = await fuente.versiones(guardado?.version);
      const { categorias, laboratorios, version } = versiones.diccionario;
      return {
        partes: versiones.partes,
        extra:
          categorias && laboratorios
            ? { version, categorias, laboratorios }
            : undefined,
      };
    },
    partes: async (partes) => {
      const respuesta = await fuente.partes(partes);
      return { versiones: respuesta.versiones, elementos: respuesta.productos };
    },
    parteDe: (producto) => parteDe(producto.id),
    tipo: "catalogo",
    armar: armarCatalogo,
    armarEnSerie: armarCatalogo,
  };
}

/** Olvida lo que está en memoria (al cerrar sesión y en los tests). */
export function olvidarCatalogoEnMemoria() {
  olvidarCopiasEnMemoria();
}
