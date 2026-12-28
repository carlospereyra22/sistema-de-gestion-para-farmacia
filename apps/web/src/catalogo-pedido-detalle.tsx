import { useState } from "react";
import {
  ArrowLeft,
  Ban,
  Check,
  Gift,
  Info,
  MapPin,
  PackageCheck,
  ShoppingBag,
  Store,
  StickyNote,
  Truck,
  UserRound,
  Wallet,
} from "lucide-react";

import { Boton } from "./boton";
import {
  AvisoDeDetalle,
  Dato,
  Datos,
  FilaTotal,
  ProductosDeDetalle,
  RenglonDeDetalle,
  TotalFinal,
  VentanaDeDetalle,
} from "./detalle-piezas";
import { ComprobanteDelPedido } from "./comprobante-del-pedido";
import { readCashRegisterChoice } from "./lib/active-cash-register";
import {
  CLASES_TONO,
  ESTADOS_PEDIDO,
  numeroDePedido,
  pesos,
} from "./lib/catalogo-online";
import {
  marcarPagoRecibido,
  type DatosDeLaDecision,
  type DecisionPedido,
  type EstadoPedido,
  type PedidoDeLaFarmacia,
} from "./lib/catalogo-online-api";
import { linkDelMapa } from "./lib/catalogo-sucursales";
import {
  ayudaDelCobro,
  comoSePago,
  etiquetaDelCobro,
} from "./lib/cobro-online";
import { fechaYHora } from "./lib/finanzas";
import { useUnaVez } from "./lib/una-vez";
import {
  avisoDeEntrega,
  useComprobanteDelPedido,
} from "./lib/use-comprobante-del-pedido";
import {
  faltaElegirCuenta,
  useCuentasDelPago,
  type AccesoAlPago,
} from "./lib/use-cuentas-del-pago";
import {
  PagoPorTransferenciaFarmacia,
  SelectorDeCuenta,
} from "./pago-transferencia-farmacia";
import { ResolverRevision } from "./resolver-revision";

export const FORMA_DE_PAGO = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  ACCOUNT: "Cuenta corriente",
  CARD: "Tarjeta",
  MERCADO_PAGO: "Mercado Pago",
} as const;

/** Lo que se dice al terminar cada paso, al lado de los botones. */
const loQueSeHizo = (accion: DecisionPedido, datos: DatosDeLaDecision) =>
  accion === "confirmar"
    ? "Pedido confirmado: el cliente ya lo ve así. Cuando se lo entregues, volvé a abrirlo y marcalo entregado."
    : accion === "entregar"
      ? avisoDeEntrega(datos.factura)
      : "Pedido rechazado: el cliente ya lo ve así.";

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
      className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${CLASES_TONO[datos.tono]}`}
    >
      {datos[para]}
    </span>
  );
}

/**
 * Ventana con el detalle de un pedido del catálogo y las acciones de la
 * farmacia (SISTEMA-211). La usan la pestaña Pedidos del catálogo y la
 * pantalla Pedidos (SISTEMA-119). Los errores se ven acá adentro: la pantalla
 * queda tapada.
 */
export function DetallePedidoCatalogo({
  pedido,
  canManage,
  descuentaStock,
  onDecidir,
  acceso: accesoDeLaPantalla,
  onClose,
}: {
  pedido: PedidoDeLaFarmacia;
  canManage: boolean;
  descuentaStock: boolean;
  /** Si no se pudo, falla con el motivo. */
  onDecidir: (
    accion: DecisionPedido,
    datos?: DatosDeLaDecision,
  ) => Promise<void>;
  /** Comprobantes y «Pago recibido» de la transferencia (SISTEMA-179). */
  acceso?: AccesoAlPago;
  onClose: () => void;
}) {
  const [error, setError] = useState("");
  // Rechazar pide el motivo; entregar una transferencia sin controlar,
  // confirmar que ya se cobró (SISTEMA-179).
  const [paso, setPaso] = useState<"rechazar" | "cobro">();
  // Lo que se acaba de hacer: se avisa, y el botón que queda bajo el mouse es
  // «Listo», no el paso siguiente (SISTEMA-211, pedido del usuario).
  const [hecho, setHecho] = useState("");
  const [nota, setNota] = useState("");
  const [posicion, setPosicion] = useState("");
  const { enviando, unaVez } = useUnaVez();
  const acceso = accesoDeLaPantalla && {
    ...accesoDeLaPantalla,
    onError: setError,
  };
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
  const intentar = (accion: () => Promise<void>) =>
    void unaVez(async () => {
      setError("");
      try {
        await accion();
        setPaso(undefined);
      } catch (causa) {
        setError(causa instanceof Error ? causa.message : String(causa));
        // Si no se entregó, pudo cambiar con qué se factura.
        comprobante.releer();
      }
    });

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
  const decidir = async (accion: DecisionPedido, motivo?: string) => {
    const datos: DatosDeLaDecision =
      accion === "entregar"
        ? {
            factura: comprobante.paraEnviar(),
            // La misma caja en la que este equipo cobra en Ventas, si eligió una.
            cashRegisterId:
              (acceso &&
                pedido.branchId &&
                readCashRegisterChoice(
                  acceso.organizationId,
                  pedido.branchId,
                )) ||
              undefined,
          }
        : { nota: motivo };
    await onDecidir(accion, datos);
    setHecho(loQueSeHizo(accion, datos));
  };
  const elegirComprobante = (
    <ComprobanteDelPedido comprobante={comprobante} disabled={enviando} />
  );
  const entregarCobrado = async () => {
    if (elegirCuenta && acceso)
      acceso.onActualizado(
        await marcarPagoRecibido(
          acceso.token,
          acceso.organizationId,
          pedido,
          Number(posicion),
        ),
      );
    await decidir("entregar");
  };

  const entregado = pedido.status === "DELIVERED";
  const caido = pedido.status === "REJECTED" || pedido.status === "CANCELLED";
  const porResolver =
    pedido.status === "RECEIVED" || pedido.status === "CONFIRMED";
  const envio = pedido.delivery === "DELIVERY";
  const cobro = etiquetaDelCobro(pedido.paymentStatus);
  const medioOnline = comoSePago(pedido.pagoOnline);

  return (
    <VentanaDeDetalle
      icono={<ShoppingBag size={20} />}
      titulo={`Pedido ${numeroDePedido(pedido.number)}`}
      marcas={<EstadoPedidoEtiqueta estado={pedido.status} para="farmacia" />}
      subtitulo={`${fechaYHora(pedido.createdAt)} · Catálogo online`}
      onClose={onClose}
      pie={
        hecho && !paso ? (
          <div className="space-y-3">
            <AvisoDeDetalle
              tono="bien"
              role="status"
              icono={<Check size={16} aria-hidden />}
            >
              {hecho}
            </AvisoDeDetalle>
            <div className="flex justify-end">
              <Boton
                // El botón que se tocó ya no está: el foco sigue acá.
                autoFocus
                variante="primario"
                icono={<Check size={15} />}
                onClick={onClose}
              >
                Listo
              </Boton>
            </div>
          </div>
        ) : canManage && porResolver ? (
          paso === "cobro" ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-700">
                ¿Ya cobraste la transferencia de{" "}
                <strong className="font-semibold">
                  {pesos(
                    pedido.pagoConPuntos?.aCobrarMinor ?? pedido.totalMinor,
                  )}
                </strong>
                ? Al marcarlo entregado queda como pagado y se registra la
                venta.
              </p>
              {elegirCuenta ? (
                <SelectorDeCuenta
                  cuentas={cuentas}
                  posicion={posicion}
                  onPosicion={setPosicion}
                />
              ) : null}
              {elegirComprobante}
              <div className="flex flex-wrap justify-end gap-2">
                <Boton
                  icono={<ArrowLeft size={15} />}
                  disabled={enviando}
                  onClick={() => setPaso(undefined)}
                >
                  Volver
                </Boton>
                <Boton
                  variante="primario"
                  icono={<PackageCheck size={15} />}
                  disabled={enviando || (elegirCuenta && !posicion)}
                  onClick={() => intentar(entregarCobrado)}
                >
                  Sí, marcar entregado
                </Boton>
              </div>
            </div>
          ) : paso === "rechazar" ? (
            <div className="space-y-3">
              {pedido.paymentStatus === "PAGADO" && pedido.pagoOnline ? (
                // Rechazar un pedido pagado devuelve la plata (SISTEMA-179).
                <AvisoDeDetalle tono="atencion">
                  Se le devuelven {pesos(pedido.pagoOnline.amountMinor)} al
                  cliente por{" "}
                  {pedido.pagoOnline.proveedor === "MERCADO_PAGO"
                    ? "Mercado Pago"
                    : "el mismo medio"}
                  , desde la cuenta que cobró.
                </AvisoDeDetalle>
              ) : null}
              <label className="block text-sm text-slate-700">
                Motivo del rechazo (lo ve el cliente)
                <textarea
                  autoFocus
                  value={nota}
                  maxLength={300}
                  rows={2}
                  onChange={(event) => setNota(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
                />
              </label>
              <div className="flex flex-wrap justify-end gap-2">
                <Boton
                  icono={<ArrowLeft size={15} />}
                  disabled={enviando}
                  onClick={() => setPaso(undefined)}
                >
                  Volver
                </Boton>
                <Boton
                  variante="peligro"
                  icono={<Ban size={15} />}
                  disabled={enviando}
                  onClick={() => intentar(() => decidir("rechazar", nota))}
                >
                  Rechazar pedido
                </Boton>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {elegirComprobante}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Boton
                  variante="peligro"
                  icono={<Ban size={15} />}
                  disabled={enviando}
                  onClick={() => setPaso("rechazar")}
                  className="sm:mr-auto"
                >
                  Rechazar
                </Boton>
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
                    onClick={() => intentar(() => decidir("confirmar"))}
                  >
                    Confirmar pedido
                  </Boton>
                ) : (
                  <Boton
                    variante="primario"
                    icono={<PackageCheck size={15} />}
                    disabled={enviando}
                    onClick={() =>
                      transferenciaSinControlar
                        ? setPaso("cobro")
                        : intentar(() => decidir("entregar"))
                    }
                  >
                    Marcar entregado
                  </Boton>
                )}
              </div>
            </div>
          )
        ) : undefined
      }
    >
      {error ? (
        <AvisoDeDetalle tono="mal" role="alert">
          {error}
        </AvisoDeDetalle>
      ) : null}
      {pedido.decisionNote ? (
        <AvisoDeDetalle tono="mal" icono={<Ban size={16} aria-hidden />}>
          Motivo del rechazo: {pedido.decisionNote}
        </AvisoDeDetalle>
      ) : null}

      <Datos>
        <Dato icono={<UserRound size={16} />} titulo="Cliente">
          {pedido.customerName}
        </Dato>
        <Dato
          icono={envio ? <Truck size={16} /> : <Store size={16} />}
          titulo={envio ? "Envío a domicilio" : "Retira en"}
          detalle={
            envio ? (
              <>
                <span className="block">Desde {pedido.branchName}</span>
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
                    className="mt-0.5 inline-flex items-center gap-1 font-medium text-teal-700 underline-offset-2 hover:underline"
                  >
                    <MapPin size={13} aria-hidden /> Ver en el mapa
                  </a>
                ) : null}
              </>
            ) : null
          }
        >
          {envio
            ? (pedido.deliveryAddress ?? "Sin dirección")
            : pedido.branchName}
        </Dato>
        <Dato icono={<Wallet size={16} />} titulo="Forma de pago">
          {pedido.paymentMethod
            ? FORMA_DE_PAGO[pedido.paymentMethod]
            : "Se cobra en Ventas"}
        </Dato>
      </Datos>

      {pedido.notes ? (
        <AvisoDeDetalle
          tono="neutro"
          icono={<StickyNote size={16} aria-hidden />}
        >
          <span className="font-semibold text-slate-700">Notas: </span>
          {pedido.notes}
        </AvisoDeDetalle>
      ) : null}

      <ProductosDeDetalle
        label="Productos del pedido"
        renglones={pedido.items.length}
        unidades={pedido.items.reduce((suma, item) => suma + item.quantity, 0)}
        totales={
          <>
            {pedido.ahorroMinor !== "0" ? (
              <FilaTotal que="Ahorro por ofertas" ahorro>
                −{pesos(pedido.ahorroMinor)}
              </FilaTotal>
            ) : null}
            {pedido.pagoConPuntos ? (
              <FilaTotal
                que={`Puntos (${pedido.pagoConPuntos.puntos.toLocaleString("es-AR")})`}
                ahorro
              >
                −{pesos(pedido.pagoConPuntos.descuentoMinor)}
              </FilaTotal>
            ) : null}
            <TotalFinal vigente={!caido}>
              {pesos(pedido.pagoConPuntos?.aCobrarMinor ?? pedido.totalMinor)}
            </TotalFinal>
          </>
        }
      >
        {pedido.items.map((item) => {
          const conOferta = item.discountMinor !== "0";
          return (
            <RenglonDeDetalle
              key={item.productId}
              nombre={item.productName}
              cantidad={item.quantity}
              unitario={pesos(item.unitPriceMinor)}
              importe={pesos(item.totalMinor)}
              antes={
                conOferta
                  ? pesos(BigInt(item.totalMinor) + BigInt(item.discountMinor))
                  : undefined
              }
              debajo={
                conOferta ? (
                  <span className="font-medium text-rose-700">
                    Oferta: −{pesos(item.discountMinor)}
                  </span>
                ) : null
              }
            />
          );
        })}
      </ProductosDeDetalle>

      {cobro ? (
        // Cobro online (SISTEMA-179): aparte del estado del pedido.
        <AvisoDeDetalle tono={cobro.tono}>
          <p className="font-semibold">
            {cobro.texto}
            {medioOnline ? ` · ${medioOnline}` : ""}
          </p>
          {pedido.pagoOnline?.pagadoMinor &&
          pedido.pagoOnline.pagadoMinor !== pedido.pagoOnline.amountMinor ? (
            <p className="text-xs">
              El cliente pagó {pesos(pedido.pagoOnline.pagadoMinor)} con el
              interés de las cuotas; a tu cuenta entran{" "}
              {pesos(pedido.pagoOnline.amountMinor)}.
            </p>
          ) : null}
          <p className="text-xs">{ayudaDelCobro(pedido.paymentStatus)}</p>
          {/* Sin esto el cobro quedaba trabado para siempre (SISTEMA-182). */}
          {pedido.paymentStatus === "REVISAR" && canManage && acceso ? (
            <div className="pt-1">
              <ResolverRevision pedido={pedido} acceso={acceso} />
            </div>
          ) : null}
        </AvisoDeDetalle>
      ) : null}
      {pedido.paymentMethod === "TRANSFER" && acceso ? (
        <PagoPorTransferenciaFarmacia
          pedido={pedido}
          canManage={canManage}
          acceso={acceso}
        />
      ) : null}
      {pedido.pointsReserved && !caido && !pedido.pagoConPuntos?.usados ? (
        // Puntos apartados (SISTEMA-129): se descuentan en la venta.
        <AvisoDeDetalle tono="marca" icono={<Gift size={16} aria-hidden />}>
          El cliente apartó {pedido.pointsReserved.toLocaleString("es-AR")}{" "}
          {pedido.pointsReserved === 1 ? "punto" : "puntos"}:{" "}
          {pedido.paymentMethod
            ? "se descuentan al entregarlo."
            : "al cobrarlo en Ventas, elegí el cliente y este pedido para descontarlos."}
        </AvisoDeDetalle>
      ) : null}
      {caido ? null : (
        <p className="flex items-start gap-2 text-xs text-slate-500">
          <Info size={14} aria-hidden className="mt-px shrink-0" />
          {pedido.paymentMethod
            ? // Con forma de pago, entregar registra la venta (SISTEMA-129).
              entregado
              ? "Al entregarlo se registró la venta: está en Ventas con su cobro."
              : pedido.paymentMethod === "ACCOUNT"
                ? "Al marcarlo entregado se registra la venta y se suma a la cuenta corriente del cliente. Descuenta el stock."
                : "Al marcarlo entregado se registra la venta: el cobro entra a la caja abierta o, si no hay, queda en Cobros pendientes. Descuenta el stock."
            : pedido.stockDeducted
              ? "El stock de este pedido se descontó al entregarlo."
              : entregado
                ? "Se entregó sin descontar stock: registrá la venta en Ventas."
                : descuentaStock
                  ? "Al marcarlo entregado se descuenta el stock de la sucursal. No pasa por caja."
                  : "No descuenta stock ni pasa por caja: cuando lo entregues, registrá la venta en Ventas."}
        </p>
      )}
    </VentanaDeDetalle>
  );
}
