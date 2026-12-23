import { pesos } from "./finanzas";

/**
 * Ejemplos de la guía de Tesorería y de Contabilidad (SISTEMA-191).
 *
 * Las dos guías cuentan el mismo mes de un negocio cualquiera. Acá están sólo
 * los datos: los saldos y totales que muestran se calculan, así un ejemplo
 * nunca dice un número que no cierra. Importes en centavos.
 */

const $ = (enteros: number) => BigInt(enteros) * 100n;

/**
 * "$ 76.000": los ejemplos son redondos y los centavos sólo distraen. El
 * espacio es fijo para que el signo no quede solo al final de un renglón.
 */
export const enPesos = (centavos: bigint) =>
  pesos(centavos).replace(/,00$/, "").replace(" ", "\u00a0");

/** Cuentas del plan inicial que usan los ejemplos (plan-de-cuentas.ts de la API). */
export const CUENTAS_DE_LA_GUIA = {
  CAJA: { codigo: "1.1.01.01", nombre: "Caja", tipo: "ACTIVO" },
  BANCOS: { codigo: "1.1.01.02", nombre: "Bancos", tipo: "ACTIVO" },
  DEUDORES: {
    codigo: "1.1.02.01",
    nombre: "Deudores por ventas",
    tipo: "ACTIVO",
  },
  TARJETAS: {
    codigo: "1.1.02.02",
    nombre: "Tarjetas a cobrar",
    tipo: "ACTIVO",
  },
  RETENCIONES: {
    codigo: "1.1.03.02",
    nombre: "Percepciones y otros impuestos a favor",
    tipo: "ACTIVO",
  },
  MERCADERIAS: { codigo: "1.1.04.01", nombre: "Mercaderías", tipo: "ACTIVO" },
  PROVEEDORES: { codigo: "2.1.01.01", nombre: "Proveedores", tipo: "PASIVO" },
  SUELDOS_A_PAGAR: {
    codigo: "2.1.03.01",
    nombre: "Sueldos a pagar",
    tipo: "PASIVO",
  },
  CARGAS_A_PAGAR: {
    codigo: "2.1.03.02",
    nombre: "Cargas sociales a pagar",
    tipo: "PASIVO",
  },
  RESULTADOS_NO_ASIGNADOS: {
    codigo: "3.2.01",
    nombre: "Resultados no asignados",
    tipo: "PATRIMONIO",
  },
  VENTAS: {
    codigo: "4.1.01",
    nombre: "Ventas de mercaderías",
    tipo: "INGRESO",
  },
  DEVOLUCIONES: {
    codigo: "4.1.02",
    nombre: "Devoluciones sobre ventas",
    tipo: "INGRESO",
  },
  COSTO: {
    codigo: "5.1.02",
    nombre: "Costo de mercaderías vendidas",
    tipo: "GASTO",
  },
  COMISIONES: {
    codigo: "5.2.04",
    nombre: "Comisiones de tarjetas",
    tipo: "GASTO",
  },
  SUELDOS: { codigo: "5.3.01", nombre: "Sueldos y jornales", tipo: "GASTO" },
  CARGAS: { codigo: "5.3.02", nombre: "Cargas sociales", tipo: "GASTO" },
  SERVICIOS: { codigo: "5.3.04", nombre: "Servicios", tipo: "GASTO" },
  DIFERENCIAS: {
    codigo: "5.4.02",
    nombre: "Diferencias de caja",
    tipo: "GASTO",
  },
} as const;
export type CuentaDeLaGuia = keyof typeof CUENTAS_DE_LA_GUIA;

export type LineaDeEjemplo = {
  cuenta: CuentaDeLaGuia;
  debe: bigint;
  haber: bigint;
};

const debe = (cuenta: CuentaDeLaGuia, pesos: number): LineaDeEjemplo => ({
  cuenta,
  debe: $(pesos),
  haber: 0n,
});
const haber = (cuenta: CuentaDeLaGuia, pesos: number): LineaDeEjemplo => ({
  cuenta,
  debe: 0n,
  haber: $(pesos),
});

/** Dónde está la plata en Tesorería durante el mes de ejemplo. */
export const LUGARES = {
  CAJA: "Caja 1",
  BANCO: "Banco",
  TARJETAS: "Tarjetas a acreditar",
} as const;
export type Lugar = keyof typeof LUGARES;

export type PasoDelMes = {
  dia: number;
  titulo: string;
  /** Qué se hace en el sistema para que pase. */
  donde: string;
  /** Qué quiere decir su asiento, en palabras de todos los días. */
  significa: string;
  /** Lo que entra (+) o sale (−) de cada cuenta de Tesorería. */
  plata: Partial<Record<Lugar, bigint>>;
  asiento: LineaDeEjemplo[];
};

/** Un mes completo, del saldo inicial a la liquidación de la tarjeta. */
export const MES_DE_EJEMPLO: readonly PasoDelMes[] = [
  {
    dia: 1,
    titulo: "Había $\u00a0500.000 en el banco",
    donde: "Tesorería › Cuentas › Cargar saldo",
    significa:
      "El negocio arranca con esa plata. No es una ganancia de este mes: ya la tenía, por eso va al patrimonio, que es lo de los dueños, en la cuenta «Resultados no asignados».",
    plata: { BANCO: $(500_000) },
    asiento: [
      debe("BANCOS", 500_000),
      haber("RESULTADOS_NO_ASIGNADOS", 500_000),
    ],
  },
  {
    dia: 3,
    titulo: "Llega mercadería por $\u00a0300.000, a pagar después",
    donde: "Cuentas por pagar › factura del proveedor",
    significa:
      "Hay más mercadería y también más deuda. Comprar no es un gasto: cambiaste una deuda por algo que vas a vender.",
    plata: {},
    asiento: [debe("MERCADERIAS", 300_000), haber("PROVEEDORES", 300_000)],
  },
  {
    dia: 5,
    titulo: "Ventas en efectivo por $\u00a0120.000 (costaron $\u00a070.000)",
    donde: "Ventas, con la caja abierta",
    significa:
      "Pasan dos cosas: entra plata por la venta y sale mercadería del local. Lo que había costado recién ahora se anota como gasto.",
    plata: { CAJA: $(120_000) },
    asiento: [
      debe("CAJA", 120_000),
      debe("COSTO", 70_000),
      haber("VENTAS", 120_000),
      haber("MERCADERIAS", 70_000),
    ],
  },
  {
    dia: 8,
    titulo: "Ventas con tarjeta por $\u00a080.000 (costaron $\u00a050.000)",
    donde: "Ventas",
    significa:
      "Es igual a la venta anterior, pero la plata todavía no llegó: la tarjeta te la debe.",
    plata: { TARJETAS: $(80_000) },
    asiento: [
      debe("TARJETAS", 80_000),
      debe("COSTO", 50_000),
      haber("VENTAS", 80_000),
      haber("MERCADERIAS", 50_000),
    ],
  },
  {
    dia: 10,
    titulo: "Se paga la luz, $\u00a030.000, desde el banco",
    donde: "Tesorería › Nuevo movimiento › Sale plata (cuenta Servicios)",
    significa: "Es un gasto del mes: la plata salió del banco y no vuelve.",
    plata: { BANCO: -$(30_000) },
    asiento: [debe("SERVICIOS", 30_000), haber("BANCOS", 30_000)],
  },
  {
    dia: 15,
    titulo: "Se le pagan $\u00a0150.000 al proveedor por transferencia",
    donde: "Cuentas por pagar › Registrar pago",
    significa:
      "No es un gasto nuevo: baja la deuda y baja el banco. El gasto ya se anotó al vender.",
    plata: { BANCO: -$(150_000) },
    asiento: [debe("PROVEEDORES", 150_000), haber("BANCOS", 150_000)],
  },
  {
    dia: 20,
    titulo: "Se cierra la caja y se depositan $\u00a0100.000",
    donde: "Tesorería › Cierres de caja › Registrar retiro",
    significa: "Es la misma plata en otro lugar. No ganaste ni perdiste.",
    plata: { CAJA: -$(100_000), BANCO: $(100_000) },
    asiento: [debe("BANCOS", 100_000), haber("CAJA", 100_000)],
  },
  {
    dia: 25,
    titulo: "La tarjeta deposita las ventas del día 8",
    donde: "Tesorería › Tarjetas a acreditar › Acreditar liquidación",
    significa:
      "La tarjeta paga lo que debía y se queda con su comisión, que es un gasto. La retención es un impuesto adelantado: queda a tu favor.",
    plata: { TARJETAS: -$(80_000), BANCO: $(76_000) },
    asiento: [
      debe("BANCOS", 76_000),
      debe("COMISIONES", 2_400),
      debe("RETENCIONES", 1_600),
      haber("TARJETAS", 80_000),
    ],
  },
];

/** La liquidación de tarjetas del día 25, desarmada. */
export const LIQUIDACION_DE_EJEMPLO = {
  total: $(80_000),
  comision: $(2_400),
  retenciones: $(1_600),
} as const;
export const netoDeLaLiquidacion =
  LIQUIDACION_DE_EJEMPLO.total -
  LIQUIDACION_DE_EJEMPLO.comision -
  LIQUIDACION_DE_EJEMPLO.retenciones;

/** Un cierre de caja con faltante y retiro. */
export const CIERRE_DE_EJEMPLO = {
  fondo: $(20_000),
  cobrosEnEfectivo: $(120_000),
  pagosEnEfectivo: $(5_000),
  contado: $(134_500),
} as const;
export function cuentasDelCierre(cierre = CIERRE_DE_EJEMPLO) {
  const esperado =
    cierre.fondo + cierre.cobrosEnEfectivo - cierre.pagosEnEfectivo;
  return {
    esperado,
    diferencia: cierre.contado - esperado,
    /** Se saca todo menos el fondo, que queda para dar vuelto. */
    retiro: cierre.contado - cierre.fondo,
  };
}

/** Un cobro por Mercado Pago en cuotas sin interés. */
export const COBRO_MP_DE_EJEMPLO = {
  cobrado: $(50_000),
  comision: $(2_000),
  cuotas: $(3_000),
  retenciones: $(500),
} as const;
export const netoDelCobroMp =
  COBRO_MP_DE_EJEMPLO.cobrado -
  COBRO_MP_DE_EJEMPLO.comision -
  COBRO_MP_DE_EJEMPLO.cuotas -
  COBRO_MP_DE_EJEMPLO.retenciones;

/** Posición de IVA de un mes (sólo responsable inscripto). */
export const IVA_DE_EJEMPLO = {
  debito: $(42_000),
  credito: $(25_000),
  percepciones: $(2_000),
} as const;
export const ivaAPagarDelEjemplo =
  IVA_DE_EJEMPLO.debito - IVA_DE_EJEMPLO.credito - IVA_DE_EJEMPLO.percepciones;

/** Otros asientos que muestra la guía, además de los del mes. */
export const ASIENTOS_SUELTOS = {
  ventaACuenta: {
    titulo: "Venta de $\u00a050.000 en cuenta corriente (costó $\u00a030.000)",
    asiento: [
      debe("DEUDORES", 50_000),
      debe("COSTO", 30_000),
      haber("VENTAS", 50_000),
      haber("MERCADERIAS", 30_000),
    ],
  },
  cobroDeCuenta: {
    titulo: "Ese cliente paga $\u00a050.000 por transferencia",
    asiento: [debe("BANCOS", 50_000), haber("DEUDORES", 50_000)],
  },
  devolucion: {
    titulo:
      "Nota de crédito de $\u00a010.000 en efectivo; el producto (costó $\u00a06.000) vuelve al stock",
    asiento: [
      debe("DEVOLUCIONES", 10_000),
      debe("MERCADERIAS", 6_000),
      haber("CAJA", 10_000),
      haber("COSTO", 6_000),
    ],
  },
  faltante: {
    titulo: "Faltan $\u00a0500 al cerrar la caja",
    asiento: [debe("DIFERENCIAS", 500), haber("CAJA", 500)],
  },
  sueldos: {
    titulo: "Sueldos de noviembre",
    asiento: [
      debe("SUELDOS", 400_000),
      debe("CARGAS", 100_000),
      haber("SUELDOS_A_PAGAR", 400_000),
      haber("CARGAS_A_PAGAR", 100_000),
    ],
  },
} as const satisfies Record<
  string,
  { titulo: string; asiento: LineaDeEjemplo[] }
>;

export const totalDelAsiento = (lineas: readonly LineaDeEjemplo[]) => ({
  debe: lineas.reduce((suma, linea) => suma + linea.debe, 0n),
  haber: lineas.reduce((suma, linea) => suma + linea.haber, 0n),
});

/** El saldo de cada lugar después de cada paso del mes. */
export function saldosDelMes(
  pasos: readonly PasoDelMes[] = MES_DE_EJEMPLO,
): Record<Lugar, bigint>[] {
  let saldo: Record<Lugar, bigint> = { CAJA: 0n, BANCO: 0n, TARJETAS: 0n };
  return pasos.map((paso) => {
    saldo = {
      CAJA: saldo.CAJA + (paso.plata.CAJA ?? 0n),
      BANCO: saldo.BANCO + (paso.plata.BANCO ?? 0n),
      TARJETAS: saldo.TARJETAS + (paso.plata.TARJETAS ?? 0n),
    };
    return saldo;
  });
}

/** Debe menos haber de una cuenta en todo el mes (deudor en positivo). */
export const saldoContable = (
  cuenta: CuentaDeLaGuia,
  pasos: readonly PasoDelMes[] = MES_DE_EJEMPLO,
) =>
  pasos
    .flatMap((paso) => paso.asiento)
    .filter((linea) => linea.cuenta === cuenta)
    .reduce((suma, linea) => suma + linea.debe - linea.haber, 0n);

/** Resultado y situación patrimonial del mes de ejemplo. */
export function estadosDelMes() {
  const ventas = -saldoContable("VENTAS");
  const costo = saldoContable("COSTO");
  const servicios = saldoContable("SERVICIOS");
  const comisiones = saldoContable("COMISIONES");
  const ganancia = ventas - costo - servicios - comisiones;
  const plata =
    saldoContable("CAJA") + saldoContable("BANCOS") + saldoContable("TARJETAS");
  const mercaderias = saldoContable("MERCADERIAS");
  const impuestosAFavor = saldoContable("RETENCIONES");
  const proveedores = -saldoContable("PROVEEDORES");
  const alEmpezar = -saldoContable("RESULTADOS_NO_ASIGNADOS");
  return {
    ventas,
    costo,
    servicios,
    comisiones,
    ganancia,
    plata,
    mercaderias,
    impuestosAFavor,
    activo: plata + mercaderias + impuestosAFavor,
    proveedores,
    alEmpezar,
    patrimonio: alEmpezar + ganancia,
  };
}
