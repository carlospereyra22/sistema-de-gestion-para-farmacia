import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Ban,
  Check,
  MapPin,
  PackageCheck,
  RefreshCw,
  Store,
  Truck,
} from "lucide-react";

import { Boton } from "./boton";
import { ComprobanteDelPedido } from "./comprobante-del-pedido";
import { useComprobanteDelPedido } from "./lib/use-comprobante-del-pedido";
import { ProductFilterSelect } from "./product-filter-select";
import { ResolverRevision } from "./resolver-revision";
import {
  recordarRespuesta,
  ultimaRespuesta,
  useEnPantalla,
} from "./lib/en-pantalla";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { readCashRegisterChoice } from "./lib/active-cash-register";
import { linkDelMapa } from "./lib/catalogo-sucursales";
import {
  PagoPorTransferenciaFarmacia,
  SelectorDeCuenta,
} from "./pago-transferencia-farmacia";
import {
  faltaElegirCuenta,
  useCuentasDelPago,
  type AccesoAlPago,
} from "./lib/use-cuentas-del-pago";

import {
  decidirPedido,
  getPedidosCatalogo,
  marcarPagoRecibido,
  marcarPedidosVistos,
  type DecisionPedido,
  type DatosDeLaDecision,
  type EstadoPedido,
  type PedidoDeLaFarmacia,
} from "./lib/catalogo-online-api";
import {
  empezarVisita,
  esPedidoNuevo,
  terminarVisita,
} from "./lib/pedidos-catalogo-sin-ver";
import {
  CLASES_TONO,
  ESTADOS_PEDIDO,
  numeroDePedido,
  pesos,
} from "./lib/catalogo-online";
import {
  ayudaDelCobro,
  comoSePago,
  etiquetaDelCobro,
} from "./lib/cobro-online";
import { SinRespuesta } from "./sin-respuesta";

const FILTROS: { id: EstadoPedido | ""; label: string }[] = [
  { id: "", label: "Todos" },
  { id: "RECEIVED", label: "Por confirmar" },
  { id: "CONFIRMED", label: "Confirmados" },
  { id: "DELIVERED", label: "Entregados" },
  { id: "REJECTED", label: "Rechazados" },
  { id: "CANCELLED", label: "Cancelados" },
];

const fecha = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));

const FORMA_DE_PAGO = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  ACCOUNT: "Cuenta corriente",
  CARD: "Tarjeta",
  MERCADO_PAGO: "Mercado Pago",
} as const;

const TONO_COBRO = {
  bien: "bg-emerald-50 text-emerald-800",
  atencion: "bg-amber-50 text-amber-900",
  mal: "bg-rose-50 text-rose-800",
  neutro: "bg-slate-50 text-slate-600",
};

export function EstadoPedidoEtiqueta({
  estado,
  para,
}: {
  estado: EstadoPedido;
  para: "farmacia" | "cliente";
}) {
  const datos = ESTADOS_PEDIDO[estado];
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${CLASES_TONO[datos.tono]}`}
    >
      {datos[para]}
    </span>
  );
}

/** Pedidos que llegan del catálogo online (SISTEMA-107). */
export function CatalogoPedidos({
  token,
  organizationId,
  branches = [],
  canManage,
  pedidoInicial,
  onError,
}: {
  token: string;
  organizationId: string;
  /** Sus sucursales (SISTEMA-173): con más de una, se puede filtrar. */
  branches?: { id: string; name: string }[];
  canManage: boolean;
  /** Pedido para abrir al entrar (SISTEMA-182, «Ver pedido»). */
  pedidoInicial?: string;
  onError: (message: string) => void;
}) {
  const memoria = useMemoriaDePantallas();
  const [filtro, setFiltro] = useEnPantalla<EstadoPedido | "">(
    "pedidos-catalogo.estado",
    "",
  );
  const [sucursal, setSucursal] = useEnPantalla(
    "pedidos-catalogo.sucursal",
    "",
  );
  const consulta = JSON.stringify([filtro, sucursal]);
  const [anterior] = useState(() =>
    ultimaRespuesta<Awaited<ReturnType<typeof getPedidosCatalogo>>>(
      memoria,
      "pedidos-catalogo",
      consulta,
    ),
  );
  const variasSucursales = branches.length > 1;
  const [pedidos, setPedidos] = useState<PedidoDeLaFarmacia[]>(
    anterior?.items ?? [],
  );
  const [recibidos, setRecibidos] = useState(anterior?.recibidos ?? 0);
  const [elegido, setElegido] = useEnPantalla<string | undefined>(
    pedidoInicial ? undefined : "pedidos-catalogo.elegido",
    pedidoInicial,
  );
  const [cargando, setCargando] = useState(true);
  // Con qué filtro se trajo lo que se ve: «No hay pedidos» queda quieto
  // mientras se actualiza o se cambia de filtro (SISTEMA-194).
  const [traidos, setTraidos] = useState(anterior ? filtro : undefined);
  const turno = useRef(0);
  const [descuentaStock, setDescuentaStock] = useState(
    anterior?.descuentaStock ?? false,
  );
  // Pedidos sin ver (SISTEMA-132, como DRO-12 de la droguería): entrar los
  // marca como vistos y los que llegaron desde la visita anterior se ven un
  // momento como "Nuevo".
  const [nuevosDesde, setNuevosDesde] = useState<string | null>(null);
  useEffect(() => {
    let vigente = true;
    const marcar = () => marcarPedidosVistos(token, organizationId);
    void empezarVisita(marcar).then((desde) => {
      if (vigente) setNuevosDesde(desde);
    });
    return () => {
      vigente = false;
      terminarVisita(marcar);
    };
  }, [token, organizationId]);

  // En segundo plano no muestra "cargando": sólo trae lo nuevo.
  const cargar = useCallback(
    async (silencioso = false) => {
      // Si se cambia de filtro antes de que conteste, vale lo último pedido.
      const solicitud = ++turno.current;
      if (!silencioso) setCargando(true);
      try {
        const datos = await getPedidosCatalogo(
          token,
          organizationId,
          filtro || undefined,
          sucursal || undefined,
        );
        if (turno.current !== solicitud) return;
        recordarRespuesta(memoria, "pedidos-catalogo", consulta, datos);
        setPedidos(datos.items);
        setTraidos(filtro);
        setRecibidos(datos.recibidos);
        setDescuentaStock(datos.descuentaStock);
      } catch (cause) {
        if (!silencioso && turno.current === solicitud)
          onError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (turno.current === solicitud) setCargando(false);
      }
    },
    [token, organizationId, filtro, sucursal, onError, memoria, consulta],
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Los pedidos nuevos aparecen solos, sin recargar la pantalla.
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === "visible") void cargar(true);
    }, 20_000);
    return () => window.clearInterval(intervalo);
  }, [cargar]);

  const pedido = pedidos.find(({ id }) => id === elegido);

  const actualizar = (nuevo: PedidoDeLaFarmacia) => {
    setPedidos((lista) =>
      lista.map((item) => (item.id === nuevo.id ? nuevo : item)),
    );
    const anterior = pedidos.find((item) => item.id === nuevo.id);
    if (anterior?.status === "RECEIVED" && nuevo.status !== "RECEIVED")
      setRecibidos((cantidad) => Math.max(0, cantidad - 1));
  };

  return (
    <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <section className="flex min-h-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {FILTROS.map(({ id, label }) => (
            <button
              key={id || "todos"}
              type="button"
              aria-pressed={filtro === id}
              onClick={() => setFiltro(id)}
              className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                filtro === id
                  ? "border-teal-600 bg-teal-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {label}
              {id === "RECEIVED" && recibidos > 0 ? (
                <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-slate-900">
                  {recibidos}
                </span>
              ) : null}
            </button>
          ))}
          {variasSucursales ? (
            <div className="w-56">
              <ProductFilterSelect
                compact
                label="Sucursal"
                value={sucursal}
                icon={<Store size={16} aria-hidden />}
                options={[
                  { value: "", label: "Todas" },
                  ...branches.map((b) => ({ value: b.id, label: b.name })),
                ]}
                onChange={setSucursal}
              />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => void cargar()}
            aria-label="Actualizar pedidos"
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={15} aria-hidden /> Actualizar
          </button>
        </div>
        <div
          data-posicion="pedidos-del-catalogo"
          className="min-h-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-white"
        >
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">#</th>
                <th className="px-4 py-2.5 font-medium">Cliente</th>
                <th className="px-4 py-2.5 text-right font-medium">Total</th>
                <th className="px-4 py-2.5 font-medium">Entrega</th>
                <th className="px-4 py-2.5 font-medium">Estado</th>
                <th className="px-4 py-2.5 font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => setElegido(item.id)}
                  aria-selected={item.id === elegido}
                  className={`cursor-pointer border-t border-slate-100 ${
                    item.id === elegido ? "bg-teal-50" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="px-4 py-3 font-mono text-slate-500">
                    {numeroDePedido(item.number)}
                    {esPedidoNuevo(item, nuevosDesde) ? (
                      <span
                        className="pedido-nuevo ml-2 rounded-full border border-marca-908 bg-marca-970 px-1.5 py-px font-sans text-[11px] font-semibold text-marca-535"
                        title="Llegó desde la última vez que entraste"
                      >
                        Nuevo
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {item.customerName}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                    {pesos(item.totalMinor)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.delivery === "DELIVERY" ? "Envío" : "Retiro"}
                    {variasSucursales ? (
                      <span className="block text-xs text-slate-500">
                        {item.branchName}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <EstadoPedidoEtiqueta
                      estado={item.status}
                      para="farmacia"
                    />
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {fecha(item.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!pedidos.length && traidos === undefined && !cargando ? (
            <p className="p-8 text-center">
              <SinRespuesta onReintentar={() => void cargar()} />
            </p>
          ) : null}
          {!pedidos.length && traidos !== undefined ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {traidos === "RECEIVED"
                ? "No hay pedidos por confirmar."
                : "No hay pedidos para mostrar."}
            </p>
          ) : null}
        </div>
      </section>
      {pedido ? (
        <DetallePedidoCatalogo
          key={pedido.id}
          pedido={pedido}
          canManage={canManage}
          descuentaStock={descuentaStock}
          onDecidir={async (accion, datos) => {
            try {
              actualizar(
                await decidirPedido(
                  token,
                  organizationId,
                  pedido,
                  accion,
                  datos,
                ),
              );
            } catch (cause) {
              onError(cause instanceof Error ? cause.message : String(cause));
              void cargar();
            }
          }}
          acceso={{
            token,
            organizationId,
            onActualizado: actualizar,
            onError,
          }}
        />
      ) : (
        <aside className="hidden rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 xl:block">
          {/* A media pantalla: centrado en el recuadro, que es tan alto como la
              lista, no se veía. */}
          <p className="sticky top-[40vh]">
            Elegí un pedido para ver el detalle.
          </p>
        </aside>
      )}
    </div>
  );
}

/**
 * Detalle de un pedido del catálogo con las acciones de la farmacia. Lo usa
 * la pestaña Pedidos del catálogo (panel al costado) y la pantalla Pedidos
 * (SISTEMA-119), dentro de un diálogo (`enDialogo`).
 */
export function DetallePedidoCatalogo({
  pedido,
  canManage,
  descuentaStock,
  enDialogo = false,
  onDecidir,
  acceso,
}: {
  pedido: PedidoDeLaFarmacia;
  canManage: boolean;
  descuentaStock: boolean;
  enDialogo?: boolean;
  onDecidir: (
    accion: DecisionPedido,
    datos?: DatosDeLaDecision,
  ) => Promise<void>;
  /** Comprobantes y «Pago recibido» de la transferencia (SISTEMA-179). */
  acceso?: AccesoAlPago;
}) {
  const [enviando, setEnviando] = useState(false);
  const [rechazando, setRechazando] = useState(false);
  // Entregar una transferencia sin controlar pide confirmarlo (SISTEMA-179).
  const [confirmandoCobro, setConfirmandoCobro] = useState(false);
  const [nota, setNota] = useState("");
  // Factura o comprobante interno, sólo si entregarlo registra la venta
  // (SISTEMA-207). Lo ya cobrado por internet propone factura, como el QR.
  const comprobante = useComprobanteDelPedido({
    token: acceso?.token,
    organizationId: acceso?.organizationId,
    modulo: "catalogo-online",
    pedidoId:
      canManage && pedido.status === "CONFIRMED" && pedido.paymentMethod
        ? pedido.id
        : null,
    propuesto: pedido.pagoOnline ? "INVOICE" : "INTERNAL",
  });
  /** La misma caja en la que este equipo cobra en Ventas, si eligió una. */
  const cajaDelEquipo = () =>
    (acceso &&
      pedido.branchId &&
      readCashRegisterChoice(acceso.organizationId, pedido.branchId)) ||
    undefined;
  const decidir = async (accion: DecisionPedido, nota?: string) => {
    setEnviando(true);
    try {
      await onDecidir(accion, {
        nota,
        ...(accion === "entregar"
          ? {
              factura: comprobante.paraEnviar(),
              cashRegisterId: cajaDelEquipo(),
            }
          : {}),
      });
      setRechazando(false);
      setConfirmandoCobro(false);
    } finally {
      setEnviando(false);
      // Si no se entregó, pudo cambiar con qué se factura.
      comprobante.releer();
    }
  };
  const transferenciaSinControlar =
    pedido.paymentMethod === "TRANSFER" && !pedido.paymentConfirmedAt;
  // Al entregar una transferencia sin cuenta indicada y con varias cuentas,
  // se elige en cuál llegó: primero «Pago recibido» y después la entrega.
  const cuentas = useCuentasDelPago(
    acceso,
    canManage && transferenciaSinControlar && !pedido.cuentaTransferida,
  );
  const elegirCuenta =
    transferenciaSinControlar && faltaElegirCuenta(pedido, cuentas);
  const [posicion, setPosicion] = useState("");
  const entregarCobrado = async () => {
    if (elegirCuenta && acceso) {
      setEnviando(true);
      try {
        acceso.onActualizado(
          await marcarPagoRecibido(
            acceso.token,
            acceso.organizationId,
            pedido,
            Number(posicion),
          ),
        );
      } catch (causa) {
        acceso.onError(causa instanceof Error ? causa.message : String(causa));
        setEnviando(false);
        return;
      }
    }
    await decidir("entregar");
  };
  return (
    <aside
      className={
        enDialogo
          ? "flex flex-col gap-4"
          : "flex min-h-0 flex-col gap-4 overflow-auto rounded-xl border border-slate-200 bg-white p-5"
      }
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Pedido</p>
          <h2 className="text-xl font-semibold text-slate-900">
            {numeroDePedido(pedido.number)}
          </h2>
          <p className="text-sm text-slate-600">
            {pedido.customerName} · {fecha(pedido.createdAt)}
          </p>
        </div>
        <EstadoPedidoEtiqueta estado={pedido.status} para="farmacia" />
      </header>
      <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
        <p className="flex items-center gap-2 font-medium">
          {pedido.delivery === "DELIVERY" ? (
            <Truck size={16} aria-hidden />
          ) : (
            <Store size={16} aria-hidden />
          )}
          {pedido.delivery === "DELIVERY"
            ? `Envío a domicilio desde ${pedido.branchName}`
            : `Retira en ${pedido.branchName}`}
        </p>
        {pedido.deliveryAddress ? (
          <p className="mt-1 flex flex-wrap items-center gap-2 text-slate-600">
            <MapPin size={15} aria-hidden /> {pedido.deliveryAddress}
            {/* El punto que marcó el cliente (SISTEMA-173). */}
            {pedido.deliveryLatitude != null &&
            pedido.deliveryLongitude != null ? (
              <a
                href={linkDelMapa(
                  pedido.deliveryLatitude,
                  pedido.deliveryLongitude,
                )}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-teal-700 underline-offset-2 hover:underline"
              >
                Ver en el mapa
              </a>
            ) : null}
          </p>
        ) : null}
        {pedido.notes ? (
          <p className="mt-2 text-slate-600">
            <span className="font-medium text-slate-700">Notas: </span>
            {pedido.notes}
          </p>
        ) : null}
      </div>
      <ul className="divide-y divide-slate-100 text-sm">
        {pedido.items.map((item) => (
          <li key={item.productId} className="flex justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block text-slate-800">{item.productName}</span>
              <span className="text-xs text-slate-500">
                {item.quantity} × {pesos(item.unitPriceMinor)}
              </span>
              {item.discountMinor !== "0" ? (
                <span className="block text-xs font-medium text-emerald-700">
                  Oferta: -{pesos(item.discountMinor)}
                </span>
              ) : null}
            </span>
            <span className="font-medium tabular-nums text-slate-900">
              {pesos(item.totalMinor)}
            </span>
          </li>
        ))}
      </ul>
      {pedido.ahorroMinor !== "0" ? (
        <p className="flex justify-between border-t border-slate-200 pt-3 text-sm text-emerald-700">
          <span>Ahorro por ofertas</span>
          <span className="tabular-nums">-{pesos(pedido.ahorroMinor)}</span>
        </p>
      ) : null}
      <p className="flex justify-between border-t border-slate-200 pt-3 text-base font-semibold text-slate-900">
        <span>Total</span>
        <span className="tabular-nums">{pesos(pedido.totalMinor)}</span>
      </p>
      {pedido.paymentMethod ? (
        <p className="flex justify-between text-sm text-slate-600">
          <span>Forma de pago</span>
          <span className="font-semibold text-slate-900">
            {FORMA_DE_PAGO[pedido.paymentMethod]}
          </span>
        </p>
      ) : null}
      {etiquetaDelCobro(pedido.paymentStatus) ? (
        // Cobro online (SISTEMA-179): aparte del estado del pedido.
        <div
          className={`rounded-lg p-2.5 text-xs ${TONO_COBRO[etiquetaDelCobro(pedido.paymentStatus)!.tono]}`}
        >
          <p className="text-sm font-semibold">
            {etiquetaDelCobro(pedido.paymentStatus)!.texto}
            {comoSePago(pedido.pagoOnline)
              ? ` · ${comoSePago(pedido.pagoOnline)}`
              : ""}
          </p>
          {pedido.pagoOnline?.pagadoMinor &&
          pedido.pagoOnline.pagadoMinor !== pedido.pagoOnline.amountMinor ? (
            <p>
              El cliente pagó {pesos(pedido.pagoOnline.pagadoMinor)} con el
              interés de las cuotas; a tu cuenta entran{" "}
              {pesos(pedido.pagoOnline.amountMinor)}.
            </p>
          ) : null}
          <p>{ayudaDelCobro(pedido.paymentStatus)}</p>
          {/* Sin esto el cobro quedaba trabado para siempre (SISTEMA-182). */}
          {pedido.paymentStatus === "REVISAR" && canManage && acceso ? (
            <div className="pt-1">
              <ResolverRevision pedido={pedido} acceso={acceso} />
            </div>
          ) : null}
        </div>
      ) : null}
      {pedido.paymentMethod === "TRANSFER" && acceso ? (
        <PagoPorTransferenciaFarmacia
          pedido={pedido}
          canManage={canManage}
          acceso={acceso}
        />
      ) : null}
      {pedido.pointsReserved ? (
        // Puntos apartados (SISTEMA-129): se descuentan en la venta.
        <p className="rounded-lg bg-teal-50 p-2.5 text-xs text-teal-900">
          El cliente apartó {pedido.pointsReserved.toLocaleString("es-AR")}{" "}
          {pedido.pointsReserved === 1 ? "punto" : "puntos"}:{" "}
          {pedido.paymentMethod
            ? "se descuentan al entregarlo."
            : "al cobrarlo en Ventas, elegí el cliente y este pedido para descontarlos."}
        </p>
      ) : null}
      {pedido.paymentMethod ? (
        // Con forma de pago, entregar registra la venta (SISTEMA-129).
        <p
          className={`rounded-lg p-2.5 text-xs ${
            pedido.status === "DELIVERED"
              ? "bg-emerald-50 text-emerald-800"
              : "bg-slate-50 text-slate-600"
          }`}
        >
          {pedido.status === "DELIVERED"
            ? "Al entregarlo se registró la venta: está en Ventas con su cobro."
            : pedido.paymentMethod === "ACCOUNT"
              ? "Al marcarlo entregado se registra la venta y se suma a la cuenta corriente del cliente. Descuenta el stock."
              : "Al marcarlo entregado se registra la venta: el cobro entra a la caja abierta o, si no hay, queda en Cobros pendientes. Descuenta el stock."}
        </p>
      ) : (
        <p
          className={`rounded-lg p-2.5 text-xs ${
            pedido.stockDeducted
              ? "bg-emerald-50 text-emerald-800"
              : "bg-slate-50 text-slate-600"
          }`}
        >
          {pedido.stockDeducted
            ? "El stock de este pedido se descontó al entregarlo."
            : pedido.status === "DELIVERED"
              ? "Se entregó sin descontar stock: registrá la venta en Ventas."
              : descuentaStock
                ? "Al marcarlo entregado se descuenta el stock de la sucursal. No pasa por caja."
                : "No descuenta stock ni pasa por caja: cuando lo entregues, registrá la venta en Ventas."}
        </p>
      )}
      {pedido.decisionNote ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
          Motivo del rechazo: {pedido.decisionNote}
        </p>
      ) : null}
      {canManage ? (
        <div className="mt-auto flex flex-col gap-2">
          {!rechazando && (
            <ComprobanteDelPedido
              comprobante={comprobante}
              disabled={enviando}
            />
          )}
          {confirmandoCobro ? (
            <div className="flex flex-col gap-2 rounded-lg bg-amber-50 p-3">
              <p className="text-sm text-amber-900">
                ¿Ya cobraste la transferencia de {pesos(pedido.totalMinor)}? Al
                marcarlo entregado queda como pagado y se registra la venta.
              </p>
              {elegirCuenta ? (
                <SelectorDeCuenta
                  cuentas={cuentas}
                  posicion={posicion}
                  onPosicion={setPosicion}
                />
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Boton
                  icono={<ArrowLeft size={15} />}
                  onClick={() => setConfirmandoCobro(false)}
                >
                  Volver
                </Boton>
                <Boton
                  variante="primario"
                  icono={<PackageCheck size={15} />}
                  disabled={enviando || (elegirCuenta && !posicion)}
                  onClick={() => void entregarCobrado()}
                >
                  Sí, marcar entregado
                </Boton>
              </div>
            </div>
          ) : rechazando ? (
            <div className="flex flex-col gap-2">
              {pedido.paymentStatus === "PAGADO" && pedido.pagoOnline ? (
                // Rechazar un pedido pagado devuelve la plata (SISTEMA-179).
                <p className="rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900">
                  Se le devuelven {pesos(pedido.pagoOnline.amountMinor)} al
                  cliente por{" "}
                  {pedido.pagoOnline.proveedor === "MERCADO_PAGO"
                    ? "Mercado Pago"
                    : "el mismo medio"}
                  , desde la cuenta que cobró.
                </p>
              ) : null}
              <label className="text-sm font-medium text-slate-700">
                Motivo (lo ve el cliente)
                <textarea
                  value={nota}
                  maxLength={300}
                  onChange={(event) => setNota(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm"
                  rows={2}
                />
              </label>
              <div className="flex flex-wrap justify-end gap-2">
                <Boton
                  icono={<ArrowLeft size={15} />}
                  onClick={() => setRechazando(false)}
                >
                  Volver
                </Boton>
                <Boton
                  variante="peligro"
                  icono={<Ban size={15} />}
                  disabled={enviando}
                  onClick={() => void decidir("rechazar", nota)}
                >
                  Rechazar pedido
                </Boton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              {pedido.status === "RECEIVED" || pedido.status === "CONFIRMED" ? (
                <Boton
                  variante="peligro"
                  icono={<Ban size={15} />}
                  disabled={enviando}
                  onClick={() => setRechazando(true)}
                >
                  Rechazar
                </Boton>
              ) : null}
              {pedido.status === "RECEIVED" ? (
                <Boton
                  variante="primario"
                  icono={<Check size={15} />}
                  // Se paga al enviarlo (SISTEMA-179): se confirma ya pagado.
                  disabled={
                    enviando ||
                    pedido.paymentStatus === "ESPERANDO_PAGO" ||
                    pedido.paymentStatus === "REVISAR"
                  }
                  onClick={() => void decidir("confirmar")}
                >
                  Confirmar pedido
                </Boton>
              ) : null}
              {pedido.status === "CONFIRMED" ? (
                <Boton
                  variante="primario"
                  icono={<PackageCheck size={15} />}
                  disabled={enviando}
                  onClick={() =>
                    transferenciaSinControlar
                      ? setConfirmandoCobro(true)
                      : void decidir("entregar")
                  }
                >
                  Marcar entregado
                </Boton>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </aside>
  );
}
