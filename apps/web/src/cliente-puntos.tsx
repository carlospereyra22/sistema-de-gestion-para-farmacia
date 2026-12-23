import { useCallback, useEffect, useRef, useState } from "react";
import { Gift, Minus, Plus, Save, X } from "lucide-react";

import { Boton } from "./boton";
import { Pagination } from "./pagination";
import {
  ajustarPuntos,
  getPuntosCliente,
  textoPuntos,
  type MovimientoPuntos,
  type PuntosCliente,
} from "./lib/puntos-api";
import { detalleMovimiento } from "./lib/puntos-texto";
import { Espera } from "./espera";

const TIPO: Record<MovimientoPuntos["type"], string> = {
  EARN: "Sumó",
  REDEEM: "Canjeó",
  REVERSAL: "Reversión",
  EXPIRE: "Vencieron",
  ADJUSTMENT: "Ajuste",
};

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });

/**
 * Puntos del cliente en su ficha (SISTEMA-129): saldo de toda la farmacia,
 * lo apartado en pedidos del catálogo, lo próximo a vencer y el historial.
 * Quien administra la farmacia puede ajustar con un motivo.
 */
export function ClientePuntos({
  token,
  organizationId,
  customerId,
  inicial,
  puedeAjustar,
  onAviso,
}: {
  token: string;
  organizationId: string;
  customerId: string;
  /** Lo que ya se leyó junto con la ficha: aparece todo de una vez. */
  inicial?: PuntosCliente | undefined;
  /** ORGANIZATION_MANAGE. */
  puedeAjustar: boolean;
  onAviso: (mensaje: string) => void;
}) {
  const [datos, setDatos] = useState(inicial);
  const yaLeidos = useRef(Boolean(inicial));
  const [pagina, setPagina] = useState(1);
  const [error, setError] = useState("");
  const [historial, setHistorial] = useState(false);
  const [ajuste, setAjuste] = useState<{
    signo: 1 | -1;
    puntos: string;
    motivo: string;
  }>();
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(
    async (numero: number) => {
      try {
        setDatos(
          await getPuntosCliente(token, organizationId, customerId, numero),
        );
        setError("");
      } catch (causa) {
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudieron ver los puntos.",
        );
      }
    },
    [token, organizationId, customerId],
  );

  useEffect(() => {
    if (yaLeidos.current) {
      yaLeidos.current = false;
      return;
    }
    setPagina(1);
    setHistorial(false);
    setAjuste(undefined);
    void cargar(1);
  }, [cargar]);

  const guardarAjuste = async () => {
    if (!ajuste) return;
    const cantidad = Number(ajuste.puntos);
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      setError("Escribí cuántos puntos sumás o restás.");
      return;
    }
    if (ajuste.motivo.trim().length < 3) {
      setError("Escribí el motivo del ajuste.");
      return;
    }
    setGuardando(true);
    try {
      const { saldo } = await ajustarPuntos(token, organizationId, customerId, {
        points: ajuste.signo * cantidad,
        note: ajuste.motivo.trim(),
      });
      setAjuste(undefined);
      onAviso(`Puntos ajustados. Saldo: ${textoPuntos(saldo)}.`);
      setPagina(1);
      await cargar(1);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo ajustar.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section
      aria-label="Puntos del cliente"
      className="mx-5 border-t border-slate-100 py-5 text-sm"
    >
      <h3 className="flex items-center gap-2 text-base font-medium text-slate-700">
        <Gift size={16} className="text-teal-600" aria-hidden />
        Puntos
      </h3>
      {!datos ? (
        <p className={`mt-2 ${error ? "text-rose-700" : "text-slate-500"}`}>
          {error || <Espera>Cargando…</Espera>}
        </p>
      ) : (
        <>
          <p
            className={`mt-2 text-2xl font-semibold tabular-nums ${datos.saldo < 0 ? "text-rose-700" : "text-slate-800"}`}
          >
            {textoPuntos(datos.saldo)}
          </p>
          <ul className="mt-1 space-y-0.5 text-slate-500">
            {datos.reservado ? (
              <li>
                {textoPuntos(datos.reservado)} apartados en pedidos del catálogo
                · {textoPuntos(datos.disponible)} disponibles
              </li>
            ) : null}
            {datos.porVencer ? (
              <li className="text-amber-700">
                {textoPuntos(datos.porVencer.puntos)} vencen el{" "}
                {fecha(datos.porVencer.fecha)}
              </li>
            ) : null}
            {datos.saldo < 0 ? (
              <li className="text-rose-700">
                Saldo negativo por una devolución: no puede canjear hasta sumar
                de nuevo.
              </li>
            ) : null}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {datos.total ? (
              <button
                type="button"
                className="text-sm font-medium text-teal-700 hover:underline"
                aria-expanded={historial}
                onClick={() => setHistorial((abierto) => !abierto)}
              >
                {historial ? "Ocultar movimientos" : "Ver movimientos"}
              </button>
            ) : (
              <p className="text-slate-500">Todavía no tiene movimientos.</p>
            )}
            {puedeAjustar && !ajuste ? (
              <button
                type="button"
                className="ml-auto text-sm font-medium text-teal-700 hover:underline"
                onClick={() => setAjuste({ signo: 1, puntos: "", motivo: "" })}
              >
                Ajustar
              </button>
            ) : null}
          </div>
          {ajuste ? (
            <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <div className="flex gap-2">
                <div
                  role="group"
                  aria-label="Sumar o restar"
                  className="flex shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white"
                >
                  {(
                    [
                      [1, Plus, "Sumar"],
                      [-1, Minus, "Restar"],
                    ] as const
                  ).map(([signo, Icono, texto]) => (
                    <button
                      key={texto}
                      type="button"
                      aria-label={texto}
                      aria-pressed={ajuste.signo === signo}
                      onClick={() => setAjuste({ ...ajuste, signo })}
                      className={`grid h-10 w-10 place-items-center ${ajuste.signo === signo ? "bg-marca-970 text-marca-535" : "text-slate-400 hover:bg-slate-50"}`}
                    >
                      <Icono size={16} />
                    </button>
                  ))}
                </div>
                <input
                  aria-label="Puntos del ajuste"
                  inputMode="numeric"
                  placeholder="Puntos"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 tabular-nums outline-none focus:border-teal-500"
                  value={ajuste.puntos}
                  onChange={(e) =>
                    setAjuste({
                      ...ajuste,
                      puntos: e.target.value.replace(/\D/g, ""),
                    })
                  }
                />
              </div>
              <input
                aria-label="Motivo del ajuste"
                placeholder="Motivo (queda en el historial)"
                maxLength={300}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 outline-none focus:border-teal-500"
                value={ajuste.motivo}
                onChange={(e) =>
                  setAjuste({ ...ajuste, motivo: e.target.value })
                }
              />
              <div className="flex justify-end gap-2">
                <Boton
                  icono={<X size={15} />}
                  disabled={guardando}
                  onClick={() => {
                    setAjuste(undefined);
                    setError("");
                  }}
                >
                  Cancelar
                </Boton>
                <Boton
                  variante="primario"
                  icono={<Save size={15} />}
                  disabled={guardando}
                  onClick={() => void guardarAjuste()}
                >
                  Guardar
                </Boton>
              </div>
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="mt-2 text-rose-700">
              {error}
            </p>
          ) : null}
          {historial && datos.total ? (
            <div className="mt-3">
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
                {datos.movimientos.map((movimiento) => (
                  <li
                    key={movimiento.id}
                    className="flex items-start justify-between gap-3 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-700">
                        {TIPO[movimiento.type]}{" "}
                        <span className="font-normal text-slate-400">
                          · {fecha(movimiento.createdAt)}
                        </span>
                      </p>
                      <p className="break-words text-xs text-slate-500">
                        {detalleMovimiento(movimiento)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${movimiento.points > 0 ? "text-emerald-700" : "text-slate-600"}`}
                    >
                      {movimiento.points > 0 ? "+" : ""}
                      {movimiento.points.toLocaleString("es-AR")}
                    </span>
                  </li>
                ))}
              </ul>
              {datos.paginas > 1 ? (
                <div className="mt-2">
                  <Pagination
                    compact
                    total={datos.total}
                    currentPage={pagina}
                    totalPages={datos.paginas}
                    noun="movimientos"
                    label="Páginas de movimientos de puntos"
                    onChange={(numero) => {
                      setPagina(numero);
                      void cargar(numero);
                    }}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
