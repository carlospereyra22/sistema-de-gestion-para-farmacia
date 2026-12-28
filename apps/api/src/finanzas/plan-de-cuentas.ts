/**
 * Plan de cuentas con el que arranca cada farmacia (SISTEMA-151). Es el
 * habitual de un comercio argentino; la farmacia agrega las cuentas que le
 * falten. `sistema` marca las que usan los asientos automáticos: se pueden
 * renombrar pero no desactivar.
 */
export const TIPOS_CUENTA_CONTABLE = [
  "ACTIVO",
  "PASIVO",
  "PATRIMONIO",
  "INGRESO",
  "GASTO",
] as const;
export type TipoCuentaContable = (typeof TIPOS_CUENTA_CONTABLE)[number];

export type CuentaSistema =
  | "CAJA"
  | "BANCOS"
  | "VALORES"
  | "MERCADO_PAGO"
  | "DEUDORES"
  | "TARJETAS"
  | "RETENCIONES"
  | "MERCADERIAS"
  | "PROVEEDORES"
  | "RESULTADOS_NO_ASIGNADOS"
  | "RESULTADO_EJERCICIO"
  | "VENTAS"
  | "DEVOLUCIONES"
  | "OTROS_INGRESOS"
  | "CMV"
  | "COMISIONES_TARJETA"
  | "GASTOS_BANCARIOS"
  | "GASTOS_GENERALES"
  | "AJUSTES_CC"
  | "DIFERENCIAS_CAJA"
  // Impuestos (SISTEMA-151)
  | "IVA_CF"
  | "PERCEPCIONES_IVA"
  | "IVA_SALDO_A_FAVOR"
  | "IMPUESTOS_A_PAGAR"
  | "IVA_DF"
  | "IVA_A_PAGAR"
  | "IIBB_A_PAGAR"
  | "IIBB"
  | "MONOTRIBUTO"
  // Costo de las cuotas sin interés que paga el local (SISTEMA-179).
  | "COSTO_CUOTAS"
  // Mercadería que pasa entre empresas del mismo dueño (SISTEMA-203).
  | "CREDITOS_EMPRESAS"
  | "DEUDAS_EMPRESAS"
  // Roturas, vencidos y diferencias de conteo (SISTEMA-217).
  | "MERMAS";

export type CuentaDelPlan = {
  codigo: string;
  nombre: string;
  tipo: TipoCuentaContable;
  sistema?: CuentaSistema;
  /**
   * Se sumó después, en un código que la empresa pudo haber usado para otra
   * cosa: si está ocupado, va al siguiente libre y no toca la cuenta propia.
   */
  buscaLugar?: true;
};

const A = "ACTIVO";
const P = "PASIVO";
const PN = "PATRIMONIO";
const I = "INGRESO";
const G = "GASTO";

export const PLAN_INICIAL: readonly CuentaDelPlan[] = [
  { codigo: "1", nombre: "Activo", tipo: A },
  { codigo: "1.1", nombre: "Activo corriente", tipo: A },
  { codigo: "1.1.01", nombre: "Caja y bancos", tipo: A },
  { codigo: "1.1.01.01", nombre: "Caja", tipo: A, sistema: "CAJA" },
  { codigo: "1.1.01.02", nombre: "Bancos", tipo: A, sistema: "BANCOS" },
  {
    codigo: "1.1.01.03",
    nombre: "Valores a depositar",
    tipo: A,
    sistema: "VALORES",
  },
  {
    codigo: "1.1.01.04",
    nombre: "Mercado Pago",
    tipo: A,
    sistema: "MERCADO_PAGO",
  },
  { codigo: "1.1.02", nombre: "Créditos por ventas", tipo: A },
  {
    codigo: "1.1.02.01",
    nombre: "Deudores por ventas",
    tipo: A,
    sistema: "DEUDORES",
  },
  {
    codigo: "1.1.02.02",
    nombre: "Tarjetas a cobrar",
    tipo: A,
    sistema: "TARJETAS",
  },
  { codigo: "1.1.02.03", nombre: "Ventas de mostrador a cobrar", tipo: A },
  {
    codigo: "1.1.02.04",
    nombre: "Créditos con otras empresas del dueño",
    tipo: A,
    sistema: "CREDITOS_EMPRESAS",
    buscaLugar: true,
  },
  { codigo: "1.1.03", nombre: "Créditos fiscales", tipo: A },
  {
    codigo: "1.1.03.01",
    nombre: "IVA crédito fiscal",
    tipo: A,
    sistema: "IVA_CF",
  },
  {
    codigo: "1.1.03.02",
    nombre: "Percepciones y otros impuestos a favor",
    tipo: A,
    sistema: "RETENCIONES",
  },
  {
    codigo: "1.1.03.03",
    nombre: "Percepciones de IVA",
    tipo: A,
    sistema: "PERCEPCIONES_IVA",
  },
  {
    codigo: "1.1.03.04",
    nombre: "IVA saldo a favor",
    tipo: A,
    sistema: "IVA_SALDO_A_FAVOR",
  },
  { codigo: "1.1.04", nombre: "Bienes de cambio", tipo: A },
  {
    codigo: "1.1.04.01",
    nombre: "Mercaderías",
    tipo: A,
    sistema: "MERCADERIAS",
  },
  { codigo: "1.1.05", nombre: "Inversiones", tipo: A },
  { codigo: "1.1.05.01", nombre: "Plazos fijos", tipo: A },
  { codigo: "1.2", nombre: "Activo no corriente", tipo: A },
  { codigo: "1.2.01", nombre: "Bienes de uso", tipo: A },
  { codigo: "1.2.01.01", nombre: "Muebles y útiles", tipo: A },
  { codigo: "1.2.01.02", nombre: "Rodados", tipo: A },
  { codigo: "1.2.01.03", nombre: "Instalaciones", tipo: A },
  { codigo: "1.2.01.04", nombre: "Equipos de computación", tipo: A },
  // Regularizadora: resta del valor de los bienes de uso (saldo acreedor).
  {
    codigo: "1.2.01.90",
    nombre: "Amortización acumulada de bienes de uso",
    tipo: A,
  },
  { codigo: "2", nombre: "Pasivo", tipo: P },
  { codigo: "2.1", nombre: "Pasivo corriente", tipo: P },
  { codigo: "2.1.01", nombre: "Deudas comerciales", tipo: P },
  {
    codigo: "2.1.01.01",
    nombre: "Proveedores",
    tipo: P,
    sistema: "PROVEEDORES",
  },
  {
    codigo: "2.1.01.02",
    nombre: "Deudas con otras empresas del dueño",
    tipo: P,
    sistema: "DEUDAS_EMPRESAS",
    buscaLugar: true,
  },
  { codigo: "2.1.02", nombre: "Deudas fiscales", tipo: P },
  {
    codigo: "2.1.02.01",
    nombre: "Impuestos a pagar",
    tipo: P,
    sistema: "IMPUESTOS_A_PAGAR",
  },
  {
    codigo: "2.1.02.02",
    nombre: "IVA débito fiscal",
    tipo: P,
    sistema: "IVA_DF",
  },
  {
    codigo: "2.1.02.03",
    nombre: "IVA a pagar",
    tipo: P,
    sistema: "IVA_A_PAGAR",
  },
  {
    codigo: "2.1.02.04",
    nombre: "Ingresos brutos a pagar",
    tipo: P,
    sistema: "IIBB_A_PAGAR",
  },
  { codigo: "2.1.03", nombre: "Deudas sociales", tipo: P },
  { codigo: "2.1.03.01", nombre: "Sueldos a pagar", tipo: P },
  { codigo: "2.1.03.02", nombre: "Cargas sociales a pagar", tipo: P },
  { codigo: "2.1.04", nombre: "Deudas bancarias y financieras", tipo: P },
  { codigo: "2.1.04.01", nombre: "Préstamos bancarios", tipo: P },
  { codigo: "2.1.04.02", nombre: "Tarjetas de crédito a pagar", tipo: P },
  { codigo: "2.2", nombre: "Pasivo no corriente", tipo: P },
  { codigo: "2.2.01", nombre: "Préstamos bancarios a largo plazo", tipo: P },
  { codigo: "3", nombre: "Patrimonio neto", tipo: PN },
  { codigo: "3.1", nombre: "Capital", tipo: PN },
  { codigo: "3.1.01", nombre: "Capital social", tipo: PN },
  // Lo que el dueño saca para sí; resta del patrimonio (saldo deudor).
  { codigo: "3.1.02", nombre: "Retiros del titular", tipo: PN },
  { codigo: "3.2", nombre: "Resultados", tipo: PN },
  {
    codigo: "3.2.01",
    nombre: "Resultados no asignados",
    tipo: PN,
    sistema: "RESULTADOS_NO_ASIGNADOS",
  },
  {
    codigo: "3.2.02",
    nombre: "Resultado del ejercicio",
    tipo: PN,
    // Recibe la refundición de ingresos y gastos al cerrar el ejercicio.
    sistema: "RESULTADO_EJERCICIO",
  },
  { codigo: "4", nombre: "Ingresos", tipo: I },
  { codigo: "4.1", nombre: "Ventas", tipo: I },
  {
    codigo: "4.1.01",
    nombre: "Ventas de mercaderías",
    tipo: I,
    sistema: "VENTAS",
  },
  {
    codigo: "4.1.02",
    nombre: "Devoluciones sobre ventas",
    tipo: I,
    sistema: "DEVOLUCIONES",
  },
  { codigo: "4.2", nombre: "Otros ingresos", tipo: I },
  {
    codigo: "4.2.01",
    nombre: "Otros ingresos",
    tipo: I,
    sistema: "OTROS_INGRESOS",
  },
  { codigo: "4.2.02", nombre: "Intereses ganados", tipo: I },
  { codigo: "5", nombre: "Egresos", tipo: G },
  { codigo: "5.1", nombre: "Costo de ventas", tipo: G },
  { codigo: "5.1.01", nombre: "Compras de mercaderías", tipo: G },
  {
    codigo: "5.1.02",
    nombre: "Costo de mercaderías vendidas",
    tipo: G,
    sistema: "CMV",
  },
  { codigo: "5.2", nombre: "Gastos de comercialización", tipo: G },
  { codigo: "5.2.01", nombre: "Fletes y acarreos", tipo: G },
  { codigo: "5.2.02", nombre: "Comisiones", tipo: G },
  {
    codigo: "5.2.03",
    nombre: "Impuesto sobre los ingresos brutos",
    tipo: G,
    sistema: "IIBB",
  },
  {
    codigo: "5.2.04",
    nombre: "Comisiones de tarjetas",
    tipo: G,
    sistema: "COMISIONES_TARJETA",
  },
  { codigo: "5.2.05", nombre: "Publicidad", tipo: G },
  { codigo: "5.3", nombre: "Gastos de administración", tipo: G },
  { codigo: "5.3.01", nombre: "Sueldos y jornales", tipo: G },
  { codigo: "5.3.02", nombre: "Cargas sociales", tipo: G },
  { codigo: "5.3.03", nombre: "Alquileres", tipo: G },
  { codigo: "5.3.04", nombre: "Servicios", tipo: G },
  { codigo: "5.3.05", nombre: "Honorarios profesionales", tipo: G },
  {
    codigo: "5.3.06",
    nombre: "Gastos bancarios",
    tipo: G,
    sistema: "GASTOS_BANCARIOS",
  },
  {
    codigo: "5.3.07",
    nombre: "Gastos generales",
    tipo: G,
    sistema: "GASTOS_GENERALES",
  },
  { codigo: "5.3.08", nombre: "Monotributo", tipo: G, sistema: "MONOTRIBUTO" },
  { codigo: "5.3.09", nombre: "Amortizaciones de bienes de uso", tipo: G },
  { codigo: "5.3.10", nombre: "Seguros", tipo: G },
  { codigo: "5.3.11", nombre: "Mantenimiento y reparaciones", tipo: G },
  { codigo: "5.4", nombre: "Otros egresos", tipo: G },
  {
    codigo: "5.4.01",
    nombre: "Ajustes de cuentas corrientes",
    tipo: G,
    sistema: "AJUSTES_CC",
  },
  {
    codigo: "5.4.02",
    nombre: "Diferencias de caja",
    tipo: G,
    sistema: "DIFERENCIAS_CAJA",
  },
  {
    codigo: "5.4.03",
    nombre: "Mermas y diferencias de stock",
    tipo: G,
    sistema: "MERMAS",
    buscaLugar: true,
  },
  { codigo: "5.5", nombre: "Gastos financieros", tipo: G },
  { codigo: "5.5.01", nombre: "Intereses pagados", tipo: G },
  {
    codigo: "5.5.02",
    nombre: "Costo de cuotas sin interés",
    tipo: G,
    sistema: "COSTO_CUOTAS",
  },
];

/** "1.1.01.02" -> "1.1.01"; las cuentas de primer nivel no tienen padre. */
export function codigoPadre(codigo: string): string | null {
  const corte = codigo.lastIndexOf(".");
  return corte < 0 ? null : codigo.slice(0, corte);
}

/** Imputable = no tiene hijas en el plan: sólo esas reciben asientos. */
export function esImputable(
  codigo: string,
  plan: readonly { codigo: string }[],
): boolean {
  return !plan.some((cuenta) => codigoPadre(cuenta.codigo) === codigo);
}

/** El mismo código o, si está ocupado, el siguiente libre entre sus hermanas. */
export function codigoLibre(
  codigo: string,
  ocupados: { has(codigo: string): boolean },
): string {
  const inicio = codigo.lastIndexOf(".") + 1;
  const ancho = codigo.length - inicio;
  let libre = codigo;
  for (let n = Number(codigo.slice(inicio)) + 1; ocupados.has(libre); n += 1)
    libre = codigo.slice(0, inicio) + String(n).padStart(ancho, "0");
  return libre;
}

/** Código de una cuenta nueva: números separados por puntos, hija del padre. */
export function validarCodigo(
  codigo: string,
  padre: string | null,
): string | null {
  if (!/^\d{1,4}(\.\d{1,4}){0,5}$/.test(codigo))
    return "El código va con números separados por puntos, por ejemplo 5.3.08.";
  if (codigoPadre(codigo) !== padre)
    return padre
      ? `El código tiene que empezar con ${padre}. y sumar un nivel.`
      : "Una cuenta de primer nivel lleva un solo número.";
  return null;
}

/** Saldo natural: el activo y los gastos crecen por el debe; el resto, por el haber. */
export function saldoNatural(
  tipo: TipoCuentaContable,
  debeMinor: bigint,
  haberMinor: bigint,
): bigint {
  return tipo === "ACTIVO" || tipo === "GASTO"
    ? debeMinor - haberMinor
    : haberMinor - debeMinor;
}
