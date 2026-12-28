import type { CuentaSistema } from "./plan-de-cuentas";

/**
 * Cómo se arma cada asiento automático (SISTEMA-151). Puro: recibe importes y
 * cuentas ya resueltas y devuelve las líneas. Ver docs/FINANZAS.md.
 */

/** Una cuenta del plan: por su marca de sistema o por su id. */
export type RefCuenta = { sistema: CuentaSistema } | { id: string };

export type LineaAsiento = {
  cuenta: RefCuenta;
  debeMinor: bigint;
  haberMinor: bigint;
  detalle?: string;
};

export const ORIGENES_ASIENTO = [
  "VENTA",
  "ANULACION_VENTA",
  "COBRO_CUENTA",
  "AJUSTE_CUENTA",
  "DEVOLUCION",
  "FACTURA_PROVEEDOR",
  "PAGO_PROVEEDOR",
  "ANULACION_PAGO_PROVEEDOR",
  "NOTA_CREDITO_PROVEEDOR",
  "ANULACION_NC_PROVEEDOR",
  "MOVIMIENTO_CAJA",
  "DIFERENCIA_CAJA",
  "TESORERIA",
  "COBRO_PREVENTA",
  "MANUAL",
  "ANULACION_MANUAL",
  "CIERRE_EJERCICIO",
  "REAPERTURA_EJERCICIO",
  "IVA_COMPRA",
  "IVA_VENTAS",
  "LIQUIDACION_IVA",
  "IIBB",
  "MONOTRIBUTO",
  // Comisión, cuotas y retenciones de Mercado Pago (SISTEMA-179).
  "LIQUIDACION_MP",
  // Mercadería que pasa a otra empresa del mismo dueño (SISTEMA-203).
  "TRANSFERENCIA_EMPRESAS",
  // Roturas, vencidos y diferencias de conteo (SISTEMA-217).
  "AJUSTE_STOCK",
] as const;
export type OrigenAsiento = (typeof ORIGENES_ASIENTO)[number];

export const NOMBRE_ORIGEN: Record<OrigenAsiento, string> = {
  VENTA: "Venta",
  ANULACION_VENTA: "Anulación de venta",
  COBRO_CUENTA: "Cobro de cuenta corriente",
  AJUSTE_CUENTA: "Ajuste de cuenta corriente",
  DEVOLUCION: "Nota de crédito",
  FACTURA_PROVEEDOR: "Factura de proveedor",
  PAGO_PROVEEDOR: "Pago a proveedor",
  ANULACION_PAGO_PROVEEDOR: "Anulación de pago",
  NOTA_CREDITO_PROVEEDOR: "Nota de crédito de proveedor",
  ANULACION_NC_PROVEEDOR: "Anulación de nota de crédito de proveedor",
  MOVIMIENTO_CAJA: "Movimiento de caja",
  DIFERENCIA_CAJA: "Diferencia de caja",
  TESORERIA: "Tesorería",
  COBRO_PREVENTA: "Cobro de preventa",
  MANUAL: "Manual",
  ANULACION_MANUAL: "Anulación de asiento",
  CIERRE_EJERCICIO: "Cierre de ejercicio",
  REAPERTURA_EJERCICIO: "Reapertura de ejercicio",
  IVA_COMPRA: "IVA de compra",
  IVA_VENTAS: "IVA de ventas",
  LIQUIDACION_IVA: "Liquidación de IVA",
  IIBB: "Ingresos brutos",
  MONOTRIBUTO: "Monotributo",
  LIQUIDACION_MP: "Liquidación de Mercado Pago",
  TRANSFERENCIA_EMPRESAS: "Transferencia entre empresas",
  AJUSTE_STOCK: "Ajuste de stock",
};

/** Asientos del cierre de ejercicio: no son operación del período. */
export const ORIGENES_DE_CIERRE: readonly OrigenAsiento[] = [
  "CIERRE_EJERCICIO",
  "REAPERTURA_EJERCICIO",
];

export const debe = (
  cuenta: RefCuenta,
  importe: bigint,
  detalle?: string,
): LineaAsiento => ({ cuenta, debeMinor: importe, haberMinor: 0n, detalle });

export const haber = (
  cuenta: RefCuenta,
  importe: bigint,
  detalle?: string,
): LineaAsiento => ({ cuenta, debeMinor: 0n, haberMinor: importe, detalle });

const sis = (sistema: CuentaSistema): RefCuenta => ({ sistema });

const claveCuenta = (cuenta: RefCuenta) =>
  "id" in cuenta ? `id:${cuenta.id}` : `s:${cuenta.sistema}`;

/**
 * Junta las líneas de una misma cuenta y lado, saca las vacías y da vuelta
 * los importes negativos (un debe negativo es un haber). El debe va primero.
 */
export function consolidar(lineas: readonly LineaAsiento[]): LineaAsiento[] {
  const juntas = new Map<string, LineaAsiento>();
  for (const linea of lineas) {
    const neto = linea.debeMinor - linea.haberMinor;
    if (neto === 0n) continue;
    const lado = neto > 0n ? "D" : "H";
    const clave = `${lado}|${claveCuenta(linea.cuenta)}`;
    const previa = juntas.get(clave);
    const importe = neto > 0n ? neto : -neto;
    if (previa) {
      if (lado === "D") previa.debeMinor += importe;
      else previa.haberMinor += importe;
    } else
      juntas.set(clave, {
        cuenta: linea.cuenta,
        debeMinor: lado === "D" ? importe : 0n,
        haberMinor: lado === "H" ? importe : 0n,
        detalle: linea.detalle,
      });
  }
  const resultado = [...juntas.values()];
  return [
    ...resultado.filter((linea) => linea.debeMinor > 0n),
    ...resultado.filter((linea) => linea.haberMinor > 0n),
  ];
}

export function totales(lineas: readonly LineaAsiento[]) {
  return lineas.reduce(
    (suma, linea) => ({
      debeMinor: suma.debeMinor + linea.debeMinor,
      haberMinor: suma.haberMinor + linea.haberMinor,
    }),
    { debeMinor: 0n, haberMinor: 0n },
  );
}

/** Un asiento válido tiene al menos dos líneas y el debe igual al haber. */
export function balanceado(lineas: readonly LineaAsiento[]): boolean {
  const { debeMinor, haberMinor } = totales(lineas);
  return lineas.length >= 2 && debeMinor > 0n && debeMinor === haberMinor;
}

/** Contraasiento: las mismas líneas con debe y haber cambiados. */
export function revertir(lineas: readonly LineaAsiento[]): LineaAsiento[] {
  return consolidar(
    lineas.map((linea) => ({
      ...linea,
      debeMinor: linea.haberMinor,
      haberMinor: linea.debeMinor,
    })),
  );
}

/** Pago de un documento: a qué cuenta del plan entra la plata. */
export type PagoContable = { cuenta: RefCuenta; importeMinor: bigint };

/**
 * Venta: entra la plata (o la deuda del cliente) contra Ventas. El vuelto se
 * descuenta del efectivo. Con costo conocido, sale la mercadería contra CMV.
 */
export function asientoDeVenta(input: {
  totalMinor: bigint;
  /** Cobros con plata, ya ubicados en su cuenta; el efectivo sin el vuelto. */
  pagos: readonly PagoContable[];
  /** Parte a cuenta corriente. */
  cuentaCorrienteMinor: bigint;
  costoMinor: bigint;
}): LineaAsiento[] {
  const lineas: LineaAsiento[] = [];
  let cobrado = input.cuentaCorrienteMinor;
  for (const pago of input.pagos) {
    lineas.push(debe(pago.cuenta, pago.importeMinor));
    cobrado += pago.importeMinor;
  }
  if (input.cuentaCorrienteMinor > 0n)
    lineas.push(debe(sis("DEUDORES"), input.cuentaCorrienteMinor));
  // Lo cobrado debería ser el total. Si un registro viejo no cierra, la
  // diferencia queda a la vista en vez de desbalancear el asiento.
  const diferencia = input.totalMinor - cobrado;
  if (diferencia > 0n)
    lineas.push(debe(sis("DEUDORES"), diferencia, "Sin cobro registrado"));
  else if (diferencia < 0n)
    lineas.push(haber(sis("OTROS_INGRESOS"), -diferencia, "Cobrado de más"));
  lineas.push(haber(sis("VENTAS"), input.totalMinor));
  if (input.costoMinor > 0n)
    lineas.push(
      debe(sis("CMV"), input.costoMinor),
      haber(sis("MERCADERIAS"), input.costoMinor),
    );
  return consolidar(lineas);
}

/** Cobro de cuenta corriente: entra la plata y baja lo que debe el cliente. */
export function asientoDeCobro(pagos: readonly PagoContable[]): LineaAsiento[] {
  const total = pagos.reduce((suma, pago) => suma + pago.importeMinor, 0n);
  return consolidar([
    ...pagos.map((pago) => debe(pago.cuenta, pago.importeMinor)),
    haber(sis("DEUDORES"), total),
  ]);
}

/**
 * Movimiento de cuenta corriente sin plata (deuda cargada a mano o crédito
 * manual): contra Ajustes de cuentas corrientes.
 */
export function asientoDeAjusteDeCuenta(
  tipo: "DEBIT" | "CREDIT",
  importeMinor: bigint,
): LineaAsiento[] {
  return tipo === "DEBIT"
    ? [
        debe(sis("DEUDORES"), importeMinor),
        haber(sis("AJUSTES_CC"), importeMinor),
      ]
    : [
        debe(sis("AJUSTES_CC"), importeMinor),
        haber(sis("DEUDORES"), importeMinor),
      ];
}

/**
 * Nota de crédito: baja la venta (Devoluciones), lo que se devolvió en plata
 * sale de su cuenta y el resto baja la deuda del cliente (o queda a su favor).
 * Lo que volvió al stock vuelve a Mercaderías a su costo.
 */
export function asientoDeDevolucion(input: {
  totalMinor: bigint;
  reintegro: PagoContable | null;
  costoRepuestoMinor: bigint;
}): LineaAsiento[] {
  const enPlata = input.reintegro?.importeMinor ?? 0n;
  const lineas: LineaAsiento[] = [debe(sis("DEVOLUCIONES"), input.totalMinor)];
  if (input.reintegro && enPlata > 0n)
    lineas.push(haber(input.reintegro.cuenta, enPlata));
  if (input.totalMinor - enPlata > 0n)
    lineas.push(haber(sis("DEUDORES"), input.totalMinor - enPlata));
  if (input.costoRepuestoMinor > 0n)
    lineas.push(
      debe(sis("MERCADERIAS"), input.costoRepuestoMinor),
      haber(sis("CMV"), input.costoRepuestoMinor),
    );
  return consolidar(lineas);
}

/** Factura de proveedor: entra la mercadería y queda la deuda. */
export const asientoDeFacturaProveedor = (totalMinor: bigint) => [
  debe(sis("MERCADERIAS"), totalMinor),
  haber(sis("PROVEEDORES"), totalMinor),
];

/**
 * Mercadería que pasa a otra empresa del mismo dueño (SISTEMA-203), al costo:
 * no es una venta ni deja ganancia. A la que envía le queda un crédito y a la
 * que recibe, una deuda, las dos por el mismo importe.
 */
export const asientoEntreEmpresas = (
  punta: "ENVIA" | "RECIBE",
  costoMinor: bigint,
): LineaAsiento[] =>
  punta === "ENVIA"
    ? [
        debe(sis("CREDITOS_EMPRESAS"), costoMinor),
        haber(sis("MERCADERIAS"), costoMinor),
      ]
    : [
        debe(sis("MERCADERIAS"), costoMinor),
        haber(sis("DEUDAS_EMPRESAS"), costoMinor),
      ];

/**
 * Ajuste de stock al costo del lote (SISTEMA-217): lo que se da de baja por
 * rotura, vencimiento o faltante es un gasto; lo que se repone, al revés.
 */
export const asientoDeAjusteDeStock = (
  /** Negativo: salió mercadería. */
  costoMinor: bigint,
): LineaAsiento[] =>
  consolidar([
    debe(sis("MERCADERIAS"), costoMinor),
    haber(sis("MERMAS"), costoMinor),
  ]);

/** Pago a proveedor: baja la deuda y sale la plata de su cuenta. */
export const asientoDePagoProveedor = (
  cuenta: RefCuenta,
  importeMinor: bigint,
) => [debe(sis("PROVEEDORES"), importeMinor), haber(cuenta, importeMinor)];

/**
 * Ingreso o egreso manual de una caja: contra Otros ingresos o Gastos
 * generales, que el contador reclasifica si hace falta.
 */
export function asientoDeMovimientoDeCaja(
  caja: RefCuenta,
  tipo: "IN" | "OUT",
  importeMinor: bigint,
): LineaAsiento[] {
  return tipo === "IN"
    ? [debe(caja, importeMinor), haber(sis("OTROS_INGRESOS"), importeMinor)]
    : [debe(sis("GASTOS_GENERALES"), importeMinor), haber(caja, importeMinor)];
}

/** Cierre con diferencia: el faltante es un gasto y el sobrante, al revés. */
export function asientoDeDiferenciaDeCaja(
  caja: RefCuenta,
  diferenciaMinor: bigint,
): LineaAsiento[] {
  return diferenciaMinor < 0n
    ? [
        debe(sis("DIFERENCIAS_CAJA"), -diferenciaMinor),
        haber(caja, -diferenciaMinor),
      ]
    : [
        debe(caja, diferenciaMinor),
        haber(sis("DIFERENCIAS_CAJA"), diferenciaMinor),
      ];
}

/** Contrapartida de una operación de Tesorería si no se eligió otra. */
export function contrapartidaPorDefecto(
  tipo: string,
  importeNetoMinor: bigint,
): CuentaSistema {
  if (tipo === "SALDO_INICIAL") return "RESULTADOS_NO_ASIGNADOS";
  if (tipo === "AJUSTE") return "DIFERENCIAS_CAJA";
  return importeNetoMinor > 0n ? "OTROS_INGRESOS" : "GASTOS_GENERALES";
}

/**
 * Lo que descontó Mercado Pago de un cobro (SISTEMA-179). Sale de la cuenta
 * de Mercado Pago y va a comisiones, costo de cuotas sin interés y
 * retenciones. `desglose` es el de la liquidación cuando coincide con el
 * movimiento; si no (un ajuste posterior), todo va a comisiones con su signo.
 */
export function asientoDeLiquidacionMp(input: {
  cuenta: RefCuenta;
  /** El movimiento de Tesorería: negativo, sale de la cuenta. */
  importeMinor: bigint;
  desglose: {
    comisionMinor: bigint;
    costoCuotasMinor: bigint;
    retencionesMinor: bigint;
  } | null;
}): LineaAsiento[] {
  const costo = -input.importeMinor;
  if (costo === 0n) return [];
  const d = input.desglose;
  const coincide =
    d !== null &&
    d.comisionMinor >= 0n &&
    d.costoCuotasMinor >= 0n &&
    d.retencionesMinor >= 0n &&
    d.comisionMinor + d.costoCuotasMinor + d.retencionesMinor === costo;
  const partes: [CuentaSistema, bigint][] = coincide
    ? [
        ["COMISIONES_TARJETA", d.comisionMinor],
        ["COSTO_CUOTAS", d.costoCuotasMinor],
        ["RETENCIONES", d.retencionesMinor],
      ]
    : [["COMISIONES_TARJETA", costo]];
  const lineas: LineaAsiento[] = [];
  for (const [cuenta, importe] of partes) {
    if (importe > 0n) lineas.push(debe(sis(cuenta), importe));
    if (importe < 0n) lineas.push(haber(sis(cuenta), -importe));
  }
  lineas.push(
    costo > 0n ? haber(input.cuenta, costo) : debe(input.cuenta, -costo),
  );
  return lineas;
}

/**
 * Operación de Tesorería: cada movimiento va a la cuenta del plan de su cuenta
 * (lo que entra al debe, lo que sale al haber); la comisión y las retenciones
 * de una liquidación, a sus cuentas; lo que falte para balancear, a la
 * contrapartida (ingresos, egresos, ajustes y saldo inicial).
 */
export function asientoDeOperacion(input: {
  tipo: string;
  movimientos: readonly { cuenta: RefCuenta; importeMinor: bigint }[];
  comisionMinor: bigint;
  retencionesMinor: bigint;
  contrapartida: RefCuenta | null;
}): LineaAsiento[] {
  const lineas: LineaAsiento[] = input.movimientos.map((movimiento) =>
    movimiento.importeMinor > 0n
      ? debe(movimiento.cuenta, movimiento.importeMinor)
      : haber(movimiento.cuenta, -movimiento.importeMinor),
  );
  if (input.comisionMinor > 0n)
    lineas.push(debe(sis("COMISIONES_TARJETA"), input.comisionMinor));
  if (input.retencionesMinor > 0n)
    lineas.push(debe(sis("RETENCIONES"), input.retencionesMinor));
  const { debeMinor, haberMinor } = totales(lineas);
  const falta = debeMinor - haberMinor;
  if (falta !== 0n) {
    const neto = input.movimientos.reduce(
      (suma, movimiento) => suma + movimiento.importeMinor,
      0n,
    );
    const contrapartida =
      input.contrapartida ?? sis(contrapartidaPorDefecto(input.tipo, neto));
    lineas.push(
      falta > 0n ? haber(contrapartida, falta) : debe(contrapartida, -falta),
    );
  }
  return consolidar(lineas);
}

/** Asiento manual: al menos dos líneas, cada una de un solo lado, y balanceado. */
export function validarAsientoManual(
  lineas: readonly {
    cuentaId: string;
    debeMinor: bigint;
    haberMinor: bigint;
  }[],
): string | null {
  if (lineas.length < 2) return "El asiento necesita al menos dos líneas.";
  for (const linea of lineas) {
    if (linea.debeMinor < 0n || linea.haberMinor < 0n)
      return "Los importes no pueden ser negativos.";
    if (linea.debeMinor > 0n === linea.haberMinor > 0n)
      return "Cada línea va al debe o al haber, con un importe mayor a cero.";
  }
  const { debeMinor, haberMinor } = totales(
    lineas.map((linea) => ({
      cuenta: { id: linea.cuentaId },
      debeMinor: linea.debeMinor,
      haberMinor: linea.haberMinor,
    })),
  );
  if (debeMinor !== haberMinor)
    return "El debe y el haber tienen que dar lo mismo.";
  return null;
}

/** "AAAA-MM" -> sus días civiles y el rango de instantes (Argentina, UTC-3). */
export function rangoDePeriodo(periodo: string) {
  const coincide = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periodo);
  if (!coincide) throw new RangeError("El período va como AAAA-MM.");
  const anio = Number(coincide[1]);
  const mes = Number(coincide[2]);
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const primero = `${periodo}-01`;
  const ultimo = `${periodo}-${String(ultimoDia).padStart(2, "0")}`;
  return {
    primerDia: primero,
    ultimoDia: ultimo,
    desde: new Date(Date.UTC(anio, mes - 1, 1, 3)),
    hasta: new Date(Date.UTC(anio, mes, 1, 3)),
  };
}

/** Período "AAAA-MM" de una fecha civil "AAAA-MM-DD". */
export const periodoDeFecha = (fecha: string) => fecha.slice(0, 7);

// --- Ejercicio contable ---

/**
 * Ejercicio que termina en `anio`, con cierre en `mesCierre` (12 = año
 * calendario; 6 = de julio a junio). Fechas civiles y los meses que abarca.
 */
export function rangoDeEjercicio(anio: number, mesCierre: number) {
  if (!Number.isInteger(mesCierre) || mesCierre < 1 || mesCierre > 12)
    throw new RangeError("El mes de cierre va de 1 a 12.");
  const inicio = new Date(Date.UTC(anio, mesCierre - 12, 1));
  const fin = new Date(Date.UTC(anio, mesCierre, 0));
  const periodos = Array.from({ length: 12 }, (_, indice) =>
    new Date(Date.UTC(anio, mesCierre - 12 + indice, 1))
      .toISOString()
      .slice(0, 7),
  );
  return {
    anio,
    desde: inicio.toISOString().slice(0, 10),
    hasta: fin.toISOString().slice(0, 10),
    periodos,
  };
}

/** Año del ejercicio al que pertenece una fecha civil "AAAA-MM-DD". */
export function ejercicioDeFecha(fecha: string, mesCierre: number): number {
  const anio = Number(fecha.slice(0, 4));
  const mes = Number(fecha.slice(5, 7));
  return mes > mesCierre ? anio + 1 : anio;
}

/** Saldo de una cuenta de resultado en el ejercicio. */
export type SaldoDeResultado = {
  cuentaId: string;
  debeMinor: bigint;
  haberMinor: bigint;
};

/**
 * Refundición: deja en cero cada cuenta de ingreso y gasto y pasa la
 * diferencia a Resultado del ejercicio (ganancia al haber, pérdida al debe).
 * Sin resultados devuelve una lista vacía.
 */
export function asientoDeRefundicion(
  saldos: readonly SaldoDeResultado[],
): LineaAsiento[] {
  const lineas: LineaAsiento[] = [];
  let resultado = 0n;
  for (const saldo of saldos) {
    const neto = saldo.debeMinor - saldo.haberMinor;
    if (neto === 0n) continue;
    // Una cuenta deudora (gasto) se cancela al haber, y al revés.
    lineas.push(
      neto > 0n
        ? haber({ id: saldo.cuentaId }, neto)
        : debe({ id: saldo.cuentaId }, -neto),
    );
    resultado -= neto;
  }
  if (!lineas.length) return [];
  if (resultado !== 0n)
    lineas.push(
      resultado > 0n
        ? haber(sis("RESULTADO_EJERCICIO"), resultado, "Ganancia del ejercicio")
        : debe(sis("RESULTADO_EJERCICIO"), -resultado, "Pérdida del ejercicio"),
    );
  return consolidar(lineas);
}
