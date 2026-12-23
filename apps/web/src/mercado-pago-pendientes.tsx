import { useCallback, useEffect, useState } from "react";
import { useRecordado } from "./lib/recordado";
import {
  ArrowLeft,
  Check,
  RotateCcw,
  TriangleAlert,
  Undo2,
  X,
} from "lucide-react";

import { IconoMercadoPago } from "./icono-mercado-pago";
import { Boton } from "./boton";
import { mercadoPagoApi, type PendientesMp } from "./lib/mercado-pago-api";
import { textoDevolucion } from "./lib/mercado-pago";
import { StatusToast } from "./status-toast";
import { VentanaPopup } from "./ventana-popup";

const pesos = (minor: string) =>
  (Number(minor) / 100).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
  });
const fecha = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
    : "";
const mensajeDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar.";

/** Aviso en Ventas: plata que entró y no es una venta, o que falta devolver. */
export function AvisoPendientesMp({
  cantidad,
  onVer,
}: {
  cantidad: number;
  onVer: () => void;
}) {
  if (!cantidad) return null;
  return (
    <button
      type="button"
      onClick={onVer}
      className="flex w-full items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-left hover:bg-amber-100/70"
    >
      <TriangleAlert
        size={17}
        aria-hidden
        className="shrink-0 text-amber-600"
      />
      <span className="min-w-0 flex-1 text-sm text-amber-900">
        <strong className="font-semibold">
          {cantidad === 1
            ? "Hay 1 movimiento de Mercado Pago sin resolver"
            : `Hay ${cantidad} movimientos de Mercado Pago sin resolver`}
        </strong>{" "}
        · cobros sin venta o devoluciones pendientes
      </span>
      <span className="shrink-0 text-sm font-semibold text-amber-900">Ver</span>
    </button>
  );
}

/** Cobros de Mercado Pago sin venta (SISTEMA-136): registrarla o devolver. */
export function MercadoPagoPendientes({
  token,
  organizationId,
  branchId,
  cashSessionId,
  onCerrar,
  onCambio,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  /** Caja donde entra la venta si se registra ahora. */
  cashSessionId?: string;
  onCerrar: () => void;
  onCambio: () => void;
}) {
  const [datos, setDatos] = useRecordado<PendientesMp>(
    "mercado-pago-pendientes",
    branchId,
  );
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [devolver, setDevolver] = useState<PendientesMp["cobros"][number]>();
  const [motivo, setMotivo] = useState("");

  const cargar = useCallback(
    () =>
      mercadoPagoApi
        .pendientes(token, organizationId, branchId)
        .then(setDatos)
        .catch((causa: unknown) => setError(mensajeDe(causa))),
    [token, organizationId, branchId, setDatos],
  );
  useEffect(() => void cargar(), [cargar]);

  const hacer = async (accion: () => Promise<string>) => {
    if (ocupado) return;
    setOcupado(true);
    setError("");
    try {
      setAviso(await accion());
      setDevolver(undefined);
      setMotivo("");
    } catch (causa) {
      setError(mensajeDe(causa));
    } finally {
      await cargar();
      onCambio();
      setOcupado(false);
    }
  };

  const vacio = datos && !datos.cobros.length && !datos.devoluciones.length;
  return (
    <>
      {aviso && (
        <StatusToast key={aviso} message={aviso} onClose={() => setAviso("")} />
      )}
      <VentanaPopup
        titulo={
          devolver ? "Devolver el cobro" : "Cobros de Mercado Pago sin venta"
        }
        subtitulo={
          devolver
            ? undefined
            : "Plata que entró y no quedó como venta, y devoluciones sin terminar."
        }
        icono={<IconoMercadoPago size={20} aria-hidden />}
        ocupado={ocupado}
        onCerrar={() => (devolver ? setDevolver(undefined) : onCerrar())}
        pie={
          devolver ? (
            <>
              <Boton
                icono={<ArrowLeft size={15} aria-hidden />}
                tecla="Esc"
                disabled={ocupado}
                onClick={() => setDevolver(undefined)}
              >
                Volver
              </Boton>
              <Boton
                variante="peligro"
                icono={<Undo2 size={15} aria-hidden />}
                disabled={ocupado || motivo.trim().length < 3}
                onClick={() =>
                  void hacer(async () =>
                    textoDevolucion(
                      await mercadoPagoApi.devolver(
                        token,
                        organizationId,
                        branchId,
                        devolver.id,
                        motivo.trim(),
                      ),
                    ),
                  )
                }
              >
                {ocupado
                  ? "Devolviendo…"
                  : `Devolver ${pesos(devolver.amountMinor)}`}
              </Boton>
            </>
          ) : (
            <Boton
              icono={<X size={15} aria-hidden />}
              tecla="Esc"
              disabled={ocupado}
              onClick={onCerrar}
            >
              Cerrar
            </Boton>
          )
        }
      >
        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {error}
          </p>
        ) : null}
        {devolver ? (
          <>
            <p className="text-sm text-slate-600">
              Se le devuelven{" "}
              <strong className="text-slate-800">
                {pesos(devolver.amountMinor)}
              </strong>{" "}
              al cliente por Mercado Pago y no se registra ninguna venta.
              {BigInt(devolver.totalMinor) > BigInt(devolver.amountMinor)
                ? ` El resto de esa compra (${pesos(String(BigInt(devolver.totalMinor) - BigInt(devolver.amountMinor)))}) era con otro medio: revisá si hay que devolverlo aparte.`
                : ""}
            </p>
            <label className="block text-sm">
              Motivo
              <input
                value={motivo}
                maxLength={300}
                disabled={ocupado}
                onChange={(event) => setMotivo(event.target.value)}
                placeholder="Por qué se devuelve"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
              />
            </label>
          </>
        ) : !datos ? (
          error ? null : (
            <p
              role="status"
              className="aparece-si-tarda py-6 text-center text-sm text-slate-500"
            >
              Cargando…
            </p>
          )
        ) : vacio ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No hay nada pendiente.
          </p>
        ) : (
          <>
            {datos.cobros.length ? (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {datos.cobros.map((cobro) => (
                  <li
                    key={cobro.id}
                    className="flex flex-wrap items-center gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="text-sm font-semibold tabular-nums text-slate-800">
                        {pesos(cobro.amountMinor)}
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          pagado {fecha(cobro.pagadoAt)}
                        </span>
                      </p>
                      <p
                        className="truncate text-xs text-slate-500"
                        title={cobro.productos
                          .map((p) => `${p.cantidad} × ${p.nombre}`)
                          .join(", ")}
                      >
                        {cobro.productos
                          .map((p) => `${p.cantidad} × ${p.nombre}`)
                          .join(", ")}
                      </p>
                    </div>
                    <Boton
                      icono={<Undo2 size={15} aria-hidden />}
                      disabled={ocupado}
                      onClick={() => setDevolver(cobro)}
                    >
                      Devolver
                    </Boton>
                    <Boton
                      variante="suave"
                      icono={<Check size={15} aria-hidden />}
                      disabled={ocupado}
                      onClick={() =>
                        void hacer(async () => {
                          await mercadoPagoApi.registrar(
                            token,
                            organizationId,
                            branchId,
                            cobro.id,
                            cashSessionId,
                          );
                          return "Venta registrada. Está en el historial.";
                        })
                      }
                    >
                      Registrar la venta
                    </Boton>
                  </li>
                ))}
              </ul>
            ) : null}
            {datos.devoluciones.length ? (
              <section>
                <h3 className="text-sm font-semibold">
                  Devoluciones sin terminar
                </h3>
                <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {datos.devoluciones.map((devolucion) => (
                    <li
                      key={devolucion.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="text-sm font-semibold tabular-nums text-slate-800">
                          {pesos(devolucion.amountMinor)}
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            {fecha(devolucion.createdAt)} · {devolucion.motivo}
                          </span>
                        </p>
                        <p
                          className={`text-xs ${devolucion.estado === "RECHAZADA" ? "text-rose-700" : "text-amber-800"}`}
                        >
                          {textoDevolucion(devolucion)}
                        </p>
                      </div>
                      {devolucion.estado === "RECHAZADA" ? (
                        <Boton
                          icono={<RotateCcw size={15} aria-hidden />}
                          disabled={ocupado}
                          onClick={() =>
                            void hacer(async () =>
                              textoDevolucion(
                                await mercadoPagoApi.reintentar(
                                  token,
                                  organizationId,
                                  branchId,
                                  devolucion.id,
                                ),
                              ),
                            )
                          }
                        >
                          Reintentar
                        </Boton>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </VentanaPopup>
    </>
  );
}
