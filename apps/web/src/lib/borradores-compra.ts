import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl } from "./api";
import {
  PurchaseRequestError,
  purchaseLineMinor,
  type PurchaseDraftLine,
} from "./purchases";

/**
 * Borradores de compra guardados en el servidor (SISTEMA-137): cada usuario tiene
 * los suyos por sucursal y vencen a los 7 días de la última modificación.
 */

/** Lo que se guarda de una compra a medio armar. */
export type ContenidoBorradorCompra = {
  mode: "order" | "direct";
  supplierId: string;
  reference: string;
  notes: string;
  orderedAt: string;
  lines: PurchaseDraftLine[];
};

export type BorradorCompra = {
  id: string;
  operationId: string;
  supplierId: string | null;
  supplierName: string | null;
  content: ContenidoBorradorCompra;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};

/** Lo que se guarda de la compra en curso (sin recepción ni lotes). */
export function contenidoDelBorrador(compra: {
  mode: "order" | "direct" | "receive";
  supplierId: string;
  reference: string;
  notes: string;
  orderedAt: string;
  lines: readonly PurchaseDraftLine[];
}): ContenidoBorradorCompra {
  return {
    mode: compra.mode === "direct" ? "direct" : "order",
    supplierId: compra.supplierId,
    reference: compra.reference,
    notes: compra.notes,
    orderedAt: compra.orderedAt,
    lines: compra.lines.map((l) => ({
      productId: l.productId,
      quantity: l.quantity,
      cost: l.cost,
      ...(l.packFactor ? { packFactor: l.packFactor } : {}),
    })),
  };
}

/** Importe estimado del borrador, en centavos. */
export function importeDelBorrador(borrador: BorradorCompra): number {
  return borrador.content.lines.reduce(
    (total, linea) => total + purchaseLineMinor(linea),
    0,
  );
}

const DIA_MS = 24 * 60 * 60 * 1000;

/** "Vence hoy", "Vence mañana" o "Vence en N días". */
export function textoDelVencimiento(expiresAt: string, ahora = new Date()) {
  const dias = Math.ceil(
    (new Date(expiresAt).getTime() - ahora.getTime()) / DIA_MS,
  );
  if (dias <= 1)
    return new Date(expiresAt).toDateString() === ahora.toDateString()
      ? "Vence hoy"
      : "Vence mañana";
  return `Vence en ${dias} días`;
}

const ruta = (organizationId: string, branchId: string, resto = "") =>
  `${apiBaseUrl}/organizations/${organizationId}/branches/${branchId}/purchases/drafts${resto}`;

async function pedir<T>(
  token: string,
  url: string,
  init: { method: "GET" | "PUT" | "DELETE"; body?: unknown },
): Promise<T> {
  const response = await fetch(url, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    throw new PurchaseRequestError(
      Array.isArray(error.message)
        ? error.message.join(", ")
        : (error.message ?? "No se pudo guardar el borrador."),
      response.status,
    );
  }
  return response.json() as Promise<T>;
}

export const getBorradoresCompra = (
  token: string,
  organizationId: string,
  branchId: string,
) =>
  pedir<BorradorCompra[]>(token, ruta(organizationId, branchId), {
    method: "GET",
  });

export const guardarBorradorCompra = (
  token: string,
  organizationId: string,
  branchId: string,
  id: string,
  operationId: string,
  content: ContenidoBorradorCompra,
) =>
  pedir<{ id: string; updatedAt: string; expiresAt: string }>(
    token,
    ruta(organizationId, branchId, `/${id}`),
    { method: "PUT", body: { operationId, content } },
  );

export const descartarBorradorCompra = (
  token: string,
  organizationId: string,
  branchId: string,
  id: string,
) =>
  pedir<{ deleted: boolean }>(token, ruta(organizationId, branchId, `/${id}`), {
    method: "DELETE",
  });
