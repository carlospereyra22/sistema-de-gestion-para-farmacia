import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CircleCheck,
  Clock,
  Loader2,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react";

import { IconoMercadoPago } from "./icono-mercado-pago";
import { Boton } from "./boton";
import {
  mercadoPagoApi,
  type CobroMp,
  type VentaParaCobrar,
} from "./lib/mercado-pago-api";
import { tiempoRestante } from "./lib/mercado-pago";
import { qrCells } from "./lib/platform-qr";
import { ahoraSegunServidor } from "./lib/venta-sin-conexion";
import { VentanaPopup } from "./ventana-popup";

const CONSULTA_MS = 2_500;

const pesos = (minor: number) =>
  (minor / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const mensajeDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar el cobro.";

/** El QR va siempre negro sobre blanco, también en modo oscuro: si no, no se lee. */
export function QrDeCobro({ texto }: { texto: string }) {
  const { size, cells } = useMemo(() => qrCells(texto), [texto]);
  const margen = 4;
  const total = size + margen * 2;
  return (
    <svg
      role="img"
      aria-label="Código QR para pagar con Mercado Pago"
      viewBox={`0 0 ${total} ${total}`}
      className="size-full rounded-xl"
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="white" />
      <path
        fill="black"
        d={cells
          .map(({ x, y }) => `M${x + margen} ${y + margen}h1v1h-1z`)
          .join("")}
      />
    </svg>
  );
}

/** Lo que se ve mientras el cliente paga. Sólo presenta. */
export function EstadoDelCobro({
  importeMinor,
  cobro,
  registrando,
  error,
  restante,
}: {
  importeMinor: number;
  cobro?: CobroMp;
  registrando: boolean;
  error: string;
  restante?: string;
}) {
  const pagado = cobro?.estado === "PAGADO";
  const esperando = cobro?.estado === "PENDIENTE" && Boolean(cobro.qrData);
  const terminado =
    cobro && ["CANCELADO", "VENCIDO", "RECHAZADO"].includes(cobro.estado);
  return (
    // En pantallas anchas el QR va al costado: entra grande también en las
    // notebooks bajas, sin tener que bajar (SISTEMA-218).
    <div className="grid justify-items-center gap-4 text-center sm:grid-cols-[auto_1fr] sm:grid-rows-2 sm:gap-x-6">
      <div className="sm:col-start-2 sm:self-end">
        <p className="text-sm text-slate-500">A pagar con el QR</p>
        <p className="text-3xl font-bold tabular-nums text-teal-800">
          {pesos(importeMinor)}
        </p>
      </div>
      {/* Mismo tamaño en todos los estados: la ventana no salta. */}
      <div className="grid aspect-square w-[min(100%,22rem,max(15rem,90dvh-24rem))] place-items-center rounded-xl border border-slate-200 sm:col-start-1 sm:row-span-2 sm:row-start-1 sm:w-[min(22rem,max(15rem,90dvh-13rem))]">
        {esperando ? (
          <QrDeCobro texto={cobro.qrData!} />
        ) : pagado ? (
          <CircleCheck size={72} aria-hidden className="text-emerald-600" />
        ) : terminado || (error && !cobro) ? (
          <Clock size={56} aria-hidden className="text-slate-300" />
        ) : (
          <Loader2
            size={36}
            aria-hidden
            className="animate-spin text-teal-600"
          />
        )}
      </div>
      <div className="w-full sm:col-start-2 sm:self-start">
        <div aria-live="polite" className="min-h-12">
          {pagado ? (
            <>
              <p className="text-base font-semibold text-emerald-700">
                Pago acreditado
              </p>
              <p className="text-sm text-slate-500">
                {registrando
                  ? "Registrando la venta…"
                  : "Falta registrar la venta."}
              </p>
            </>
          ) : terminado ? (
            <>
              <p className="text-base font-semibold text-slate-700">
                {cobro.estado === "VENCIDO"
                  ? "El QR venció sin pagarse"
                  : cobro.estado === "CANCELADO"
                    ? "El cobro se canceló"
                    : "Mercado Pago no pudo hacer el cobro"}
              </p>
              <p className="text-sm text-slate-500">
                No se cobró nada. Generá otro QR o elegí otro medio.
              </p>
            </>
          ) : esperando ? (
            <>
              <p className="text-base font-semibold text-slate-700">
                Esperando el pago…
              </p>
              <p className="text-sm text-slate-500">
                El cliente escanea con Mercado Pago o su banco. Vence en{" "}
                <span className="tabular-nums">{restante}</span>.
              </p>
            </>
          ) : error ? null : (
            <p className="text-sm text-slate-500">Generando el QR…</p>
          )}
        </div>
        {error ? (
          <p
            role="alert"
            className="mt-3 flex w-full items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-sm text-rose-800"
          >
            <TriangleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Cobro con QR (SISTEMA-136): lo pide, espera el pago y recién ahí registra la
 * venta. La API decide si está pago; acá sólo se le pregunta.
 */
export function MercadoPagoCobro({
  token,
  organizationId,
  branchId,
  venta,
  importeMinor,
  onPagado,
  onCerrar,
  onDejarPendiente,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  venta: VentaParaCobrar;
  importeMinor: number;
  /** Registra la venta con ese cobro. Si falla, la plata ya está y se reintenta. */
  onPagado: (cobroId: string) => Promise<void>;
  /** No se cobró nada: vuelve a la ventana de cobro. */
  onCerrar: () => void;
  /** Se cobró pero la venta queda para «Cobros sin venta». */
  onDejarPendiente: () => void;
}) {
  const [intento, setIntento] = useState(0);
  const [cobro, setCobro] = useState<CobroMp>();
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [ahora, setAhora] = useState(() => ahoraSegunServidor().getTime());
  // Un pedido por intento aunque el efecto corra dos veces.
  const pedido = useRef<{ intento: number; promesa: Promise<CobroMp> }>(null);
  const registrado = useRef(false);
  const alPagar = useRef(onPagado);
  alPagar.current = onPagado;

  const registrar = async (id: string) => {
    if (registrado.current) return;
    registrado.current = true;
    setRegistrando(true);
    setError("");
    try {
      await alPagar.current(id);
    } catch (causa) {
      registrado.current = false;
      setError(
        `El cliente ya pagó, pero la venta no se registró: ${mensajeDe(causa)}`,
      );
    } finally {
      setRegistrando(false);
    }
  };
  const registrarRef = useRef(registrar);
  registrarRef.current = registrar;

  useEffect(() => {
    let activo = true;
    let timer: number | undefined;
    const recibir = (actual: CobroMp) => {
      if (!activo) return;
      setCobro(actual);
      setError("");
      if (actual.estado === "PAGADO") void registrarRef.current(actual.id);
      else if (actual.estado === "CREANDO" || actual.estado === "PENDIENTE")
        esperar(actual.id);
    };
    const esperar = (id: string) => {
      timer = window.setTimeout(() => {
        void mercadoPagoApi
          .consultar(token, organizationId, branchId, id)
          .then(recibir)
          .catch((causa: unknown) => {
            // Un corte no pierde el pago: se sigue preguntando.
            if (!activo) return;
            setError(`${mensajeDe(causa)} Seguimos consultando el pago.`);
            esperar(id);
          });
      }, CONSULTA_MS);
    };
    if (pedido.current?.intento !== intento)
      pedido.current = {
        intento,
        promesa: mercadoPagoApi.crear(token, organizationId, branchId, {
          requestId: crypto.randomUUID(),
          venta,
        }),
      };
    void pedido.current.promesa.then(recibir).catch((causa: unknown) => {
      if (activo) setError(mensajeDe(causa));
    });
    return () => {
      activo = false;
      window.clearTimeout(timer);
    };
    // La venta queda fija mientras la ventana está abierta.
  }, [intento]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const reloj = window.setInterval(
      () => setAhora(ahoraSegunServidor().getTime()),
      1_000,
    );
    return () => window.clearInterval(reloj);
  }, []);

  const pagado = cobro?.estado === "PAGADO";
  const abierto = cobro?.estado === "CREANDO" || cobro?.estado === "PENDIENTE";
  const generando = !cobro && !error;

  const cancelar = async () => {
    if (ocupado || registrando || generando) return;
    if (!cobro || !abierto) return onCerrar();
    setOcupado(true);
    try {
      const final = await mercadoPagoApi.cancelar(
        token,
        organizationId,
        branchId,
        cobro.id,
      );
      setCobro(final);
      // Pagó justo: la venta sigue.
      if (final.estado === "PAGADO") void registrar(final.id);
      else onCerrar();
    } catch (causa) {
      setError(mensajeDe(causa));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <VentanaPopup
      titulo="Cobrar con Mercado Pago"
      subtitulo="La venta se registra sola cuando se acredita el pago."
      icono={<IconoMercadoPago size={20} aria-hidden />}
      ancho="640px"
      desenfocado
      ocupado={ocupado || registrando || pagado || generando}
      onCerrar={() => void cancelar()}
      pie={
        pagado ? (
          error ? (
            <>
              <Boton
                icono={<Clock size={15} aria-hidden />}
                onClick={onDejarPendiente}
              >
                Dejar para después
              </Boton>
              <Boton
                variante="primario"
                icono={<RotateCcw size={15} aria-hidden />}
                onClick={() => void registrar(cobro.id)}
              >
                Registrar la venta
              </Boton>
            </>
          ) : (
            <span className="text-sm text-slate-500">
              No cierres la ventana…
            </span>
          )
        ) : abierto || generando ? (
          <Boton
            icono={<X size={15} aria-hidden />}
            tecla="Esc"
            disabled={ocupado || generando}
            onClick={() => void cancelar()}
          >
            {ocupado ? "Cancelando…" : "Cancelar el cobro"}
          </Boton>
        ) : (
          <>
            <Boton
              icono={<ArrowLeft size={15} aria-hidden />}
              tecla="Esc"
              onClick={onCerrar}
            >
              Volver al cobro
            </Boton>
            <Boton
              variante="primario"
              icono={<RotateCcw size={15} aria-hidden />}
              onClick={() => {
                setCobro(undefined);
                setError("");
                setIntento((valor) => valor + 1);
              }}
            >
              Generar otro QR
            </Boton>
          </>
        )
      }
    >
      <EstadoDelCobro
        importeMinor={importeMinor}
        cobro={cobro}
        registrando={registrando}
        error={error}
        restante={cobro ? tiempoRestante(cobro.venceAt, ahora) : undefined}
      />
    </VentanaPopup>
  );
}
