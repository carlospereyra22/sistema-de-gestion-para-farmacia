import { createHmac, timingSafeEqual } from "node:crypto";
import { MINIMO_QR_MINOR } from "@gestion/contracts";

/** Estados de un cobro con QR (SISTEMA-136). */
export type EstadoCobro =
  | "CREANDO"
  | "PENDIENTE"
  | "PAGADO"
  | "CANCELADO"
  | "VENCIDO"
  | "RECHAZADO"
  | "DEVUELTO";

/** Todavía puede pagarse: hay que seguir consultando. */
export const COBRO_ABIERTO: EstadoCobro[] = ["CREANDO", "PENDIENTE"];

/** Cuánto dura el QR en pantalla. */
export const MINUTOS_QR = 5;

const avisoDeMinimo = (pesos: string) =>
  `Mercado Pago cobra con QR desde $${pesos}. Elegí otro medio de pago.`;

/** Por qué ese importe no se puede cobrar con QR, o undefined si se puede. */
export const motivoDelImporte = (minor: bigint) =>
  minor < BigInt(MINIMO_QR_MINOR)
    ? avisoDeMinimo(String(MINIMO_QR_MINOR / 100))
    : undefined;

/**
 * Un rechazo de Mercado Pago en palabras de quien cobra (SISTEMA-218). Llega en
 * inglés y con nombres de campos: el texto original queda en el registro de la
 * API. Si cambian el mínimo, se dice el que informan ellos.
 */
export function rechazoEnPalabras(mensaje: string): string {
  const minimo =
    /amount must be greater than or equal to (\d+(?:\.\d+)?)/i.exec(mensaje);
  if (minimo)
    return avisoDeMinimo(minimo[1]!.replace(/\.0+$/, "").replace(".", ","));
  return /location|street|city_name|state_name|latitude|longitude/i.test(
    mensaje,
  )
    ? "Mercado Pago no aceptó la dirección. Revisá la calle, el número y la ciudad."
    : "Mercado Pago no aceptó el pedido. Probá de nuevo en unos minutos.";
}

/** Centavos → texto con dos decimales, sin pasar por números flotantes. */
export function importeParaMp(minor: bigint): string {
  if (minor <= 0n) throw new RangeError("El importe tiene que ser positivo.");
  return `${minor / 100n}.${(minor % 100n).toString().padStart(2, "0")}`;
}

/** Texto de Mercado Pago → centavos. Undefined si no es un importe válido. */
export function importeDeMp(valor: unknown): bigint | undefined {
  const partes = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(String(valor ?? ""));
  if (!partes) return undefined;
  return BigInt(partes[1]!) * 100n + BigInt((partes[2] ?? "").padEnd(2, "0"));
}

export type OrdenMp = {
  id: string;
  status: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  total_paid_amount?: string;
  currency?: string;
  type_response?: { qr_data?: string };
  transactions?: {
    payments?: {
      id: string;
      amount?: string;
      /** Lo que pagó el cliente, con el interés de las cuotas (orden online). */
      paid_amount?: string;
      status?: string;
      status_detail?: string;
      payment_method?: {
        id?: string;
        type?: string;
        installments?: number;
        installment_amount?: string;
        /** Validación del banco (3DS) de una orden online. */
        transaction_security?: { url?: string };
      };
    }[];
    refunds?: { id: string; amount?: string; status?: string }[];
  };
};

/**
 * Estado del cobro según la orden que devuelve Mercado Pago. Un estado que no
 * conocemos sigue pendiente: nunca se da por pagado ni por perdido sin saberlo.
 */
export function estadoDeOrden(orden: OrdenMp): EstadoCobro {
  switch (orden.status) {
    case "processed":
      return "PAGADO";
    case "refunded":
      return "DEVUELTO";
    case "canceled":
      return "CANCELADO";
    case "expired":
      return "VENCIDO";
    case "failed":
      return "RECHAZADO";
    default:
      return "PENDIENTE";
  }
}

/**
 * Firma de un aviso: HMAC-SHA256 de `id:…;request-id:…;ts:…;`. Mercado Pago
 * documenta el id en minúsculas cuando es alfanumérico; se aceptan las dos
 * formas, porque ambas sólo se pueden armar con el secreto.
 */
export function firmaDeAvisoValida(
  aviso: { firma?: string; requestId?: string; dataId?: string },
  secreto: string,
): boolean {
  const partes = new Map(
    (aviso.firma ?? "").split(",").map((parte) => {
      const corte = parte.indexOf("=");
      return [parte.slice(0, corte).trim(), parte.slice(corte + 1).trim()];
    }),
  );
  const ts = partes.get("ts");
  const v1 = partes.get("v1");
  if (!secreto || !ts || !aviso.dataId || !aviso.requestId) return false;
  if (!v1 || !/^[a-f0-9]{64}$/i.test(v1)) return false;
  const recibida = Buffer.from(v1, "hex");
  return [aviso.dataId, aviso.dataId.toLowerCase()].some((id) =>
    timingSafeEqual(
      createHmac("sha256", secreto)
        .update(`id:${id};request-id:${aviso.requestId};ts:${ts};`)
        .digest(),
      recibida,
    ),
  );
}

/** Lo que todavía se puede devolver. Una devolución rechazada no descuenta. */
export function disponibleParaDevolver(
  cobradoMinor: bigint,
  devoluciones: readonly { amountMinor: bigint; estado: string }[],
): bigint {
  return devoluciones.reduce(
    (resto, { amountMinor, estado }) =>
      estado === "RECHAZADA" ? resto : resto - amountMinor,
    cobradoMinor,
  );
}

/** Espera antes de reintentar una devolución: 1, 2, 4… hasta 60 minutos. */
export function esperaDeDevolucionMs(intentos: number): number {
  return Math.min(2 ** Math.max(intentos - 1, 0), 60) * 60_000;
}

/**
 * Lo que impide cambiar o desconectar la cuenta (SISTEMA-182): cada pedido
 * del catálogo con un cobro de esta cuenta sin terminar, con qué hacer.
 */
export type PendienteDeCuenta = {
  tipo: "COBRO_EN_CURSO" | "REVISAR" | "DEVOLUCION" | "PAGADO_SIN_ENTREGAR";
  orderId: string;
  numero: number;
  /** Hasta cuándo puede seguir abierto un cobro en curso (se cierra solo). */
  hasta: string | null;
};

const PRIORIDAD_PENDIENTE: PendienteDeCuenta["tipo"][] = [
  "REVISAR",
  "COBRO_EN_CURSO",
  "DEVOLUCION",
  "PAGADO_SIN_ENTREGAR",
];

/** Uno por pedido, el más importante primero (revisar es lo único sin salida sola). */
export function ordenarPendientes(
  lista: PendienteDeCuenta[],
): PendienteDeCuenta[] {
  const porPedido = new Map<string, PendienteDeCuenta>();
  for (const item of lista) {
    const previo = porPedido.get(item.orderId);
    if (
      !previo ||
      PRIORIDAD_PENDIENTE.indexOf(item.tipo) <
        PRIORIDAD_PENDIENTE.indexOf(previo.tipo)
    )
      porPedido.set(item.orderId, item);
  }
  return [...porPedido.values()].sort(
    (a, b) =>
      PRIORIDAD_PENDIENTE.indexOf(a.tipo) -
        PRIORIDAD_PENDIENTE.indexOf(b.tipo) || a.numero - b.numero,
  );
}

const horaAr = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(iso));

/** Una línea por pedido, para el aviso: qué pasa y qué hacer. */
export function textoDelPendiente(item: PendienteDeCuenta): string {
  const numero = String(item.numero).padStart(6, "0");
  switch (item.tipo) {
    case "REVISAR":
      return `${numero}: el cobro requiere revisión. Resolvelo en Tienda online → Pedidos.`;
    case "COBRO_EN_CURSO":
      return item.hasta
        ? `${numero}: el cliente está pagando. Se cierra solo a las ${horaAr(item.hasta)}.`
        : `${numero}: el cliente está pagando. Se cierra solo en unos minutos.`;
    case "DEVOLUCION":
      return `${numero}: hay una devolución en curso. Termina sola en unos minutos.`;
    case "PAGADO_SIN_ENTREGAR":
      return `${numero}: está pagado y sin entregar. Entregalo o cancelalo (la plata vuelve sola).`;
  }
}

/**
 * El medio de pago de una orden online con tarjeta. Las cuotas van sólo con
 * crédito: con débito o prepaga Mercado Pago rechaza la orden entera
 * («additionalProperties 'installments' not allowed», comprobado con una
 * cuenta real el 22/12/2026, SISTEMA-182); esas tarjetas son siempre en un pago.
 */
export function medioDePagoDeOrden(tarjeta: {
  token: string;
  metodo: string;
  tipo: string;
  cuotas: number;
}) {
  return {
    id: tarjeta.metodo,
    type: tarjeta.tipo,
    token: tarjeta.token,
    ...(tarjeta.tipo === "credit_card" ? { installments: tarjeta.cuotas } : {}),
  };
}

/** Quién paga, para la orden online (SISTEMA-182). */
export type PagadorParaMp = {
  /** Nombre del cliente del catálogo, como lo cargó. */
  nombre?: string | null;
  /** El documento que pide el formulario de tarjeta. */
  documento?: { tipo: string; numero: string } | null;
};

/**
 * El pagador de la orden. Mercado Pago pide sólo el correo, pero el nombre y
 * el documento «pueden ayudar a aumentar las probabilidades de aprobación»
 * (referencia de Orders API). Antes el documento del formulario se descartaba.
 */
export function pagadorDeOrden(email: string, pagador?: PagadorParaMp) {
  const partes = (pagador?.nombre ?? "").trim().split(/\s+/).filter(Boolean);
  const tipo = (pagador?.documento?.tipo ?? "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, 10);
  const numero = (pagador?.documento?.numero ?? "")
    .replace(/[^0-9A-Za-z]/g, "")
    .slice(0, 20);
  return {
    email,
    ...(partes.length ? { first_name: partes[0]!.slice(0, 100) } : {}),
    ...(partes.length > 1
      ? { last_name: partes.slice(1).join(" ").slice(0, 100) }
      : {}),
    ...(tipo && numero
      ? { identification: { type: tipo, number: numero } }
      : {}),
  };
}

/** Un renglón del pedido, para la orden online. */
export type ItemParaMp = {
  titulo: string;
  cantidad: number;
  totalMinor: bigint;
};

/**
 * Lo que se compra, para la orden (ayuda a la aprobación, según Mercado
 * Pago). Sólo si los renglones suman exactamente lo que se cobra: con puntos
 * o un convenio que descuentan, no se manda, para no arriesgar un rechazo por
 * importes que no cierran. Cada renglón va como uno, con su total, así la
 * suma es exacta aunque el precio unitario tenga fracciones de centavo.
 */
export function itemsDeOrden(
  items: readonly ItemParaMp[] | undefined,
  amountMinor: bigint,
) {
  if (!items?.length || items.length > 100) return undefined;
  const suma = items.reduce((total, item) => total + item.totalMinor, 0n);
  if (suma !== amountMinor || items.some((item) => item.totalMinor <= 0n))
    return undefined;
  return items.map((item) => ({
    title: `${item.cantidad} × ${item.titulo}`.slice(0, 256),
    unit_price: importeParaMp(item.totalMinor),
    quantity: 1,
  }));
}
