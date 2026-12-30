import {
  constants,
  createPublicKey,
  verify,
  type JsonWebKey,
} from "node:crypto";

import type { DatosDelPago, EstadoIntento } from "./reglas";

/**
 * Reglas puras de MODO (SISTEMA-225): cómo se lee lo que informa, qué se le
 * dice al cliente y cómo se comprueba la firma de sus avisos. Sin base ni red.
 */

/** Lo que devuelve MODO al consultar un pago (sólo lo que se usa). */
export type PagoModo = {
  id: string;
  /** ACCEPTED, REJECTED, REFUNDED o PARTIAL_REFUND; antes, CREATED y otros. */
  status: string;
  transaction_data?: MovimientoModo | null;
  /** El pago y, después, cada devolución. */
  transactions?: MovimientoModo[] | null;
};

export type MovimientoModo = {
  id?: string | null;
  status?: string | null;
  /** Con tres decimales: «117.000». Incluye el interés de las cuotas. */
  amount?: string | number | null;
  gateway_transaction_id?: string | null;
  /** Pagos con cuenta: el código de la transferencia. */
  operation_code?: string | null;
  transaction_token?: string | null;
  payment_method?: string | null;
  payment_method_detail?: {
    type?: string | null;
    bank_name?: string | null;
    issuer_name?: string | null;
  } | null;
  installments?: {
    quantity?: number | null;
    /** Las cuotas de verdad: `quantity` puede ser el código de un plan. */
    real_quantity?: number | null;
  } | null;
  operation_error?: { original_error?: string | null } | null;
};

/**
 * Importe de MODO → centavos. Llega como texto con tres decimales o como
 * número; el tercer decimal se redondea.
 */
export function importeDeModo(valor: unknown): bigint | undefined {
  const escrito =
    typeof valor === "number" && Number.isFinite(valor)
      ? valor.toFixed(3)
      : valor;
  const partes = /^(\d{1,12})(?:\.(\d{1,3}))?$/.exec(
    typeof escrito === "string" ? escrito : "",
  );
  if (!partes) return undefined;
  const milesimos =
    BigInt(partes[1]!) * 1000n + BigInt((partes[2] ?? "").padEnd(3, "0"));
  return (milesimos + 5n) / 10n;
}

/**
 * Una devolución parcial no cambia el estado: sigue pagado. Lo que no
 * conocemos queda pendiente: nunca se da por pagado ni por perdido.
 */
export function estadoDelPagoModo(status: string): EstadoIntento {
  switch (status) {
    case "ACCEPTED":
    case "PARTIAL_REFUND":
      return "PAGADO";
    case "REJECTED":
      return "RECHAZADO";
    case "REFUNDED":
      return "DEVUELTO";
    default:
      return "PENDIENTE";
  }
}

const TIPO_DE_TARJETA: Record<string, string> = {
  CREDIT: "credit_card",
  DEBIT: "debit_card",
};

export function datosDePagoModo(pago: PagoModo): DatosDelPago {
  const dato = pago.transaction_data;
  if (!dato) return {};
  const conTarjeta = dato.payment_method === "CARD";
  const cuotas =
    dato.installments?.real_quantity ?? dato.installments?.quantity ?? 1;
  return {
    externalPaymentId: (
      dato.gateway_transaction_id ??
      dato.operation_code ??
      dato.id ??
      undefined
    )?.slice(0, 64),
    paidTotalMinor: importeDeModo(dato.amount),
    installments:
      Number.isInteger(cuotas) && cuotas >= 1 && cuotas <= 36 ? cuotas : 1,
    cardBrand: conTarjeta
      ? dato.payment_method_detail?.issuer_name?.slice(0, 40)
      : undefined,
    cardType: conTarjeta
      ? TIPO_DE_TARJETA[dato.payment_method_detail?.type ?? ""]
      : dato.payment_method === "ACCOUNT"
        ? "bank_transfer"
        : undefined,
    issuerName: dato.payment_method_detail?.bank_name?.slice(0, 80),
  };
}

/**
 * ¿El pago es el de este intento? MODO no repite nuestra referencia al
 * consultar: es suyo si tiene el id que nos dio al crearlo y cobró al menos lo
 * pedido (de más sólo puede ser el interés de las cuotas).
 */
export function pagoDeModoCoincide(
  pago: PagoModo,
  intento: { externalOrderId: string | null; amountMinor: bigint },
): boolean {
  const pagado = importeDeModo(pago.transaction_data?.amount);
  return (
    pago.id === intento.externalOrderId &&
    pagado !== undefined &&
    pagado >= intento.amountMinor
  );
}

/**
 * Devoluciones de este importe que MODO ya hizo. Su pedido no tiene clave para
 * repetirlo sin riesgo: antes de reintentar una que quedó sin respuesta se
 * compara con las que tenemos anotadas.
 */
export function devolucionesEnModo(
  pago: PagoModo,
  amountMinor: bigint,
): number {
  return (pago.transactions ?? []).filter(
    (m) =>
      (m.status === "PARTIAL_REFUND" || m.status === "REFUNDED") &&
      importeDeModo(m.amount) === amountMinor,
  ).length;
}

/** Por qué no se aprobó, en palabras del cliente. */
export function motivoDeRechazoModo(codigo: string | null | undefined): string {
  switch (codigo) {
    case "INSUFFICIENT_FUNDS":
    case "LIMIT_EXCEEDED":
      return "La tarjeta o la cuenta no tiene saldo o límite suficiente.";
    case "SECURITY_CODE_ERROR":
    case "INVALID_CARD_EXPIRATION_DATE":
    case "INVALID_CARD_INCORRECT_MANUAL_ENTRY":
    case "INVALID_CARD_INVALID_NUMBER":
    case "PIN_ERROR":
      return "Los datos de la tarjeta guardada en tu app no son correctos. Volvé a cargarla o usá otra.";
    case "EXPIRED_CARD":
      return "La tarjeta está vencida. Usá otra.";
    case "NOT_CURRENT_CARD":
      return "La tarjeta todavía no está vigente. Usá otra.";
    case "DISABLED_CARD":
      return "La tarjeta no está habilitada: comunicate con el banco o usá otra.";
    case "PENDING_AUTHORIZATION":
    case "REQUEST_AUTHORIZATION_CARD":
      return "El banco pide que autorices el pago: comunicate con él o usá otra tarjeta.";
    case "MAX_INSTALLMENTS_EXCEEDED":
    case "DENIED_INVALID_INSTALLMENTS":
    case "DENIED_UNAVAILABLE_INSTALLMENTS":
      return "Esas cuotas no están disponibles. Probá en un pago.";
    case "DENIED_OFFLINE_ISSUER":
      return "Tu banco no está respondiendo. Probá de nuevo en unos minutos.";
    case "INVALID_CARD_TRANSACTION_NOT_ALLOWED":
      return "Esa tarjeta no permite esta compra. Usá otra.";
    default:
      return "El pago no se aprobó. Probá con otra tarjeta, otra cuenta u otra forma de pago.";
  }
}

/** Nombre del comercio para el encabezado que exige MODO: sólo ASCII. */
export const nombreParaModo = (nombre: string) =>
  nombre
    .normalize("NFD")
    .replace(/[^A-Za-z0-9 .-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60) || "Comercio";

/** Clave pública de MODO (JWK). */
export type ClaveDeModo = JsonWebKey & { kid?: string };

const ALGORITMOS: Record<string, { hash: string; pss: boolean }> = {
  RS256: { hash: "RSA-SHA256", pss: false },
  RS384: { hash: "RSA-SHA384", pss: false },
  RS512: { hash: "RSA-SHA512", pss: false },
  PS256: { hash: "RSA-SHA256", pss: true },
  PS384: { hash: "RSA-SHA384", pss: true },
  PS512: { hash: "RSA-SHA512", pss: true },
};

const jsonDe = (parte: string): Record<string, unknown> | null => {
  try {
    const valor: unknown = JSON.parse(
      Buffer.from(parte, "base64url").toString("utf8"),
    );
    return valor && typeof valor === "object" && !Array.isArray(valor)
      ? (valor as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

/** Con qué clave dice estar firmado el aviso; null si ni siquiera es un aviso. */
export function claveDelAviso(cuerpo: unknown): string | null {
  const firma = (cuerpo as { signature?: { protected?: unknown } } | null)
    ?.signature;
  if (typeof firma?.protected !== "string") return null;
  const kid = jsonDe(firma.protected)?.kid;
  return typeof kid === "string" ? kid : "";
}

/**
 * Lo que firmó MODO en un aviso (JWS plano, RFC 7515), o null si la firma no
 * vale. Se usa sólo lo firmado: el resto del cuerpo lo pudo escribir cualquiera.
 */
export function avisoFirmadoPorModo(
  cuerpo: unknown,
  claves: readonly ClaveDeModo[],
): { id: string; status: string | null } | null {
  const firma = (
    cuerpo as {
      signature?: {
        payload?: unknown;
        protected?: unknown;
        signature?: unknown;
      };
    } | null
  )?.signature;
  if (
    typeof firma?.payload !== "string" ||
    typeof firma.protected !== "string" ||
    typeof firma.signature !== "string"
  )
    return null;
  const encabezado = jsonDe(firma.protected);
  // Sólo firmas con clave pública: «none» o un HMAC no prueban nada.
  const algoritmo = ALGORITMOS[String(encabezado?.alg)];
  if (!encabezado || !algoritmo) return null;
  const firmado = Buffer.from(`${firma.protected}.${firma.payload}`);
  const recibida = Buffer.from(firma.signature, "base64url");
  const candidatas = claves.filter(
    (clave) =>
      clave.kty === "RSA" &&
      (encabezado.kid === undefined || clave.kid === encabezado.kid),
  );
  const vale = candidatas.some((clave) => {
    try {
      const key = createPublicKey({ key: clave, format: "jwk" });
      return verify(
        algoritmo.hash,
        firmado,
        algoritmo.pss
          ? {
              key,
              padding: constants.RSA_PKCS1_PSS_PADDING,
              saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
            }
          : key,
        recibida,
      );
    } catch {
      return false;
    }
  });
  if (!vale) return null;
  const datos = jsonDe(firma.payload);
  return typeof datos?.id === "string" && datos.id
    ? {
        id: datos.id,
        status: typeof datos.status === "string" ? datos.status : null,
      }
    : null;
}
