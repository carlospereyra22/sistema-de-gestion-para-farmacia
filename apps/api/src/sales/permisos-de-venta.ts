import { manualConcept } from "./manual-concept";

/**
 * Permisos detallados de una venta (SISTEMA-152): además de "Vender", cada
 * cosa especial pide el suyo. Devuelve los que hacen falta, con el texto para
 * "No tenés permiso para …". Las ofertas se aplican solas y no piden nada.
 */
export function permisosQuePideLaVenta(venta: {
  items: readonly {
    productId?: string;
    description?: string;
    unitPriceMinor?: number;
    quantity: number;
    discountMinor?: number;
    requestedUnitPriceMinor?: number;
    expectedUnitPriceMinor?: string;
    surchargeUnitMinor?: number;
  }[];
  payments: readonly { method: string }[];
}): { code: string; que: string }[] {
  const pedidos: { code: string; que: string }[] = [];
  // Precio pedido contra el de lista: bajarlo es un descuento por renglón;
  // subirlo (o sin precio de lista para comparar), cambiar el precio.
  const cambiados = venta.items.filter(
    (item) =>
      item.productId &&
      item.requestedUnitPriceMinor !== undefined &&
      String(item.requestedUnitPriceMinor) !== item.expectedUnitPriceMinor,
  );
  const rebajado = (item: (typeof cambiados)[number]) =>
    item.expectedUnitPriceMinor !== undefined &&
    BigInt(item.requestedUnitPriceMinor!) < BigInt(item.expectedUnitPriceMinor);
  if (
    venta.items.some((item) => (item.discountMinor ?? 0) > 0) ||
    cambiados.some(rebajado)
  )
    pedidos.push({ code: "SALE_DISCOUNT", que: "hacer descuentos" });
  if (
    cambiados.some((item) => !rebajado(item)) ||
    venta.items.some((item) => (item.surchargeUnitMinor ?? 0) > 0)
  )
    pedidos.push({
      code: "SALE_PRICE_OVERRIDE",
      que: "cambiar el precio de un producto",
    });
  if (venta.items.some((item) => manualConcept(item) !== null))
    pedidos.push({
      code: "SALE_MANUAL_ITEM",
      que: "vender conceptos manuales",
    });
  if (venta.payments.some(({ method }) => method === "ACCOUNT"))
    pedidos.push({ code: "SALE_ACCOUNT", que: "vender a cuenta corriente" });
  return pedidos;
}
