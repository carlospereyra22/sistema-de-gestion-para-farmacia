import { LOTE_INTERNO } from "@gestion/contracts";
import type { ReglasDeLote } from "./lote-interno";
import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl, type Purchase } from "./api";
export const purchaseStatus = (p: Pick<Purchase, "status" | "closedAt">) =>
  p.closedAt
    ? "Saldo cerrado"
    : {
        ORDERED: "Pendiente de recepción",
        PARTIALLY_RECEIVED: "Recibida parcialmente",
        RECEIVED: "Recibida",
        CANCELLED: "Cancelada",
        DRAFT: "Borrador",
      }[p.status];
export const purchasePending = (i: Purchase["items"][number]) =>
  Math.max(
    0,
    i.orderedQuantity - i.receivedQuantity - (i.cancelledQuantity ?? 0),
  );
// Lo que todavía entra en este lote: el pendiente menos lo cargado en los demás.
export function receiptLotMax(
  item: Purchase["items"][number],
  lots: ReceiptDraft[],
  lotKey: string,
) {
  const others = lots
    .filter((lot) => lot.itemId === item.id && lot.key !== lotKey)
    .reduce((sum, lot) => sum + (Number(lot.quantity) || 0), 0);
  return Math.max(0, purchasePending(item) - others);
}
export type PurchaseDraftLine = {
  productId: string;
  quantity: string;
  cost: string;
  // Vino en exhibidor de N unidades.
  packFactor?: number;
};
export type ReceiptDraft = {
  key: string;
  itemId: string;
  quantity: string;
  lotNumber: string;
  expiresAt: string;
  /** Abrir cajas al recibir (SISTEMA-103): cuántas pasan al producto chico. */
  openBoxes?: string;
};
export type PurchaseDetail = Purchase & {
  receipts: {
    id: string;
    operationId: string;
    createdAt: string;
    actorName: string;
    notes: string | null;
    items: {
      id: string;
      productName: string;
      quantity: number;
      lotNumber: string;
      expiresAt: string | null;
      unitCostMinor: string;
      movementId: string;
    }[];
  }[];
  legacyMovements: {
    id: string;
    occurredAt: string;
    quantity: number;
    lotNumber: string;
    actorId: string;
  }[];
};
export class PurchaseRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}
export async function purchaseRequest<T>(
  token: string,
  organizationId: string,
  branchId: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await fetch(
    `${apiBaseUrl}/organizations/${organizationId}/branches/${branchId}/purchases${path}`,
    {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  if (!response.ok) {
    const error = (await response.json()) as { message?: string | string[] };
    throw new PurchaseRequestError(
      Array.isArray(error.message)
        ? error.message.join(", ")
        : (error.message ?? "No se pudo guardar la operación."),
      response.status,
    );
  }
  return response.json() as Promise<T>;
}
export function preparePurchaseLines(lines: PurchaseDraftLine[]) {
  if (
    !lines.length ||
    lines.length > 100 ||
    new Set(lines.map((i) => i.productId)).size !== lines.length
  )
    throw new Error("Agregá entre 1 y 100 productos sin repetir.");
  return lines.map((i) => {
    const quantity = Number(i.quantity),
      unitCostMinor = Math.round(Number(i.cost) * 100);
    if (
      !i.quantity.trim() ||
      !i.cost.trim() ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 1000000 ||
      !Number.isSafeInteger(unitCostMinor) ||
      unitCostMinor < 0 ||
      !Number.isSafeInteger(quantity * unitCostMinor)
    )
      throw new Error("Revisá cantidades y costos de los artículos.");
    return {
      productId: i.productId,
      quantity,
      unitCostMinor,
      ...(i.packFactor ? { packFactor: i.packFactor } : {}),
    };
  });
}
// Un lote existente manda su vencimiento: la API rechaza cualquier otro. Al
// pasar a un número nuevo se limpia la fecha que había traído el anterior.
export function receiptLotChange(
  row: ReceiptDraft,
  lotNumber: string,
  lots: { number: string; expiresAt: string | null }[],
): ReceiptDraft {
  const existing = lots.find((lot) => lot.number === lotNumber.trim());
  if (existing)
    return {
      ...row,
      lotNumber,
      expiresAt: existing.expiresAt?.slice(0, 10) ?? "",
    };
  const wasExisting = lots.some((lot) => lot.number === row.lotNumber.trim());
  return { ...row, lotNumber, expiresAt: wasExisting ? "" : row.expiresAt };
}

export function prepareReceiptLines(
  rows: ReceiptDraft[],
  items: Purchase["items"],
  /** Qué no lleva cada producto (SISTEMA-183): no se pide ni se manda. */
  reglasDe: (productId: string) => ReglasDeLote = () => ({}),
) {
  const selected = rows.filter((r) => Number(r.quantity) !== 0);
  if (!selected.length)
    throw new Error("Indicá la cantidad que llegó en al menos un lote.");
  const totals = new Map<string, number>();
  const result = selected.map((r) => {
    const quantity = Number(r.quantity);
    const item = items.find((i) => i.id === r.itemId);
    const { sinLote, sinVencimiento } = item ? reglasDe(item.productId) : {};
    if (sinLote && (!Number.isSafeInteger(quantity) || quantity < 1))
      throw new Error("La cantidad recibida tiene que ser entera y positiva.");
    if (
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      (!sinLote && !r.lotNumber.trim())
    )
      throw new Error(
        "Cada lote recibido necesita cantidad entera positiva y número de lote.",
      );
    if (!item) throw new Error("El artículo no pertenece a esta compra.");
    totals.set(r.itemId, (totals.get(r.itemId) ?? 0) + quantity);
    const openBoxes = Number(r.openBoxes || 0);
    if (
      !Number.isSafeInteger(openBoxes) ||
      openBoxes < 0 ||
      openBoxes > quantity
    )
      throw new Error(
        "Las cajas a abrir tienen que ser un entero entre 0 y lo que recibís.",
      );
    return {
      itemId: r.itemId,
      quantity,
      lotNumber: sinLote ? LOTE_INTERNO : r.lotNumber.trim(),
      expiresAt: sinVencimiento ? undefined : r.expiresAt || undefined,
      ...(openBoxes ? { openBoxes } : {}),
    };
  });
  if (items.some((i) => (totals.get(i.id) ?? 0) > purchasePending(i)))
    throw new Error("La suma de los lotes supera el pendiente de un artículo.");
  return result;
}

/**
 * Subtotal en centavos de una línea del borrador, calculado igual que al
 * guardar (`preparePurchaseLines`): primero el costo unitario al centavo y
 * después por la cantidad. Así el importe estimado coincide con lo guardado
 * aunque la factura traiga costos con más de dos decimales.
 */
export function purchaseLineMinor(
  line: Pick<PurchaseDraftLine, "quantity" | "cost">,
) {
  const quantity = Number(line.quantity);
  const unitCostMinor = Math.round(Number(line.cost) * 100);
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    !Number.isSafeInteger(unitCostMinor) ||
    unitCostMinor < 0
  )
    return 0;
  return quantity * unitCostMinor;
}

/** Primero las del proveedor elegido, que son las que pueden haber llegado. */
export function primeroLasDelProveedor<T extends { supplierId: string }>(
  compras: T[],
  proveedorId: string,
): T[] {
  return [
    ...compras.filter((compra) => compra.supplierId === proveedorId),
    ...compras.filter((compra) => compra.supplierId !== proveedorId),
  ];
}
