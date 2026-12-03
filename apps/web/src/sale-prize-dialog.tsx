import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Gift, Search, X } from "lucide-react";

import { Boton } from "./boton";
import {
  buscarPremio,
  canjearPremio,
  descuentoDelPremio,
  esPremioDeDescuento,
  NOMBRE_DE_ESTADO,
  type JugadaGestion,
} from "./lib/juegos";

const pesos = (minor: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    minor / 100,
  );

const dia = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("es-AR", {
        timeZone: "America/Argentina/Buenos_Aires",
      })
    : "";

/** Premio de descuento listo para descontar en la venta. */
export type PremioDeVenta = {
  codigo: string;
  premio: string;
  tipo: JugadaGestion["premioTipo"];
  valor: string | null;
  customerId: string;
  cliente: string;
};

/**
 * "Canjear premio" en Ventas (SISTEMA-132): se escribe el código que ganó el
 * cliente en los juegos del catálogo. Un descuento se aplica a la venta en
 * curso (la API lo revalida al cobrar); un premio propio o un envío gratis se
 * entrega y queda marcado, como en Catálogo online → Juegos.
 */
export function SalePrizeDialog({
  token,
  organizationId,
  branchId,
  totalMinor,
  customerId,
  onApply,
  onClose,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  /** Total de la venta antes del premio: para mostrar cuánto descuenta. */
  totalMinor: number;
  /** Cliente cargado en la venta, dueño del premio. */
  customerId: string;
  onApply: (premio: PremioDeVenta) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [codigo, setCodigo] = useState("");
  const [jugada, setJugada] = useState<JugadaGestion | null>(null);
  const [error, setError] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [entregado, setEntregado] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  const buscar = async () => {
    if (!codigo.trim()) return;
    setBuscando(true);
    setError("");
    setJugada(null);
    setEntregado(false);
    try {
      setJugada(await buscarPremio(token, organizationId, codigo));
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setBuscando(false);
    }
  };
  const entregar = async () => {
    if (!jugada?.codigo) return;
    setBuscando(true);
    setError("");
    try {
      setJugada(
        await canjearPremio(token, organizationId, jugada.codigo, branchId),
      );
      setEntregado(true);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : String(causa));
    } finally {
      setBuscando(false);
    }
  };

  const pendiente = jugada?.estado === "PENDIENTE";
  const descuento = Boolean(jugada && esPremioDeDescuento(jugada.premioTipo));
  const ahorro = jugada
    ? descuentoDelPremio(jugada.premioTipo, jugada.premioValor, totalMinor)
    : 0;
  // Una venta necesita algún cobro: el premio no puede cubrirla entera.
  const cubreTodo = totalMinor > 0 && ahorro >= totalMinor;
  // La venta ya tiene cliente: el premio tiene que ser suyo.
  const otroCliente = pendiente && jugada?.customerId !== customerId;

  return createPortal(
    <dialog
      ref={dialog}
      onCancel={onClose}
      aria-labelledby="sale-prize-title"
      style={{ width: "min(460px, calc(100vw - 32px))" }}
      className="m-auto max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-800 shadow-xl backdrop:bg-velo/35"
    >
      <header className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-marca-970 text-marca-535">
          <Gift size={20} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="sale-prize-title" className="text-lg font-semibold">
            Canjear premio
          </h2>
          <p className="text-xs text-slate-500">
            El código que el cliente ganó en los juegos del catálogo.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
        >
          <X size={18} />
        </button>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void buscar();
        }}
        className="mt-5 flex items-end gap-2"
      >
        <label className="min-w-0 flex-1 text-sm">
          Código del premio
          <input
            autoFocus
            value={codigo}
            onChange={(event) => setCodigo(event.target.value.toUpperCase())}
            placeholder="XXXX-XXXX"
            maxLength={12}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-mono tracking-widest"
          />
        </label>
        <Boton
          type="submit"
          icono={<Search size={15} />}
          disabled={buscando || !codigo.trim()}
        >
          Buscar
        </Boton>
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {error}
        </p>
      ) : null}

      {jugada ? (
        <section className="mt-4 rounded-xl border border-slate-200 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{jugada.premio}</p>
              {jugada.premioDetalle !== jugada.premio ? (
                <p className="text-sm text-slate-600">{jugada.premioDetalle}</p>
              ) : null}
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${pendiente ? "bg-amber-50 text-amber-800" : jugada.estado === "CANJEADO" ? "bg-slate-100 text-slate-600" : "bg-rose-50 text-rose-700"}`}
            >
              {NOMBRE_DE_ESTADO[jugada.estado]}
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-slate-500">Cliente</dt>
            <dd className="font-medium">{jugada.cliente}</dd>
            <dt className="text-slate-500">Juego</dt>
            <dd>{jugada.juego}</dd>
            {jugada.venceEn && pendiente ? (
              <>
                <dt className="text-slate-500">Vence</dt>
                <dd>{dia(jugada.venceEn)}</dd>
              </>
            ) : null}
            {jugada.canjeadoEn ? (
              <>
                <dt className="text-slate-500">Entregado</dt>
                <dd>{dia(jugada.canjeadoEn)}</dd>
              </>
            ) : null}
          </dl>

          {otroCliente ? (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800"
            >
              Este premio es de {jugada.cliente}. Para canjearlo, elegí a ese
              cliente en la venta.
            </p>
          ) : null}
          {pendiente && descuento && !otroCliente ? (
            <div className="mt-4 rounded-lg bg-marca-970 px-3 py-2 text-sm">
              <p className="font-semibold text-marca-535">
                {cubreTodo
                  ? "El premio cubre toda la compra: agregá productos para usarlo"
                  : totalMinor > 0
                    ? `Descuenta ${pesos(ahorro)} de esta venta`
                    : "Cargá productos para ver cuánto descuenta"}
              </p>
            </div>
          ) : null}
          {pendiente && !descuento && !otroCliente ? (
            <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
              No es un descuento: dale el premio al cliente y marcalo como
              entregado.
            </p>
          ) : null}
          {entregado ? (
            <p className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
              <Check size={16} aria-hidden /> Premio entregado.
            </p>
          ) : null}
        </section>
      ) : null}

      <footer className="mt-6 flex flex-wrap justify-end gap-2">
        <Boton icono={<X size={15} />} onClick={onClose} tecla="Esc">
          {entregado ? "Cerrar" : "Cancelar"}
        </Boton>
        {pendiente &&
        descuento &&
        !otroCliente &&
        jugada?.codigo &&
        jugada.customerId ? (
          <Boton
            variante="primario"
            icono={<Check size={15} />}
            disabled={totalMinor <= 0 || cubreTodo}
            onClick={() =>
              onApply({
                codigo: jugada.codigo!,
                premio: jugada.premio,
                tipo: jugada.premioTipo,
                valor: jugada.premioValor ?? null,
                customerId: jugada.customerId!,
                cliente: jugada.cliente ?? "",
              })
            }
          >
            Aplicar a la venta
          </Boton>
        ) : null}
        {pendiente && !descuento && !otroCliente ? (
          <Boton
            variante="primario"
            icono={<Gift size={15} />}
            disabled={buscando}
            onClick={() => void entregar()}
          >
            Entregar premio
          </Boton>
        ) : null}
      </footer>
    </dialog>,
    document.body,
  );
}
