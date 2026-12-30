import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BadgePercent,
  Ban,
  Banknote,
  CreditCard,
  FileText,
  Info,
  Printer,
  ReceiptText,
  RotateCcw,
  UserRound,
  Wallet,
  WifiOff,
  X,
} from "lucide-react";
import type { SaleFiscalCapabilities } from "@gestion/contracts";

import { Ayuda } from "./ayuda";
import { Boton } from "./boton";
import {
  AvisoDeDetalle,
  Dato,
  Datos,
  FilaTotal,
  Marca,
  ProductosDeDetalle,
  RenglonDeDetalle,
  TotalFinal,
  VentanaDeDetalle,
} from "./detalle-piezas";
import { EnviarAArca } from "./enviar-a-arca";
import { FilaConLlave } from "./fila-con-llave";
import { IconoMercadoPago } from "./icono-mercado-pago";
import { requeueSaleInvoice, type Sale } from "./lib/api";
import { cobroDeVenta, vuelvePorQuienCobro } from "./lib/cobro-de-venta";
import {
  descuentosDeRenglon,
  descuentosDeVenta,
  ofertasDeProducto,
} from "./lib/descuentos-venta";
import { fechaYHora, pesos } from "./lib/finanzas";
import type { VentaDelHistorial } from "./lib/historial-con-pendientes";
import { aQueSeSuma } from "./lib/nota-debito";
import { facturaRechazada, numeroDeVenta } from "./lib/numero-venta";
import type { ClienteAFacturar } from "./lib/sale-fiscal-options";
import { useTaparDetalle } from "./lib/tapar-detalle";
import { useUnaVez } from "./lib/una-vez";
import { NotaCreditoBoton } from "./nota-credito-dialogo";
import { NotaDebitoBoton } from "./nota-debito-dialogo";
import { ReintentarFactura } from "./reintentar-factura";
import {
  DescuentoDeRenglonDetalle,
  OfertasDeVentaDetalle,
} from "./sale-detail-offers";
import { field, PayableDialog } from "./supplier-payables/dialog";
import { TooltipFlotante } from "./tooltip-flotante";

const MEDIOS = {
  CASH: { nombre: "Efectivo", Icono: Banknote },
  CARD: { nombre: "Tarjeta", Icono: CreditCard },
  TRANSFER: { nombre: "Transferencia", Icono: ArrowLeftRight },
  ACCOUNT: { nombre: "Cuenta corriente", Icono: Wallet },
  OTHER: { nombre: "Otro", Icono: Wallet },
  MERCADO_PAGO: { nombre: "Mercado Pago", Icono: IconoMercadoPago },
};

/** Lo que el catálogo de la PC sabe del producto, si lo tiene cargado. */
type ProductoLocal = { name?: string; code?: string };

/**
 * Detalle de una venta del historial (SISTEMA-211), con el mismo molde que el
 * de una nota de crédito: los datos arriba, los productos con su total al pie
 * y las acciones abajo.
 */
export function DetalleDeVenta({
  token,
  organizationId,
  branchId,
  sale,
  cliente,
  origen,
  producto,
  capabilities,
  puedeAnular,
  puedeDevolver,
  puedeDebitar,
  puedeFiar,
  onAnular,
  onCreditNote,
  onRetryInvoice,
  onInvoiced,
  onPrint,
  onVerComprobante,
  onClose,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  sale: VentaDelHistorial;
  /** Sin cliente, la venta fue a público general. */
  cliente?: ClienteAFacturar;
  /** De dónde vino: «Mostrador», «Catálogo online · Pedido #12». */
  origen: string;
  producto: (productId: string | null) => ProductoLocal | undefined;
  capabilities?: SaleFiscalCapabilities | null;
  puedeAnular: boolean;
  puedeDevolver: boolean;
  /** Cobrar conceptos a mano y a cuenta: hacen falta para la nota de débito. */
  puedeDebitar: boolean;
  puedeFiar: boolean;
  /** Devuelve el aviso de lo que pasó; si no se pudo, falla con el motivo. */
  onAnular: (motivo: string, devolverMercadoPago?: boolean) => Promise<string>;
  onCreditNote: () => void;
  onRetryInvoice: () => void;
  onInvoiced: () => void;
  onPrint: () => void;
  /** Abre el comprobante de otra venta: el de una nota de débito. */
  onVerComprobante: (saleId: string, interna: boolean) => void;
  onClose: () => void;
}) {
  const [abierto, setAbierto] = useState<"anular" | "reintentar">();
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  // Recién anulada: no vuelve a decir «Confirmada» hasta que llega la página.
  const [anulada, setAnulada] = useState(false);
  const vigente = sale.status === "COMPLETED" && !anulada;
  const porEnviar = Boolean(sale.porEnviar);
  const numero = numeroDeVenta(sale);
  const esFactura = sale.documentType === "INVOICE";
  // Un cargo sumado a otra venta: se guarda como una más (SISTEMA-207).
  const debitaA = sale.notaDeDebitoDe;
  const comprobante = debitaA ? "nota de débito" : "factura";
  // Quedaría cobrado un cargo de una venta que ya no existe.
  const conNotaInterna = !esFactura && Boolean(sale.notasDebito);
  const rechazada = vigente && Boolean(facturaRechazada(sale));
  const cobro = cobroDeVenta(sale);
  const unMedio = cobro.partes.length === 1 ? cobro.partes[0] : undefined;
  const IconoDelCobro = unMedio ? MEDIOS[unMedio.method].Icono : Wallet;
  const descuentos = descuentosDeVenta(sale.items);
  const unidades = sale.items.reduce((suma, item) => suma + item.quantity, 0);
  const reenviada = () => {
    setAviso(
      `Se volvió a enviar la ${comprobante} a ARCA. El estado se actualiza solo.`,
    );
    onRetryInvoice();
  };
  // Una nota de débito sale a nombre de quien dice su factura: no se elige.
  const reenviar = () =>
    void unaVez(async () => {
      setError("");
      try {
        await requeueSaleInvoice(token, organizationId, branchId, sale.id);
        reenviada();
      } catch (causa) {
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudo volver a emitir la nota de débito.",
        );
      }
    });

  return (
    <VentanaDeDetalle
      icono={<ReceiptText size={20} />}
      titulo={`${debitaA ? "Nota de débito" : "Venta"} ${numero.interno}`}
      marcas={
        <>
          {porEnviar ? (
            <Marca tono="ambar">Por enviar</Marca>
          ) : vigente ? (
            <Marca tono="verde">Confirmada</Marca>
          ) : (
            <Marca tono="rojo">Anulada</Marca>
          )}
          {sale.notasCredito ? (
            <Marca tono="ambar">Con nota de crédito</Marca>
          ) : null}
          {sale.notasDebito ? (
            <Marca tono="ambar">Con nota de débito</Marca>
          ) : null}
        </>
      }
      subtitulo={
        <>
          {sale.completedAt ? `${fechaYHora(sale.completedAt)} · ` : ""}
          {origen}
        </>
      }
      onClose={onClose}
      pie={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* Con una nota de crédito ya no se puede anular (lo rechaza la API). */}
          {vigente && !porEnviar && puedeAnular && !sale.notasCredito ? (
            <span className="inline-flex items-center gap-1.5 sm:mr-auto">
              <Boton
                variante="peligro"
                icono={<Ban size={15} />}
                disabled={conNotaInterna}
                onClick={() => setAbierto("anular")}
              >
                {debitaA ? "Anular nota" : "Anular venta"}
              </Boton>
              {conNotaInterna ? (
                <Ayuda titulo="Por qué no se puede anular">
                  Tiene una nota de débito. Anulá primero la nota.
                </Ayuda>
              ) : null}
            </span>
          ) : null}
          {vigente && !porEnviar ? (
            <>
              {/* Devolución de toda la venta o de productos, con la plata y el
                stock (SISTEMA-110). */}
              <NotaCreditoBoton
                token={token}
                organizationId={organizationId}
                branchId={branchId}
                sale={sale}
                puedeDevolver={puedeDevolver}
                onDone={onCreditNote}
              />
              <NotaDebitoBoton
                token={token}
                organizationId={organizationId}
                branchId={branchId}
                sale={sale}
                puedeHacer={puedeDebitar}
                puedeFiar={puedeFiar}
                onVer={onVerComprobante}
                onDone={onCreditNote}
              />
              <EnviarAArca
                token={token}
                organizationId={organizationId}
                branchId={branchId}
                sale={sale}
                capabilities={capabilities}
                cliente={cliente}
                onSent={onInvoiced}
              />
            </>
          ) : null}
          <Boton
            variante={rechazada ? "secundario" : "primario"}
            icono={<Printer size={15} />}
            onClick={onPrint}
          >
            {rechazada
              ? `Ver la ${comprobante} rechazada`
              : esFactura
                ? `Ver / imprimir ${debitaA ? "nota" : "factura"}`
                : `Imprimir ${debitaA ? "nota" : "comprobante"}`}
          </Boton>
        </div>
      }
    >
      {aviso ? (
        <AvisoDeDetalle tono="marca" role="status">
          {aviso}
        </AvisoDeDetalle>
      ) : null}
      {error ? (
        <AvisoDeDetalle tono="mal" role="alert">
          {error}
        </AvisoDeDetalle>
      ) : null}
      {porEnviar ? (
        // Vendida sin conexión: todavía no está en el servidor, así que no
        // se puede anular, devolver ni facturar (SISTEMA-66).
        <AvisoDeDetalle
          tono="atencion"
          icono={<WifiOff size={16} aria-hidden />}
        >
          Venta hecha sin conexión: está guardada en esta PC y se envía sola
          cuando vuelve internet. Después se puede anular o facturar como
          cualquier otra.
        </AvisoDeDetalle>
      ) : null}
      {rechazada ? (
        // El motivo técnico de ARCA queda en la auditoría; acá, el aviso.
        <AvisoDeDetalle
          tono="atencion"
          icono={<FileText size={16} aria-hidden />}
          accion={
            <Boton
              variante="primario"
              icono={<RotateCcw size={15} />}
              disabled={enviando}
              onClick={() => (debitaA ? reenviar() : setAbierto("reintentar"))}
            >
              {debitaA ? "Volver a emitir" : "Reintentar facturar"}
            </Boton>
          }
        >
          <strong className="font-semibold">
            Ocurrió un error al emitir la {comprobante}.
          </strong>{" "}
          {debitaA ? "El cobro" : "La venta"} está registrad
          {debitaA ? "o" : "a"}: podés volver a emitirla.
        </AvisoDeDetalle>
      ) : null}

      <Datos>
        <Dato icono={<UserRound size={16} />} titulo="Cliente">
          {cliente?.name ?? "Público general"}
        </Dato>
        <Dato
          icono={<IconoDelCobro size={16} aria-hidden />}
          titulo={cobro.partes.length > 1 ? "Medios de pago" : "Medio de pago"}
          detalle={
            <>
              {sale.detallePago ? (
                <span className="block">
                  {sale.detallePago.forma} · {sale.detallePago.cuenta}
                </span>
              ) : null}
              {cobro.vueltoMinor ? (
                <span className="block">
                  Recibido {pesos(cobro.recibidoMinor)} · Vuelto{" "}
                  {pesos(cobro.vueltoMinor)}
                </span>
              ) : null}
            </>
          }
        >
          {unMedio
            ? MEDIOS[unMedio.method].nombre
            : cobro.partes.length
              ? cobro.partes.map(({ method, amountMinor }) => (
                  <span
                    key={method}
                    className="flex flex-wrap justify-between gap-x-3"
                  >
                    <span>{MEDIOS[method].nombre}</span>
                    <span className="tabular-nums">{pesos(amountMinor)}</span>
                  </span>
                ))
              : "Sin cobro registrado"}
        </Dato>
        <Dato
          icono={<FileText size={16} />}
          titulo="Comprobante"
          detalle={
            [
              numero.prueba ? "Prueba, sin validez fiscal" : null,
              numero.despues ? "Facturada después" : null,
              debitaA ? `Se suma a la ${aQueSeSuma(debitaA)}` : null,
            ]
              .filter(Boolean)
              .join(" · ") || null
          }
        >
          {!esFactura
            ? debitaA
              ? "Nota de débito interna"
              : "Comprobante interno"
            : numero.texto === numero.interno
              ? debitaA
                ? "Nota de débito"
                : "Factura"
              : numero.texto}
        </Dato>
      </Datos>

      <ProductosDeDetalle
        label="Productos de la venta"
        renglones={sale.items.length}
        unidades={unidades}
        totales={
          <>
            {descuentos.ofertasMinor || descuentos.descuentoMinor ? (
              <FilaTotal que="Subtotal">
                {pesos(BigInt(descuentos.subtotalMinor))}
              </FilaTotal>
            ) : null}
            {descuentos.ofertasMinor ? (
              <FilaTotal
                que="Ahorro por ofertas"
                ahorro
                info={
                  sale.offers?.length ? (
                    <TooltipFlotante
                      label="Ver qué ofertas se aplicaron"
                      className="size-4 text-rose-700 hover:bg-rose-100"
                      trigger={<Info size={13} aria-hidden />}
                    >
                      <OfertasDeVentaDetalle offers={sale.offers} />
                    </TooltipFlotante>
                  ) : undefined
                }
              >
                −{pesos(BigInt(descuentos.ofertasMinor))}
              </FilaTotal>
            ) : null}
            {descuentos.descuentoMinor ? (
              <FilaTotal que="Descuento" ahorro>
                −{pesos(BigInt(descuentos.descuentoMinor))}
              </FilaTotal>
            ) : null}
            <TotalFinal vigente={vigente}>{pesos(sale.totalMinor)}</TotalFinal>
          </>
        }
      >
        {sale.items.map((item) => (
          <Renglon
            key={item.id}
            item={item}
            producto={producto(item.productId)}
            ofertas={ofertasDeProducto(sale.offers ?? [], item.productId)}
          />
        ))}
      </ProductosDeDetalle>
      {!vigente ? (
        <p className="text-xs text-slate-500">
          {debitaA ? "Nota" : "Venta"} anulada: se conserva en el historial para
          trazabilidad.
        </p>
      ) : null}

      {abierto === "reintentar" ? (
        <ReintentarFactura
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          sale={sale}
          capabilities={capabilities}
          cliente={cliente}
          onClose={() => setAbierto(undefined)}
          onDone={() => {
            setAbierto(undefined);
            reenviada();
          }}
        />
      ) : null}
      {abierto === "anular" ? (
        <AnularVenta
          sale={sale}
          onClose={() => setAbierto(undefined)}
          onAnular={async (motivo, devolver) => {
            const mensaje = await onAnular(motivo, devolver);
            setAnulada(true);
            setAviso(mensaje);
            setAbierto(undefined);
          }}
        />
      ) : null}
    </VentanaDeDetalle>
  );
}

function Renglon({
  item,
  producto,
  ofertas,
}: {
  item: Sale["items"][number];
  producto?: ProductoLocal;
  ofertas: { name: string; label: string }[];
}) {
  const { subtotalMinor, ofertasMinor, descuentoMinor } =
    descuentosDeRenglon(item);
  const total =
    Number(item.unitPriceMinor ?? 0) * item.quantity -
    Number(item.discountMinor ?? 0);
  const conAhorro = ofertasMinor + descuentoMinor > 0;
  // El nombre viene del servidor: el catálogo de la PC se carga por partes y
  // puede no tener el producto.
  const nombre =
    item.description ??
    item.productName ??
    producto?.name ??
    "Producto histórico";
  const codigo = item.productCode ?? producto?.code;
  const faltoStock = Boolean(item.productId) && item.lotId === null;
  const unitario = pesos(
    BigInt(Math.round(subtotalMinor / Math.max(1, item.quantity))),
  );
  return (
    <RenglonDeDetalle
      nombre={nombre}
      cantidad={item.quantity}
      unitario={unitario}
      importe={pesos(BigInt(total))}
      antes={conAhorro ? pesos(BigInt(subtotalMinor)) : undefined}
      debajo={
        <>
          {codigo ? <span className="tabular-nums">{codigo}</span> : null}
          {faltoStock ? (
            <span
              className="rounded-md bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800"
              title="Se vendió sin conexión y, al sincronizar, no había stock para descontar. Revisalo en las notificaciones."
            >
              Sin stock al sincronizar
            </span>
          ) : null}
        </>
      }
      ahorro={
        conAhorro ? (
          <TooltipFlotante
            label={`Ver el descuento de ${nombre}`}
            className="size-5 shrink-0 text-rose-700 hover:bg-rose-50"
            trigger={<BadgePercent size={15} aria-hidden />}
          >
            <DescuentoDeRenglonDetalle
              ofertas={ofertas}
              subtotalMinor={subtotalMinor}
              ofertasMinor={ofertasMinor}
              descuentoMinor={descuentoMinor}
              totalMinor={total}
            />
          </TooltipFlotante>
        ) : undefined
      }
    />
  );
}

/** Pide el motivo y anula. Si falla, el mensaje queda acá y no se cierra. */
function AnularVenta({
  sale,
  onAnular,
  onClose,
}: {
  sale: Sale;
  onAnular: (motivo: string, devolverMercadoPago?: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  // Lo cobrado online vuelve por quien lo cobró, salvo que se apague.
  const [devolver, setDevolver] = useState(true);
  const { enviando, unaVez } = useUnaVez();
  // Con autoFocus el foco se pedía antes de abrirse la ventana y quedaba en la X.
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => campo.current?.focus(), []);
  useTaparDetalle();
  const vuelve = vuelvePorQuienCobro(sale);
  const cerrar = () => {
    if (!enviando) onClose();
  };
  return (
    <PayableDialog
      title={`Anular ${sale.notaDeDebitoDe ? "nota de débito" : "venta"} ${numeroDeVenta(sale).interno}`}
      icono={<Ban size={20} />}
      onClose={cerrar}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void unaVez(async () => {
            if (motivo.trim().length < 3)
              return setError("Contá por qué se anula (al menos 3 letras).");
            setError("");
            try {
              await onAnular(motivo.trim(), vuelve ? devolver : undefined);
            } catch (causa) {
              setError(
                causa instanceof Error
                  ? causa.message
                  : "No se pudo anular la venta.",
              );
            }
          });
        }}
      >
        <p className="text-sm text-slate-600">
          Se anula la venta entera, por{" "}
          <strong className="font-semibold text-slate-800">
            {pesos(sale.totalMinor)}
          </strong>
          . No se borra: queda en el historial con el motivo.
        </p>
        <label className="mt-4 block text-sm text-slate-700">
          Motivo de la anulación
          <input
            ref={campo}
            maxLength={300}
            value={motivo}
            disabled={enviando}
            placeholder="Ej.: se cobró dos veces"
            onChange={(event) => setMotivo(event.target.value)}
            className={`${field} mt-1`}
          />
        </label>
        {vuelve ? (
          <div className="mt-4 rounded-xl border border-slate-200 px-3 py-1">
            <FilaConLlave
              icono={
                vuelve.por === "Mercado Pago" ? (
                  <IconoMercadoPago size={17} />
                ) : (
                  <CreditCard size={17} aria-hidden />
                )
              }
              texto={`Devolver ${pesos(vuelve.amountMinor)} por ${vuelve.por}`}
              valor={devolver}
              onCambio={setDevolver}
            />
            <p className="pb-2 text-xs text-slate-500">
              {devolver
                ? "Vuelve sola a la cuenta o tarjeta del cliente."
                : "Apagado: se la devolvés vos de otra forma."}
            </p>
          </div>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
          >
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={enviando}
            onClick={cerrar}
          >
            Cancelar
          </Boton>
          <Boton
            type="submit"
            variante="peligro"
            icono={<Ban size={15} />}
            disabled={enviando}
          >
            {enviando ? "Anulando…" : "Anular venta"}
          </Boton>
        </div>
      </form>
    </PayableDialog>
  );
}
