import { useEffect, useRef, useState } from "react";
import { Clock, FilePlus2, PackageX, X } from "lucide-react";

import { Boton } from "../boton";
import {
  ars,
  createCreditNote,
  getFaltantesDeCompra,
  type FaltantesDeCompra,
  type PayableScope,
} from "./api";
import { PayableDialog } from "./dialog";

/**
 * Al cancelar lo pendiente de una compra (SISTEMA-163): el proveedor suele
 * facturar todo y mandar nota de crédito por lo que no llegó, así que se
 * pregunta. Sin deuda, sin faltantes, con nota ya cargada o sin permiso, no
 * aparece nada.
 */
export function PreguntaNotaCredito({
  scope,
  purchaseId,
  onClose,
  onCargar,
  onEsperada,
}: {
  scope: PayableScope;
  purchaseId: string;
  onClose: () => void;
  /** "Sí, cargarla": abre la deuda en Cuentas por pagar con la nota. */
  onCargar: (invoiceId: string) => void;
  onEsperada: (mensaje: string) => void;
}) {
  const [datos, setDatos] = useState<FaltantesDeCompra>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [operationId] = useState(() => crypto.randomUUID());
  const gate = useRef(false);
  const cerrar = useRef(onClose);
  cerrar.current = onClose;

  const { token, organizationId, branchId } = scope;
  useEffect(() => {
    let activo = true;
    void getFaltantesDeCompra({ token, organizationId, branchId }, purchaseId)
      .then((leidos) => {
        if (!activo) return;
        if (
          !leidos.deuda ||
          !leidos.faltantes ||
          leidos.faltantes.nota ||
          !leidos.puedeCargar
        )
          cerrar.current();
        else setDatos(leidos);
      })
      // Sin permiso de Cuentas por pagar o sin conexión: no se pregunta.
      .catch(() => {
        if (activo) cerrar.current();
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, branchId, purchaseId]);

  if (!datos?.deuda || !datos.faltantes) return null;
  const { deuda, faltantes } = datos;
  const unidades = faltantes.items.reduce((s, i) => s + i.quantity, 0);

  const esperar = async () => {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      await createCreditNote(scope, deuda.id, {
        operationId,
        status: "EXPECTED",
        reason: "MISSING",
        appliesToBalance: faltantes.incluidosEnLaDeuda,
        amountMinor: faltantes.totalMinor,
        expectedBalanceMinor: deuda.balanceMinor,
        items: faltantes.items.map((item) => ({
          productId: item.productId,
          productName: [item.name, item.presentation].filter(Boolean).join(" "),
          quantity: item.quantity,
          unitCostMinor: item.unitCostMinor,
        })),
      });
      onEsperada(
        `Anotada la nota de crédito que te debe ${deuda.supplierName}: la ves en Cuentas por pagar hasta que llegue.`,
      );
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudo anotar la nota.",
      );
    } finally {
      setBusy(false);
      gate.current = false;
    }
  };

  return (
    <PayableDialog
      title="¿Te hicieron nota de crédito?"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="flex gap-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600"
        >
          <PackageX size={20} />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">
            Faltaron {unidades.toLocaleString("es-AR")}{" "}
            {unidades === 1 ? "unidad" : "unidades"} por{" "}
            {ars(faltantes.totalMinor)}
          </p>
          <ul className="mt-1 text-sm text-slate-600">
            {faltantes.items.map((item) => (
              <li key={item.productId}>
                {item.quantity} × {item.name}
                {item.presentation ? ` ${item.presentation}` : ""} ·{" "}
                {ars(item.totalMinor)}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-slate-700">
            {faltantes.incluidosEnLaDeuda
              ? `La deuda con ${deuda.supplierName} (${ars(deuda.amountMinor)}) incluye lo que no llegó: la nota de crédito la baja.`
              : `La deuda con ${deuda.supplierName} se cargó por lo recibido (${ars(deuda.amountMinor)}): la nota queda para el control, sin cambiar el saldo.`}
          </p>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        <Boton icono={<X size={15} />} disabled={busy} onClick={onClose}>
          No corresponde
        </Boton>
        <Boton
          variante="suave"
          icono={<Clock size={15} />}
          disabled={busy}
          onClick={() => void esperar()}
        >
          {busy ? "Anotando…" : "Todavía no, la espero"}
        </Boton>
        <Boton
          variante="primario"
          icono={<FilePlus2 size={15} />}
          disabled={busy}
          onClick={() => onCargar(deuda.id)}
        >
          Sí, cargarla
        </Boton>
      </footer>
    </PayableDialog>
  );
}
