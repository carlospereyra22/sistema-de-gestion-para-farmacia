/** Cálculos y formatos de Finanzas (SISTEMA-151), sin React. */

/** "$ 1.234,56" a partir de centavos en texto o bigint, sin pasar por float. */
export function pesos(minor: string | bigint | null | undefined): string {
  if (minor === null || minor === undefined || minor === "") return "—";
  const importe = BigInt(minor);
  const absoluto = importe < 0n ? -importe : importe;
  const enteros = (absoluto / 100n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const centavos = (absoluto % 100n).toString().padStart(2, "0");
  return `${importe < 0n ? "−" : ""}$ ${enteros},${centavos}`;
}

/** Lo escrito en MoneyInput ("1.234,5") en centavos; "" si no es válido. */
export function aCentavos(texto: string): string {
  const limpio = texto.trim().replace(/\./g, "").replace(",", ".");
  if (!/^\d{1,12}(\.\d{0,2})?$/.test(limpio)) return "";
  const [enteros, decimales = ""] = limpio.split(".");
  return (
    BigInt(enteros!) * 100n +
    BigInt(decimales.padEnd(2, "0") || "0")
  ).toString();
}

/** Centavos -> texto para MoneyInput ("1.234,50"). */
export function aTextoDeImporte(minor: string | bigint): string {
  const importe = BigInt(minor);
  const absoluto = importe < 0n ? -importe : importe;
  const enteros = (absoluto / 100n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${enteros},${(absoluto % 100n).toString().padStart(2, "0")}`;
}

const zona = { timeZone: "America/Argentina/Buenos_Aires" } as const;

/** "AAAA-MM-DD" de hoy en Argentina. */
export const hoyArgentina = (ahora = new Date()) =>
  ahora.toLocaleDateString("en-CA", zona);

/** "14/12/2026" de una fecha civil "AAAA-MM-DD". */
export const fechaCorta = (fecha: string) =>
  fecha.slice(0, 10).split("-").reverse().join("/");

/** "14/12/2026" de un instante, con la hora de Argentina. */
export const fechaDelInstante = (instante: string) =>
  fechaCorta(hoyArgentina(new Date(instante)));

/** "14/12/2026 10:12" de un instante. */
export const fechaYHora = (instante: string) =>
  new Date(instante).toLocaleString("es-AR", {
    ...zona,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

/** "12/2026" de un período "2026-12". */
export const periodoCorto = (periodo: string) =>
  `${periodo.slice(5, 7)}/${periodo.slice(0, 4)}`;

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/** "Diciembre 2026". */
export const periodoLargo = (periodo: string) =>
  `${MESES[Number(periodo.slice(5, 7)) - 1]} ${periodo.slice(0, 4)}`;

/** Los últimos `cantidad` meses, del más reciente al más viejo. */
export function ultimosPeriodos(hoy: string, cantidad: number): string[] {
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));
  return Array.from({ length: cantidad }, (_, atras) => {
    const fecha = new Date(Date.UTC(anio, mes - 1 - atras, 1));
    return fecha.toISOString().slice(0, 7);
  });
}

/** Primer y último día del mes de una fecha. */
export function mesDe(fecha: string) {
  const anio = Number(fecha.slice(0, 4));
  const mes = Number(fecha.slice(5, 7));
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return {
    desde: `${fecha.slice(0, 7)}-01`,
    hasta: `${fecha.slice(0, 7)}-${String(ultimo).padStart(2, "0")}`,
  };
}

/** Diferencia de debe y haber de las líneas de un asiento en carga. */
export function totalesDeLineas(
  lineas: readonly { debe: string; haber: string }[],
) {
  let debe = 0n;
  let haber = 0n;
  for (const linea of lineas) {
    debe += BigInt(aCentavos(linea.debe) || "0");
    haber += BigInt(aCentavos(linea.haber) || "0");
  }
  return { debe, haber, diferencia: debe - haber };
}

/** CSV para Excel en español: punto y coma, BOM y comillas cuando hace falta. */
export function aCsv(filas: readonly (readonly (string | number)[])[]): string {
  const celda = (valor: string | number) => {
    const texto = String(valor);
    return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };
  return "﻿" + filas.map((fila) => fila.map(celda).join(";")).join("\r\n");
}

/** Importe para una planilla: "1234,56" (sin miles, coma decimal). */
export function importeParaPlanilla(minor: string | null | undefined): string {
  if (!minor) return "";
  const importe = BigInt(minor);
  const absoluto = importe < 0n ? -importe : importe;
  return `${importe < 0n ? "-" : ""}${absoluto / 100n},${(absoluto % 100n).toString().padStart(2, "0")}`;
}

/** Descarga un texto o un archivo que mandó la API. */
export function descargar(
  nombre: string,
  contenido: string | Blob,
  tipo = "text/csv;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const NOMBRE_TIPO_CUENTA: Record<string, string> = {
  CAJA: "Caja",
  BANCO: "Banco",
  BILLETERA: "Billetera digital",
  TARJETAS: "Tarjetas a acreditar",
  OTRA: "Otra",
};

export const NOMBRE_ROL: Record<string, string> = {
  TARJETAS: "Cobros con tarjeta",
  TRANSFERENCIA: "Transferencias y cheques",
  MERCADO_PAGO: "Cobros con Mercado Pago",
  OTROS: "Cobros con otros medios",
  EFECTIVO: "Efectivo fuera de caja",
};

export const NOMBRE_TIPO_CONTABLE: Record<string, string> = {
  ACTIVO: "Activo",
  PASIVO: "Pasivo",
  PATRIMONIO: "Patrimonio neto",
  INGRESO: "Ingreso",
  GASTO: "Gasto",
};

export const TIPOS_MOVIMIENTO = [
  { value: "VENTA", label: "Venta" },
  { value: "ANULACION", label: "Anulación" },
  { value: "COBRO", label: "Cobro" },
  { value: "DEVOLUCION", label: "Devolución" },
  { value: "PAGO_PROVEEDOR", label: "Pago a proveedor" },
  { value: "CAJA", label: "Movimiento de caja" },
  { value: "DIFERENCIA_CAJA", label: "Diferencia de caja" },
  { value: "INGRESO", label: "Ingreso" },
  { value: "EGRESO", label: "Egreso" },
  { value: "TRANSFERENCIA", label: "Transferencia" },
  { value: "AJUSTE", label: "Ajuste" },
  { value: "SALDO_INICIAL", label: "Saldo inicial" },
  { value: "LIQUIDACION", label: "Liquidación de tarjetas" },
  { value: "COSTOS_MP", label: "Comisiones de Mercado Pago" },
  { value: "RETIRO", label: "Retiro de caja" },
] as const;

export const ORIGENES_ASIENTO = [
  { value: "VENTA", label: "Venta" },
  { value: "ANULACION_VENTA", label: "Anulación de venta" },
  { value: "COBRO_CUENTA", label: "Cobro de cuenta corriente" },
  { value: "AJUSTE_CUENTA", label: "Ajuste de cuenta corriente" },
  { value: "DEVOLUCION", label: "Nota de crédito" },
  { value: "FACTURA_PROVEEDOR", label: "Factura de proveedor" },
  { value: "PAGO_PROVEEDOR", label: "Pago a proveedor" },
  { value: "ANULACION_PAGO_PROVEEDOR", label: "Anulación de pago" },
  {
    value: "NOTA_CREDITO_PROVEEDOR",
    label: "Nota de crédito de proveedor",
  },
  {
    value: "ANULACION_NC_PROVEEDOR",
    label: "Anulación de nota de crédito de proveedor",
  },
  { value: "MOVIMIENTO_CAJA", label: "Movimiento de caja" },
  { value: "DIFERENCIA_CAJA", label: "Diferencia de caja" },
  { value: "TESORERIA", label: "Tesorería" },
  { value: "COBRO_PREVENTA", label: "Cobro de preventa" },
  { value: "MANUAL", label: "Manual" },
  { value: "ANULACION_MANUAL", label: "Anulación de asiento" },
  { value: "CIERRE_EJERCICIO", label: "Cierre de ejercicio" },
  { value: "REAPERTURA_EJERCICIO", label: "Reapertura de ejercicio" },
  { value: "IVA_COMPRA", label: "IVA de compra" },
  { value: "IVA_VENTAS", label: "IVA de ventas" },
  { value: "LIQUIDACION_IVA", label: "Liquidación de IVA" },
  { value: "IIBB", label: "Ingresos brutos" },
  { value: "MONOTRIBUTO", label: "Monotributo" },
  { value: "LIQUIDACION_MP", label: "Liquidación de Mercado Pago" },
  { value: "TRANSFERENCIA_EMPRESAS", label: "Transferencia entre empresas" },
  { value: "AJUSTE_STOCK", label: "Ajuste de stock" },
] as const;

/** "5.3" de "5.3.08"; null en una cuenta de primer nivel. */
export function codigoPadre(codigo: string): string | null {
  const corte = codigo.lastIndexOf(".");
  return corte < 0 ? null : codigo.slice(0, corte);
}

/**
 * Próximo código libre dentro de `padre` (o de primer nivel), con el mismo
 * ancho que sus hermanas: después de 5.3.07 viene 5.3.08.
 */
export function siguienteCodigo(
  padre: string | null,
  plan: readonly { codigo: string }[],
): string {
  const hermanas = plan
    .filter((cuenta) => codigoPadre(cuenta.codigo) === padre)
    .map((cuenta) => cuenta.codigo.slice(padre ? padre.length + 1 : 0));
  const mayor = hermanas.reduce(
    (max, parte) => Math.max(max, Number(parte) || 0),
    0,
  );
  const ancho = hermanas.length
    ? Math.max(...hermanas.map((parte) => parte.length))
    : padre && padre.includes(".")
      ? 2
      : 1;
  const numero = String(mayor + 1).padStart(ancho, "0");
  return padre ? `${padre}.${numero}` : numero;
}

/** Ordena códigos por nivel numérico: 1.2 antes que 1.10. */
export function compararCodigos(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    if (pa[i] !== pb[i]) return pa[i]! - pb[i]!;
  }
  return 0;
}

// --- Estados contables (a partir de sumas y saldos) ---

/** Lo mínimo de una fila de sumas y saldos que usan los estados. */
export type FilaContable = {
  id: string;
  codigo: string;
  nombre: string;
  tipo: string;
  nivel: number;
  imputable: boolean;
  debeMinor: string;
  haberMinor: string;
  saldoDeudorMinor: string;
  saldoAcreedorMinor: string;
};

export type RenglonDeEstado = {
  id: string;
  codigo: string;
  nombre: string;
  nivel: number;
  imputable: boolean;
  importe: bigint;
};

const renglones = (
  filas: readonly FilaContable[],
  tipo: string,
  importe: (fila: FilaContable) => bigint,
) => {
  const deTipo = filas.filter((fila) => fila.tipo === tipo);
  const lista: RenglonDeEstado[] = deTipo
    .map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      nombre: fila.nombre,
      nivel: fila.nivel,
      imputable: fila.imputable,
      importe: importe(fila),
    }))
    .filter((renglon) => renglon.importe !== 0n);
  const total = deTipo
    .filter((fila) => fila.imputable)
    .reduce((suma, fila) => suma + importe(fila), 0n);
  return { renglones: lista, total };
};

/**
 * Estado de resultados del período: ingresos y gastos con lo movido entre las
 * fechas (debe y haber), y la ganancia o pérdida.
 */
export function estadoDeResultados(filas: readonly FilaContable[]) {
  const ingresos = renglones(
    filas,
    "INGRESO",
    (fila) => BigInt(fila.haberMinor) - BigInt(fila.debeMinor),
  );
  const gastos = renglones(
    filas,
    "GASTO",
    (fila) => BigInt(fila.debeMinor) - BigInt(fila.haberMinor),
  );
  return { ingresos, gastos, resultado: ingresos.total - gastos.total };
}

/**
 * Estado de situación patrimonial a la fecha `hasta`: activo, pasivo y
 * patrimonio neto con sus saldos finales, más el resultado del ejercicio que
 * todavía no se refundió. Cuadra si activo = pasivo + patrimonio + resultado.
 */
export function situacionPatrimonial(
  filas: readonly FilaContable[],
  resultadoEjercicio: bigint,
) {
  const deudor = (fila: FilaContable) =>
    BigInt(fila.saldoDeudorMinor) - BigInt(fila.saldoAcreedorMinor);
  const activo = renglones(filas, "ACTIVO", deudor);
  const pasivo = renglones(filas, "PASIVO", (fila) => -deudor(fila));
  const patrimonio = renglones(filas, "PATRIMONIO", (fila) => -deudor(fila));
  const patrimonioTotal = patrimonio.total + resultadoEjercicio;
  return {
    activo,
    pasivo,
    patrimonio,
    resultadoEjercicio,
    patrimonioTotal,
    pasivoMasPatrimonio: pasivo.total + patrimonioTotal,
    cuadra: activo.total === pasivo.total + patrimonioTotal,
  };
}

/** Primer día del ejercicio en curso, con cierre en `mesCierre` (1-12). */
export function inicioDeEjercicio(hoy: string, mesCierre: number): string {
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));
  const fin = mes > mesCierre ? anio + 1 : anio;
  return new Date(Date.UTC(fin, mesCierre - 12, 1)).toISOString().slice(0, 10);
}

/** Saldo con su lado, como en los mayores: "$ 1.000,00 D" o "A". */
export function saldoConLado(minor: string | bigint): string {
  const saldo = BigInt(minor);
  if (saldo === 0n) return "";
  return `${pesos(saldo < 0n ? -saldo : saldo)} ${saldo > 0n ? "D" : "A"}`;
}

/** "3,5 %" de centésimos de por ciento. */
export const porcentaje = (bp: number) =>
  `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : bp % 10 === 0 ? 1 : 2).replace(".", ",")} %`;

/** Lo escrito como porcentaje ("3,5") en centésimos de por ciento; null si no es válido. */
export function aPuntosBasicos(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(limpio)) return null;
  const valor = Math.round(Number(limpio) * 100);
  return valor <= 10000 ? valor : null;
}

/** IVA al 21 % de un neto, para sugerirlo al cargar una compra. */
export const iva21DeNeto = (netoMinor: bigint) =>
  (netoMinor * 21n + 50n) / 100n;
