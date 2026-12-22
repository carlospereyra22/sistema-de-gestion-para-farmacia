import { getParties, getPurchases, getReceiptLots, type Purchase } from "./api";
import { purchaseRequest } from "./purchases";

// Con conexión se dejan guardados en la PC los pedidos abiertos y sus
// detalles (SISTEMA-69): si se corta internet se pueden recibir aunque nadie
// haya entrado antes a Compras. La copia la guarda la caché local de lecturas.

const ABIERTOS = new Set(["ORDERED", "PARTIALLY_RECEIVED"]);

/** La lista completa sigue en la pantalla. Sólo se acota la que queda al salir. */
export function comprasParaRecordar(compras: Purchase[]) {
  return compras.length <= 1000 &&
    compras.reduce((n, p) => n + p.items.length, 0) <= 5000
    ? compras
    : undefined;
}

export async function precargarCompras(
  token: string,
  organizationId: string,
  branchId: string,
  maximo = 60,
) {
  const [compras, proveedores] = await Promise.all([
    getPurchases(token, organizationId, branchId),
    getParties(token, organizationId, "suppliers").catch(() => []),
    // Lotes de la sucursal: así la recepción reconoce los que ya existen.
    getReceiptLots(token, organizationId, branchId).catch(() => []),
  ]);
  const abiertos = compras
    .filter((compra) => ABIERTOS.has(compra.status))
    .slice(0, maximo);
  // De a uno: no compite con lo que se está usando en pantalla.
  for (const compra of abiertos)
    await purchaseRequest(
      token,
      organizationId,
      branchId,
      `/${compra.id}`,
    ).catch(() => undefined);
  return {
    filas: comprasParaRecordar(compras),
    proveedores: proveedores.length <= 1000 ? proveedores : undefined,
  };
}
