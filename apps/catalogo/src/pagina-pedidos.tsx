import { useCallback, useEffect, useState } from "react";
import {
  Link,
  Route,
  Routes,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  CircleCheck,
  FileText,
  MapPin,
  Package,
  ReceiptText,
  RotateCcw,
  Store,
  Truck,
} from "lucide-react";

import type { ContextoCatalogo } from "./catalogo";
import { EstadoPedidoEtiqueta } from "./estado-pedido";
import { FotoConFicha } from "./foto-con-ficha";
import { useSeguirComprando } from "./lib/al-volver";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";
import { useRefresco } from "./use-refresco";
import { PagoPorTransferencia } from "./pago-transferencia-pedido";
import { PagoOnlinePedido } from "./pago-online-pedido";
import { CambiarFormaDePago } from "./cambiar-forma-pago";
import { NOMBRE_FORMA } from "./lib/formas-de-pago";
import { rutaDelDocumento } from "./lib/cuenta";
import {
  cancelarMiPedido,
  getMiPedido,
  getMisPedidos,
  type EstadoPedido,
  type Pedido,
} from "./lib/api";
import {
  agregarAlCarrito,
  ESTADOS_PEDIDO,
  numeroDePedido,
  pesos,
} from "./lib/carrito";

const fecha = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));

/** Pedidos del cliente en el catálogo (SISTEMA-107). */
export function CatalogoPublicoPedidos({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  if (!contexto.portada.user)
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-sm text-slate-600">Ingresá para ver tus pedidos.</p>
        <Link
          to={`/${contexto.slug}/ingresar`}
          className="inline-flex h-11 items-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white"
        >
          Ingresar
        </Link>
      </div>
    );
  return (
    <Routes>
      <Route index element={<Lista contexto={contexto} />} />
      <Route path=":id" element={<Detalle contexto={contexto} />} />
    </Routes>
  );
}

function Lista({ contexto }: { contexto: ContextoCatalogo }) {
  const { slug } = contexto;
  // Al volver se ven enseguida los de la última vez (SISTEMA-133).
  const clave = claveDeRecuerdo(slug, contexto.portada.user?.email, "pedidos");
  const [pedidos, setPedidos] = useState<Pedido[] | undefined>(() =>
    recordado(clave),
  );
  const [falla, setFalla] = useState("");
  const cargar = useCallback(
    (silencioso = false) =>
      void getMisPedidos(slug)
        .then((lista) => {
          recordar(clave, lista);
          setPedidos(lista);
          setFalla("");
        })
        .catch((cause: unknown) => {
          if (!silencioso)
            setFalla(cause instanceof Error ? cause.message : String(cause));
        }),
    [slug, clave],
  );
  useEffect(() => cargar(), [cargar]);
  // El estado cambia cuando la farmacia confirma o entrega: se ve solo.
  useRefresco(() => cargar(true));
  return (
    <div
      // Mientras carga, el pie queda fuera de la pantalla: no salta al llegar.
      className={`mx-auto flex w-full max-w-3xl flex-col gap-4 ${pedidos || falla ? "" : "min-h-dvh"}`}
    >
      <h1 className="text-xl font-bold sm:text-2xl">Mis pedidos</h1>
      {falla ? (
        <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
          {falla}
        </p>
      ) : null}
      {!pedidos && !falla
        ? Array.from({ length: 3 }, (_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))
        : null}
      {pedidos && !pedidos.length ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="flex size-16 items-center justify-center rounded-3xl bg-teal-50 text-teal-700">
            <Package size={28} aria-hidden />
          </span>
          <p className="font-semibold">Todavía no hiciste pedidos</p>
          <Link
            to={contexto.rutaCatalogo}
            className="inline-flex h-11 items-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white"
          >
            Ver el catálogo
          </Link>
        </div>
      ) : null}
      <ul className="flex flex-col gap-3">
        {pedidos?.map((pedido) => (
          <li key={pedido.id}>
            <Link
              to={`/${slug}/pedidos/${pedido.id}`}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-shadow hover:shadow-md"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                {pedido.delivery === "DELIVERY" ? (
                  <Truck size={20} aria-hidden />
                ) : (
                  <Store size={20} aria-hidden />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">
                    Pedido {numeroDePedido(pedido.number)}
                  </p>
                  <EstadoPedidoEtiqueta estado={pedido.status} />
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {fecha(pedido.createdAt)} ·{" "}
                  {pedido.items.length === 1
                    ? "1 producto"
                    : `${pedido.items.length} productos`}
                </p>
              </div>
              <p className="font-bold tabular-nums">
                {pesos(pedido.pagoConPuntos?.aCobrarMinor ?? pedido.totalMinor)}
              </p>
              <ChevronRight
                size={18}
                className="shrink-0 text-slate-400"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PASOS: { estado: EstadoPedido; texto: string }[] = [
  { estado: "RECEIVED", texto: "Recibido" },
  { estado: "CONFIRMED", texto: "Confirmado" },
  { estado: "DELIVERED", texto: "Entregado" },
];

/** Avance del pedido: recibido → confirmado → entregado. */
function Avance({ estado }: { estado: EstadoPedido }) {
  if (estado === "REJECTED" || estado === "CANCELLED") return null;
  const hasta = PASOS.findIndex((p) => p.estado === estado);
  return (
    <ol className="flex items-center">
      {PASOS.map((paso, i) => (
        <li
          key={paso.estado}
          className={`flex items-center ${i < PASOS.length - 1 ? "flex-1" : ""}`}
        >
          <span className="flex flex-col items-center gap-1">
            <span
              className={`flex size-8 items-center justify-center rounded-full text-xs font-bold ${
                i <= hasta
                  ? "bg-teal-600 text-white"
                  : "bg-slate-100 text-slate-400"
              }`}
            >
              {i <= hasta ? <Check size={16} aria-hidden /> : i + 1}
            </span>
            <span
              className={`text-[11px] font-medium ${i <= hasta ? "text-teal-800" : "text-slate-400"}`}
            >
              {paso.texto}
            </span>
          </span>
          {i < PASOS.length - 1 ? (
            <span
              className={`mx-1 mb-5 h-0.5 flex-1 rounded-full ${i < hasta ? "bg-teal-600" : "bg-slate-200"}`}
            />
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function Detalle({ contexto }: { contexto: ContextoCatalogo }) {
  const { slug, carrito, setCarrito } = contexto;
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState<Pedido>();
  const [falla, setFalla] = useState("");
  const [cancelando, setCancelando] = useState(false);
  const seguir = useSeguirComprando(slug, contexto.rutaCatalogo);

  const cargar = useCallback(
    (silencioso = false) =>
      void getMiPedido(slug, id)
        .then(setPedido)
        .catch((cause: unknown) => {
          if (!silencioso)
            setFalla(cause instanceof Error ? cause.message : String(cause));
        }),
    [slug, id],
  );
  useEffect(() => cargar(), [cargar]);
  useRefresco(() => cargar(true));

  if (falla && !pedido)
    return (
      <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
        {falla}
      </p>
    );
  if (!pedido)
    return (
      <div className="mx-auto h-64 max-w-3xl animate-pulse rounded-2xl border border-slate-200 bg-white" />
    );

  const repetir = () => {
    let nuevo = carrito;
    for (const item of pedido.items)
      nuevo = agregarAlCarrito(
        nuevo,
        {
          productId: item.productId,
          name: item.productName,
          priceMinor: item.unitPriceMinor,
          hasImage: true,
          presentation: null,
        },
        item.quantity,
      );
    setCarrito(nuevo);
    navigate(`/${slug}/carrito`);
  };

  // Pedido con pago para hacer o mostrar (online o transferencia): va en dos
  // columnas en pantallas anchas.
  // Con tarjeta o Mercado Pago, el pedido le llega al local recién pagado
  // (SISTEMA-179); antes, para el cliente todavía falta ese paso.
  const faltaPagar =
    pedido.paymentStatus === "ESPERANDO_PAGO" &&
    pedido.status === "RECEIVED" &&
    !pedido.decidedAt;
  const conPago =
    pedido.paymentMethod === "TRANSFER" ||
    pedido.paymentMethod === "CARD" ||
    pedido.paymentMethod === "MERCADO_PAGO";

  const cancelar = () => {
    if (!window.confirm("¿Cancelar este pedido?")) return;
    setCancelando(true);
    void cancelarMiPedido(slug, pedido.id)
      .then(setPedido)
      .catch((cause: unknown) =>
        setFalla(cause instanceof Error ? cause.message : String(cause)),
      )
      .finally(() => setCancelando(false));
  };

  return (
    <div
      className={`mx-auto flex w-full flex-col gap-4 ${conPago ? "max-w-6xl" : "max-w-3xl"}`}
    >
      <Link
        to={`/${slug}/pedidos`}
        className="inline-flex w-fit items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft size={16} aria-hidden /> Mis pedidos
      </Link>

      {params.get("enviado") ? (
        // Una sola línea: el pago tiene que quedar a la vista (SISTEMA-179).
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 px-4 py-3 text-white shadow-lg shadow-teal-900/10">
          <CircleCheck size={24} className="shrink-0" aria-hidden />
          <p className="min-w-0 flex-1 basis-40 text-sm text-teal-50">
            {faltaPagar ? (
              <>
                <span className="font-semibold text-white">Falta el pago.</span>{" "}
                El pedido le llega a {contexto.portada.name} cuando lo pagues.
              </>
            ) : (
              <>
                <span className="font-semibold text-white">
                  ¡Pedido enviado!
                </span>{" "}
                {pedido.paymentStatus === "PAGADO"
                  ? `Ya está pagado: ${contexto.portada.name} lo prepara y te avisa.`
                  : `${contexto.portada.name} lo revisa y te lo confirma.`}
              </>
            )}
          </p>
          <Link
            {...seguir}
            className="inline-flex h-9 items-center rounded-xl bg-white px-3 text-sm font-semibold text-teal-800"
          >
            Seguir comprando
          </Link>
        </div>
      ) : null}

      <div
        className={
          conPago
            ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(380px,460px)] lg:grid-rows-[auto_1fr]"
            : "flex flex-col gap-4"
        }
      >
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-start-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold sm:text-2xl">
                Pedido {numeroDePedido(pedido.number)}
              </h1>
              <p className="text-sm text-slate-500">
                {fecha(pedido.createdAt)}
              </p>
            </div>
            <EstadoPedidoEtiqueta estado={pedido.status} />
          </div>
          <Avance estado={pedido.status} />
          <p className="text-sm text-slate-700">
            {faltaPagar
              ? "Pagalo para que le llegue al local. Hasta entonces no se prepara."
              : ESTADOS_PEDIDO[pedido.status].detalle}
          </p>
          {pedido.decisionNote ? (
            <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
              {pedido.decisionNote}
            </p>
          ) : null}
          <div className="flex flex-col gap-1.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            <p className="flex items-center gap-2">
              {pedido.delivery === "DELIVERY" ? (
                <Truck size={16} aria-hidden />
              ) : (
                <Store size={16} aria-hidden />
              )}
              {pedido.delivery === "DELIVERY"
                ? "Envío a domicilio"
                : "Retiro en el local"}
            </p>
            {/* La sucursal del pedido (SISTEMA-173): dónde se retira o de dónde sale. */}
            {pedido.sucursal && pedido.delivery === "PICKUP" ? (
              <p className="text-slate-600">
                {pedido.sucursal.nombre}
                {pedido.sucursal.direccion
                  ? ` · ${pedido.sucursal.direccion}`
                  : ""}
              </p>
            ) : pedido.sucursal ? (
              <p className="text-slate-600">Desde {pedido.sucursal.nombre}</p>
            ) : null}
            {pedido.deliveryAddress ? (
              <p className="flex items-center gap-2 text-slate-600">
                <MapPin size={16} aria-hidden /> {pedido.deliveryAddress}
              </p>
            ) : null}
            {pedido.notes ? (
              <p className="text-slate-600">Notas: {pedido.notes}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={repetir}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-medium hover:bg-slate-50"
            >
              <RotateCcw size={16} aria-hidden /> Repetir pedido
            </button>
            {/* Mientras espera el pago online, se puede pagar de otra forma
                (SISTEMA-182). */}
            {pedido.status === "RECEIVED" &&
            (pedido.paymentStatus === "ESPERANDO_PAGO" ||
              pedido.paymentStatus === "ESPERANDO_CONFIRMACION") ? (
              <CambiarFormaDePago
                slug={slug}
                pedido={pedido}
                disponibles={contexto.portada.formasDePago?.disponibles}
                efectivo={contexto.portada.formasDePago?.efectivo}
                conCuentaCorriente={Boolean(
                  contexto.portada.user?.cuentaCorrienteHabilitada,
                )}
                onPedido={setPedido}
              />
            ) : null}
            {pedido.status === "RECEIVED" ? (
              <button
                type="button"
                disabled={cancelando}
                onClick={cancelar}
                className="inline-flex h-10 items-center rounded-xl border border-rose-200 px-3.5 text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
              >
                Cancelar pedido
              </button>
            ) : null}
          </div>
          {falla ? (
            <p role="alert" className="text-sm text-rose-700">
              {falla}
            </p>
          ) : null}
        </section>

        {conPago ? (
          // El pago, arriba a la derecha (en el celular, entre
          // el pedido y los productos).
          <aside className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {pedido.paymentMethod === "TRANSFER" ? (
              <PagoPorTransferencia
                slug={slug}
                pedido={pedido}
                onPedido={setPedido}
              />
            ) : (
              // Cobro online (SISTEMA-179): tarjeta o billetera, según el pedido.
              <PagoOnlinePedido
                slug={slug}
                pedido={pedido}
                tarjeta={contexto.portada.formasDePago?.tarjeta}
                email={contexto.portada.user?.email}
                onCambio={() => cargar(true)}
              />
            )}
          </aside>
        ) : null}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-start-1">
          <p className="border-b border-slate-100 px-4 py-3 font-semibold sm:px-5">
            Productos
          </p>
          <ul className="divide-y divide-slate-100">
            {pedido.items.map((item) => (
              <li
                key={item.productId}
                className="flex items-center gap-3 px-4 py-3 sm:px-5"
              >
                <FotoConFicha
                  contexto={contexto}
                  productId={item.productId}
                  name={item.productName}
                  hasImage
                  className="size-12 shrink-0 overflow-hidden rounded-lg border border-slate-100"
                />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-sm font-medium">
                    {item.productName}
                  </span>
                  <span className="text-xs text-slate-500">
                    {item.quantity} × {pesos(item.unitPriceMinor)}
                  </span>
                  {item.discountMinor !== "0" ? (
                    <span className="block text-xs font-medium text-emerald-700">
                      Oferta: -{pesos(item.discountMinor)}
                    </span>
                  ) : null}
                </span>
                <span className="text-sm font-bold tabular-nums">
                  {pesos(item.totalMinor)}
                </span>
              </li>
            ))}
          </ul>
          {pedido.ahorroMinor !== "0" || pedido.pagoConPuntos ? (
            <div className="space-y-1.5 border-t border-slate-200 px-4 py-3 text-sm font-medium sm:px-5">
              {pedido.ahorroMinor !== "0" ? (
                <p className="flex justify-between text-emerald-700">
                  <span>Ahorraste con ofertas</span>
                  <span className="tabular-nums">
                    -{pesos(pedido.ahorroMinor)}
                  </span>
                </p>
              ) : null}
              {pedido.pagoConPuntos ? (
                <p className="flex justify-between text-teal-800">
                  <span>
                    Puntos (
                    {pedido.pagoConPuntos.puntos.toLocaleString("es-AR")})
                  </span>
                  <span className="tabular-nums">
                    -{pesos(pedido.pagoConPuntos.descuentoMinor)}
                  </span>
                </p>
              ) : null}
            </div>
          ) : null}
          <p className="flex justify-between border-t border-slate-200 px-4 py-4 text-lg font-bold sm:px-5">
            <span>Total</span>
            <span className="tabular-nums">
              {pesos(pedido.pagoConPuntos?.aCobrarMinor ?? pedido.totalMinor)}
            </span>
          </p>
          {pedido.venta ? (
            // Pedido vendido (SISTEMA-129): la factura si se facturó; si no,
            // su comprobante.
            <div className="flex flex-wrap gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
              <Link
                to={rutaDelDocumento(
                  slug,
                  pedido.venta.saleId,
                  pedido.venta.factura ? "factura" : "interno",
                  pedido.id,
                )}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
              >
                {pedido.venta.factura ? (
                  <>
                    <ReceiptText size={15} aria-hidden /> Ver factura
                  </>
                ) : (
                  <>
                    <FileText size={15} aria-hidden /> Ver comprobante
                  </>
                )}
              </Link>
            </div>
          ) : null}
          {pedido.paymentMethod ? (
            <p className="border-t border-slate-200 px-4 py-3 text-sm text-slate-700 sm:px-5">
              Forma de pago:{" "}
              <span className="font-semibold">
                {NOMBRE_FORMA[pedido.paymentMethod]}
              </span>
            </p>
          ) : null}
          {pedido.pointsReserved &&
          !pedido.pagoConPuntos?.usados &&
          pedido.status !== "REJECTED" &&
          pedido.status !== "CANCELLED" ? (
            // Puntos apartados (SISTEMA-129): se descuentan al cobrarlo.
            <p className="border-t border-slate-200 px-4 py-3 text-sm text-teal-800 sm:px-5">
              Apartaste {pedido.pointsReserved.toLocaleString("es-AR")}{" "}
              {pedido.pointsReserved === 1 ? "punto" : "puntos"}: el local los
              descuenta cuando te cobra el pedido.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
