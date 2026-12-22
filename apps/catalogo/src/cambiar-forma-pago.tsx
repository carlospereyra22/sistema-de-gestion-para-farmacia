import { useState } from "react";
import { ArrowLeftRight, Check } from "lucide-react";

import {
  cambiarFormaDePagoDelPedido,
  type FormaDelCatalogo,
  type FormaDePago,
  type Pedido,
} from "./lib/api";
import {
  AYUDA_FORMA,
  NOMBRE_FORMA,
  opcionesDePago,
  type EfectivoPorEntrega,
} from "./lib/formas-de-pago";

/**
 * «Cambiar forma de pago» de un pedido que espera el pago online
 * (SISTEMA-182): el cliente elige otra de las que acepta el local para esa
 * entrega. El servidor controla que no haya un pago en curso.
 */
export function CambiarFormaDePago({
  slug,
  pedido,
  disponibles,
  efectivo,
  conCuentaCorriente,
  onPedido,
}: {
  slug: string;
  pedido: Pedido;
  disponibles: readonly FormaDelCatalogo[] | undefined;
  efectivo: EfectivoPorEntrega | undefined;
  conCuentaCorriente: boolean;
  onPedido: (pedido: Pedido) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [elegida, setElegida] = useState<FormaDePago | "">("");
  const [guardando, setGuardando] = useState(false);
  const [falla, setFalla] = useState("");
  const opciones = opcionesDePago(
    disponibles,
    conCuentaCorriente,
    pedido.delivery,
    efectivo,
  ).filter((forma) => forma !== pedido.paymentMethod);
  if (!opciones.length) return null;

  const cambiar = () => {
    if (!elegida) return;
    setGuardando(true);
    setFalla("");
    void cambiarFormaDePagoDelPedido(slug, pedido.id, elegida)
      .then((actualizado) => {
        onPedido(actualizado);
        setAbierto(false);
        setElegida("");
      })
      .catch((cause: unknown) =>
        setFalla(cause instanceof Error ? cause.message : String(cause)),
      )
      .finally(() => setGuardando(false));
  };

  if (!abierto)
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
      >
        <ArrowLeftRight size={16} aria-hidden /> Cambiar forma de pago
      </button>
    );

  return (
    <div className="flex w-full flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm font-semibold text-slate-800">
        ¿Cómo querés pagar?
      </p>
      <div
        role="radiogroup"
        aria-label="Nueva forma de pago"
        className="grid gap-2"
      >
        {opciones.map((forma) => (
          <button
            key={forma}
            type="button"
            role="radio"
            aria-checked={elegida === forma}
            onClick={() => setElegida(forma)}
            className={`flex items-start gap-3 rounded-xl border bg-white p-3 text-left ${
              elegida === forma
                ? "border-teal-500 ring-2 ring-teal-100"
                : "border-slate-200 hover:border-teal-300"
            }`}
          >
            <span
              className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${
                elegida === forma
                  ? "border-teal-600 bg-teal-600 text-white"
                  : "border-slate-300"
              }`}
            >
              {elegida === forma ? <Check size={11} aria-hidden /> : null}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-800">
                {NOMBRE_FORMA[forma]}
              </span>
              <span className="block text-xs text-slate-500">
                {AYUDA_FORMA[forma]}
              </span>
            </span>
          </button>
        ))}
      </div>
      {falla ? (
        <p role="alert" className="text-sm text-rose-700">
          {falla}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setAbierto(false);
            setElegida("");
            setFalla("");
          }}
          className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Volver
        </button>
        <button
          type="button"
          disabled={!elegida || guardando}
          onClick={cambiar}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-teal-700 px-3.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          <Check size={16} aria-hidden />
          {guardando ? "Cambiando…" : "Usar esta forma de pago"}
        </button>
      </div>
    </div>
  );
}
