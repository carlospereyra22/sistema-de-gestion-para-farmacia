import type { StockLot } from "./api";
import { nombreDelLote } from "./lote-interno";
import { textoMesAnio } from "./vencimiento-mes";

// Los productos de una transferencia que se está armando (SISTEMA-203): uno por
// lote, porque del lote sale el stock.

/** Los mismos que una salida de Distribución. */
export const MAXIMO_DE_RENGLONES = 200;

export type Renglon = {
  lotId: string;
  productId: string;
  /** Como se escribió: vacía mientras se corrige. */
  cantidad: string;
  /** Con esto se ve al volver, antes de que lleguen los lotes. */
  nombre: string;
  detalle: string;
  lote: string;
};

export type LoteParaMandar = Pick<
  StockLot,
  "id" | "productId" | "number" | "quantity" | "expiresAt" | "expiryStatus"
>;

type ProductoParaMandar = { id: string; nombre: string; detalle: string };

/** "Lote A1 · vence 05/2027". */
export function textoDelLote(lote: LoteParaMandar): string {
  const fecha = textoMesAnio(lote.expiresAt);
  return [
    nombreDelLote(lote.number),
    fecha &&
      (lote.expiryStatus === "EXPIRED" ? `vencido ${fecha}` : `vence ${fecha}`),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Los lotes con stock de cada producto: primero el que vence antes. */
export function lotesPorProducto<T extends LoteParaMandar>(
  lotes: readonly T[],
): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const lote of lotes) {
    if (lote.quantity <= 0) continue;
    const suyos = grupos.get(lote.productId);
    if (suyos) suyos.push(lote);
    else grupos.set(lote.productId, [lote]);
  }
  for (const suyos of grupos.values()) suyos.sort(venceAntes);
  return grupos;
}

/** Lo vencido va último: no se ofrece solo si hay otro. */
function venceAntes(a: LoteParaMandar, b: LoteParaMandar): number {
  const vencido = (lote: LoteParaMandar) =>
    Number(lote.expiryStatus === "EXPIRED");
  return (
    vencido(a) - vencido(b) ||
    (a.expiresAt ?? "9999").localeCompare(b.expiresAt ?? "9999")
  );
}

const enNumero = (cantidad: string) =>
  /^\d+$/.test(cantidad) ? Number(cantidad) : 0;

const renglonDe = (
  { id, nombre, detalle }: ProductoParaMandar,
  lote: LoteParaMandar,
): Renglon => ({
  lotId: lote.id,
  productId: id,
  cantidad: "1",
  nombre,
  detalle,
  lote: textoDelLote(lote),
});

export type AlSumar =
  | { renglones: Renglon[]; lotId: string }
  | { motivo: "SIN_STOCK" | "TODO_CARGADO" | "MUCHOS" };

/**
 * Un producto más. Si ya está, suma una unidad; con ese lote completo sigue con
 * el que vence después. Lo nuevo va arriba, al lado del buscador.
 */
export function sumarProducto(
  renglones: readonly Renglon[],
  producto: ProductoParaMandar,
  /** Los suyos, en el orden en que conviene que salgan. */
  lotes: readonly LoteParaMandar[],
): AlSumar {
  if (!lotes.length) return { motivo: "SIN_STOCK" };
  const conLugar = renglones.find(
    ({ lotId, cantidad }) =>
      enNumero(cantidad) <
      (lotes.find(({ id }) => id === lotId)?.quantity ?? 0),
  );
  if (conLugar)
    return {
      lotId: conLugar.lotId,
      renglones: renglones.map((renglon) =>
        renglon === conLugar
          ? { ...renglon, cantidad: String(enNumero(renglon.cantidad) + 1) }
          : renglon,
      ),
    };
  const libre = loteLibre(renglones, lotes);
  if (!libre) return { motivo: "TODO_CARGADO" };
  if (renglones.length >= MAXIMO_DE_RENGLONES) return { motivo: "MUCHOS" };
  return {
    lotId: libre.id,
    renglones: [renglonDe(producto, libre), ...renglones],
  };
}

/** El próximo lote que todavía no está en la transferencia. */
export const loteLibre = <T extends LoteParaMandar>(
  renglones: readonly Renglon[],
  lotes: readonly T[],
): T | undefined =>
  lotes.find(({ id }) => !renglones.some(({ lotId }) => lotId === id));

/** El mismo producto, también de otro lote: abajo del que ya está. */
export function sumarOtroLote(
  renglones: readonly Renglon[],
  junto: Renglon,
  lote: LoteParaMandar,
): Renglon[] {
  return renglones.flatMap((renglon) =>
    renglon.lotId === junto.lotId
      ? [
          renglon,
          renglonDe(
            {
              id: junto.productId,
              nombre: junto.nombre,
              detalle: junto.detalle,
            },
            lote,
          ),
        ]
      : [renglon],
  );
}

export const cambiarLote = (
  renglones: readonly Renglon[],
  lotId: string,
  lote: LoteParaMandar,
): Renglon[] =>
  renglones.map((renglon) =>
    renglon.lotId === lotId
      ? { ...renglon, lotId: lote.id, lote: textoDelLote(lote) }
      : renglon,
  );

export const cambiarCantidad = (
  renglones: readonly Renglon[],
  lotId: string,
  escrito: string,
): Renglon[] =>
  renglones.map((renglon) =>
    renglon.lotId === lotId
      ? {
          ...renglon,
          cantidad: escrito.replace(/\D/g, "").replace(/^0+(?=\d)/, ""),
        }
      : renglon,
  );

/** Qué hay que corregir. Con los lotes sin llegar todavía no se sabe. */
export function problemaDe(
  { cantidad }: Pick<Renglon, "cantidad">,
  lote: LoteParaMandar | undefined,
  leido: boolean,
): string | undefined {
  if (!enNumero(cantidad)) return "Poné cuántas mandás.";
  if (!leido) return undefined;
  if (!lote?.quantity) return "Este lote ya no tiene stock.";
  if (enNumero(cantidad) > lote.quantity)
    return lote.quantity === 1
      ? "Hay una sola en este lote."
      : `Hay ${lote.quantity.toLocaleString("es-AR")} en este lote.`;
  return undefined;
}

/** Cuántos productos distintos y cuántas unidades lleva. */
export const totalesDe = (renglones: readonly Renglon[]) => ({
  productos: new Set(renglones.map(({ productId }) => productId)).size,
  unidades: renglones.reduce((n, { cantidad }) => n + enNumero(cantidad), 0),
});

export const paraMandar = (renglones: readonly Renglon[]) =>
  renglones.map(({ lotId, cantidad }) => ({
    lotId,
    quantity: enNumero(cantidad),
  }));
