/**
 * Ficha del proveedor (SISTEMA-163): qué le compro y a qué costo. Cuentas
 * puras; el servicio lee las recepciones de la base.
 */
import { fechaArgentina } from "./ficha-cliente";

export type RenglonRecibido = {
  productId: string;
  productName: string;
  receivedAt: Date;
  quantity: number;
  unitCostMinor: bigint;
};

/**
 * Lo que más le compro, con el último costo y cuánto cambió desde la primera
 * vez en los últimos 12 meses (sirve para ver si me subió los precios).
 */
export function productosDelProveedor(
  renglones: readonly RenglonRecibido[],
  hoy: Date,
  limite = 50,
) {
  const haceUnAnio = hoy.getTime() - 365 * 86_400_000;
  const porProducto = new Map<string, RenglonRecibido[]>();
  for (const r of renglones)
    porProducto.set(r.productId, [...(porProducto.get(r.productId) ?? []), r]);
  return [...porProducto.entries()]
    .map(([productId, lista]) => {
      const orden = [...lista].sort(
        (a, b) => a.receivedAt.getTime() - b.receivedAt.getTime(),
      );
      const ultimo = orden.at(-1)!;
      const delAnio = orden.filter((r) => r.receivedAt.getTime() >= haceUnAnio);
      const primeroDelAnio = delAnio[0];
      const cambio =
        primeroDelAnio &&
        primeroDelAnio !== ultimo &&
        primeroDelAnio.unitCostMinor > 0n
          ? Math.round(
              (Number(ultimo.unitCostMinor - primeroDelAnio.unitCostMinor) /
                Number(primeroDelAnio.unitCostMinor)) *
                100,
            )
          : null;
      return {
        productId,
        productName: ultimo.productName,
        unidades: orden.reduce((s, r) => s + r.quantity, 0),
        totalMinor: orden
          .reduce((s, r) => s + BigInt(r.quantity) * r.unitCostMinor, 0n)
          .toString(),
        ultimoCostoMinor: ultimo.unitCostMinor.toString(),
        ultimaCompra: fechaArgentina(ultimo.receivedAt),
        cambioCostoPorcentaje: cambio,
      };
    })
    .sort((a, b) => b.unidades - a.unidades)
    .slice(0, limite);
}
