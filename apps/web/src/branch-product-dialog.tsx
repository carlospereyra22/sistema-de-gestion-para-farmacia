import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  changeBranchProduct,
  eliminarProducto,
  getResumenEliminacion,
  type CatalogProduct,
  type ResumenEliminacion,
} from "./lib/api";
import { SinConexionError } from "./lib/api-fetch";

/** Qué se pierde y qué se conserva al eliminar, con los datos del servidor. */
export function AvisoDeEliminacion({
  resumen,
  confirmado,
  onConfirmar,
  disabled,
}: {
  /** Sin dato: todavía no contestó. */
  resumen: ResumenEliminacion | "SIN_CONEXION" | undefined;
  confirmado: boolean;
  onConfirmar: (confirmado: boolean) => void;
  disabled: boolean;
}) {
  if (!resumen)
    return (
      <p className="mt-3 text-sm text-slate-500">
        Revisando stock e historial…
      </p>
    );
  if (resumen === "SIN_CONEXION")
    return (
      <p className="mt-3 text-sm">
        Sin internet no se puede revisar el stock de todas las sucursales. Se
        eliminará al volver la conexión, sólo si no tiene stock.
      </p>
    );
  if (resumen.pendientes > 0)
    return (
      <p role="alert" className="mt-3 text-sm text-rose-700">
        Hay {resumen.pendientes}{" "}
        {resumen.pendientes === 1
          ? "compra o transferencia sin terminar"
          : "compras o transferencias sin terminar"}{" "}
        con este producto. Terminalas o cancelalas y volvé a eliminarlo.
      </p>
    );
  return (
    <>
      <p className="mt-3 text-sm">
        Desaparecerá de todas las sucursales y su código quedará libre. Esta
        acción no se puede deshacer.
        {resumen.conHistorial
          ? " Las ventas, compras y comprobantes ya hechos se conservan."
          : ""}
      </p>
      {resumen.stockTotal > 0 && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p>
            Stock a dar de baja: <strong>{resumen.stockTotal} unidades</strong>,
            incluidos los lotes vencidos.
          </p>
          <ul className="mt-1">
            {resumen.sucursales.map(({ nombre, stock }) => (
              <li key={nombre}>
                {nombre}: {stock}
              </li>
            ))}
          </ul>
          <label className="mt-3 flex items-start gap-2">
            <input
              type="checkbox"
              checked={confirmado}
              onChange={(event) => onConfirmar(event.target.checked)}
              disabled={disabled}
            />
            Confirmo la baja de estas existencias.
          </label>
        </div>
      )}
    </>
  );
}

export function BranchProductDialog({
  token,
  organizationId,
  branchId,
  branchName,
  product,
  status,
  stock,
  onClose,
  onSaved,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  product: CatalogProduct;
  status: "ACTIVE" | "ARCHIVED" | "DELETED" | "PURGE";
  stock: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [confirmedStock, setConfirmedStock] = useState<number>();
  const confirmed = confirmedStock === stock;
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const deleting = status === "DELETED";
  const permanent = status === "PURGE";
  const action = permanent
    ? "Eliminar definitivamente"
    : deleting
      ? "Eliminar de esta sucursal"
      : status === "ARCHIVED"
        ? "Archivar"
        : "Restaurar";
  const [resumen, setResumen] = useState<ResumenEliminacion | "SIN_CONEXION">();
  const [bajaConfirmada, setBajaConfirmada] = useState(false);
  const stockTotal =
    resumen && resumen !== "SIN_CONEXION" ? resumen.stockTotal : 0;
  const puedeEliminar =
    resumen === "SIN_CONEXION" ||
    (resumen !== undefined &&
      resumen.pendientes === 0 &&
      (stockTotal === 0 || bajaConfirmada));
  useEffect(() => {
    if (!permanent) return;
    let vigente = true;
    // Un producto que todavía está sólo en la PC no existe en el servidor.
    const consulta = product.porEnviar
      ? Promise.reject(new SinConexionError())
      : getResumenEliminacion(token, organizationId, product.id);
    consulta.then(
      (dato) => {
        if (vigente) setResumen(dato);
      },
      (cause: unknown) => {
        if (!vigente) return;
        if (cause instanceof SinConexionError) setResumen("SIN_CONEXION");
        else
          setError(
            cause instanceof Error
              ? cause.message
              : "No se pudo consultar el producto.",
          );
      },
    );
    return () => {
      vigente = false;
    };
  }, [permanent, token, organizationId, product.id, product.porEnviar]);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const save = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (permanent)
        await eliminarProducto(
          token,
          organizationId,
          product.id,
          stockTotal,
          branchId,
        );
      else
        await changeBranchProduct(token, organizationId, branchId, product.id, {
          status,
          expectedStatus:
            product.branchStatus ?? (product.active ? "ACTIVE" : "ARCHIVED"),
          reason: reason.trim(),
          expectedUpdatedAt: product.branchStateUpdatedAt ?? null,
          expectedStock: stock,
          confirmStockWriteOff: confirmed,
        });
      onSaved();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby="branch-product-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(460px,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-800 shadow-xl backdrop:bg-velo/35"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <h2 id="branch-product-title" className="text-lg font-semibold">
          {action}
        </h2>
        <p className="mt-3 font-medium">{product.name}</p>
        <p className="mt-1 text-sm text-slate-500">
          {permanent
            ? "Se eliminará de todas las sucursales."
            : `Sólo en ${branchName}. Las demás sucursales no cambian.`}
        </p>
        {permanent ? (
          resumen || !error ? (
            <AvisoDeEliminacion
              resumen={resumen}
              confirmado={bajaConfirmada}
              onConfirmar={setBajaConfirmada}
              disabled={busy}
            />
          ) : null
        ) : (
          <p className="mt-3 text-sm">
            {deleting
              ? "Desaparecerá del catálogo de esta sucursal. Se conservan las ventas, comprobantes y movimientos históricos."
              : status === "ARCHIVED"
                ? "Dejará de ofrecerse en ventas. Conserva el stock y podrás restaurarlo desde Archivados."
                : "Volverá a estar disponible en esta sucursal. No repone stock dado de baja."}
          </p>
        )}
        {deleting && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <p>
              Stock a dar de baja: <strong>{stock} unidades</strong>, incluidos
              los lotes vencidos. La baja quedará registrada con tu usuario y
              motivo.
            </p>
            {stock > 0 && (
              <label className="mt-3 flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) =>
                    setConfirmedStock(event.target.checked ? stock : undefined)
                  }
                  disabled={busy}
                />
                Confirmo la baja de estas existencias.
              </label>
            )}
          </div>
        )}
        {!permanent && (
          <label className="mt-4 block text-sm">
            Motivo
            <input
              autoFocus
              required
              minLength={3}
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={busy}
              className="mt-1 w-full rounded-lg border p-2"
            />
          </label>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border px-4 py-2"
          >
            Cancelar
          </button>
          <button
            disabled={
              busy ||
              (permanent && !puedeEliminar) ||
              (!permanent && reason.trim().length < 3) ||
              (deleting && stock > 0 && !confirmed)
            }
            className={`rounded-lg px-4 py-2 text-white disabled:opacity-50 ${deleting || permanent ? "bg-rose-700" : "bg-teal-700"}`}
          >
            {busy ? "Guardando…" : action}
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
