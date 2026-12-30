import type { CuotasMp, PagoMp } from "../mercado-pago/mercado-pago-cliente";
import { importeDeMp, type OrdenMp } from "../mercado-pago/reglas";

/**
 * Reglas puras de los cobros online del catálogo (SISTEMA-179): estados del
 * intento, cómo se lee lo que informa el proveedor y qué se le muestra al
 * cliente. Sin base ni red: las usan el servicio, el worker y los tests.
 */

/** Estados de un intento de cobro (`CatalogPayment.status`). */
export type EstadoIntento =
  | "CREANDO"
  | "PENDIENTE"
  | "VALIDANDO"
  | "PAGADO"
  | "RECHAZADO"
  | "CANCELADO"
  | "VENCIDO"
  | "DEVUELTO"
  | "REVISAR";

/** Un intento así impide abrir otro para el mismo pedido (índice único). */
export const INTENTO_VIVO: EstadoIntento[] = [
  "CREANDO",
  "PENDIENTE",
  "VALIDANDO",
  "PAGADO",
  "REVISAR",
];

/** Todavía puede terminar pagado: hay que seguir consultando. */
export const INTENTO_ABIERTO: EstadoIntento[] = [
  "CREANDO",
  "PENDIENTE",
  "VALIDANDO",
];

/** Estado del cobro del pedido (`CatalogOrder.paymentStatus`). */
export type EstadoPagoPedido =
  | "ESPERANDO_CONFIRMACION"
  | "ESPERANDO_PAGO"
  | "PAGADO"
  | "REVISAR"
  | "DEVUELTO"
  | "VENCIDO";

/** Formas de pago del catálogo que se cobran online. */
export const FORMAS_ONLINE = ["CARD", "MERCADO_PAGO", "MODO"] as const;
export type FormaOnline = (typeof FORMAS_ONLINE)[number];
export const esFormaOnline = (forma: string | null): forma is FormaOnline =>
  (FORMAS_ONLINE as readonly (string | null)[]).includes(forma);

/** Las que se pagan saliendo a la página del proveedor. */
export type FormaEnPagina = Exclude<FormaOnline, "CARD">;

/** Tipo de intento de cada forma (`CatalogPayment.kind`). */
export const TIPO_DE_INTENTO: Record<FormaOnline, string> = {
  CARD: "TARJETA",
  MERCADO_PAGO: "BILLETERA",
  MODO: "MODO",
};

/** Cómo se nombra a quien cobra, en lo que leen el local y el cliente. */
export const NOMBRE_DE_PROCESADOR: Record<string, string> = {
  MERCADO_PAGO: "Mercado Pago",
  MODO: "MODO",
  PAYWAY: "Payway",
};

export const nombreDelProcesador = (proveedor: string | null | undefined) =>
  proveedor ? (NOMBRE_DE_PROCESADOR[proveedor] ?? proveedor) : null;

/** Minutos para pagar un pedido recién enviado. */
export const MINUTOS_PARA_PAGAR = 30;
/** Horas para pagar un pedido que la farmacia confirmó (receta o sin stock). */
export const HORAS_PARA_PAGAR_CONFIRMADO = 48;
/** Lo que dura un intento antes de que el worker lo dé por terminado. */
export const MINUTOS_DEL_INTENTO = 45;
/** Un intento sin página de pago después de esto quedó a medias: se cierra. */
export const SEGUNDOS_PARA_ABRIR = 30;
/**
 * Un pago vencido se vuelve a mirar cada 10 minutos durante dos horas
 * (SISTEMA-225): el cliente pudo terminarlo justo cuando cerraba.
 */
export const HORAS_DE_PAGO_TARDIO = 2;
export const MINUTOS_ENTRE_REPASOS = 10;

/**
 * Hasta cuándo puede pagar el cliente: 30 minutos desde que lo envió o, si la
 * farmacia tuvo que confirmarlo antes (receta o sin stock), 48 horas desde la
 * confirmación.
 */
export function venceElPago(pedido: {
  createdAt: Date;
  decidedAt: Date | null;
}): Date {
  return pedido.decidedAt
    ? new Date(
        pedido.decidedAt.getTime() + HORAS_PARA_PAGAR_CONFIRMADO * 3_600_000,
      )
    : new Date(pedido.createdAt.getTime() + MINUTOS_PARA_PAGAR * 60_000);
}

/**
 * Un pedido se cobra después de que lo confirma la farmacia (decisión del
 * usuario): si tiene algo bajo receta, que hay que revisar, o algo sin stock
 * confirmado. Lo demás se paga al enviarlo.
 */
export function cobraDespuesDeConfirmar(items: {
  conReceta: boolean;
  sinStock: boolean;
}): boolean {
  return items.conReceta || items.sinStock;
}

/**
 * Estado del intento según una orden online de Mercado Pago (comprobado con
 * la cuenta de prueba el 20/12/2026 y la tabla de estados de la doc). Lo que no
 * conocemos sigue pendiente: nunca se da por pagado ni por perdido sin saberlo.
 */
export function estadoDeOrdenOnline(orden: OrdenMp): EstadoIntento {
  switch (orden.status) {
    case "processed":
      return "PAGADO";
    case "action_required":
      return orden.status_detail === "pending_challenge"
        ? "VALIDANDO"
        : "PENDIENTE";
    case "failed":
      return "RECHAZADO";
    case "canceled":
      return orden.status_detail === "expired" ? "VENCIDO" : "CANCELADO";
    case "refunded":
      return "DEVUELTO";
    case "charged_back":
      return "REVISAR";
    default:
      return "PENDIENTE";
  }
}

/**
 * Estado según un pago de la API de pagos (billetera, o una orden online cuya
 * respuesta se perdió). Un rechazo de la billetera no cierra el intento: el
 * cliente puede probar otra vez en la misma página de Mercado Pago, así que
 * devuelve null (sin cambio).
 */
export function estadoDePago(pago: PagoMp): EstadoIntento | null {
  switch (pago.status) {
    case "approved":
      return "PAGADO";
    case "refunded":
      return "DEVUELTO";
    case "charged_back":
    case "in_mediation":
      return "REVISAR";
    case "pending":
    case "in_process":
    case "authorized":
      return "PENDIENTE";
    default:
      return null;
  }
}

/** De los pagos de una referencia, el que manda: el aprobado o el último. */
export function pagoQueManda(pagos: readonly PagoMp[]): PagoMp | undefined {
  return (
    pagos.find((pago) => pago.status === "approved") ??
    pagos.find((pago) => estadoDePago(pago) !== null) ??
    pagos[0]
  );
}

/** Número con hasta dos decimales de la API de pagos → centavos. */
export function centavosDeNumero(valor: unknown): bigint | undefined {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0)
    return undefined;
  return importeDeMp(valor.toFixed(2));
}

/** Lo que se guarda del pago (sin datos de la tarjeta: marca, tipo y cuotas). */
export type DatosDelPago = {
  externalPaymentId?: string;
  paidTotalMinor?: bigint;
  installments?: number;
  cardBrand?: string;
  cardType?: string;
  /** Banco del cliente, si lo dice. */
  issuerName?: string;
  challengeUrl?: string | null;
};

export function datosDeOrdenOnline(orden: OrdenMp): DatosDelPago {
  const pago = orden.transactions?.payments?.[0];
  const pagado = importeDeMp(pago?.paid_amount ?? orden.total_paid_amount);
  return {
    externalPaymentId: pago?.id,
    paidTotalMinor: pagado && pagado > 0n ? pagado : undefined,
    installments: pago?.payment_method?.installments,
    cardBrand: pago?.payment_method?.id?.slice(0, 40),
    cardType: pago?.payment_method?.type?.slice(0, 30),
    challengeUrl: pago?.payment_method?.transaction_security?.url ?? null,
  };
}

export function datosDePago(pago: PagoMp): DatosDelPago {
  return {
    externalPaymentId: String(pago.id),
    paidTotalMinor: centavosDeNumero(
      pago.transaction_details?.total_paid_amount,
    ),
    installments: pago.installments,
    cardBrand: pago.payment_method_id?.slice(0, 40),
    cardType: pago.payment_type_id?.slice(0, 30),
  };
}

/**
 * ¿La orden pagada es la de este intento? Misma referencia, mismo importe
 * pedido (el de contado: el interés de las cuotas va aparte) y en pesos.
 */
export function ordenCoincide(
  orden: OrdenMp,
  intento: { id: string; amountMinor: bigint },
): boolean {
  return (
    orden.external_reference === intento.id &&
    importeDeMp(orden.total_amount) === intento.amountMinor &&
    (orden.currency === undefined || orden.currency === "ARS")
  );
}

/** Lo mismo para un pago de la API de pagos, con la cuenta que cobró. */
export function pagoCoincide(
  pago: PagoMp,
  intento: { id: string; amountMinor: bigint; providerAccount: string },
): boolean {
  return (
    pago.external_reference === intento.id &&
    centavosDeNumero(pago.transaction_amount) === intento.amountMinor &&
    (pago.currency_id === undefined || pago.currency_id === "ARS") &&
    (pago.collector_id === undefined ||
      String(pago.collector_id) === intento.providerAccount)
  );
}

/** El plan no cobró interés: el cliente pagó lo mismo que de contado. */
export const sinInteres = (amountMinor: bigint, pagadoMinor?: bigint) =>
  pagadoMinor === undefined ? undefined : pagadoMinor === amountMinor;

/** Por qué no pasó la tarjeta, en palabras del cliente. */
export function motivoDeRechazo(detalle: string | undefined): string {
  switch (detalle) {
    case "cc_rejected_insufficient_amount":
    case "insufficient_amount":
      return "La tarjeta no tiene saldo o límite suficiente.";
    case "cc_rejected_bad_filled_security_code":
      return "Revisá el código de seguridad.";
    case "cc_rejected_bad_filled_date":
      return "Revisá la fecha de vencimiento.";
    case "cc_rejected_bad_filled_card_number":
    case "cc_rejected_bad_filled_other":
      return "Revisá los datos de la tarjeta.";
    // El segundo es como lo informa Orders API (cuenta real, 22/12/2026,
    // SISTEMA-182).
    case "cc_rejected_call_for_authorize":
    case "required_call_for_authorize":
      return "El banco pide que autorices el pago: comunicate con él o usá otra tarjeta.";
    case "cc_rejected_card_disabled":
      return "La tarjeta está deshabilitada: comunicate con el banco o usá otra.";
    // El segundo es como lo informa Orders API (comprobado con la cuenta de
    // prueba, 21/12/2026).
    case "cc_rejected_3ds_challenge":
    case "3ds_challenge_failed":
      return "No se pudo validar la tarjeta con el banco. Probá de nuevo o usá otra.";
    case "cc_rejected_duplicated_payment":
      return "Ya hiciste un pago igual hace un momento. Revisá Mis pedidos antes de pagar otra vez.";
    case "cc_rejected_max_attempts":
      return "Hiciste demasiados intentos con esta tarjeta. Usá otra.";
    case "cc_rejected_high_risk":
    case "rejected_high_risk":
      return "El pago no se aprobó. Usá otra tarjeta u otra forma de pago.";
    // Como lo informa Orders API con una cuenta real (comprobado el
    // 22/12/2026, SISTEMA-182).
    case "rejected_by_issuer":
    case "cc_rejected_other_reason":
      return "Tu banco rechazó el pago. Comunicate con el banco o probá con otra tarjeta.";
    default:
      return "El banco no aprobó el pago. Probá con otra tarjeta u otra forma de pago.";
  }
}

/** Lo que antepone el sistema a los rechazos de un proveedor (aErrorDeProveedor). */
const RECHAZO_TECNICO = /^(Mercado Pago|MODO|Payway) no aceptó el pedido/;

/**
 * Lo que ve el cliente cuando el cobro falla (SISTEMA-182). Un rechazo de
 * Mercado Pago llega en su idioma técnico («The following transactions
 * failed: PAY…: rejected_by_issuer», «Properties not supported»): se traduce
 * con su código y, si no se conoce, queda un aviso general. El detalle
 * técnico queda en el registro de la API. Los mensajes propios del sistema
 * ya están en palabras del cliente y pasan igual.
 */
export function motivoParaElCliente(
  mensaje: string,
  general = "No pudimos cobrar con esta tarjeta. Probá con otra tarjeta u otra forma de pago.",
): string {
  if (!RECHAZO_TECNICO.test(mensaje)) return mensaje;
  const codigo = /:\s*([a-z0-9_]+)\s*$/.exec(mensaje)?.[1];
  if (codigo) return motivoDeRechazo(codigo);
  return general;
}

/** "CFT_249,00%|TEA_184,00%" → { cft: "249,00%", tea: "184,00%" }. */
export function tasasDeEtiquetas(labels: readonly string[] | undefined): {
  cft: string | null;
  tea: string | null;
} {
  const texto = (labels ?? []).find((l) => l.includes("CFT_")) ?? "";
  const valor = (clave: string) =>
    new RegExp(`${clave}_([0-9.,]+%)`).exec(texto)?.[1] ?? null;
  return { cft: valor("CFT"), tea: valor("TEA") };
}

/** Un plan de cuotas tal como se muestra en la gestión. */
export type PlanVerificado = {
  cuotas: number;
  sinInteres: boolean;
  /** En cuántos emisores de esa marca está. */
  emisores: number;
  cft: string | null;
  tea: string | null;
};

export type MarcaVerificada = {
  marca: string;
  tipo: string | null;
  planes: PlanVerificado[];
};

/**
 * Resume las cuotas que devuelve el proveedor para una marca: qué cantidades
 * ofrece y cuáles salen sin interés para el cliente (tasa 0). Es lo que el
 * proveedor tiene activo, no lo que la farmacia quisiera. Un plan con interés
 * sin CFT se descarta (no se puede informar como pide la norma).
 */
export function resumirCuotas(
  marca: string,
  cuotas: CuotasMp,
): MarcaVerificada {
  const porCantidad = new Map<number, PlanVerificado>();
  for (const emisor of cuotas)
    for (const plan of emisor.payer_costs) {
      const sinInteresPlan = plan.installment_rate === 0;
      const { cft, tea } = tasasDeEtiquetas(plan.labels);
      if (!sinInteresPlan && !cft) continue;
      const previo = porCantidad.get(plan.installments);
      porCantidad.set(plan.installments, {
        cuotas: plan.installments,
        // Sin interés si lo es en al menos un emisor (suele depender del banco).
        sinInteres: (previo?.sinInteres ?? false) || sinInteresPlan,
        emisores: (previo?.emisores ?? 0) + 1,
        cft: previo?.cft ?? cft,
        tea: previo?.tea ?? tea,
      });
    }
  return {
    marca,
    tipo: cuotas[0]?.payment_type_id ?? null,
    planes: [...porCantidad.values()].sort((a, b) => a.cuotas - b.cuotas),
  };
}

/** Marcas que se consultan en «Verificar configuración». */
export const MARCAS_PARA_VERIFICAR = [
  "visa",
  "master",
  "amex",
  "naranja",
  "cabal",
] as const;

/** Importe de referencia para consultar cuotas: $100.000. */
export const IMPORTE_DE_REFERENCIA = 10_000_000n;
