import type { CashMovementCategory } from "../cash/cash-movement-category";
import type { CuentaSistema } from "./plan-de-cuentas";

/** Reglas puras de Tesorería (SISTEMA-151). Ver docs/FINANZAS.md. */

export const TIPOS_CUENTA = [
  "CAJA",
  "BANCO",
  "BILLETERA",
  "TARJETAS",
  "OTRA",
] as const;
export type TipoCuenta = (typeof TIPOS_CUENTA)[number];

/** Cuentas que se crean a mano: las de caja salen de Caja. */
export const TIPOS_CUENTA_MANUAL = [
  "BANCO",
  "BILLETERA",
  "TARJETAS",
  "OTRA",
] as const satisfies readonly TipoCuenta[];

/** Medio de cobro o pago que entra en una cuenta por defecto. */
export const ROLES = [
  "TARJETAS",
  "TRANSFERENCIA",
  "MERCADO_PAGO",
  "OTROS",
  "EFECTIVO",
] as const;
export type Rol = (typeof ROLES)[number];

/** Cuenta que se crea sola la primera vez que hace falta cada medio. */
export const CUENTA_POR_DEFECTO: Record<
  Rol,
  { tipo: TipoCuenta; nombre: string; detalle: string }
> = {
  TARJETAS: {
    tipo: "TARJETAS",
    nombre: "Tarjetas a acreditar",
    detalle: "Cobros con tarjeta hasta que se acreditan",
  },
  TRANSFERENCIA: {
    tipo: "BANCO",
    nombre: "Banco",
    detalle: "Transferencias y cheques",
  },
  MERCADO_PAGO: {
    tipo: "BILLETERA",
    nombre: "Billetera / QR",
    detalle: "Cobros con Mercado Pago",
  },
  OTROS: {
    tipo: "OTRA",
    nombre: "Otros medios",
    detalle: "Cobros con otros medios",
  },
  EFECTIVO: {
    tipo: "OTRA",
    nombre: "Efectivo fuera de caja",
    detalle: "Efectivo que no está en una caja: rendiciones y pagos",
  },
};

/** Cuenta del plan que representa a cada tipo de cuenta de Tesorería. */
export const CONTABLE_POR_TIPO: Record<TipoCuenta, CuentaSistema> = {
  CAJA: "CAJA",
  BANCO: "BANCOS",
  BILLETERA: "MERCADO_PAGO",
  TARJETAS: "TARJETAS",
  OTRA: "VALORES",
};

/** Medio de una venta, cobro o pago -> la cuenta que lo recibe (fuera de una caja). */
export function rolDeMedio(medio: string): Rol | null {
  switch (medio) {
    case "CARD":
      return "TARJETAS";
    case "TRANSFER":
    case "CHECK":
      return "TRANSFERENCIA";
    case "MERCADO_PAGO":
      return "MERCADO_PAGO";
    case "OTHER":
      return "OTROS";
    case "CASH":
      return "EFECTIVO";
    default:
      // ACCOUNT (cuenta corriente) no mueve plata.
      return null;
  }
}

export const NOMBRE_MEDIO: Record<string, string> = {
  CASH: "Efectivo",
  CARD: "Tarjeta",
  TRANSFER: "Transferencia",
  CHECK: "Cheque",
  MERCADO_PAGO: "Mercado Pago",
  OTHER: "Otro medio",
  ACCOUNT: "Cuenta corriente",
};

/** Tipo de movimiento con que se muestra en Tesorería. */
export const TIPOS_MOVIMIENTO = [
  "VENTA",
  "ANULACION",
  "COBRO",
  "DEVOLUCION",
  "PAGO_PROVEEDOR",
  "CAJA",
  "DIFERENCIA_CAJA",
  "INGRESO",
  "EGRESO",
  "TRANSFERENCIA",
  "AJUSTE",
  "SALDO_INICIAL",
  "LIQUIDACION",
  "RETIRO",
  // Comisión, costo de cuotas y retenciones de Mercado Pago (SISTEMA-179).
  "COSTOS_MP",
] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

export const NOMBRE_TIPO_MOVIMIENTO: Record<TipoMovimiento, string> = {
  VENTA: "Venta",
  ANULACION: "Anulación",
  COBRO: "Cobro",
  DEVOLUCION: "Devolución",
  PAGO_PROVEEDOR: "Pago a proveedor",
  CAJA: "Movimiento de caja",
  DIFERENCIA_CAJA: "Diferencia de caja",
  INGRESO: "Ingreso",
  EGRESO: "Egreso",
  TRANSFERENCIA: "Transferencia",
  AJUSTE: "Ajuste",
  SALDO_INICIAL: "Saldo inicial",
  LIQUIDACION: "Liquidación de tarjetas",
  RETIRO: "Retiro de caja",
  COSTOS_MP: "Comisiones de Mercado Pago",
};

/** Movimiento de una caja de Caja, según su concepto (cash-movement-category). */
export function tipoDeMovimientoDeCaja(
  categoria: CashMovementCategory,
): TipoMovimiento {
  switch (categoria) {
    case "SALE_CHANGE":
    case "PENDING_ASSIGNMENT":
      return "VENTA";
    case "SALE_CHANGE_REVERSAL":
    case "PENDING_REVERSAL":
      return "ANULACION";
    case "ACCOUNT_COLLECTION":
      return "COBRO";
    case "CREDIT_NOTE":
      return "DEVOLUCION";
    case "SUPPLIER_PAYMENT":
    case "SUPPLIER_PAYMENT_REVERSAL":
      return "PAGO_PROVEEDOR";
    case "TREASURY":
      return "TRANSFERENCIA";
    default:
      return "CAJA";
  }
}

/** Saldo, ingresos y egresos de hoy a partir de los movimientos. */
export function resumenDeCuentas(
  movimientos: readonly { importeMinor: bigint; fecha: Date }[],
  inicioDeHoy: Date,
) {
  let saldo = 0n;
  let ingresosHoy = 0n;
  let egresosHoy = 0n;
  for (const movimiento of movimientos) {
    saldo += movimiento.importeMinor;
    if (movimiento.fecha < inicioDeHoy) continue;
    if (movimiento.importeMinor > 0n) ingresosHoy += movimiento.importeMinor;
    else egresosHoy -= movimiento.importeMinor;
  }
  return { saldo, ingresosHoy, egresosHoy };
}

/** Medianoche de Argentina (UTC-3, sin horario de verano) del día de `fecha`. */
export function inicioDelDiaArgentina(fecha: Date): Date {
  const local = new Date(fecha.getTime() - 3 * 3600_000);
  return new Date(
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate(),
      3,
    ),
  );
}

/** "AAAA-MM-DD" civil de Argentina de un instante. */
export function fechaCivilArgentina(fecha: Date): string {
  return new Date(fecha.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

/** "AAAA-MM-DD" civil -> el instante en que empieza ese día en Argentina. */
export function instanteDeFechaCivil(fecha: string): Date {
  return new Date(`${fecha}T03:00:00.000Z`);
}

/**
 * Sólo un banco puede quedar en negativo (descubierto). Una billetera, las
 * tarjetas a acreditar u otra cuenta no pueden dar más plata de la que tienen;
 * la caja se controla contra su efectivo esperado.
 */
export const puedeQuedarNegativa = (tipo: string) => tipo === "BANCO";

/** El motivo para rechazar una salida que deja la cuenta en negativo, o null. */
export function salidaSinSaldo(input: {
  tipo: string;
  nombre: string;
  saldoMinor: bigint;
  salidaMinor: bigint;
}): string | null {
  if (puedeQuedarNegativa(input.tipo) || input.tipo === "CAJA") return null;
  if (input.salidaMinor <= input.saldoMinor) return null;
  return `${input.nombre} tiene ${formatoPesos(input.saldoMinor)}: no alcanza para sacar ${formatoPesos(input.salidaMinor)}. Si ya tenía plata antes de usar Tesorería, cargá su saldo inicial.`;
}

const formatoPesos = (minor: bigint) => {
  const negativo = minor < 0n;
  const valor = negativo ? -minor : minor;
  const enteros = (valor / 100n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const centavos = (valor % 100n).toString().padStart(2, "0");
  return `${negativo ? "−" : ""}$ ${enteros},${centavos}`;
};

/** Liquidación de tarjetas: lo que llega al banco. */
export function netoDeLiquidacion(input: {
  brutoMinor: bigint;
  comisionMinor: bigint;
  retencionesMinor: bigint;
}): bigint {
  const neto = input.brutoMinor - input.comisionMinor - input.retencionesMinor;
  if (input.brutoMinor <= 0n)
    throw new RangeError("Ingresá el total liquidado.");
  if (input.comisionMinor < 0n || input.retencionesMinor < 0n)
    throw new RangeError(
      "La comisión y las retenciones no pueden ser negativas.",
    );
  if (neto <= 0n)
    throw new RangeError(
      "La comisión y las retenciones no pueden superar el total liquidado.",
    );
  return neto;
}

/** Ajuste: la diferencia entre el saldo real informado y el del sistema. */
export function importeDeAjuste(saldoActual: bigint, saldoReal: bigint) {
  return saldoReal - saldoActual;
}
