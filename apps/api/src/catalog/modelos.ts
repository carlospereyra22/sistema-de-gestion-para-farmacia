import { createHash } from "node:crypto";

// Talles y colores (SISTEMA-184). Un modelo («Body manga larga») agrupa sus
// combinaciones; cada una es un producto común, con su stock, precio y código.

/** Combinaciones de un modelo, también sumando las que se agregan después. */
export const COMBINACIONES_MAXIMAS = 120;
export const LARGO_DE_TALLE = 40;

export type CombinacionNueva = {
  talle?: string;
  color?: string;
  /** Sin precio propio usa el del modelo. */
  priceMinor?: number;
  /** Sin costo propio usa el del modelo. */
  costMinor?: number;
  barcode?: string;
  /** Id propuesto junto con el código interno que se vio antes de guardar. */
  productId?: string;
  /** Unidades que ya hay en la sucursal. */
  quantity?: number;
};

const limpio = (texto: string | null | undefined) =>
  texto?.trim().replace(/\s+/g, " ") || null;

/**
 * Nombre de la combinación: lo arma siempre el sistema, así el ticket, las
 * compras y los reportes dicen talle y color sin cambiar nada en ellos.
 */
export const nombreDeCombinacion = (
  modelo: string,
  talle: string | null,
  color: string | null,
) =>
  [limpio(modelo), talle && `Talle ${talle}`, color]
    .filter(Boolean)
    .join(" · ");

export const claveDeCombinacion = (
  talle: string | null | undefined,
  color: string | null | undefined,
) =>
  `${limpio(talle)?.toLowerCase() ?? ""}|${limpio(color)?.toLowerCase() ?? ""}`;

/** Sin espacios de más; lo vacío no se guarda. */
export const ordenarCombinaciones = (nuevas: readonly CombinacionNueva[]) =>
  nuevas.map((nueva) => ({
    talle: limpio(nueva.talle),
    color: limpio(nueva.color),
    priceMinor: nueva.priceMinor,
    costMinor: nueva.costMinor,
    barcode: nueva.barcode?.trim() || undefined,
    productId: nueva.productId,
    quantity: nueva.quantity || 0,
  }));

export type CombinacionLista = ReturnType<typeof ordenarCombinaciones>[number];

/** Lo que está mal en las combinaciones nuevas, o undefined. */
export function problemaDeCombinaciones(
  nuevas: readonly CombinacionLista[],
  yaCargadas: ReadonlySet<string> = new Set(),
): string | undefined {
  if (nuevas.length + yaCargadas.size > COMBINACIONES_MAXIMAS)
    return `Un modelo puede tener hasta ${COMBINACIONES_MAXIMAS} combinaciones de talle y color.`;
  const vistas = new Set(yaCargadas);
  const codigos = new Set<string>();
  for (const { talle, color, barcode } of nuevas) {
    if (!talle && !color)
      return "Cada combinación lleva talle, color o los dos.";
    const clave = claveDeCombinacion(talle, color);
    const como = [talle && `talle ${talle}`, color].filter(Boolean).join(", ");
    if (vistas.has(clave))
      return `La combinación ${como} ya está en el modelo.`;
    vistas.add(clave);
    if (!barcode) continue;
    if (codigos.has(barcode))
      return `El código de barras ${barcode} está repetido en el modelo.`;
    codigos.add(barcode);
  }
  return undefined;
}

/** Eliminado en todas las sucursales abiertas: no se ve en ninguna pantalla. */
export const estaEliminado = (
  eliminadoEn: readonly string[],
  sucursales: readonly string[],
) =>
  eliminadoEn.length > 0 && sucursales.every((id) => eliminadoEn.includes(id));

/** Resumen del alta: el mismo id con otros datos no es un reintento. */
export const huellaDeModelo = (datos: unknown) =>
  createHash("sha256").update(JSON.stringify(datos)).digest("hex");
