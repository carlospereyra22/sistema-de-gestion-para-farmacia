import { formatAmountTyping } from "./amount-typing";
import { aCentavos, aTextoDeImporte, pesos } from "./finanzas";
import type { CatalogProduct } from "./api";
import type {
  AlcanceRedondeo,
  DestinoRedondeo,
  ModoRedondeo,
  RedondeoConPvp,
  ReglaParaVentas,
  ReglaRedondeo,
  TramoRedondeo,
} from "./reglas-redondeo-api";

// Reglas de redondeo (SISTEMA-184): el formulario de la regla y el precio que
// muestra Ventas. Es la misma cuenta que hace la API al cobrar
// (catalog/reglas-redondeo.ts). El precio guardado del producto no cambia.

export const TRAMOS_MAXIMOS = 8;
const PASO_MAXIMO = 100_000_000;
const PRECIO_MAXIMO = 999_999_999_999;

export function redondear(
  precio: number,
  tramos: readonly TramoRedondeo[],
): number {
  if (precio <= 0) return precio;
  const tramo = tramos.find((t) => t.hasta === null || precio <= t.hasta);
  if (!tramo) return precio;
  const { paso, terminacion, modo } = tramo;
  const resto = precio - terminacion;
  const veces =
    modo === "CERCANO"
      ? Math.floor((2 * resto + paso) / (2 * paso))
      : modo === "ARRIBA"
        ? Math.ceil(resto / paso)
        : Math.floor(resto / paso);
  const resultado = veces * paso + terminacion;
  return resultado <= 0 || resultado > PRECIO_MAXIMO ? precio : resultado;
}

type ProductoARedondear = Pick<
  CatalogProduct,
  | "id"
  | "category"
  | "laboratory"
  | "externalReferenceSource"
  | "externalReferenceName"
  | "priceDivisor"
>;
/** El precio de venta en centavos; `general`: sale del Precio general. */
export type Redondeador = (
  producto: ProductoARedondear,
  precioMinor: string,
  general: boolean,
) => string;

/**
 * El redondeo de Ventas, o undefined si ninguna regla redondea. Manda la más
 * puntual: producto, laboratorio, categoría y por último todo el catálogo.
 */
export function redondeadorDe(
  reglas: readonly ReglaParaVentas[],
): Redondeador | undefined {
  if (!reglas.some((r) => r.redondea)) return undefined;
  const indice = (
    alcance: AlcanceRedondeo,
    ids: (regla: ReglaParaVentas) => readonly string[],
  ) =>
    new Map(
      reglas
        .filter((r) => r.alcance === alcance)
        .flatMap((r) => ids(r).map((id) => [id, r] as const)),
    );
  const porProducto = indice("PRODUCTOS", (r) => r.productos);
  const porLaboratorio = indice("LABORATORIOS", (r) => r.laboratorios);
  const porCategoria = indice("CATEGORIAS", (r) => r.categorias);
  const deTodo = reglas.find((r) => r.alcance === "TODO");
  return (producto, precioMinor, general) => {
    const regla =
      porProducto.get(producto.id) ??
      porLaboratorio.get(producto.laboratory?.id ?? "") ??
      porCategoria.get(producto.category?.id ?? "") ??
      deTodo;
    if (!regla?.redondea || (!general && !regla.todasLasListas))
      return precioMinor;
    const conPvp = Boolean(
      producto.externalReferenceSource && producto.externalReferenceName,
    );
    if (
      conPvp &&
      (regla.conPvp === "NO" ||
        (regla.conPvp === "FRACCIONADOS" && producto.priceDivisor == null))
    )
      return precioMinor;
    return String(redondear(Number(precioMinor), regla.tramos));
  };
}

/** "$ 7.600", con centavos sólo si los tiene. */
export const pesosCortos = (minor: number | string) =>
  pesos(String(minor)).replace(/,00$/, "");

/** Pasos que se ofrecen, en centavos. */
export const PASOS = [
  100, 500, 1000, 5000, 10000, 50000, 100000, 500000, 1000000,
];
export const OTRO_PASO = "OTRO";

export const MODOS: { value: ModoRedondeo; label: string }[] = [
  { value: "CERCANO", label: "Al más cercano" },
  { value: "ARRIBA", label: "Siempre para arriba" },
  { value: "ABAJO", label: "Siempre para abajo" },
];

/** Cómo termina el precio, con el ejemplo de ese paso. */
export function terminaciones(paso: number, actual = 0) {
  const ejemplo = (terminacion: number) =>
    pesosCortos(paso * (terminacion ? 0 : 1) + terminacion);
  const opciones = [
    { value: "0", label: `Justo: ${ejemplo(0)}` },
    ...[1000, 100]
      .filter((menos) => paso > menos * 2)
      .map((menos) => ({
        value: String(paso - menos),
        label: `${pesosCortos(menos)} menos: ${ejemplo(paso - menos)}`,
      })),
  ];
  return opciones.some((o) => o.value === String(actual))
    ? opciones
    : [
        ...opciones,
        { value: String(actual), label: `Termina en ${ejemplo(actual)}` },
      ];
}

export type TramoEditable = {
  clave: string;
  /** Texto del importe; vacío: sin tope. */
  hasta: string;
  /** Centavos, u `OTRO_PASO` con `otroPaso` escrito. */
  paso: string;
  otroPaso: string;
  modo: ModoRedondeo;
  terminacion: number;
};

export type ReglaEditable = {
  id?: string;
  nombre: string;
  activa: boolean;
  redondea: boolean;
  alcance: AlcanceRedondeo;
  /** Lo elegido en cada alcance: cambiar de pestaña no lo pierde. */
  destinos: Record<Exclude<AlcanceRedondeo, "TODO">, DestinoRedondeo[]>;
  tramos: TramoEditable[];
  conPvp: RedondeoConPvp;
  todasLasListas: boolean;
};

let claves = 0;
export function tramoNuevo(tramo?: TramoRedondeo): TramoEditable {
  const paso = tramo?.paso ?? 10000;
  const conocido = PASOS.includes(paso);
  return {
    clave: `tramo-${++claves}`,
    hasta: tramo?.hasta == null ? "" : sinCerosDeMas(tramo.hasta),
    paso: conocido ? String(paso) : OTRO_PASO,
    otroPaso: conocido ? "" : sinCerosDeMas(paso),
    modo: tramo?.modo ?? "CERCANO",
    terminacion: tramo?.terminacion ?? 0,
  };
}
const sinCerosDeMas = (minor: number) =>
  aTextoDeImporte(String(minor)).replace(/,00$/, "");

export function reglaEditable(regla?: ReglaRedondeo): ReglaEditable {
  return {
    ...(regla ? { id: regla.id } : {}),
    nombre: regla?.nombre ?? "",
    activa: regla?.activa ?? true,
    redondea: regla?.redondea ?? true,
    alcance: regla?.alcance ?? "CATEGORIAS",
    destinos: {
      CATEGORIAS: [],
      LABORATORIOS: [],
      PRODUCTOS: [],
      ...(regla && regla.alcance !== "TODO"
        ? { [regla.alcance]: regla.destinos }
        : {}),
    },
    tramos: regla?.tramos.length
      ? regla.tramos.map((t) => tramoNuevo(t))
      : [tramoNuevo()],
    conPvp: regla?.conPvp ?? "NO",
    todasLasListas: regla?.todasLasListas ?? true,
  };
}

/** El paso elegido en centavos; null si falta o no sirve. */
export function pasoDe(tramo: TramoEditable): number | null {
  const paso = Number(
    tramo.paso === OTRO_PASO ? aCentavos(tramo.otroPaso) : tramo.paso,
  );
  return paso >= 1 && paso <= PASO_MAXIMO ? paso : null;
}

/** Los tramos para la API, o qué falta corregir. */
export function leerTramos(
  tramos: readonly TramoEditable[],
): { tramos: TramoRedondeo[] } | { problema: string } {
  const leidos: TramoRedondeo[] = [];
  let anterior = 0;
  for (const [i, tramo] of tramos.entries()) {
    const paso = pasoDe(tramo);
    if (paso === null)
      return {
        problema: "Escribí de a cuánto se redondea (hasta $ 1.000.000).",
      };
    const ultimo = i === tramos.length - 1;
    let hasta: number | null = null;
    if (tramo.hasta.trim()) {
      hasta = Number(aCentavos(tramo.hasta));
      if (!hasta || hasta <= anterior)
        return {
          problema:
            "Los topes van de menor a mayor. Revisá los importes de «Hasta».",
        };
      anterior = hasta;
    } else if (!ultimo)
      return {
        problema: "Escribí hasta qué precio llega cada tramo, menos el último.",
      };
    leidos.push({
      hasta,
      paso,
      modo: tramo.modo,
      // Al cambiar el paso puede quedar una terminación que ya no entra.
      terminacion: tramo.terminacion < paso ? tramo.terminacion : 0,
    });
  }
  return { tramos: leidos };
}

/** La regla para guardar, o qué falta. */
export function leerRegla(
  regla: ReglaEditable,
):
  | { regla: Omit<ReglaRedondeo, "id"> & { id?: string } }
  | { problema: string } {
  if (regla.nombre.trim().length < 2)
    return { problema: "Poné un nombre a la regla." };
  const destinos =
    regla.alcance === "TODO" ? [] : regla.destinos[regla.alcance];
  if (regla.alcance === "TODO" && !regla.redondea)
    return {
      problema: "Para dejar precios exactos elegí a qué productos se aplica.",
    };
  if (regla.alcance !== "TODO" && !destinos.length)
    return {
      problema: {
        CATEGORIAS: "Elegí al menos una categoría.",
        LABORATORIOS: "Elegí al menos un laboratorio.",
        PRODUCTOS: "Elegí al menos un producto.",
      }[regla.alcance],
    };
  const leidos = regla.redondea ? leerTramos(regla.tramos) : { tramos: [] };
  if ("problema" in leidos) return leidos;
  return {
    regla: {
      ...(regla.id ? { id: regla.id } : {}),
      nombre: regla.nombre.trim(),
      activa: regla.activa,
      redondea: regla.redondea,
      alcance: regla.alcance,
      destinos,
      tramos: leidos.tramos,
      conPvp: regla.conPvp,
      todasLasListas: regla.todasLasListas,
    },
  };
}

/** "Hasta $ 1.000: de $ 10 en $ 10, al más cercano". */
export function describirTramo(tramo: TramoRedondeo, unico = false): string {
  const paso = pesosCortos(tramo.paso);
  const modo = MODOS.find((m) => m.value === tramo.modo)!.label.toLowerCase();
  const final = tramo.terminacion
    ? `, terminado en ${pesosCortos(tramo.terminacion)}`
    : "";
  const desde =
    tramo.hasta !== null
      ? `Hasta ${pesosCortos(tramo.hasta)}: de`
      : unico
        ? "De"
        : "Más caros: de";
  return `${desde} ${paso} en ${paso}, ${modo}${final}`;
}

/** De la más puntual a la más general: el orden en que mandan. */
export const ORDEN_DE_ALCANCE: AlcanceRedondeo[] = [
  "PRODUCTOS",
  "LABORATORIOS",
  "CATEGORIAS",
  "TODO",
];
export const enOrden = (reglas: readonly ReglaRedondeo[]) =>
  [...reglas].sort(
    (a, b) =>
      ORDEN_DE_ALCANCE.indexOf(a.alcance) - ORDEN_DE_ALCANCE.indexOf(b.alcance),
  );

export const importeEscrito = formatAmountTyping;
