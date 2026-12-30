import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  BadgePercent,
  CircleCheck,
  CreditCard,
  Hourglass,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
  Undo2,
  WalletCards,
} from "lucide-react";

import {
  beneficiosDePago,
  estadoDelPago,
  pagarConTarjeta,
  pagarEnSuPagina,
  type BeneficioDePago,
  type EstadoDelCobro,
  type Pedido,
  type PortadaCatalogo,
} from "./lib/api";
import { pesos } from "./lib/carrito";
import {
  cargarSdkMercadoPago,
  contadorDeConsultas,
  marcaDelBin,
  pesosParaElBrick,
  tipoDeTarjeta,
  type ControlDelBrick,
  type MarcaDetectada,
  type MercadoPagoSdk,
} from "./lib/sdk-mercado-pago";
import {
  comoSePagaConModo,
  comoSePagoEnElCatalogo,
  tiempoParaPagar,
} from "./lib/pago-online";

type Tarjeta = NonNullable<
  NonNullable<PortadaCatalogo["formasDePago"]>["tarjeta"]
>;

/**
 * Pago online del pedido (SISTEMA-179): tarjeta con el formulario seguro del
 * procesador, la billetera de Mercado Pago o MODO (SISTEMA-225), que se pagan
 * en su página. El pedido queda pagado sólo cuando el procesador lo confirma al servidor: la vuelta del navegador o el
 * fin de la validación del banco sólo hacen que se consulte.
 */
export function PagoOnlinePedido({
  slug,
  pedido,
  tarjeta,
  email,
  onCambio,
}: {
  slug: string;
  pedido: Pedido;
  tarjeta: Tarjeta | null | undefined;
  /** El de su cuenta (SISTEMA-182): el formulario no lo vuelve a pedir. */
  email?: string;
  onCambio: () => void;
}) {
  const [cobro, setCobro] = useState<EstadoDelCobro>();
  const [falla, setFalla] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [ahora, setAhora] = useState(() => Date.now());

  const actualizar = useCallback(
    () =>
      estadoDelPago(slug, pedido.id)
        .then((valor) => {
          setCobro((antes) => {
            if (antes && antes.paymentStatus !== valor.paymentStatus)
              onCambio();
            return valor;
          });
        })
        .catch((causa: unknown) =>
          setFalla(causa instanceof Error ? causa.message : String(causa)),
        ),
    [slug, pedido.id, onCambio],
  );
  useEffect(() => {
    void actualizar();
  }, [actualizar, pedido.paymentStatus]);

  const intento = cobro?.intento ?? null;
  const conModo = pedido.paymentMethod === "MODO";
  const esperando =
    intento &&
    (intento.estado === "CREANDO" ||
      (intento.estado === "PENDIENTE" && intento.tipo === "TARJETA"));
  // Con MODO se paga en otra app: puede confirmarse con esta página abierta.
  const enModo = intento?.estado === "PENDIENTE" && intento.tipo === "MODO";
  // Mientras el procesador decide, se consulta cada 4 segundos.
  useEffect(() => {
    if (!esperando && intento?.estado !== "VALIDANDO") return;
    const reloj = window.setInterval(() => void actualizar(), 4000);
    return () => window.clearInterval(reloj);
  }, [esperando, intento?.estado, actualizar]);
  useEffect(() => {
    if (!enModo) return;
    const mirar = () => {
      if (!document.hidden) void actualizar();
    };
    const reloj = window.setInterval(mirar, 6000);
    document.addEventListener("visibilitychange", mirar);
    return () => {
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", mirar);
    };
  }, [enModo, actualizar]);
  useEffect(() => {
    const reloj = window.setInterval(() => setAhora(Date.now()), 30_000);
    return () => window.clearInterval(reloj);
  }, []);

  if (!cobro) return null;
  const estado = cobro.paymentStatus;

  const caja = (
    tono: "bien" | "espera" | "mal" | "neutro",
    icono: React.ReactNode,
    titulo: string,
    texto: React.ReactNode,
    extra?: React.ReactNode,
  ) => (
    <section
      className={`flex gap-3 rounded-2xl border p-4 sm:p-5 ${
        {
          bien: "border-emerald-200 bg-emerald-50 text-emerald-900",
          espera: "border-amber-200 bg-amber-50 text-amber-900",
          mal: "border-rose-200 bg-rose-50 text-rose-900",
          neutro: "border-slate-200 bg-white text-slate-700",
        }[tono]
      }`}
    >
      <span className="mt-0.5 shrink-0">{icono}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{titulo}</p>
        <div className="text-sm">{texto}</div>
        {extra}
      </div>
    </section>
  );

  if (estado === "ESPERANDO_CONFIRMACION")
    return caja(
      "espera",
      <Hourglass size={22} aria-hidden />,
      "Lo pagás cuando el local lo confirme",
      "Tiene algo bajo receta o que el local tiene que revisar. Cuando lo confirme, desde acá vas a poder pagarlo.",
    );
  if (estado === "PAGADO")
    return caja(
      "bien",
      <CircleCheck size={22} aria-hidden />,
      "Pagado",
      <>
        {comoSePagoEnElCatalogo(intento)}
        {intento?.pagadoMinor ? ` · ${pesos(intento.pagadoMinor)}` : ""}
        {intento?.pagadoMinor && intento.pagadoMinor !== intento.amountMinor ? (
          <span className="block">
            Incluye el interés de las cuotas que cobra tu banco.
          </span>
        ) : null}
      </>,
    );
  if (estado === "DEVUELTO")
    return caja(
      "neutro",
      <Undo2 size={22} aria-hidden />,
      "Te devolvimos el pago",
      "La plata vuelve por el mismo medio con el que pagaste. Según el banco puede tardar unos días en verse; si pagaste en cuotas, el banco decide cómo devuelve el interés.",
    );
  if (estado === "VENCIDO")
    return caja(
      "neutro",
      <Hourglass size={22} aria-hidden />,
      "Se venció el tiempo para pagar",
      "El pedido se canceló porque no se pagó a tiempo. Podés repetirlo cuando quieras.",
    );
  if (estado === "REVISAR")
    return caja(
      "mal",
      <TriangleAlert size={22} aria-hidden />,
      "El local está revisando tu pago",
      "Te va a contactar. No vuelvas a pagar este pedido.",
    );
  if (estado !== "ESPERANDO_PAGO") return null;
  if (pedido.status === "CANCELLED" || pedido.status === "REJECTED")
    return null;

  const aCobrar = cobro.aCobrarMinor ?? cobro.totalMinor;
  const resto = cobro.venceAt ? tiempoParaPagar(cobro.venceAt, ahora) : null;

  if (intento?.estado === "VALIDANDO" && intento.validarEn)
    return (
      <ValidacionDelBanco
        url={intento.validarEn}
        onTermino={() => void actualizar()}
      />
    );
  if (esperando)
    return caja(
      "espera",
      <Loader2 size={22} className="animate-spin" aria-hidden />,
      "Estamos confirmando tu pago",
      "No cierres esta página ni vuelvas a pagar: en unos segundos te mostramos el resultado.",
    );

  const irAPagar = async () => {
    setEnviando(true);
    setFalla("");
    try {
      const respuesta = await pagarEnSuPagina(slug, pedido.id, aCobrar);
      setCobro((antes) => ({ ...antes, ...respuesta }));
      if (respuesta.intento?.pagarEn)
        window.location.assign(respuesta.intento.pagarEn);
    } catch (causa) {
      setFalla(causa instanceof Error ? causa.message : String(causa));
      void actualizar();
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          {pedido.paymentMethod === "CARD" ? (
            <CreditCard size={20} className="text-teal-700" aria-hidden />
          ) : conModo ? (
            <Smartphone size={20} className="text-teal-700" aria-hidden />
          ) : (
            <WalletCards size={20} className="text-teal-700" aria-hidden />
          )}
          Pagá tu pedido
        </h2>
        {resto ? (
          <p className="text-xs text-slate-500">Tenés {resto} para pagarlo</p>
        ) : null}
      </div>
      {intento?.estado === "RECHAZADO" && intento.detalle ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800"
        >
          <span className="block font-semibold">No se aprobó el pago</span>
          {intento.detalle}
        </p>
      ) : null}
      {enModo ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
        >
          <Loader2
            size={17}
            className="mt-0.5 shrink-0 animate-spin"
            aria-hidden
          />
          <span>
            <span className="block font-semibold">
              Estamos esperando tu pago en MODO
            </span>
            Si ya pagaste, en unos segundos lo ves acá: no vuelvas a pagar.
          </span>
        </p>
      ) : intento?.estado === "VENCIDO" && intento.tipo === "MODO" ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          Se venció el tiempo para pagar en MODO. Si no llegaste a pagar, podés
          volver a intentarlo.
        </p>
      ) : null}
      {cobro.puntosMinor && cobro.puntosMinor !== "0" ? (
        <p className="text-sm text-slate-600">
          Ya descontamos {pesos(cobro.puntosMinor)} de tus puntos.
        </p>
      ) : null}
      {pedido.paymentMethod === "CARD" ? (
        tarjeta ? (
          <FormularioDeTarjeta
            slug={slug}
            pedido={pedido}
            tarjeta={tarjeta}
            email={email}
            aCobrarMinor={aCobrar}
            enviando={enviando}
            onPagar={async (datos) => {
              setEnviando(true);
              setFalla("");
              try {
                const respuesta = await pagarConTarjeta(slug, pedido.id, datos);
                setCobro((antes) => ({ ...antes, ...respuesta }));
                if (respuesta.paymentStatus !== "ESPERANDO_PAGO") onCambio();
              } catch (causa) {
                setFalla(
                  causa instanceof Error ? causa.message : String(causa),
                );
                void actualizar();
              } finally {
                setEnviando(false);
              }
            }}
          />
        ) : (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            Ahora el local no puede cobrar con tarjeta. Consultale cómo pagar.
          </p>
        )
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-slate-600">
            {conModo ? (
              // En la computadora MODO muestra un QR; en el celular abre la app.
              comoSePagaConModo(
                window.matchMedia?.("(pointer: coarse)").matches ?? false,
              )
            ) : (
              <>
                Pagás {pesos(aCobrar)} en Mercado Pago con tu cuenta (dinero en
                cuenta o tus tarjetas guardadas) y volvés acá.
              </>
            )}
          </p>
          <button
            type="button"
            disabled={enviando}
            onClick={() => void irAPagar()}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {conModo ? (
              <Smartphone size={18} aria-hidden />
            ) : (
              <WalletCards size={18} aria-hidden />
            )}
            {intento?.estado === "PENDIENTE" && intento.pagarEn
              ? conModo
                ? "Volver a MODO"
                : "Seguir en Mercado Pago"
              : conModo
                ? `Ir a pagar ${pesos(aCobrar)}`
                : `Pagar ${pesos(aCobrar)} con Mercado Pago`}
          </button>
          {intento?.estado === "PENDIENTE" && !conModo ? (
            <button
              type="button"
              onClick={() => void actualizar()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw size={15} aria-hidden /> Ya pagué: actualizar
            </button>
          ) : null}
        </div>
      )}
      {falla ? (
        <p role="alert" className="text-sm text-rose-700">
          {falla}
        </p>
      ) : null}
      <p className="flex items-start gap-2 text-xs text-slate-500">
        <ShieldCheck size={15} className="mt-0.5 shrink-0" aria-hidden />
        {conModo
          ? "Pagás en la página de MODO: el local no ve los datos de tu tarjeta."
          : "Los datos de tu tarjeta los carga y los guarda Mercado Pago: el local no los ve."}
      </p>
    </section>
  );
}

/** Formulario seguro de tarjeta (Card Payment Brick) y los beneficios. */
function FormularioDeTarjeta({
  slug,
  pedido,
  tarjeta,
  email,
  aCobrarMinor,
  enviando,
  onPagar,
}: {
  slug: string;
  pedido: Pedido;
  tarjeta: Tarjeta;
  email?: string;
  aCobrarMinor: string;
  enviando: boolean;
  onPagar: (datos: {
    token: string;
    metodo: string;
    tipo: string;
    cuotas: number;
    email?: string;
    importeEsperadoMinor: string;
  }) => Promise<void>;
}) {
  const id = useId().replace(/:/g, "");
  const contenedor = `brick-${id}`;
  const [cargado, setCargado] = useState(false);
  const [falla, setFalla] = useState("");
  const [detectada, setDetectada] = useState<MarcaDetectada | null>(null);
  const [beneficios, setBeneficios] = useState<{
    aplican: BeneficioDePago[];
    otros: BeneficioDePago[];
    aCobrarMinor: string | null;
    descuentoMinor: string | null;
  }>();
  const consultas = useRef(contadorDeConsultas());
  const sdk = useRef<MercadoPagoSdk>(undefined);
  // Lo que se cobra con la tarjeta ingresada (con un descuento confirmado, menos).
  const importe = beneficios?.aCobrarMinor ?? aCobrarMinor;
  const importeRef = useRef(importe);
  importeRef.current = importe;
  const onPagarRef = useRef(onPagar);
  onPagarRef.current = onPagar;

  const alCambiarBin = useCallback(
    async (bin: string | undefined) => {
      const numero = consultas.current.nueva();
      if (!bin || bin.length < 6 || !sdk.current) {
        // Borró la tarjeta: el aviso desaparece enseguida.
        consultas.current.cancelar();
        setDetectada(null);
        setBeneficios(undefined);
        return;
      }
      try {
        const marca = await marcaDelBin(sdk.current, bin);
        if (!consultas.current.vigente(numero)) return;
        setDetectada(marca);
        if (!marca) return setBeneficios(undefined);
        const respuesta = await beneficiosDePago(slug, {
          canal: "TARJETA",
          orderId: pedido.id,
          marca: marca.marca,
          tipo: marca.tipo,
          ...(marca.emisor ? { emisor: marca.emisor } : {}),
        });
        if (consultas.current.vigente(numero)) setBeneficios(respuesta);
      } catch {
        // Sin detección no pasa nada: se paga igual, sin beneficios a la vista.
        if (consultas.current.vigente(numero)) setBeneficios(undefined);
      }
    },
    [slug, pedido.id],
  );

  useEffect(() => {
    let control: ControlDelBrick | undefined;
    let vivo = true;
    void (async () => {
      try {
        await cargarSdkMercadoPago();
        if (!vivo || !window.MercadoPago) return;
        const mp = new window.MercadoPago(tarjeta.clavePublica, {
          locale: "es-AR",
        });
        sdk.current = mp;
        const excluidos = [
          ...(tarjeta.credito ? [] : ["credit_card"]),
          ...(tarjeta.debito ? [] : ["debit_card", "prepaid_card"]),
        ];
        const color = getComputedStyle(document.documentElement)
          .getPropertyValue("--color-teal-700")
          .trim();
        control = await mp.bricks().create("cardPayment", contenedor, {
          // Con el email de su cuenta, el formulario no muestra
          // «Completá tu información» (SISTEMA-182): ya lo tenemos.
          initialization: {
            amount: pesosParaElBrick(importeRef.current),
            ...(email ? { payer: { email } } : {}),
          },
          customization: {
            paymentMethods: {
              minInstallments: 1,
              ...(tarjeta.maxCuotas
                ? { maxInstallments: tarjeta.maxCuotas }
                : {}),
              ...(excluidos.length ? { types: { excluded: excluidos } } : {}),
            },
            visual: {
              hideFormTitle: true,
              ...(color
                ? { style: { customVariables: { baseColor: color } } }
                : {}),
            },
          },
          callbacks: {
            onReady: () => vivo && setCargado(true),
            onError: (error) =>
              vivo &&
              setFalla(
                error.message
                  ? "Revisá los datos de la tarjeta."
                  : "El formulario de pago tuvo un problema. Recargá la página.",
              ),
            onBinChange: (bin) => void alCambiarBin(bin),
            onSubmit: async (datos, adicionales) => {
              await onPagarRef.current({
                token: datos.token,
                metodo: datos.payment_method_id,
                tipo: tipoDeTarjeta(datos.payment_method_id, adicionales),
                cuotas: datos.installments,
                ...(datos.payer?.email ? { email: datos.payer.email } : {}),
                // El documento que pide el formulario (SISTEMA-182): antes se
                // descartaba y ayuda a que el banco apruebe.
                ...(datos.payer?.identification?.type &&
                datos.payer.identification.number
                  ? {
                      documentoTipo: datos.payer.identification.type,
                      documentoNumero: datos.payer.identification.number,
                    }
                  : {}),
                importeEsperadoMinor: importeRef.current,
              });
            },
          },
        });
        if (!vivo) control.unmount();
      } catch (causa) {
        if (vivo)
          setFalla(causa instanceof Error ? causa.message : String(causa));
      }
    })();
    return () => {
      vivo = false;
      control?.unmount();
    };
    // El formulario se arma una vez por pedido; el importe se actualiza aparte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contenedor, tarjeta.clavePublica]);

  const descuento =
    beneficios?.descuentoMinor && beneficios.descuentoMinor !== "0"
      ? beneficios.descuentoMinor
      : null;
  const reintegros = (beneficios?.aplican ?? []).filter(
    (b) => b.tipo === "REINTEGRO",
  );
  const otros = (beneficios?.aplican ?? []).filter(
    (b) => b.tipo !== "REINTEGRO",
  );
  const paraModo = (beneficios?.otros ?? []).filter((b) => b.elegir === "MODO");

  return (
    <div className="flex flex-col gap-3">
      {detectada && (otros.length || reintegros.length || paraModo.length) ? (
        <div className="flex flex-col gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900">
          {[...otros, ...reintegros].map((b) => (
            <p key={b.id} className="flex items-start gap-2">
              <BadgePercent size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                <span className="font-semibold">{b.entidad}: </span>
                {b.tipo === "REINTEGRO"
                  ? `reintegro de hasta ${pesos(b.importeMinor)}`
                  : b.tipo === "DESCUENTO_INMEDIATO"
                    ? `${(b.porcentajeBps ?? 0) / 100} % de descuento`
                    : `${b.cuotas} cuotas sin interés`}
                {b.estado === "POSIBLE" && b.motivo ? ` — ${b.motivo}` : ""}
                {b.condiciones.length ? (
                  <span className="block text-xs text-teal-800">
                    {b.condiciones.join(" ")}
                  </span>
                ) : null}
              </span>
            </p>
          ))}
          {paraModo.map((b) => (
            <p key={b.id} className="text-xs">
              {b.entidad}: {b.motivo}
            </p>
          ))}
        </div>
      ) : null}
      <div className="rounded-xl bg-slate-50 p-3 text-sm">
        <p className="flex justify-between">
          <span>Vas a pagar</span>
          <span className="font-semibold tabular-nums">{pesos(importe)}</span>
        </p>
        {descuento ? (
          <p className="flex justify-between text-emerald-700">
            <span>Ahorro inmediato</span>
            <span className="tabular-nums">-{pesos(descuento)}</span>
          </p>
        ) : null}
        {reintegros.length ? (
          <p className="text-xs text-slate-500">
            El reintegro lo acredita el banco después: no cambia lo que pagás
            ahora.
          </p>
        ) : null}
        <p className="text-xs text-slate-500">
          En un pago, ese es el total. En cuotas, el formulario te muestra el
          valor de cada cuota, el total financiado, el CFT y la TEA antes de
          confirmar.
        </p>
      </div>
      {!cargado && !falla ? (
        <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
      ) : null}
      <div id={contenedor} aria-busy={enviando} />
      {falla ? (
        <p role="alert" className="text-sm text-rose-700">
          {falla}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Validación del banco (3DS) dentro del catálogo. Que termine no significa
 * que el pago se aprobó: después se consulta el estado real.
 */
function ValidacionDelBanco({
  url,
  onTermino,
}: {
  url: string;
  onTermino: () => void;
}) {
  useEffect(() => {
    const alTerminar = (evento: MessageEvent) => {
      if (
        !/(^|\.)mercadopago\.com(\.ar)?$/.test(new URL(evento.origin).hostname)
      )
        return;
      const datos = evento.data as { status?: string } | null;
      if (datos?.status === "COMPLETE") onTermino();
    };
    window.addEventListener("message", alTerminar);
    return () => window.removeEventListener("message", alTerminar);
  }, [onTermino]);
  // La página del banco (o de Mercado Pago) se ve a medio armar mientras
  // carga y un rato después (arma la pantalla con sus scripts): se tapa
  // hasta entonces.
  const [cargada, setCargada] = useState(false);
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <ShieldCheck size={20} className="text-teal-700" aria-hidden />
        Tu banco pide validar la compra
      </h2>
      <p className="text-sm text-slate-600">
        Seguí los pasos de tu banco. Cuando termines te mostramos el resultado.
      </p>
      <div className="relative">
        <iframe
          title="Validación del banco"
          src={url}
          onLoad={() => window.setTimeout(() => setCargada(true), 2500)}
          className="h-[480px] w-full rounded-xl border border-slate-200"
        />
        {cargada ? null : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
            <Loader2
              size={22}
              className="animate-spin text-teal-700"
              aria-hidden
            />
            Cargando la validación del banco…
          </div>
        )}
      </div>
      {/* Si el navegador no deja mostrarla adentro (por ejemplo, con
          bloqueadores de cookies), se valida en otra pestaña: el catálogo
          igual consulta el resultado solo. */}
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="self-start text-sm font-medium text-teal-700 hover:underline"
      >
        ¿No se ve bien? Abrila en otra pestaña
      </a>
    </section>
  );
}
