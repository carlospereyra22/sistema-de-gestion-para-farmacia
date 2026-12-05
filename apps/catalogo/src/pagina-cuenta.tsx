import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BadgeCheck,
  CalendarClock,
  CalendarDays,
  Search,
  X,
  ChevronRight,
  CircleCheck,
  FileText,
  Gift,
  HandCoins,
  ReceiptText,
  TriangleAlert,
  Wallet,
} from "lucide-react";

import type { ContextoCatalogo } from "./catalogo";
import { useRefresco } from "./use-refresco";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";
import { PuntosDeLaCuenta } from "./puntos-cuenta";
import { SelectorFiltro } from "./selector-filtro";
import {
  FILTRO_INICIAL,
  PERIODOS,
  filtrarMovimientos,
  hayFiltros,
  opcionesDeTipo,
  type FiltroMovimientos,
  type Periodo,
  type TipoComprobante,
} from "./lib/filtro-movimientos";
import {
  getMiCuenta,
  type DocumentosDeComprobante,
  type MiCuenta,
} from "./lib/api";
import { CLASES_TONO, numeroDePedido, pesos } from "./lib/carrito";
import {
  condicionDePago,
  fechaDelMovimiento,
  porcentajePagado,
  sinSigno,
  textoDelVencimiento,
  usoDelLimite,
  rutaDelDocumento,
  rutaDelRecibo,
} from "./lib/cuenta";

type Vista = "pendientes" | "pagos" | "movimientos";
const VISTAS: Vista[] = ["pendientes", "pagos", "movimientos"];

/**
 * "Mi cuenta" (SISTEMA-124): el cliente ve su cuenta corriente con la farmacia:
 * cuánto debe y qué venció, cada compra o factura por pagar, sus pagos con el
 * recibo y todos los movimientos con el saldo.
 */
export function CatalogoPublicoCuenta({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, portada } = contexto;
  const [params, setParams] = useSearchParams();
  const vista: Vista = VISTAS.includes(params.get("ver") as Vista)
    ? (params.get("ver") as Vista)
    : "pendientes";
  // Al volver se ve enseguida la de la última vez (SISTEMA-133).
  const clave = claveDeRecuerdo(slug, portada.user?.email, "cuenta");
  const [cuenta, setCuenta] = useState<MiCuenta | undefined>(() =>
    portada.user ? recordado(clave) : undefined,
  );
  const [falla, setFalla] = useState("");
  // Mi cuenta también es para ver los puntos (SISTEMA-129): la cuenta
  // corriente se carga sólo si el cliente la tiene.
  const conCuenta = Boolean(portada.user?.cuentaCorriente);
  const conPuntos = Boolean(portada.user?.puntos);

  const cargar = useCallback(
    (silencioso = false) =>
      void getMiCuenta(slug)
        .then((datos) => {
          recordar(clave, datos);
          setCuenta(datos);
          setFalla("");
        })
        .catch((cause: unknown) => {
          if (!silencioso)
            setFalla(cause instanceof Error ? cause.message : String(cause));
        }),
    [slug, clave],
  );
  useEffect(() => {
    if (portada.user && conCuenta) cargar();
  }, [cargar, portada.user, conCuenta]);
  // Un cobro que carga la farmacia se ve sin recargar.
  useRefresco(() => {
    if (portada.user && conCuenta) cargar(true);
  }, 60_000);

  if (!portada.user)
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-sm text-slate-600">Ingresá para ver tu cuenta.</p>
        <Link
          to={`/${slug}/ingresar`}
          className="inline-flex h-11 items-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white"
        >
          Ingresar
        </Link>
      </div>
    );

  const elegir = (nueva: Vista) =>
    setParams(nueva === "pendientes" ? {} : { ver: nueva }, { replace: true });
  // Cuenta corriente y puntos son cosas distintas (SISTEMA-129): se ve una
  // sección a la vez. Con una sola, va directo a esa.
  const verPuntos =
    conPuntos && (!conCuenta || params.get("seccion") === "puntos");
  const verCuenta = conCuenta && !verPuntos;

  return (
    <div className="flex w-full flex-col gap-5">
      <div>
        <h1 className="text-xl font-bold sm:text-2xl">Mi cuenta</h1>
        <p className="text-sm text-slate-500">
          {verCuenta
            ? `Tu cuenta corriente con ${portada.name}: comprobantes, pagos y saldo.`
            : `Tus puntos en ${portada.name}: cuántos tenés y cómo los sumás.`}
        </p>
      </div>

      {conCuenta && conPuntos ? (
        <div
          role="tablist"
          aria-label="Sección de Mi cuenta"
          className="grid w-full grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 sm:w-fit"
        >
          <Seccion
            activa={verCuenta}
            icono={<Wallet size={17} aria-hidden />}
            onClick={() => setParams({}, { replace: true })}
          >
            Cuenta corriente
          </Seccion>
          <Seccion
            activa={verPuntos}
            icono={<Gift size={17} aria-hidden />}
            onClick={() => setParams({ seccion: "puntos" }, { replace: true })}
          >
            Mis puntos
          </Seccion>
        </div>
      ) : null}

      {verPuntos ? (
        <PuntosDeLaCuenta slug={slug} usuario={portada.user?.email} />
      ) : null}

      {verCuenta && falla ? (
        <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
          {falla}
        </p>
      ) : null}

      {verCuenta && !cuenta && !falla ? (
        <div className={COLUMNAS}>
          <div className="h-80 animate-pulse rounded-3xl bg-slate-200/70" />
          <div className="flex flex-col gap-3">
            <div className="h-11 animate-pulse rounded-2xl bg-slate-200/70" />
            {Array.from({ length: 3 }, (_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        </div>
      ) : null}

      {verCuenta && cuenta ? (
        <div className={COLUMNAS}>
          {/* En la computadora el resumen queda a la izquierda y acompaña al bajar. */}
          <aside className="lg:sticky lg:top-24">
            <Resumen cuenta={cuenta} />
          </aside>

          <div className="flex min-w-0 flex-col gap-4">
            <div
              role="tablist"
              aria-label="Qué ver"
              className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1"
            >
              <Pestania
                activa={vista === "pendientes"}
                onClick={() => elegir("pendientes")}
                cantidad={cuenta.pendientes.length}
              >
                Por pagar
              </Pestania>
              <Pestania
                activa={vista === "pagos"}
                onClick={() => elegir("pagos")}
              >
                Pagos
              </Pestania>
              <Pestania
                activa={vista === "movimientos"}
                onClick={() => elegir("movimientos")}
              >
                Movimientos
              </Pestania>
            </div>

            {vista === "pendientes" ? (
              <PorPagar cuenta={cuenta} slug={slug} />
            ) : vista === "pagos" ? (
              <Pagos cuenta={cuenta} slug={slug} />
            ) : (
              <Movimientos cuenta={cuenta} slug={slug} />
            )}

            <p className="text-center text-xs text-slate-500">
              Si algo no coincide con tus papeles, consultá a {portada.name}.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Mi cuenta usa todo el ancho (SISTEMA-124): en la computadora grande, resumen a
 * la izquierda y comprobantes a la derecha; más chica, uno abajo del otro.
 */
const COLUMNAS =
  "grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)] xl:gap-6";

// --- Resumen ------------------------------------------------------------------

function Resumen({ cuenta }: { cuenta: MiCuenta }) {
  const saldo = BigInt(cuenta.saldoMinor);
  const aFavor = saldo < 0n;
  const vencido = BigInt(cuenta.vencidoMinor) > 0n;
  const uso = usoDelLimite(cuenta);
  return (
    <section className="grid gap-3 md:grid-cols-[1.4fr_1fr] lg:grid-cols-1">
      <div className="relative flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 p-5 text-white shadow-lg shadow-teal-900/10 sm:p-6">
        <Wallet
          size={120}
          aria-hidden
          className="pointer-events-none absolute -right-4 -top-6 text-white/10"
        />
        <p className="text-sm font-medium text-teal-50">
          {aFavor ? "Saldo a favor" : "Saldo de tu cuenta"}
        </p>
        <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">
          {pesos(sinSigno(cuenta.saldoMinor))}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {saldo <= 0n ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <BadgeCheck size={14} aria-hidden /> Estás al día
            </span>
          ) : null}
        </div>
        {/* Abajo de la tarjeta: lo que hay que pagar y lo vencido. */}
        {/* Pie de la tarjeta en otro tono: se separa del saldo sin cajas adentro. */}
        <dl className="relative -mx-5 -mb-5 mt-5 grid grid-cols-2 divide-x divide-white/15 bg-teal-950/35 sm:-mx-6 sm:-mb-6 md:mt-auto">
          <div className="px-5 py-4 sm:px-6">
            <dt className="text-xs text-teal-50/80">Por pagar</dt>
            <dd className="text-lg font-semibold tabular-nums lg:text-base xl:text-lg">
              {pesos(cuenta.porPagarMinor)}
            </dd>
            <dd className="text-xs text-teal-50/80">
              {cuenta.pendientes.length === 1
                ? "1 comprobante"
                : `${cuenta.pendientes.length} comprobantes`}
            </dd>
          </div>
          <div
            className={`px-5 py-4 sm:px-6 ${vencido ? "bg-rose-600/30" : ""}`}
          >
            <dt
              className={`flex items-center gap-1 text-xs ${vencido ? "font-semibold text-rose-100" : "text-teal-50/80"}`}
            >
              {vencido ? <TriangleAlert size={13} aria-hidden /> : null}
              Vencido
            </dt>
            <dd className="text-lg font-semibold tabular-nums lg:text-base xl:text-lg">
              {pesos(cuenta.vencidoMinor)}
            </dd>
            <dd
              className={`text-xs ${vencido ? "text-rose-100" : "text-teal-50/80"}`}
            >
              {vencido ? "Pagalo cuanto antes" : "Sin atrasos"}
            </dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-1 lg:grid-cols-2">
        {cuenta.limiteMinor ? (
          <Dato
            titulo="Crédito disponible"
            valor={pesos(cuenta.disponibleMinor ?? "0")}
            className="col-span-2 md:col-span-1 lg:col-span-2"
          >
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${
                  (uso ?? 0) >= 90 ? "bg-rose-500" : "bg-teal-600"
                }`}
                style={{ width: `${uso ?? 0}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Límite {pesos(cuenta.limiteMinor)}
            </p>
          </Dato>
        ) : null}
        <Dato
          titulo="Plazo de pago"
          valor={condicionDePago(cuenta.plazoDias)}
        />
        <Dato
          titulo="Último pago"
          valor={
            cuenta.ultimoPago ? pesos(cuenta.ultimoPago.importeMinor) : "—"
          }
        >
          {cuenta.ultimoPago ? (
            <p className="text-xs text-slate-500">
              {fechaDelMovimiento(cuenta.ultimoPago.fecha)}
            </p>
          ) : null}
        </Dato>
      </div>
    </section>
  );
}

function Dato({
  titulo,
  valor,
  className = "",
  children,
}: {
  titulo: string;
  valor: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white px-4 py-3 ${className}`}
    >
      <p className="text-xs font-medium text-slate-500">{titulo}</p>
      <p className="text-lg font-bold tabular-nums">{valor}</p>
      {children}
    </div>
  );
}

/** Cuenta corriente o puntos (SISTEMA-129). */
function Seccion({
  activa,
  icono,
  onClick,
  children,
}: {
  activa: boolean;
  icono: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activa}
      onClick={onClick}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors ${
        activa
          ? "bg-teal-50 text-teal-800 ring-1 ring-teal-600"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {icono}
      {children}
    </button>
  );
}

function Pestania({
  activa,
  onClick,
  cantidad,
  children,
}: {
  activa: boolean;
  onClick: () => void;
  cantidad?: number;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activa}
      onClick={onClick}
      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-medium transition-colors ${
        activa
          ? "bg-teal-700 text-white shadow-sm"
          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {children}
      {cantidad ? (
        <span
          className={`min-w-5 rounded-full px-1.5 text-[11px] font-bold leading-5 ${
            activa ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
          }`}
        >
          {cantidad}
        </span>
      ) : null}
    </button>
  );
}

function Vacio({
  icono,
  titulo,
  texto,
}: {
  icono: ReactNode;
  titulo: string;
  texto: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
        {icono}
      </span>
      <p className="font-semibold">{titulo}</p>
      <p className="max-w-sm text-sm text-slate-500">{texto}</p>
    </div>
  );
}

// --- Por pagar ----------------------------------------------------------------

function PorPagar({ cuenta, slug }: { cuenta: MiCuenta; slug: string }) {
  if (!cuenta.pendientes.length)
    return (
      <Vacio
        icono={<CircleCheck size={26} aria-hidden />}
        titulo="No tenés comprobantes por pagar"
        texto="Cuando compres a cuenta corriente, la compra aparece acá hasta que la pagues."
      />
    );
  return (
    <section className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {cuenta.pendientes.map((p) => {
          const venc = textoDelVencimiento(p);
          const pagado = porcentajePagado(p);
          return (
            <li
              key={p.saleId}
              className={`rounded-2xl border bg-white p-4 sm:p-5 ${
                p.estado === "VENCIDO" ? "border-rose-200" : "border-slate-200"
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
                    p.estado === "VENCIDO"
                      ? "bg-rose-50 text-rose-600"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <FileText size={20} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="font-semibold">{p.comprobante}</p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${CLASES_TONO[venc.tono]}`}
                    >
                      <CalendarClock size={12} aria-hidden /> {venc.texto}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {p.fecha ? fechaDelMovimiento(p.fecha) : null}
                    {p.factura ? ` · ${p.factura}` : null}
                    {p.pedido && !p.pedido.id
                      ? ` · Pedido ${numeroDePedido(p.pedido.numero)}`
                      : null}
                  </p>
                  {p.pedido?.id ? (
                    <Link
                      to={`/${slug}/pedidos/${p.pedido.id}`}
                      className="mt-1 inline-flex items-center gap-0.5 text-xs font-medium text-teal-700 hover:underline"
                    >
                      Ver pedido {numeroDePedido(p.pedido.numero)}
                      <ChevronRight size={14} aria-hidden />
                    </Link>
                  ) : null}
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Saldo</p>
                  <p
                    className={`text-lg font-bold tabular-nums ${
                      p.estado === "VENCIDO" ? "text-rose-700" : ""
                    }`}
                  >
                    {pesos(p.saldoMinor)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                {p.pagadoMinor !== "0" ? (
                  <div className="min-w-48 flex-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${pagado}%` }}
                      />
                    </div>
                    <p className="mt-1 flex justify-between text-xs text-slate-500">
                      <span>
                        Pagaste {pesos(p.pagadoMinor)} de {pesos(p.totalMinor)}
                      </span>
                      <span>{pagado}%</span>
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Total {pesos(p.totalMinor)}
                  </p>
                )}
                {p.documentos ? (
                  <div className="flex flex-wrap gap-2">
                    <BotonesDocumento slug={slug} documentos={p.documentos} />
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3.5 text-white sm:px-5">
        <span className="text-sm font-medium">Total por pagar</span>
        <span className="text-lg font-bold tabular-nums">
          {pesos(cuenta.porPagarMinor)}
        </span>
      </p>
    </section>
  );
}

// --- Pagos --------------------------------------------------------------------

function Pagos({ cuenta, slug }: { cuenta: MiCuenta; slug: string }) {
  if (!cuenta.pagos.length)
    return (
      <Vacio
        icono={<HandCoins size={26} aria-hidden />}
        titulo="Todavía no hay pagos"
        texto="Cada pago que registre la farmacia aparece acá con su recibo y los comprobantes que canceló."
      />
    );
  return (
    <ul className="flex flex-col gap-3">
      {cuenta.pagos.map((pago) => (
        <li
          key={pago.id}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ReceiptText size={20} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <EnlaceDocumento
                slug={slug}
                documentos={null}
                reciboId={pago.id}
                className="font-semibold"
              >
                {pago.recibo ? `Recibo ${pago.recibo}` : "Recibo"}
              </EnlaceDocumento>
              <p className="text-xs text-slate-500">
                {fechaDelMovimiento(pago.fecha)}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {pago.medios.map((m) => (
                  <span
                    key={m.medio}
                    className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                  >
                    {m.medio}
                    {pago.medios.length > 1 ? ` ${pesos(m.importeMinor)}` : ""}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <p className="text-lg font-bold tabular-nums text-emerald-700">
                {pesos(pago.importeMinor)}
              </p>
              <Link
                to={rutaDelRecibo(slug, pago.id)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
              >
                <ReceiptText size={15} aria-hidden /> Ver pago
              </Link>
            </div>
          </div>
          {pago.aplicadoA.length ? (
            <div className="mt-3 rounded-xl bg-slate-50 p-3">
              <p className="mb-1 text-xs font-medium text-slate-500">Canceló</p>
              <ul className="flex flex-col gap-1 text-sm">
                {pago.aplicadoA.map((a) => (
                  <li
                    key={a.comprobante}
                    className="flex justify-between gap-3 text-slate-700"
                  >
                    <EnlaceDocumento
                      slug={slug}
                      documentos={a.documentos}
                      className="truncate"
                    >
                      {a.comprobante}
                    </EnlaceDocumento>
                    <span className="tabular-nums">
                      {pesos(a.importeMinor)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

// --- Documentos (remito y factura) -------------------------------------------

/** Botones para abrir el remito y la factura de un comprobante. */
function BotonesDocumento({
  slug,
  documentos,
}: {
  slug: string;
  documentos: NonNullable<DocumentosDeComprobante>;
}) {
  const clase =
    "inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800";
  return (
    <>
      {documentos.remito ? (
        <Link
          to={rutaDelDocumento(slug, documentos.saleId, "remito")}
          className={clase}
        >
          <FileText size={15} aria-hidden /> Ver remito
        </Link>
      ) : documentos.interno ? (
        <Link
          to={rutaDelDocumento(slug, documentos.saleId, "interno")}
          className={clase}
        >
          <FileText size={15} aria-hidden /> Ver comprobante
        </Link>
      ) : null}
      {documentos.factura ? (
        <Link
          to={rutaDelDocumento(slug, documentos.saleId, "factura")}
          className={clase}
        >
          <ReceiptText size={15} aria-hidden /> Ver factura
        </Link>
      ) : null}
    </>
  );
}

/** El nombre del comprobante; si tiene remito o factura, abre el documento. */
function EnlaceDocumento({
  slug,
  documentos,
  reciboId,
  className,
  children,
}: {
  slug: string;
  documentos: DocumentosDeComprobante;
  /** Un pago abre su recibo. */
  reciboId?: string | null;
  className: string;
  children: ReactNode;
}) {
  const destino = reciboId
    ? rutaDelRecibo(slug, reciboId)
    : documentos
      ? rutaDelDocumento(
          slug,
          documentos.saleId,
          documentos.remito
            ? "remito"
            : documentos.factura
              ? "factura"
              : "interno",
        )
      : null;
  if (!destino) return <span className={className}>{children}</span>;
  return (
    <Link
      to={destino}
      className={`${className} font-medium text-teal-700 underline decoration-teal-300 underline-offset-2 hover:decoration-teal-700`}
    >
      {children}
    </Link>
  );
}

// --- Movimientos --------------------------------------------------------------

function Importe({ minor, tono }: { minor: string | null; tono?: string }) {
  return (
    <span className={`tabular-nums ${minor ? (tono ?? "") : "text-slate-300"}`}>
      {minor ? pesos(minor) : "—"}
    </span>
  );
}

/** El concepto, si no lo dice ya el comprobante ("Ticket 0001-…"). */
const detalleDe = (
  m: MiCuenta["movimientos"][number],
  /** Lo que canceló un pago, para decir qué se pagó (SISTEMA-127). */
  pagados?: readonly string[],
) =>
  m.tipo === "COBRO" && pagados?.length
    ? `Pago de ${pagados.join(", ")}`
    : m.comprobante.startsWith(m.concepto)
      ? ""
      : m.concepto;

/** Hoy en la Argentina, como AAAA-MM-DD. */
const hoyEnArgentina = () =>
  new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

function Movimientos({ cuenta, slug }: { cuenta: MiCuenta; slug: string }) {
  const [filtro, setFiltro] = useState<FiltroMovimientos>(FILTRO_INICIAL);
  // Qué canceló cada pago: "Pago de Factura A 00001-…" en vez de sólo "Pago".
  const pagadoPor = useMemo(
    () =>
      new Map(
        cuenta.pagos.map((p) => [p.id, p.aplicadoA.map((a) => a.comprobante)]),
      ),
    [cuenta.pagos],
  );
  const detalle = (m: MiCuenta["movimientos"][number]) =>
    detalleDe(m, m.reciboId ? pagadoPor.get(m.reciboId) : undefined);
  const tipos = useMemo(
    () => opcionesDeTipo(cuenta.movimientos),
    [cuenta.movimientos],
  );
  const movimientos = useMemo(
    () => filtrarMovimientos(cuenta.movimientos, filtro, hoyEnArgentina()),
    [cuenta.movimientos, filtro],
  );
  if (!cuenta.movimientos.length)
    return (
      <Vacio
        icono={<Wallet size={26} aria-hidden />}
        titulo="Tu cuenta no tiene movimientos"
        texto="Acá vas a ver cada compra, pago y ajuste con el saldo que te queda."
      />
    );
  const recortado = cuenta.movimientosTotales > cuenta.movimientos.length;
  const filtrando = hayFiltros(filtro);
  return (
    <div className="flex flex-col gap-3">
      {/* Filtros (SISTEMA-127, de DRO-32 de la droguería): tipo de
          comprobante, período y número. */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <span className="sr-only">Buscar por número</span>
          <Search
            size={17}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-700"
            aria-hidden
          />
          <input
            value={filtro.buscar}
            onChange={(e) =>
              setFiltro((f) => ({ ...f, buscar: e.target.value }))
            }
            placeholder="Buscar por número (Ticket 0001-…, Factura C…)"
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </label>
        <SelectorFiltro
          etiqueta="Comprobante"
          icono={<FileText size={17} aria-hidden />}
          value={filtro.tipo}
          className="min-w-0 flex-1 basis-44 sm:max-w-64"
          options={[{ value: "", label: "Todos" }, ...tipos]}
          onChange={(tipo) =>
            setFiltro((f) => ({ ...f, tipo: tipo as TipoComprobante | "" }))
          }
        />
        <SelectorFiltro
          etiqueta="Período"
          icono={<CalendarDays size={17} aria-hidden />}
          value={filtro.periodo}
          className="min-w-0 flex-1 basis-44 sm:max-w-56"
          options={PERIODOS}
          onChange={(periodo) =>
            setFiltro((f) => ({ ...f, periodo: periodo as Periodo }))
          }
        />
      </div>
      {filtrando ? (
        <div className="flex items-center justify-between gap-3 px-1 text-sm text-slate-600">
          <span>
            {movimientos.length}{" "}
            {movimientos.length === 1 ? "movimiento" : "movimientos"} de{" "}
            {cuenta.movimientos.length}
          </span>
          <button
            type="button"
            onClick={() => setFiltro(FILTRO_INICIAL)}
            className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
          >
            <X size={15} aria-hidden /> Limpiar filtros
          </button>
        </div>
      ) : null}
      {!movimientos.length ? (
        <Vacio
          icono={<Search size={26} aria-hidden />}
          titulo="No hay movimientos con estos filtros"
          texto="Probá con otro tipo de comprobante o con un período más largo."
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {/* Computadora: tabla con debe, haber y saldo. */}
          <table className="hidden w-full text-sm md:table">
            <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Fecha</th>
                <th className="px-3 py-3 font-medium">Comprobante</th>
                <th className="px-3 py-3 text-right font-medium">Debe</th>
                <th className="px-3 py-3 text-right font-medium">Haber</th>
                <th className="px-5 py-3 text-right font-medium">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movimientos.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/60">
                  <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                    {fechaDelMovimiento(m.fecha)}
                  </td>
                  <td className="px-3 py-3">
                    <EnlaceDocumento
                      slug={slug}
                      documentos={m.documentos}
                      reciboId={m.reciboId}
                      className="whitespace-nowrap font-medium"
                    >
                      {m.comprobante}
                    </EnlaceDocumento>
                    <p className="text-xs text-slate-500">
                      {detalle(m)}
                      {detalle(m) && m.factura ? " · " : null}
                      {m.factura && m.documentos?.factura ? (
                        <Link
                          to={rutaDelDocumento(
                            slug,
                            m.documentos.saleId,
                            "factura",
                          )}
                          className="hover:text-teal-700 hover:underline"
                        >
                          {m.factura}
                        </Link>
                      ) : (
                        m.factura
                      )}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    <Importe minor={m.debeMinor} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    <Importe minor={m.haberMinor} tono="text-emerald-700" />
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right font-semibold">
                    <Importe minor={m.saldoMinor} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Celular: una fila por movimiento. */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {movimientos.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <EnlaceDocumento
                    slug={slug}
                    documentos={m.documentos}
                    reciboId={m.reciboId}
                    className="block truncate text-sm font-medium"
                  >
                    {m.comprobante}
                  </EnlaceDocumento>
                  <p className="text-xs text-slate-500">
                    {[fechaDelMovimiento(m.fecha), detalle(m)]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className={`text-sm font-semibold tabular-nums ${
                      m.haberMinor ? "text-emerald-700" : ""
                    }`}
                  >
                    {m.haberMinor
                      ? `− ${pesos(m.haberMinor)}`
                      : pesos(m.debeMinor ?? "0")}
                  </p>
                  <p className="text-xs tabular-nums text-slate-500">
                    Saldo {pesos(m.saldoMinor)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {recortado ? (
            <p className="border-t border-slate-100 px-4 py-3 text-center text-xs text-slate-500">
              Se muestran los últimos {cuenta.movimientos.length} movimientos de{" "}
              {cuenta.movimientosTotales}.
            </p>
          ) : null}
        </section>
      )}
    </div>
  );
}
