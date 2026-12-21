import { createHmac, timingSafeEqual } from "node:crypto";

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
