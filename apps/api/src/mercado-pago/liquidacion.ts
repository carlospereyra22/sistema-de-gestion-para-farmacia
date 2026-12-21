import type { PagoMp } from "./mercado-pago-cliente";
import { importeDeMp } from "./reglas";

/**
 * Liquidación de un cobro de Mercado Pago (SISTEMA-179), tal como la informa
 * el pago (`GET /v1/payments`). Qué sale de dónde:
 *
 * - Documentado (referencia oficial «Obtener pago»): `transaction_amount`,
 *   `transaction_amount_refunded`, `transaction_details.net_received_amount`
 *   («monto neto recibido»), `total_paid_amount` y `money_release_date`.
 * - Comprobado con pagos de la cuenta de prueba (21/12/2026), sin definición
 *   en la referencia: `charges_details` / `fee_details` con la comisión
 *   (`mercadopago_fee`) y el financiamiento (`financing_fee`), quién lo paga
 *   (`collector` = el local, `payer` = el cliente) y lo devuelto; y
 *   `money_release_status` (pending / released).
 * - Las retenciones no se adivinan por nombre (no hay definición ni pagos
 *   reales con ellas): son lo que Mercado Pago se quedó (cobrado − neto) que
 *   no es comisión ni costo de cuotas. Con los pagos de prueba esa cuenta da 0.
 *
 * El interés de las cuotas que paga el cliente (`financing_fee` con
 * `from: payer`) es de Mercado Pago, no del local: no se cuenta.
 */

export type Liquidacion = {
  cobradoMinor: bigint;
  pagadoMinor: bigint;
  comisionMinor: bigint;
  costoCuotasMinor: bigint;
  retencionesMinor: bigint;
  netoMinor: bigint;
  devueltoMinor: bigint;
  liberaAt: Date | null;
  liberada: boolean;
  estadoMp: string;
  medio: string | null;
  tipoMedio: string | null;
  cuotas: number | null;
  pagadoAt: Date | null;
};

/** Número de la API de pagos → centavos, sin pasar por cuentas con decimales. */
export function centavos(valor: unknown): bigint {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return 0n;
  const signo = valor < 0 ? -1n : 1n;
  return signo * (importeDeMp(Math.abs(valor).toFixed(2)) ?? 0n);
}

const fecha = (valor: string | null | undefined) => {
  if (!valor) return null;
  const leida = new Date(valor);
  return Number.isNaN(leida.getTime()) ? null : leida;
};

export function liquidacionDePago(pago: PagoMp): Liquidacion {
  // Comisión y costo de cuotas a cargo del local: lo original (para la cuenta
  // de las retenciones) y lo que queda después de lo devuelto.
  let comisionOriginal = 0n;
  let cuotasOriginal = 0n;
  let comision = 0n;
  let costoCuotas = 0n;
  if (pago.charges_details?.length) {
    for (const cargo of pago.charges_details) {
      if (cargo.accounts?.from !== "collector" || cargo.type !== "fee")
        continue;
      const original = centavos(cargo.amounts?.original);
      const queda = original - centavos(cargo.amounts?.refunded);
      if (cargo.name === "financing_fee") {
        cuotasOriginal += original;
        costoCuotas += queda > 0n ? queda : 0n;
      } else {
        comisionOriginal += original;
        comision += queda > 0n ? queda : 0n;
      }
    }
  } else {
    for (const cargo of pago.fee_details ?? []) {
      if (cargo.fee_payer !== "collector") continue;
      if (cargo.type === "financing_fee") costoCuotas += centavos(cargo.amount);
      else comision += centavos(cargo.amount);
    }
    comisionOriginal = comision;
    cuotasOriginal = costoCuotas;
  }
  const cobrado = centavos(pago.transaction_amount);
  const devuelto = centavos(pago.transaction_amount_refunded);
  const informado = pago.transaction_details?.net_received_amount;
  const neto =
    typeof informado === "number"
      ? centavos(informado)
      : cobrado - comision - costoCuotas;
  // Lo que Mercado Pago se quedó y no es comisión ni cuotas: retenciones e
  // impuestos (el neto informado no cambia con una devolución).
  const otros = cobrado - neto - comisionOriginal - cuotasOriginal;
  return {
    cobradoMinor: cobrado,
    pagadoMinor:
      centavos(pago.transaction_details?.total_paid_amount) || cobrado,
    comisionMinor: comision,
    costoCuotasMinor: costoCuotas,
    retencionesMinor: otros > 0n ? otros : 0n,
    netoMinor: neto,
    devueltoMinor: devuelto,
    liberaAt: fecha(pago.money_release_date),
    liberada: pago.money_release_status === "released",
    estadoMp: (pago.status ?? "desconocido").slice(0, 30),
    medio: pago.payment_method_id?.slice(0, 40) ?? null,
    tipoMedio: pago.payment_type_id?.slice(0, 30) ?? null,
    cuotas: typeof pago.installments === "number" ? pago.installments : null,
    pagadoAt: fecha(pago.date_approved),
  };
}

/** Lo que Mercado Pago le descuenta al local por el cobro. */
export const costoDelCobro = (l: {
  comisionMinor: bigint;
  costoCuotasMinor: bigint;
  retencionesMinor: bigint;
}) => l.comisionMinor + l.costoCuotasMinor + l.retencionesMinor;

/**
 * Cuándo volver a mirarlo: liberado, en un mes (por un contracargo o una
 * devolución tardía); si no, cada seis horas o apenas se libere.
 */
export function proximaConsulta(l: Liquidacion, ahora: Date): Date {
  if (l.liberada) return new Date(ahora.getTime() + 30 * 86_400_000);
  const seisHoras = new Date(ahora.getTime() + 6 * 3_600_000);
  if (l.liberaAt && l.liberaAt > ahora && l.liberaAt < seisHoras)
    return new Date(l.liberaAt.getTime() + 15 * 60_000);
  return seisHoras;
}

/**
 * Tarifario desde los cobros reales (SISTEMA-179): por cantidad de cuotas,
 * cuánto se llevó Mercado Pago en promedio, en puntos básicos sobre lo
 * cobrado. Sin cobros, no hay dato (nunca 0).
 */
export function tarifarioDeCobros(
  cobros: readonly {
    cuotas: number | null;
    cobradoMinor: bigint;
    comisionMinor: bigint;
    costoCuotasMinor: bigint;
  }[],
): {
  cuotas: number;
  cobros: number;
  comisionBps: number;
  costoCuotasBps: number;
}[] {
  const porCuotas = new Map<
    number,
    { n: number; cobrado: bigint; comision: bigint; cuotas: bigint }
  >();
  for (const c of cobros) {
    if (c.cobradoMinor <= 0n) continue;
    const clave = c.cuotas ?? 1;
    const actual = porCuotas.get(clave) ?? {
      n: 0,
      cobrado: 0n,
      comision: 0n,
      cuotas: 0n,
    };
    actual.n += 1;
    actual.cobrado += c.cobradoMinor;
    actual.comision += c.comisionMinor;
    actual.cuotas += c.costoCuotasMinor;
    porCuotas.set(clave, actual);
  }
  return [...porCuotas]
    .sort(([a], [b]) => a - b)
    .map(([cuotas, t]) => ({
      cuotas,
      cobros: t.n,
      comisionBps: Number((t.comision * 10_000n) / t.cobrado),
      costoCuotasBps: Number((t.cuotas * 10_000n) / t.cobrado),
    }));
}

export type EstadoLiquidacion =
  "SIN_DATOS" | "A_LIBERAR" | "ACREDITADO" | "DEVUELTO";

/** Cómo se muestra cada cobro en Tesorería → Mercado Pago. */
export function estadoDeLiquidacion(
  l: {
    estadoMp: string;
    cobradoMinor: bigint;
    devueltoMinor: bigint;
    liberada: boolean;
  } | null,
): EstadoLiquidacion {
  if (!l) return "SIN_DATOS";
  if (
    l.estadoMp === "refunded" ||
    l.estadoMp === "charged_back" ||
    (l.cobradoMinor > 0n && l.devueltoMinor >= l.cobradoMinor)
  )
    return "DEVUELTO";
  return l.liberada ? "ACREDITADO" : "A_LIBERAR";
}

/**
 * Neto que le queda al local. Mercado Pago sigue informando el neto original
 * después de una devolución (comprobado con la cuenta de prueba el
 * 21/12/2026: un pago devuelto entero conserva su `net_received_amount`), así
 * que se le resta lo devuelto.
 */
export function netoQueQueda(netoMinor: bigint, devueltoMinor: bigint): bigint {
  const queda = netoMinor - devueltoMinor;
  return queda > 0n ? queda : 0n;
}
