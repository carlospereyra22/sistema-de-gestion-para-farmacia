/**
 * Reglas puras de los puntos de clientes (SISTEMA-129). Sin base de datos:
 * las usan la API (autoridad) y, copiadas tal cual, la web para mostrar lo
 * mismo antes de cobrar (`apps/web/src/lib/puntos-reglas.ts`, un test verifica
 * que sean iguales). Importes en centavos `bigint`; puntos enteros.
 */

export type FormaDeSumar = "PERCENT" | "PER_AMOUNT";

export type ReglasPuntos = {
  earnMode: FormaDeSumar;
  /** Modo porcentaje: puntos básicos (1000 = 10 %). */
  earnPercentBps: number | null;
  /** Modo "1 punto cada $X": X en centavos. */
  earnStepMinor: bigint | null;
  /**
   * Equivalencia del canje: `pointsPerValue` puntos descuentan
   * `pointValueMinor` centavos ("5 puntos = $1"). Así nadie escribe "$0,20".
   */
  pointValueMinor: bigint;
  pointsPerValue: number;
  minRedeemPoints: number;
  /** Parte máxima de la compra que se paga con puntos (10000 = 100 %). */
  maxRedeemPercentBps: number;
};

/** Puntos que suma un importe cobrado. Lo que no llega a un punto no se acumula. */
export function puntosPorMonto(
  reglas: ReglasPuntos,
  baseMinor: bigint,
): number {
  if (baseMinor <= 0n) return 0;
  let puntos = 0n;
  if (reglas.earnMode === "PER_AMOUNT") {
    const paso = reglas.earnStepMinor ?? 0n;
    if (paso <= 0n) return 0;
    puntos = baseMinor / paso;
  } else {
    const bps = BigInt(reglas.earnPercentBps ?? 0);
    if (bps <= 0n || reglas.pointValueMinor <= 0n) return 0;
    // El porcentaje de lo cobrado, en pesos, pasado a puntos.
    puntos =
      (baseMinor * bps * BigInt(porValor(reglas))) /
      (10000n * reglas.pointValueMinor);
  }
  return Number(puntos);
}

const porValor = (reglas: ReglasPuntos) =>
  Math.max(1, Math.floor(reglas.pointsPerValue || 1));

/** Cuánto descuentan `puntos` (redondeado hacia abajo al centavo). */
export function descuentoDePuntos(
  reglas: ReglasPuntos,
  puntos: number,
): bigint {
  if (puntos <= 0 || reglas.pointValueMinor <= 0n) return 0n;
  return (BigInt(puntos) * reglas.pointValueMinor) / BigInt(porValor(reglas));
}

/** Lo máximo que se puede descontar con puntos en una compra de `totalMinor`. */
export function topeDescuento(
  reglas: ReglasPuntos,
  totalMinor: bigint,
): bigint {
  if (totalMinor <= 0n) return 0n;
  return (totalMinor * BigInt(reglas.maxRedeemPercentBps)) / 10000n;
}

/**
 * Cuántos puntos se pueden usar como máximo: los del saldo, sin pasar el
 * tope de la compra. Si no llega al mínimo para canjear, 0.
 */
export function maximoCanjeable(
  reglas: ReglasPuntos,
  saldo: number,
  totalMinor: bigint,
): number {
  if (saldo <= 0 || reglas.pointValueMinor <= 0n) return 0;
  const porTope = Number(
    (topeDescuento(reglas, totalMinor) * BigInt(porValor(reglas))) /
      reglas.pointValueMinor,
  );
  const maximo = Math.min(saldo, porTope);
  return maximo < Math.max(1, reglas.minRedeemPoints) ? 0 : maximo;
}

export type ErrorCanje = "PUNTOS_INVALIDOS" | "MINIMO" | "SALDO" | "TOPE";

/**
 * Valida un canje y devuelve su descuento. `saldo` es lo disponible para
 * usar (ya sin lo reservado en otros pedidos).
 */
export function canjear(
  reglas: ReglasPuntos,
  puntos: number,
  saldo: number,
  totalMinor: bigint,
): { descuentoMinor: bigint } | { error: ErrorCanje } {
  if (!Number.isSafeInteger(puntos) || puntos <= 0)
    return { error: "PUNTOS_INVALIDOS" };
  if (puntos < reglas.minRedeemPoints) return { error: "MINIMO" };
  if (puntos > saldo) return { error: "SALDO" };
  const descuentoMinor = descuentoDePuntos(reglas, puntos);
  if (descuentoMinor > topeDescuento(reglas, totalMinor))
    return { error: "TOPE" };
  return { descuentoMinor };
}

/**
 * Reparte un descuento entre renglones en proporción a lo que vale cada uno
 * (neto). El resto del redondeo va al último renglón con importe; nunca deja
 * un renglón por debajo de cero.
 */
export function repartirDescuento(
  netos: readonly bigint[],
  descuentoMinor: bigint,
): bigint[] {
  const partes = netos.map(() => 0n);
  const total = netos.reduce(
    (suma, neto) => suma + (neto > 0n ? neto : 0n),
    0n,
  );
  if (descuentoMinor <= 0n || total <= 0n) return partes;
  const tope = descuentoMinor > total ? total : descuentoMinor;
  let asignado = 0n;
  let ultimo = -1;
  netos.forEach((neto, indice) => {
    if (neto <= 0n) return;
    partes[indice] = (tope * neto) / total;
    asignado += partes[indice]!;
    ultimo = indice;
  });
  let resto = tope - asignado;
  // El resto entra primero en el último renglón y, si no alcanza, en los
  // anteriores con lugar.
  for (let indice = ultimo; indice >= 0 && resto > 0n; indice--) {
    const neto = netos[indice]!;
    if (neto <= 0n) continue;
    const lugar = neto - partes[indice]!;
    const suma = resto < lugar ? resto : lugar;
    partes[indice] = partes[indice]! + suma;
    resto -= suma;
  }
  return partes;
}

export type LotePuntos = {
  id: string;
  remaining: number;
  expiresAt: Date | null;
  createdAt: Date;
};

/** Orden de consumo: primero los que vencen antes; los que no vencen, al final. */
export function ordenarLotes<T extends LotePuntos>(lotes: readonly T[]): T[] {
  return [...lotes].sort((a, b) => {
    const va = a.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const vb = b.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY;
    if (va !== vb) return va - vb;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });
}

/**
 * Qué lotes se consumen para restar `puntos` (FIFO por vencimiento). Si no
 * alcanza, consume todo lo que hay: el faltante deja el saldo en negativo.
 */
export function consumirLotes(
  lotes: readonly LotePuntos[],
  puntos: number,
): { id: string; usados: number }[] {
  const consumo: { id: string; usados: number }[] = [];
  let falta = puntos;
  for (const lote of ordenarLotes(lotes)) {
    if (falta <= 0) break;
    if (lote.remaining <= 0) continue;
    const usados = Math.min(lote.remaining, falta);
    consumo.push({ id: lote.id, usados });
    falta -= usados;
  }
  return consumo;
}

/**
 * Lo que queda disponible en un lote nuevo de `puntos` cuando el saldo es
 * `saldo` antes de sumarlo: si el saldo era negativo, el lote primero cubre
 * esa deuda.
 */
export function restanteDeLoteNuevo(puntos: number, saldo: number): number {
  const deuda = saldo < 0 ? -saldo : 0;
  return Math.max(0, puntos - deuda);
}

/** Vencimiento de un lote sumado en `desde`, con `meses` (null = no vence). */
export function vencimientoDeLote(
  desde: Date,
  meses: number | null,
): Date | null {
  if (!meses) return null;
  const fecha = new Date(desde.getTime());
  const dia = fecha.getUTCDate();
  fecha.setUTCDate(1);
  fecha.setUTCMonth(fecha.getUTCMonth() + meses);
  // 31/01 + 1 mes = último día de febrero, no 03/03.
  const ultimoDia = new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth() + 1, 0),
  ).getUTCDate();
  fecha.setUTCDate(Math.min(dia, ultimoDia));
  return fecha;
}

/**
 * Parte de algo proporcional a `parte / total`, redondeada hacia abajo
 * (reversiones por nota de crédito).
 */
export function proporcional(
  valor: number,
  parteMinor: bigint,
  totalMinor: bigint,
): number {
  if (valor <= 0 || parteMinor <= 0n || totalMinor <= 0n) return 0;
  if (parteMinor >= totalMinor) return valor;
  return Number((BigInt(valor) * parteMinor) / totalMinor);
}
