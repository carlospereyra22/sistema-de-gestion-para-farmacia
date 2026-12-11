import { gtinOf } from "../catalog/medicine-reference-snapshot";
import {
  analizarNombre,
  elegir,
  palabrasParaBuscar,
  type NombreAnalizado,
} from "./reconocer-nombres";

/**
 * Reconocer los renglones de una factura de compra (SISTEMA-137), en este orden:
 * 1. lo aprendido de ese proveedor (o de la farmacia sin proveedor);
 * 2. el código: el del catálogo o, por el padrón de medicamentos, otro código
 *    o el troquel de la misma presentación;
 * 3. el nombre por partes (ver reconocer-nombres.ts).
 * Los pasos 1 y 2 y un nombre "tal cual" vinculan solos; un nombre parecido
 * se propone y el usuario confirma.
 */

export type RenglonFactura = { rowNumber: number; code: string; name: string };

export type ProductoParaReconocer = {
  id: string;
  /** Nombre del catálogo y, si está vinculado, el del padrón con su presentación. */
  nombres: string[];
  /** Códigos de barras del producto (y el de su referencia del padrón). */
  codigos: string[];
  /** Nombre del laboratorio, si se conoce. */
  laboratorio?: string;
  /** Droga (principio activo), si se conoce: "IBUPROFENO FABOGESIC". */
  droga?: string;
};

export type Reconocido = {
  rowNumber: number;
  /** vinculado: seguro; sugerido: confirmar; varios: hay más de uno posible. */
  estado: "vinculado" | "sugerido" | "varios";
  productId: string | null;
  /** "ia": lo propuso la IA (SISTEMA-137), siempre "sugerido". */
  como: "proveedor" | "codigo" | "padron" | "nombre" | "ia";
};

/** Clave del código de un renglón: GTIN de 14 dígitos o el código tal cual. */
export const claveDeCodigo = (code: string) =>
  gtinOf(code.replace(/\s/g, "")) ?? code.trim().toLowerCase();

/** Clave del nombre de un renglón para lo aprendido. */
export const claveDeNombre = (name: string) => {
  const n = analizarNombre(name);
  return n.palabras.length ? n.clave : "";
};

/** Índice por palabra (sus 5 primeras letras) para no comparar con todo el catálogo. */
const raiz = (palabra: string) => palabra.slice(0, 5);

export function reconocerRenglones(
  renglones: readonly RenglonFactura[],
  productos: readonly ProductoParaReconocer[],
  aprendido: {
    /** "CODE:clave" o "NAME:clave" → producto, del proveedor. */
    proveedor: ReadonlyMap<string, string>;
    /** Lo mismo, de la farmacia (importado sin proveedor). */
    organizacion: ReadonlyMap<string, string>;
  },
  /** Código (clave) → todos los códigos de esa presentación en el padrón. */
  padron: ReadonlyMap<string, readonly string[]>,
  /** Palabras de nombres de laboratorios: lo único que la factura puede decir de más. */
  laboratorios: ReadonlySet<string> = new Set(),
): Reconocido[] {
  const disponibles = new Set(productos.map((p) => p.id));
  const porCodigo = new Map<string, Set<string>>();
  const nombres: { item: string; nombre: NombreAnalizado }[] = [];
  const porRaiz = new Map<string, number[]>();
  for (const p of productos) {
    for (const codigo of p.codigos) {
      const clave = claveDeCodigo(codigo);
      if (!clave) continue;
      porCodigo.set(clave, (porCodigo.get(clave) ?? new Set()).add(p.id));
    }
    for (const texto of p.nombres) {
      if (!texto.trim()) continue;
      const nombre = {
        ...analizarNombre(texto),
        ...(p.laboratorio?.trim()
          ? { laboratorio: analizarNombre(p.laboratorio).palabras }
          : {}),
        ...(p.droga?.trim()
          ? {
              droga: analizarNombre(p.droga).palabras.filter(
                (w) => w.length >= 4,
              ),
            }
          : {}),
      };
      const i = nombres.push({ item: p.id, nombre }) - 1;
      for (const palabra of palabrasParaBuscar(nombre)) {
        const lista = porRaiz.get(raiz(palabra)) ?? [];
        lista.push(i);
        porRaiz.set(raiz(palabra), lista);
      }
    }
  }
  const unico = (ids: Iterable<string>) => {
    const lista = [...new Set(ids)];
    return lista.length === 1 ? lista[0]! : lista.length ? "varios" : null;
  };

  return renglones.flatMap((r): Reconocido[] => {
    const codigo = r.code.trim() ? claveDeCodigo(r.code) : "";
    const nombre = r.name.trim() ? claveDeNombre(r.name) : "";
    const resultado = (
      estado: Reconocido["estado"],
      productId: string | null,
      como: Reconocido["como"],
    ): Reconocido[] => [{ rowNumber: r.rowNumber, estado, productId, como }];

    // 1. Lo aprendido: primero el código, después el nombre.
    for (const mapa of [aprendido.proveedor, aprendido.organizacion]) {
      const id =
        (codigo && mapa.get(`CODE:${codigo}`)) ||
        (nombre && mapa.get(`NAME:${nombre}`));
      if (id && disponibles.has(id))
        return resultado("vinculado", id, "proveedor");
    }

    // 2. El código: del catálogo o de la misma presentación en el padrón.
    if (codigo) {
      const propio = unico(porCodigo.get(codigo) ?? []);
      if (propio === "varios") return resultado("varios", null, "codigo");
      if (propio) return resultado("vinculado", propio, "codigo");
      const hermanos = padron.get(codigo) ?? [];
      const porPadron = unico(
        hermanos.flatMap((c) => [...(porCodigo.get(claveDeCodigo(c)) ?? [])]),
      );
      if (porPadron === "varios") return resultado("varios", null, "padron");
      if (porPadron) return resultado("vinculado", porPadron, "padron");
    }

    // 3. El nombre por partes.
    if (!r.name.trim()) return [];
    const factura = analizarNombre(r.name);
    const indices = new Set<number>();
    for (const palabra of palabrasParaBuscar(factura))
      for (const i of porRaiz.get(raiz(palabra)) ?? []) indices.add(i);
    const elegido = elegir(
      factura,
      [...indices].map((i) => nombres[i]!),
      laboratorios,
    );
    if (!elegido) return [];
    if (elegido.tipo === "varios") return resultado("varios", null, "nombre");
    // El mismo producto puede estar dos veces (su nombre y el del padrón).
    return resultado(
      elegido.tipo === "igual" ? "vinculado" : "sugerido",
      elegido.item,
      "nombre",
    );
  });
}
