import type { MiCuenta } from "./api";
import { fechaCivil, type Tono } from "./carrito";

/**
 * Textos de "Mi cuenta" (SISTEMA-124). Los saldos y los vencimientos los calcula
 * la API; acá sólo se dicen con palabras.
 */

type Pendiente = MiCuenta["pendientes"][number];

/** "Vencido hace 3 días", "Vence hoy", "Vence en 5 días", "Vence el 15/12/2026". */
export function textoDelVencimiento(
  p: Pick<Pendiente, "vence" | "dias" | "estado">,
): {
  texto: string;
  tono: Tono;
} {
  if (!p.vence || p.dias === null)
    return { texto: "Sin vencimiento", tono: "neutro" };
  if (p.dias < 0)
    return {
      texto: `Vencido hace ${-p.dias} ${-p.dias === 1 ? "día" : "días"}`,
      tono: "mal",
    };
  if (p.dias === 0) return { texto: "Vence hoy", tono: "aviso" };
  if (p.estado === "VENCE_PRONTO")
    return {
      texto: `Vence en ${p.dias} ${p.dias === 1 ? "día" : "días"}`,
      tono: "aviso",
    };
  return { texto: `Vence el ${fechaCivil(p.vence)}`, tono: "neutro" };
}

/** Parte pagada del comprobante, de 0 a 100 (para la barra). */
export function porcentajePagado(
  p: Pick<Pendiente, "totalMinor" | "pagadoMinor">,
) {
  const total = BigInt(p.totalMinor);
  if (total <= 0n) return 0;
  const parte = Number((BigInt(p.pagadoMinor) * 100n) / total);
  return Math.min(100, Math.max(0, parte));
}

/** Cuánto del límite de crédito está usado, de 0 a 100 (null sin límite). */
export function usoDelLimite(
  cuenta: Pick<MiCuenta, "saldoMinor" | "limiteMinor">,
) {
  if (!cuenta.limiteMinor) return null;
  const limite = BigInt(cuenta.limiteMinor);
  const saldo = BigInt(cuenta.saldoMinor);
  if (limite <= 0n) return null;
  if (saldo <= 0n) return 0;
  return Math.min(100, Number((saldo * 100n) / limite));
}

export const condicionDePago = (dias: number | null) =>
  dias === null ? "Sin plazo" : dias === 0 ? "Contado" : `${dias} días`;

/** "$ 1.500" sin el signo: el saldo a favor se dice con palabras. */
export const sinSigno = (minor: string) =>
  minor.startsWith("-") ? minor.slice(1) : minor;

const ZONA = "America/Argentina/Buenos_Aires";

/** "20/11/2026" en hora de Argentina. */
export const fechaDelMovimiento = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    timeZone: ZONA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));

/**
 * Dirección de la hoja del remito o la factura de un comprobante. Abierta desde
 * un pedido, lleva su id para que "volver" regrese a ese pedido (SISTEMA-132).
 */
export const rutaDelDocumento = (
  slug: string,
  saleId: string,
  documento: "remito" | "factura" | "interno",
  pedidoId?: string,
) => {
  const params = new URLSearchParams();
  if (documento !== "remito") params.set("doc", documento);
  if (pedidoId) params.set("pedido", pedidoId);
  const consulta = params.toString();
  return `/${slug}/cuenta/comprobante/${saleId}${consulta ? `?${consulta}` : ""}`;
};

const ID_PEDIDO = /^[0-9a-f-]{36}$/i;

/**
 * A dónde vuelve la hoja de un documento (SISTEMA-132): al pedido desde el que
 * se abrió o, si no, a Mi cuenta. Un valor que no es un id se ignora.
 */
export function volverDelDocumento(slug: string, pedidoId: string | null) {
  return pedidoId && ID_PEDIDO.test(pedidoId)
    ? { ruta: `/${slug}/pedidos/${pedidoId}`, texto: "Volver al pedido" }
    : { ruta: `/${slug}/cuenta`, texto: "Mi cuenta" };
}

/** Dirección del recibo de un pago. */
export const rutaDelRecibo = (slug: string, movementId: string) =>
  `/${slug}/cuenta/recibo/${movementId}`;
