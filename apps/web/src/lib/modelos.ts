import type { Rubro } from "@gestion/contracts";

import type { CatalogProduct, PropuestaDeCodigo } from "./api";
import type { Foto } from "./fotos-del-producto";
import { aCentavos } from "./finanzas";

// Talles y colores (SISTEMA-184). Un modelo («Body manga larga») agrupa sus
// combinaciones y cada una es un producto común. Acá, la grilla con la que se
// cargan y cómo se juntan en un renglón en Ventas. La API vuelve a revisar todo.

export const COMBINACIONES_MAXIMAS = 120;

export const TALLES_SUGERIDOS = [
  "RN",
  "0-3 meses",
  "3-6 meses",
  "6-9 meses",
  "9-12 meses",
  "12-18 meses",
  "18-24 meses",
  "1",
  "2",
  "3",
  "4",
  "6",
  "8",
];
/** La ropa de una mascota va por tamaño del animal (SISTEMA-202). */
const TALLES_DE_MASCOTA = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
];
/** El calibre de un armazón: el ancho de cada cristal en milímetros. */
const CALIBRES = ["46", "48", "50", "51", "52", "53", "54", "55", "56", "58"];
export const tallesSugeridos = (rubro?: Rubro) =>
  rubro === "VETERINARIA"
    ? TALLES_DE_MASCOTA
    : rubro === "OPTICA"
      ? CALIBRES
      : TALLES_SUGERIDOS;
export const COLORES_SUGERIDOS = [
  "Blanco",
  "Rosa",
  "Celeste",
  "Beige",
  "Gris",
  "Amarillo",
  "Verde",
  "Lila",
  "Rojo",
  "Azul",
  "Negro",
];

export type Celda = {
  cantidad: string;
  precio: string;
  costo: string;
  codigo: string;
  /** Fotos propias, ya preparadas para subir. */
  fotos: Foto[];
};
const CELDA_VACIA: Celda = {
  cantidad: "",
  precio: "",
  costo: "",
  codigo: "",
  fotos: [],
};

/** Un talle o color vacío es «sin talle» o «sin color». */
export type Combinacion = { talle: string; color: string };

export type BorradorDeModelo = {
  talles: string[];
  colores: string[];
  celdas: Record<string, Celda>;
  /**
   * Con permiso para cargar stock se crean sólo las que tienen unidades
   * (SISTEMA-209): antes se creaban todas y había que sacar una por una.
   */
  soloConStock: boolean;
  /** Sin ese permiso, las que se sacaron con la cruz: no se crean. */
  fuera: string[];
  generarCodigos: boolean;
  /** Costo y precio de la fila «Todas»: los de las que no tienen uno propio. */
  comun: { costo: string; precio: string };
  /** Código interno de cada una, ya creado para verlo antes de guardar. */
  propuestas: Record<string, PropuestaDeCodigo>;
};

export const MODELO_VACIO: BorradorDeModelo = {
  talles: [],
  colores: [],
  celdas: {},
  soloConStock: false,
  fuera: [],
  generarCodigos: true,
  comun: { costo: "", precio: "" },
  propuestas: {},
};

export type CombinacionNueva = {
  talle?: string;
  color?: string;
  priceMinor?: number;
  costMinor?: number;
  barcode?: string;
  /** Id del que sale el código interno que se mostró. */
  productId?: string;
  quantity?: number;
};

export type CombinacionGuardada = {
  productId: string;
  talle: string | null;
  color: string | null;
  activo: boolean;
  priceMinor: string | null;
  barcode: string | null;
  codigoInterno?: string | null;
  /** Cuándo cambió su foto, o null si no tiene. */
  foto?: string | null;
  disponible: number;
};

export type Modelo = {
  id: string;
  nombre: string;
  categoryId: string | null;
  laboratoryId: string | null;
  combinaciones: CombinacionGuardada[];
};

/** Un modelo como renglón de Ventas. */
export type GrupoDeModelo = {
  /** La combinación que ocupa el renglón en la lista. */
  productId: string;
  modeloId: string;
  nombre: string;
  combinaciones: number;
  disponible: number;
  variosPrecios: boolean;
};

export const claveDe = ({ talle, color }: Combinacion) =>
  `${talle.trim().toLowerCase()}|${color.trim().toLowerCase()}`;

export const textoDeCombinacion = ({
  talle,
  color,
}: {
  talle?: string | null;
  color?: string | null;
}) => [talle && `Talle ${talle}`, color].filter(Boolean).join(" · ");

const ORDEN = [
  "0",
  ...TALLES_SUGERIDOS,
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
];
const natural = new Intl.Collator("es", { numeric: true });
/** De más chico a más grande: los conocidos primero y en su orden. */
export const ordenarTalles = (talles: readonly string[]) => {
  const lugar = (talle: string) => {
    const i = ORDEN.findIndex((t) => t.toLowerCase() === talle.toLowerCase());
    return i < 0 ? ORDEN.length : i;
  };
  return [...talles].sort(
    (a, b) => lugar(a) - lugar(b) || natural.compare(a, b),
  );
};

const conValor = (lista: readonly string[], valor: string) => {
  const nuevo = valor.trim().replace(/\s+/g, " ").slice(0, 40);
  return !nuevo || lista.some((v) => v.toLowerCase() === nuevo.toLowerCase())
    ? [...lista]
    : [...lista, nuevo];
};
export const conTalle = (b: BorradorDeModelo, talle: string) => ({
  ...b,
  talles: ordenarTalles(conValor(b.talles, talle)),
});
export const conColor = (b: BorradorDeModelo, color: string) => ({
  ...b,
  colores: conValor(b.colores, color),
});

/** Filas y columnas de la grilla: sin talles o sin colores queda una sola. */
export const ejesDe = (b: Pick<BorradorDeModelo, "talles" | "colores">) => ({
  talles: b.talles.length ? b.talles : [""],
  colores: b.colores.length ? b.colores : [""],
});

const tieneStock = (b: BorradorDeModelo, c: Combinacion) =>
  Number(celdaDe(b, c).cantidad) > 0;

/** Las combinaciones que se van a crear, sin las que no hay ni las ya cargadas. */
export function combinacionesNuevas(
  b: BorradorDeModelo,
  yaCargadas: ReadonlySet<string> = new Set(),
): Combinacion[] {
  const { talles, colores } = ejesDe(b);
  return talles.flatMap((talle) =>
    colores
      .map((color) => ({ talle, color }))
      .filter(
        (c) =>
          (c.talle || c.color) &&
          (b.soloConStock ? tieneStock(b, c) : !b.fuera.includes(claveDe(c))) &&
          !yaCargadas.has(claveDe(c)),
      ),
  );
}

export const celdaDe = (b: BorradorDeModelo, c: Combinacion): Celda =>
  b.celdas[claveDe(c)] ?? CELDA_VACIA;
/** Sus fotos; si no tiene, las de otro talle del mismo color. */
export const fotosDe = (b: BorradorDeModelo, c: Combinacion): Foto[] => {
  const propias = celdaDe(b, c).fotos;
  const color = c.color.trim().toLowerCase();
  if (propias.length || !color) return propias;
  return (
    combinacionesNuevas(b)
      .filter((otra) => otra.color.trim().toLowerCase() === color)
      .map((otra) => celdaDe(b, otra).fotos)
      .find((fotos) => fotos.length) ?? []
  );
};
export const conCelda = (
  b: BorradorDeModelo,
  c: Combinacion,
  cambio: Partial<Celda>,
): BorradorDeModelo => ({
  ...b,
  celdas: { ...b.celdas, [claveDe(c)]: { ...celdaDe(b, c), ...cambio } },
});
/** Las que todavía no tienen su código interno creado. */
export const sinPropuesta = (nuevas: Combinacion[], b: BorradorDeModelo) =>
  b.generarCodigos
    ? nuevas.map(claveDe).filter((clave) => !b.propuestas[clave])
    : [];
export const conPropuestas = (
  b: BorradorDeModelo,
  propuestas: Record<string, PropuestaDeCodigo>,
): BorradorDeModelo => ({
  ...b,
  propuestas: { ...propuestas, ...b.propuestas },
});
export const alternarFuera = (
  b: BorradorDeModelo,
  c: Combinacion,
): BorradorDeModelo => {
  const clave = claveDe(c);
  return {
    ...b,
    fuera: b.fuera.includes(clave)
      ? b.fuera.filter((f) => f !== clave)
      : [...b.fuera, clave],
  };
};

/** Unidades escritas en la grilla (lo mal escrito cuenta cero). */
export const unidadesDe = (nuevas: Combinacion[], b: BorradorDeModelo) =>
  nuevas.reduce((suma, c) => {
    const n = Number(celdaDe(b, c).cantidad);
    return suma + (Number.isSafeInteger(n) && n > 0 ? n : 0);
  }, 0);

/** Centavos de un importe escrito, o undefined si quedó vacío. */
export function precioEscrito(
  texto: string,
  de: string,
  que = "precio",
): number | undefined {
  if (!texto.trim()) return undefined;
  const centavos = aCentavos(texto);
  if (!centavos) throw new Error(`Revisá el ${que} de ${de}.`);
  return Number(centavos);
}

/** Lo que se manda, o un error que dice qué combinación revisar. */
export function armarCombinaciones(
  b: BorradorDeModelo,
  yaCargadas: ReadonlySet<string> = new Set(),
): CombinacionNueva[] {
  const nuevas = combinacionesNuevas(b, yaCargadas);
  if (nuevas.length + yaCargadas.size > COMBINACIONES_MAXIMAS)
    throw new Error(
      `Un modelo puede tener hasta ${COMBINACIONES_MAXIMAS} combinaciones. Separalo en dos modelos.`,
    );
  const codigos = new Set<string>();
  return nuevas.map((c) => {
    const { cantidad, precio, costo, codigo } = celdaDe(b, c);
    const cual = textoDeCombinacion(c);
    const quantity = Number(cantidad.trim() || 0);
    if (!Number.isSafeInteger(quantity) || quantity < 0)
      throw new Error(
        `Las unidades de ${cual} tienen que ser un número entero.`,
      );
    const priceMinor = precioEscrito(precio, cual);
    const costMinor = precioEscrito(costo, cual, "costo");
    const barcode = codigo.trim();
    if (barcode && codigos.has(barcode))
      throw new Error(`El código ${barcode} está en dos combinaciones.`);
    codigos.add(barcode);
    const propuesta =
      b.generarCodigos && !barcode ? b.propuestas[claveDe(c)] : undefined;
    return {
      ...(c.talle ? { talle: c.talle } : {}),
      ...(c.color ? { color: c.color } : {}),
      ...(priceMinor === undefined ? {} : { priceMinor }),
      ...(costMinor === undefined ? {} : { costMinor }),
      ...(barcode ? { barcode } : {}),
      ...(propuesta ? { productId: propuesta.productId } : {}),
      ...(quantity ? { quantity } : {}),
    };
  });
}

/** La grilla de un modelo guardado: lo que no tiene arranca como «no hay». */
export function borradorDeModelo(modelo: Modelo): BorradorDeModelo {
  const talles: string[] = [];
  const colores: string[] = [];
  const cargadas = new Set<string>();
  for (const { talle, color } of modelo.combinaciones) {
    const c = { talle: talle ?? "", color: color ?? "" };
    if (!talles.includes(c.talle)) talles.push(c.talle);
    if (!colores.includes(c.color)) colores.push(c.color);
    cargadas.add(claveDe(c));
  }
  const b = { ...MODELO_VACIO, talles: ordenarTalles(talles), colores };
  return {
    ...b,
    fuera: b.talles
      .flatMap((talle) => b.colores.map((color) => claveDe({ talle, color })))
      .filter((clave) => !cargadas.has(clave) && clave !== "|"),
  };
}

type ProductoDeModelo = Pick<
  CatalogProduct,
  "id" | "active" | "prices" | "modeloId" | "modelo"
>;

/**
 * Sin conexión, Ventas junta en un renglón las combinaciones encontradas de
 * cada modelo; si se encontró una sola («body rosa 3-6»), se muestra ésa. Los
 * totales son de todo el modelo. Con conexión lo hace el servidor.
 */
export function agruparPorModelo<T extends ProductoDeModelo>(
  encontrados: readonly T[],
  catalogo: readonly T[],
  disponible: (id: string) => number,
): { filas: T[]; grupos: GrupoDeModelo[] } {
  const veces = new Map<string, number>();
  for (const { modeloId } of encontrados)
    if (modeloId) veces.set(modeloId, (veces.get(modeloId) ?? 0) + 1);
  if (![...veces.values()].some((n) => n > 1))
    return { filas: [...encontrados], grupos: [] };
  const grupos = new Map<string, GrupoDeModelo>();
  const filas = encontrados.filter((producto) => {
    const { modeloId } = producto;
    if (!modeloId || veces.get(modeloId) === 1) return true;
    if (grupos.has(modeloId)) return false;
    grupos.set(modeloId, {
      productId: producto.id,
      modeloId,
      nombre: producto.modelo?.nombre ?? "",
      combinaciones: 0,
      disponible: 0,
      variosPrecios: false,
    });
    return true;
  });
  const precios = new Map<string, string | undefined>();
  for (const producto of catalogo) {
    const grupo = producto.modeloId && grupos.get(producto.modeloId);
    if (!grupo || !producto.active) continue;
    const precio = producto.prices[0]?.amountMinor;
    if (!grupo.combinaciones) precios.set(grupo.modeloId, precio);
    else if (precios.get(grupo.modeloId) !== precio) grupo.variosPrecios = true;
    grupo.combinaciones++;
    grupo.disponible += disponible(producto.id);
  }
  return { filas, grupos: [...grupos.values()] };
}
