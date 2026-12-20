import type { CatalogProduct, StockLot } from "./api";
import type { AccountDueRow } from "./account-due-dates";
export type WorkspaceAlert = {
  id: string;
  title: string;
  detail: string;
  category: "accounts" | "stock";
  urgent: boolean;
};
export function accountAlerts(rows: AccountDueRow[]): WorkspaceAlert[] {
  return rows
    .filter(
      (row) =>
        row.status === "OVERDUE" &&
        row.pendingMinor !== null &&
        BigInt(row.pendingMinor) > 0n,
    )
    .sort(
      (a, b) =>
        b.daysOverdue - a.daysOverdue || a.saleId.localeCompare(b.saleId),
    )
    .map((row) => ({
      id: `due:${row.saleId}`,
      title: `${row.customerName} · cuenta vencida`,
      detail: `Venta ${row.saleId.slice(0, 8)} · ${row.daysOverdue} día${row.daysOverdue === 1 ? "" : "s"} de atraso · ${(Number(row.pendingMinor) / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" })} pendiente`,
      category: "accounts",
      urgent: true,
    }));
}
/**
 * Avisos de cada tipo que se muestran uno por uno (SISTEMA-175): con más, va
 * un solo aviso con la cantidad. Con 20.000 productos había unos 6.000 avisos
 * de stock y la campanita trababa todo el navegador.
 */
export const AVISOS_SUELTOS = 20;

const RESUMENES: Record<
  "sin-stock" | "stock-bajo" | "vencidos" | "por-vencer",
  (n: number, minimo: number) => Pick<WorkspaceAlert, "title" | "detail">
> = {
  "sin-stock": (n) => ({
    title: `${n.toLocaleString("es-AR")} productos sin stock`,
    detail:
      "Sin unidades disponibles para vender. Abrí Inventario para verlos.",
  }),
  "stock-bajo": (n, minimo) => ({
    title: `${n.toLocaleString("es-AR")} productos con stock bajo`,
    detail: `Con ${minimo} unidades o menos. Abrí Inventario para verlos.`,
  }),
  vencidos: (n) => ({
    title: `${n.toLocaleString("es-AR")} lotes vencidos`,
    detail: "Abrí Inventario para retirarlos o devolverlos.",
  }),
  "por-vencer": (n) => ({
    title: `${n.toLocaleString("es-AR")} lotes vencen dentro de 90 días`,
    detail: "Abrí Inventario para verlos.",
  }),
};

function agrupados(
  avisos: WorkspaceAlert[],
  tipo: keyof typeof RESUMENES,
  minimo: number,
): WorkspaceAlert[] {
  if (avisos.length <= AVISOS_SUELTOS) return avisos;
  return [
    {
      id: `stock-resumen:${tipo}`,
      ...RESUMENES[tipo](avisos.length, minimo),
      category: "stock",
      urgent: tipo === "sin-stock" || tipo === "vencidos",
    },
  ];
}

export function stockAlerts(
  products: Pick<CatalogProduct, "id" | "name" | "active">[],
  lots: StockLot[],
  minimum: number,
): WorkspaceAlert[] {
  const sinStock: WorkspaceAlert[] = [];
  const bajo: WorkspaceAlert[] = [];
  const vencidos: WorkspaceAlert[] = [];
  const porVencer: WorkspaceAlert[] = [];
  const active = new Set(
    products.filter((product) => product.active).map((product) => product.id),
  );
  const quantities = new Map<string, number>();
  for (const lot of lots)
    quantities.set(
      lot.productId,
      (quantities.get(lot.productId) ?? 0) + lot.sellableQuantity,
    );
  for (const product of products.filter((product) => product.active)) {
    const quantity = quantities.get(product.id) ?? 0;
    if (quantity <= minimum)
      (quantity === 0 ? sinStock : bajo).push({
        id: `stock:${product.id}`,
        title: product.name,
        detail:
          quantity === 0
            ? "Sin stock disponible para vender."
            : `Stock bajo: ${quantity} unidades disponibles · mínimo de aviso ${minimum}.`,
        category: "stock",
        urgent: quantity === 0,
      });
  }
  for (const lot of lots) {
    if (
      !active.has(lot.productId) ||
      lot.quantity <= 0 ||
      lot.expiryStatus === "AVAILABLE"
    )
      continue;
    (lot.expiryStatus === "EXPIRED" ? vencidos : porVencer).push({
      id: `expiry:${lot.id}`,
      title: lot.productName,
      detail: `Lote ${lot.number} · ${lot.expiryStatus === "EXPIRED" ? "vencido" : "vence dentro de 90 días"}${lot.expiresAt ? ` · ${lot.expiresAt.slice(0, 10).split("-").reverse().join("/")}` : ""}.`,
      category: "stock",
      urgent: lot.expiryStatus === "EXPIRED",
    });
  }
  const alerts = [
    ...agrupados(sinStock, "sin-stock", minimum),
    ...agrupados(bajo, "stock-bajo", minimum),
    ...agrupados(vencidos, "vencidos", minimum),
    ...agrupados(porVencer, "por-vencer", minimum),
  ];
  return alerts.sort(
    (a, b) =>
      Number(b.urgent) - Number(a.urgent) || a.title.localeCompare(b.title),
  );
}
