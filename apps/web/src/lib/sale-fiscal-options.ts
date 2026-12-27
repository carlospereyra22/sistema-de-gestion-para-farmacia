import type {
  SaleFiscalCapabilities,
  SaleFiscalOptions,
} from "@gestion/contracts";
import {
  CONDICIONES_DEL_RECEPTOR,
  FACTURA_C,
  condicionDelReceptor,
  domicilioDelCliente,
  letraDelTipo,
  nombreDelTipo,
  tipoDeFactura,
  type TipoDeFactura,
} from "@gestion/fiscal";
import type { Party } from "./api";
import { formatearPunto } from "./puntos-de-venta";

// A quién se factura una venta y qué factura sale (SISTEMA-207). La letra la
// decide el servidor con estas mismas reglas: acá se muestra antes de confirmar.

export const defaultSaleFiscalOptions: SaleFiscalOptions = {
  recipient: "FINAL_CONSUMER",
};

/** Lo que importa del cliente para facturarle. */
export type ClienteAFacturar = Pick<
  Party,
  | "id"
  | "name"
  | "billingName"
  | "billingVatCondition"
  | "billingTaxId"
  | "document"
  | "billingAddress"
  | "billingCity"
  | "billingProvince"
>;

const CONSUMIDOR_FINAL = CONDICIONES_DEL_RECEPTOR["Consumidor final"];

const condicionDe = (cliente: ClienteAFacturar | undefined) =>
  condicionDelReceptor(cliente?.billingVatCondition || "Consumidor final") ??
  CONSUMIDOR_FINAL;

const cuitDe = (cliente: ClienteAFacturar | undefined) =>
  (cliente?.billingTaxId || cliente?.document || "").replace(/[\s.-]/g, "");

/** La factura que corresponde; undefined si la empresa no puede facturar. */
export function facturaQueSale(
  capabilities: SaleFiscalCapabilities | null | undefined,
  { recipient }: SaleFiscalOptions,
  cliente?: ClienteAFacturar,
): TipoDeFactura | undefined {
  if (!capabilities?.emisor) return undefined;
  return tipoDeFactura(
    capabilities.emisor,
    recipient === "CUSTOMER" ? condicionDe(cliente) : CONSUMIDOR_FINAL,
  );
}

/**
 * Lo que se propone al cobrar. Una inscripta le hace otra factura a quien no es
 * consumidor final: si el cliente tiene sus datos, se le factura a su nombre.
 */
export const opcionesPropuestas = (
  capabilities: SaleFiscalCapabilities | null | undefined,
  cliente: ClienteAFacturar | undefined,
): SaleFiscalOptions =>
  capabilities?.emisor &&
  tipoDeFactura(capabilities.emisor) !== FACTURA_C &&
  condicionDe(cliente) !== CONSUMIDOR_FINAL &&
  cuitDe(cliente).length === 11
    ? { recipient: "CUSTOMER" }
    : defaultSaleFiscalOptions;

/** Qué le falta al cliente para facturarle a su nombre; null si está bien. */
export const faltaDelCliente = (cliente: ClienteAFacturar) =>
  condicionDe(cliente) !== CONSUMIDOR_FINAL && cuitDe(cliente).length !== 11
    ? "A este cliente le falta el CUIT. Cargalo en Clientes para facturarle a su nombre."
    : null;

/** La A lleva el domicilio del cliente. Sin él se puede emitir, pero falta. */
export const faltaElDomicilio = (
  cliente: ClienteAFacturar,
  tipo: number | undefined,
) =>
  tipo !== undefined &&
  letraDelTipo(tipo) === "A" &&
  !domicilioDelCliente(cliente)
    ? "La Factura A lleva el domicilio del cliente. Cargalo en Clientes."
    : null;

/** Lo que se ve al cobrar: «Factura A a Pérez SRL, punto 00003». */
export function resumenDeLaFactura(
  capabilities: SaleFiscalCapabilities | null | undefined,
  opciones: SaleFiscalOptions,
  tipo: number | undefined,
  cliente?: ClienteAFacturar,
) {
  if (tipo === undefined) return undefined;
  const nombre =
    opciones.recipient === "CUSTOMER"
      ? cliente?.billingName || cliente?.name
      : opciones.consumerName?.trim();
  const punto =
    capabilities?.point === undefined
      ? ""
      : `, punto ${formatearPunto(capabilities.point)}`;
  return `${nombreDelTipo(tipo)} a ${nombre || "consumidor final"}${punto}`;
}

/** Lo que se manda: los datos escritos y la factura que se mostró. */
export function opcionesParaEnviar(
  opciones: SaleFiscalOptions,
  voucherType: number | undefined,
): SaleFiscalOptions {
  return opciones.recipient === "CUSTOMER"
    ? { recipient: "CUSTOMER", voucherType }
    : {
        recipient: "FINAL_CONSUMER",
        voucherType,
        consumerName: opciones.consumerName?.trim() || undefined,
        consumerDocument: opciones.consumerDocument || undefined,
      };
}
