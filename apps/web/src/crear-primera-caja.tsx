import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, Plus, X } from "lucide-react";

import { Boton } from "./boton";
import { CashRegisterIcon } from "./cash-register-icon";
import { createCashRegister } from "./lib/api";
import { useUnaVez } from "./lib/una-vez";

/**
 * Sin ninguna caja en la sucursal, crearla queda a la vista (SISTEMA-204): el
 * fondo difuminado y un solo paso, en Caja y en Ventas. Quien no puede crearla
 * lee a quién pedírsela. Se puede cerrar: mirar precios no necesita una caja.
 */
export function CrearPrimeraCaja({
  token,
  organizationId,
  branchId,
  sucursal,
  puedeCrear,
  onCreada,
  onIrACaja,
  onCerrar,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  sucursal?: string;
  puedeCrear: boolean;
  /** Vuelve a pedir las cajas. */
  onCreada: () => Promise<void> | void;
  /** Desde Ventas: lleva a Caja para abrirla. */
  onIrACaja?: () => void;
  onCerrar: () => void;
}) {
  const ventana = useRef<HTMLDialogElement>(null);
  const titulo = useId();
  const [nombre, setNombre] = useState("Caja 1");
  const [error, setError] = useState("");
  const [creada, setCreada] = useState(false);
  const { enviando, unaVez } = useUnaVez();
  useEffect(() => {
    const dialogo = ventana.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);
  const cerrar = () => {
    if (!enviando) onCerrar();
  };
  const crear = () =>
    unaVez(async () => {
      setError("");
      try {
        await createCashRegister(
          token,
          organizationId,
          branchId,
          nombre.trim(),
        );
      } catch (causa) {
        setError(
          causa instanceof Error ? causa.message : "No se pudo crear la caja.",
        );
        return;
      }
      // Ya está creada: en Ventas se ofrece abrirla; en Caja se cierra y
      // aparece «Abrir caja».
      if (onIrACaja) setCreada(true);
      await onCreada();
      if (!onIrACaja) onCerrar();
    });

  return (
    <dialog
      ref={ventana}
      aria-labelledby={titulo}
      onCancel={(event) => {
        event.preventDefault();
        cerrar();
      }}
      className="m-auto w-[min(460px,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-6 text-center text-slate-800 shadow-2xl backdrop:bg-velo/40 backdrop:backdrop-blur-sm sm:p-8"
    >
      <span
        aria-hidden
        className="mx-auto grid size-16 place-items-center rounded-2xl bg-marca-970 text-marca-535"
      >
        {creada ? <Check size={30} /> : <CashRegisterIcon size={30} />}
      </span>
      <h2 id={titulo} className="mt-4 text-xl font-semibold text-slate-900">
        {creada
          ? "La caja ya está creada"
          : puedeCrear
            ? "Creá tu primera caja"
            : "Todavía no hay una caja"}
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        {creada
          ? "Falta abrirla con el efectivo que tenés para empezar el día."
          : puedeCrear
            ? "La necesitás para cobrar en efectivo y hacer el arqueo al cerrar."
            : "Pedile a quien administra la empresa que cree una caja para esta sucursal."}
      </p>
      {creada ? (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Boton type="button" icono={<X size={15} />} onClick={cerrar}>
            Ahora no
          </Boton>
          <Boton
            type="button"
            variante="primario"
            icono={<ArrowRight size={15} />}
            onClick={onIrACaja}
          >
            Ir a abrir la caja
          </Boton>
        </div>
      ) : puedeCrear ? (
        <form
          className="mt-5 text-left"
          onSubmit={(event) => {
            event.preventDefault();
            void crear();
          }}
        >
          <label className="block text-sm font-medium text-slate-600">
            Nombre de la caja
            <input
              autoFocus
              required
              minLength={2}
              maxLength={100}
              disabled={enviando}
              value={nombre}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setNombre(event.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
            />
          </label>
          {sucursal ? (
            <p className="mt-1.5 text-xs text-slate-500">
              Para la sucursal {sucursal}. Después podés cambiarle el nombre.
            </p>
          ) : null}
          {error && (
            <p role="alert" className="mt-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Boton
              type="button"
              icono={<X size={15} />}
              tecla="Esc"
              disabled={enviando}
              onClick={cerrar}
            >
              Ahora no
            </Boton>
            <Boton
              type="submit"
              variante="primario"
              icono={<Plus size={15} />}
              disabled={enviando}
            >
              {enviando ? "Creando…" : "Crear nueva caja"}
            </Boton>
          </div>
        </form>
      ) : (
        <div className="mt-6 flex justify-center">
          <Boton
            type="button"
            variante="primario"
            icono={<Check size={15} />}
            onClick={cerrar}
          >
            Entendido
          </Boton>
        </div>
      )}
    </dialog>
  );
}
