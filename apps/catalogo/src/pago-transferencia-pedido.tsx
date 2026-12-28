import { useState } from "react";
import { BadgeCheck, FileText, ImageIcon, Upload } from "lucide-react";

import {
  CuentasDeTransferencia,
  ElegirComprobante,
} from "./datos-de-transferencia";
import {
  adjuntarComprobante,
  archivoDeComprobante,
  indicarCuentaTransferida,
  type Pedido,
} from "./lib/api";
import { pesos } from "./lib/carrito";
import { resumenDeCuenta } from "./lib/formas-de-pago";

const MAXIMO_COMPROBANTES = 5;

/**
 * Pago por transferencia de un pedido (SISTEMA-179): a dónde transferir, los
 * comprobantes que adjuntó y, cuando la farmacia lo controla, «Pago recibido».
 */
export function PagoPorTransferencia({
  slug,
  pedido,
  onPedido,
}: {
  slug: string;
  pedido: Pedido;
  onPedido: (pedido: Pedido) => void;
}) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [falla, setFalla] = useState("");
  const [eligiendo, setEligiendo] = useState(false);
  const comprobantes = pedido.comprobantes ?? [];
  const vivo = pedido.status === "RECEIVED" || pedido.status === "CONFIRMED";
  const puedeAdjuntar =
    vivo &&
    !pedido.paymentConfirmedAt &&
    comprobantes.length < MAXIMO_COMPROBANTES;

  // La respuesta no trae las cuentas para transferir: se conservan.
  const conCuentas = (actualizado: Pedido) =>
    onPedido({
      ...actualizado,
      cuentasDeTransferencia: pedido.cuentasDeTransferencia,
    });

  const elegir = (posicion: number) => {
    setEligiendo(true);
    setFalla("");
    void indicarCuentaTransferida(slug, pedido.id, posicion)
      .then(conCuentas)
      .catch((cause: unknown) =>
        setFalla(cause instanceof Error ? cause.message : String(cause)),
      )
      .finally(() => setEligiendo(false));
  };

  const subir = () => {
    if (!archivo) return;
    setSubiendo(true);
    setFalla("");
    void adjuntarComprobante(slug, pedido.id, archivo.name, archivo)
      .then((actualizado) => {
        conCuentas(actualizado);
        setArchivo(null);
      })
      .catch((cause: unknown) =>
        setFalla(cause instanceof Error ? cause.message : String(cause)),
      )
      .finally(() => setSubiendo(false));
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Pago por transferencia</h2>
        {pedido.paymentConfirmedAt ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
            <BadgeCheck size={17} aria-hidden /> Pago recibido
          </span>
        ) : null}
      </div>
      <CuentasDeTransferencia
        cuentas={pedido.cuentasDeTransferencia ?? []}
        importe={pesos(pedido.pagoConPuntos?.aCobrarMinor ?? pedido.totalMinor)}
        transferida={pedido.cuentaTransferida}
        onElegir={puedeAdjuntar ? elegir : undefined}
        eligiendo={eligiendo}
      />
      {/* Ya controlado (las cuentas no se muestran más): a cuál transfirió. */}
      {pedido.cuentaTransferida && !pedido.cuentasDeTransferencia?.length ? (
        <p className="text-sm text-slate-600">
          Transferiste a{" "}
          <span className="font-semibold text-slate-800">
            {resumenDeCuenta(pedido.cuentaTransferida)}
          </span>
          .
        </p>
      ) : null}
      {comprobantes.length ? (
        <ul className="flex flex-col gap-1.5">
          {comprobantes.map((comprobante) => (
            <li key={comprobante.id}>
              <a
                href={archivoDeComprobante(slug, pedido.id, comprobante.id)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm hover:border-teal-300 hover:bg-teal-50"
              >
                {comprobante.tipo.startsWith("image/") ? (
                  <ImageIcon size={16} className="text-teal-700" aria-hidden />
                ) : (
                  <FileText size={16} className="text-teal-700" aria-hidden />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {comprobante.nombre}
                </span>
                <span className="text-xs text-slate-500">Ver</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {puedeAdjuntar ? (
        <div className="flex flex-col gap-2">
          <ElegirComprobante
            archivo={archivo}
            onArchivo={setArchivo}
            disabled={subiendo}
            texto={
              comprobantes.length
                ? "Adjuntar otro comprobante"
                : "Adjuntar comprobante"
            }
          />
          {archivo ? (
            <button
              type="button"
              onClick={subir}
              disabled={subiendo}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              <Upload size={17} aria-hidden />
              {subiendo ? "Adjuntando…" : "Mandar comprobante"}
            </button>
          ) : null}
        </div>
      ) : null}
      {falla ? (
        <p role="alert" className="text-sm text-rose-700">
          {falla}
        </p>
      ) : null}
    </section>
  );
}
