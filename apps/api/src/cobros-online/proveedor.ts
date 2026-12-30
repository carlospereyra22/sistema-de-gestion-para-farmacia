import type { DatosDelPago, EstadoIntento, MarcaVerificada } from "./reglas";

/**
 * Lo que tiene que saber hacer un proveedor de cobros online del catálogo
 * (SISTEMA-179). Hoy lo implementan Mercado Pago y MODO (SISTEMA-225); Payway,
 * Getnet o Nave se suman con otro adaptador sin tocar el carrito ni los
 * pedidos. Cada uno declara qué puede hacer de verdad: lo que no, no se ofrece.
 */
export const PROVEEDORES = ["MERCADO_PAGO", "PAYWAY", "MODO"] as const;
export type Proveedor = (typeof PROVEEDORES)[number];

export type Capacidades = {
  /** Formulario de tarjeta dentro del catálogo (token del proveedor). */
  tarjeta: boolean;
  /** Se paga en la página del proveedor: el cliente sale de la tienda y vuelve. */
  paginaPropia: boolean;
  /** El banco puede pedir validar la tarjeta (3DS) dentro del catálogo. */
  validacionDelBanco: boolean;
  /** Se pueden consultar las cuotas vigentes de la cuenta. */
  consultaDeCuotas: boolean;
  devolucionParcial: boolean;
};

export type EstadoDelProveedor = {
  proveedor: Proveedor;
  /** Hay una cuenta conectada que el proveedor no rechazó. */
  conectada: boolean;
  /** Tiene todo lo que pide el cobro (por ejemplo, la clave pública). */
  verificada: boolean;
  /** La farmacia la habilitó para el catálogo (aparte de otros usos). */
  habilitada: boolean;
  cuenta: string | null;
  /** Qué falta, en palabras de la farmacia, o null. */
  motivo: string | null;
  capacidades: Capacidades;
};

/** Datos que necesita el formulario del navegador (nunca un secreto). */
export type ConfigPublica = { proveedor: Proveedor; clavePublica: string };

/** Lo que manda el formulario de tarjeta (sin número ni código: sólo el token). */
export type TarjetaTokenizada = {
  token: string;
  metodo: string;
  tipo: string;
  cuotas: number;
};

/** Quién paga, para que el proveedor lo reconozca (SISTEMA-182). */
export type PagadorDelCobro = {
  nombre?: string | null;
  documento?: { tipo: string; numero: string } | null;
};

export type ItemDelCobro = {
  titulo: string;
  cantidad: number;
  totalMinor: bigint;
};

/** Lo que el proveedor dijo de un intento. */
export type Respuesta = DatosDelPago & {
  /** Null = no cambió (por ejemplo, un rechazo en la billetera, que se puede reintentar). */
  estado: EstadoIntento | null;
  externalOrderId?: string;
  checkoutUrl?: string;
  /** Hasta cuándo se puede pagar en su página, si lo decide el proveedor. */
  venceAt?: Date;
  detalle?: string;
  /** La operación pagada es de este intento: referencia, importe, moneda y cuenta. */
  coincide: boolean;
};

export type IntentoParaProveedor = {
  id: string;
  organizationId: string;
  providerAccount: string;
  kind: string;
  amountMinor: bigint;
  externalOrderId: string | null;
  externalPaymentId: string | null;
};

export type ResultadoDevolucion =
  | { estado: "HECHA"; refundId?: string; detalle: null }
  | { estado: "PENDIENTE" | "RECHAZADA"; detalle: string };

/**
 * Falla de un proveedor. `incierto`: no sabemos si se hizo, así que se
 * consulta (o se repite con la misma clave) y nunca se abre otro cobro.
 */
export class ProveedorError extends Error {
  constructor(
    mensaje: string,
    readonly incierto: boolean,
  ) {
    super(mensaje);
  }
}

export interface ProveedorDeCobros {
  readonly nombre: Proveedor;
  estado(organizationId: string): Promise<EstadoDelProveedor>;
  /** Sólo los que tienen formulario de tarjeta dentro de la tienda. */
  configPublica?(organizationId: string): Promise<ConfigPublica | null>;
  cobrarTarjeta?(
    intento: IntentoParaProveedor,
    datos: {
      tarjeta: TarjetaTokenizada;
      email: string;
      descripcion: string;
      /** Nombre y documento, y lo que se compra (SISTEMA-182): ayudan a aprobar. */
      pagador?: PagadorDelCobro;
      items?: ItemDelCobro[];
    },
  ): Promise<Respuesta>;
  /** Abre el pago en la página del proveedor (billetera, MODO). */
  iniciarEnPagina?(
    intento: IntentoParaProveedor & { expiresAt: Date },
    datos: { titulo: string; vuelta: string },
  ): Promise<Respuesta>;
  /** Estado real. Null si no hay nada que mirar todavía. */
  consultar(intento: IntentoParaProveedor): Promise<Respuesta | null>;
  devolver(
    intento: IntentoParaProveedor,
    devolucion: {
      id: string;
      amountMinor: bigint;
      intentos: number;
      /** Ids e importes de las que ya se hicieron, para no confundirlas. */
      conocidas: string[];
      hechas: bigint[];
    },
  ): Promise<ResultadoDevolucion>;
  verificarCuotas?(organizationId: string): Promise<MarcaVerificada[]>;
}
