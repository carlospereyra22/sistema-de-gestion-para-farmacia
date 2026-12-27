import { useEffect, useState } from "react";
import { getPurchases, type Purchase } from "./lib/api";
import { primeroLasDelProveedor, purchasePending } from "./lib/purchases";
/** Con más, el aviso deja de ser un aviso y estira el panel (SISTEMA-211). */
const A_LA_VISTA = 3;

export function InventoryPendingPurchase({
  token,
  organizationId,
  branchId,
  productId,
  supplierId,
  onOpen,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  productId: string;
  supplierId: string;
  onOpen: (id: string) => void;
}) {
  const [matches, setMatches] = useState<{ scope: string; rows: Purchase[] }>();
  const [todasDe, setTodasDe] = useState("");
  const scope = `${organizationId}:${branchId}:${productId}`;
  useEffect(() => {
    if (!productId) return;
    let active = true;
    void getPurchases(token, organizationId, branchId)
      .then((rows) => {
        if (active)
          setMatches({
            scope,
            rows: rows.filter(
              (p) =>
                ["ORDERED", "PARTIALLY_RECEIVED"].includes(p.status) &&
                p.items.some(
                  (i) => i.productId === productId && purchasePending(i) > 0,
                ),
            ),
          });
      })
      .catch(() => {
        if (active) setMatches({ scope, rows: [] });
      });
    return () => {
      active = false;
    };
  }, [token, organizationId, branchId, productId, scope]);
  if (matches?.scope !== scope || !matches.rows.length) return null;
  const filas = primeroLasDelProveedor(matches.rows, supplierId);
  const cortadas = filas.length > A_LA_VISTA && todasDe !== scope;
  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <p>
        Este producto tiene compras pendientes. Si llegó por uno de esos
        pedidos, recibilo desde la compra para conservar su saldo.
      </p>
      {(cortadas ? filas.slice(0, A_LA_VISTA) : filas).map((p) => (
        <button
          key={p.id}
          type="button"
          className="mt-2 block font-medium text-teal-800 underline"
          onClick={() => onOpen(p.id)}
        >
          Recibir compra {p.reference || p.id.slice(0, 8).toUpperCase()} ·{" "}
          {p.supplierName}
        </button>
      ))}
      {cortadas ? (
        <button
          type="button"
          className="mt-2 block font-medium text-amber-900 hover:underline"
          onClick={() => setTodasDe(scope)}
        >
          Ver las {filas.length}
        </button>
      ) : null}
    </div>
  );
}
