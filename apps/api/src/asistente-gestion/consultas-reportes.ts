import type {
  ReportBreakdownItem,
  ReportCustomers,
  ReportInventory,
  ReportKpi,
  ReportMeta,
  ReportOverview,
  ReportProducts,
  ReportProfitability,
  ReportPurchases,
  ReportSales,
  ReportOrders,
  ReportPaymentBehaviour,
} from "@gestion/contracts";

import { diaArgentino, fechaCorta, pesos } from "./asistente-gestion-reglas";

/**
 * Preguntas del negocio al asistente (SISTEMA-137, de DRO-48 de la
 * droguería): «¿qué producto deja más ganancia?», «¿qué tengo con poco
 * stock?», «¿qué clientes dejaron de comprar?».
 * Las contestan los mismos reportes de la pantalla Reportes, con los permisos
 * del usuario: acá se elige el período y se pasa cada pestaña a texto para que
 * la IA redacte sólo con esos números (si inventa uno, va este texto).
 */

/** Las pestañas de Reportes que puede consultar el asistente. */
export const TEMAS_DE_REPORTE = [
  "resumen",
  "ventas",
  "rentabilidad",
  "productos",
  "inventario",
  "compras",
  "clientes",
] as const;
export type TemaDeReporte = (typeof TEMAS_DE_REPORTE)[number];

/** Cuántas pestañas se consultan por pregunta (cada una es una consulta). */
export const TEMAS_POR_PREGUNTA = 3;

export const NOMBRE_DEL_TEMA: Record<TemaDeReporte, string> = {
  resumen: "Resumen",
  ventas: "Ventas",
  rentabilidad: "Rentabilidad",
  productos: "Productos",
  inventario: "Inventario",
  compras: "Compras y proveedores",
  clientes: "Clientes y cuentas corrientes",
};

export const PERIODOS_DE_REPORTE = [
  "hoy",
  "ayer",
  "semana",
  "semana_pasada",
  "mes",
  "mes_pasado",
  "ultimos_7",
  "ultimos_30",
  "ultimos_90",
  "anio",
  "anio_pasado",
] as const;
export type PeriodoDeReporte = (typeof PERIODOS_DE_REPORTE)[number];

const NOMBRE_DEL_PERIODO: Record<PeriodoDeReporte, string> = {
  hoy: "hoy",
  ayer: "ayer",
  semana: "esta semana",
  semana_pasada: "la semana pasada",
  mes: "este mes",
  mes_pasado: "el mes pasado",
  ultimos_7: "los últimos 7 días",
  ultimos_30: "los últimos 30 días",
  ultimos_90: "los últimos 90 días",
  anio: "este año",
  anio_pasado: "el año pasado",
};

/** Lo más largo que acepta Reportes. */
const DIAS_MAXIMOS = 366;
const DIA = 86_400_000;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export type RangoDeReporte = {
  /** Fechas de Argentina (AAAA-MM-DD), inclusive. */
  desde: string;
  hasta: string;
  /** «este mes», «del 1/11 al 30/11». */
  nombre: string;
};

const aDia = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const aIso = (dia: number) => new Date(dia).toISOString().slice(0, 10);
const esFecha = (valor: string | undefined): valor is string =>
  Boolean(valor && FECHA.test(valor) && aIso(aDia(valor)) === valor);

/**
 * Desde y hasta de un período. Con fechas dichas («en noviembre», «del 3 al
 * 10») van ésas, recortadas a hoy y a lo que acepta Reportes.
 */
export function rangoDeReporte(
  periodo: PeriodoDeReporte,
  ahora: Date,
  fechas: { desde?: string; hasta?: string; dias?: number } = {},
): RangoDeReporte {
  const hoy = aDia(diaArgentino(ahora));
  // «Los últimos 60 días» (SISTEMA-137): cualquier cantidad, hasta un año.
  if (fechas.dias && Number.isInteger(fechas.dias) && fechas.dias > 0) {
    const dias = Math.min(fechas.dias, DIAS_MAXIMOS);
    return {
      desde: aIso(hoy - (dias - 1) * DIA),
      hasta: aIso(hoy),
      nombre: dias === 1 ? "hoy" : `los últimos ${dias} días`,
    };
  }
  if (esFecha(fechas.desde) || esFecha(fechas.hasta)) {
    let desde = esFecha(fechas.desde) ? aDia(fechas.desde) : null;
    let hasta = esFecha(fechas.hasta) ? aDia(fechas.hasta) : null;
    desde ??= hasta;
    hasta ??= hoy;
    if (desde! > hasta) [desde, hasta] = [hasta, desde!];
    hasta = Math.min(hasta, hoy);
    desde = Math.min(desde!, hasta);
    desde = Math.max(desde, hasta - (DIAS_MAXIMOS - 1) * DIA);
    const d = aIso(desde);
    const h = aIso(hasta);
    return {
      desde: d,
      hasta: h,
      nombre:
        d === h
          ? `el ${fechaCorta(d)}`
          : `del ${fechaCorta(d)} al ${fechaCorta(h)}`,
    };
  }
  const hoyComoFecha = new Date(hoy);
  const anio = hoyComoFecha.getUTCFullYear();
  const mes = hoyComoFecha.getUTCMonth();
  const lunes = hoy - ((hoyComoFecha.getUTCDay() + 6) % 7) * DIA;
  const rango = (desde: number, hasta: number) => ({
    desde: aIso(desde),
    hasta: aIso(hasta),
    nombre: NOMBRE_DEL_PERIODO[periodo],
  });
  switch (periodo) {
    case "hoy":
      return rango(hoy, hoy);
    case "ayer":
      return rango(hoy - DIA, hoy - DIA);
    case "semana":
      return rango(lunes, hoy);
    case "semana_pasada":
      return rango(lunes - 7 * DIA, lunes - DIA);
    case "mes":
      return rango(Date.UTC(anio, mes, 1), hoy);
    case "mes_pasado":
      return rango(Date.UTC(anio, mes - 1, 1), Date.UTC(anio, mes, 0));
    case "ultimos_7":
      return rango(hoy - 6 * DIA, hoy);
    case "ultimos_30":
      return rango(hoy - 29 * DIA, hoy);
    case "ultimos_90":
      return rango(hoy - 89 * DIA, hoy);
    case "anio":
      return rango(Date.UTC(anio, 0, 1), hoy);
    case "anio_pasado":
      return rango(Date.UTC(anio - 1, 0, 1), Date.UTC(anio - 1, 11, 31));
  }
}

const sinTildes = (texto: string) =>
  texto
    .toLocaleLowerCase("es-AR")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!.,;:]/g, " ");

/** Palabras que llevan a cada pestaña, en orden de prioridad. */
const PALABRAS: [TemaDeReporte, RegExp][] = [
  [
    "rentabilidad",
    /\b(rentab\w*|margen(es)?|ganancias?|ganamos|ganar|gane|utilidad(es)?|beneficios?|rinde|rinden|deja(n)? mas|perdida|a perdida|debajo del costo|bajo costo)\b/,
  ],
  [
    "inventario",
    /\b(stock|inventario|vencen|vence|vencid\w*|vencimientos?|faltantes?|reponer|reposicion|quiebres?|mercaderia|poco stock|sin stock|sobrestock|sobra\w*|de mas|exceso|plata parada|capital)\b/,
  ],
  [
    "clientes",
    /\b(clientes?|deudor(es)?|fiado|cuenta corriente|cuentas corrientes|morosos?|debe|deben|me debe\w*|cobranzas?|cobrado|cobramos|dejaron de comprar|fieles?|recuperar|(el|la|los|las) que mas compra\w*|mas me compra\w*|compran mas|quien\w* (me )?compra\w*|me compran? mas|compraron menos|compran menos|bajaron|tardan en pagar|pagan a (tiempo|termino)|dias de cobro|morosidad)\b/,
  ],
  [
    "compras",
    /\b(compras|compramos|compre|ultima compra|proveedor(es)?|costos?|aumentos?|recibir|recibimos|mas barato|conviene comprar\w*|tardamos en pagar|plazo de pago)\b/,
  ],
  [
    "productos",
    /\b(productos?|que marcas?|mas vendid\w*|menos vendid\w*|rotacion|no se mueve\w*|sin movimiento|sin ventas|pareto|abc)\b/,
  ],
  [
    "ventas",
    /\b(ventas?|vendi\w*|vendemos|a que hora|facturad\w*|facturamos|tickets?|hora pico|horario|dia de la semana|devoluciones|descuentos?|medios? de pago|laboratorios?|con factura|facturas? c|comprobantes? internos?|sin factura|arca|preventistas?|pedidos de preventa|entregas?|entregad\w*|reparto)\b/,
  ],
  [
    "resumen",
    /\b(como venimos|como vamos|como estamos|resumen|panorama|balance|como va el negocio|como anda)\b/,
  ],
];

/**
 * Las pestañas que hacen falta para una pregunta, leídas del mensaje: va
 * cuando la IA no eligió ninguna (o no contestó).
 */
export function temasPorReglas(mensaje: string): TemaDeReporte[] {
  // "Deuda vencida" es de cuentas corrientes, no de vencimientos de lotes.
  const texto = sinTildes(mensaje).replace(
    /\b(deudas?|saldos?|facturas?|cuentas?|pagos?) (\w+ )?vencid\w*/g,
    " deudor ",
  );
  return PALABRAS.filter(([, palabras]) => palabras.test(texto))
    .map(([tema]) => tema)
    .slice(0, TEMAS_POR_PREGUNTA);
}

const NUMEROS: Record<string, number> = {
  un: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  quince: 15,
  veinte: 20,
  treinta: 30,
  sesenta: 60,
  noventa: 90,
};
const DIAS_DE: Record<string, number> = {
  dia: 1,
  dias: 1,
  semana: 7,
  semanas: 7,
  mes: 30,
  meses: 30,
  ano: 365,
  anos: 365,
};

/**
 * «Los últimos 60 días», «las últimas 6 semanas», «hace 4 meses»: cuántos
 * días son (hasta un año), o null. Lo lee el sistema: no depende de la IA.
 */
export function diasPorReglas(mensaje: string): number | null {
  const texto = sinTildes(mensaje);
  const dicho =
    /\b(?:ultim[oa]s|pasad[oa]s|hace)\s+(\d{1,3}|[a-z]+)\s+(dias?|semanas?|mes|meses|anos?)\b/.exec(
      texto,
    ) ??
    /\b(\d{1,3}|[a-z]+)\s+(dias?|semanas?|mes|meses|anos?)\s+(?:atras|para atras|pasad[oa]s)\b/.exec(
      texto,
    );
  if (!dicho) return null;
  const cantidad = /^\d+$/.test(dicho[1]!)
    ? Number(dicho[1])
    : NUMEROS[dicho[1]!];
  const unidad = DIAS_DE[dicho[2]!];
  if (!cantidad || !unidad) return null;
  return Math.min(cantidad * unidad, DIAS_MAXIMOS);
}

/** Si pregunta por un ranking o un total («¿a quién le compramos más?»). */
export function pideUnRanking(mensaje: string): boolean {
  return /\b(mas|menos|mayor|menor|ranking|top|principal(es)?|total|cuanto (compramos|gastamos|compre|gaste)|aument\w*|costos?)\b/.test(
    sinTildes(mensaje),
  );
}

/** El período que nombra el mensaje, o null. */
export function periodoPorReglas(mensaje: string): PeriodoDeReporte | null {
  const texto = sinTildes(mensaje);
  const reglas: [PeriodoDeReporte, RegExp][] = [
    ["anio_pasado", /\b(ano pasado|el ano anterior)\b/],
    ["anio", /\b(este ano|en el ano|del ano|en lo que va del ano)\b/],
    ["mes_pasado", /\b(mes pasado|el mes anterior)\b/],
    ["semana_pasada", /\b(semana pasada|la semana anterior)\b/],
    ["ultimos_90", /\b(ultimos (3 meses|tres meses|90 dias)|trimestre)\b/],
    ["ultimos_7", /\b(ultimos (7|siete) dias)\b/],
    ["ultimos_30", /\b(ultimos (30|treinta) dias|ultimo mes)\b/],
    ["ayer", /\bayer\b/],
    ["hoy", /\bhoy\b/],
    ["semana", /\b(esta semana|en la semana|semanal)\b/],
    ["mes", /\b(este mes|en el mes|del mes|mensual)\b/],
  ];
  return reglas.find(([, regla]) => regla.test(texto))?.[0] ?? null;
}

/**
 * Si el mensaje es una pregunta del negocio (para mandarla a Reportes cuando
 * la IA no la entendió). «Hola» o «¿qué podés hacer?» no cuentan.
 */
export function esPreguntaDeReporte(mensaje: string): boolean {
  const texto = sinTildes(mensaje);
  return (
    temasPorReglas(mensaje).length > 0 &&
    /\b(que|cual\w*|cuant\w*|como|quien\w*|donde|hay|tengo|tenemos|dame|decime|mostrame|pasame|listame|ranking|top|mejor\w*|peor\w*|mas|menos)\b/.test(
      texto,
    )
  );
}

// ── De cada pestaña a texto ───────────────────────────────────────────────

/** Día de Argentina («7/12»), también de un instante con hora. */
const fecha = (iso: string) =>
  fechaCorta(iso.length > 10 ? diaArgentino(new Date(iso)) : iso);

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** «enero de 2027» desde «2027-01»; lo que no es un mes queda igual. */
const nombreDelMes = (mes: string) => {
  const partes = /^(\d{4})-(\d{2})$/.exec(mes);
  const nombre = partes ? MESES[Number(partes[2]) - 1] : undefined;
  return partes && nombre ? `${nombre} de ${partes[1]}` : mes;
};

/** Miles con punto: 12.345. */
const entero = (valor: number | string) =>
  String(Math.trunc(Number(valor))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** 31,9 % (sin decimales si es redondo). */
const porcentaje = (valor: number | string) => {
  const n = Math.round(Number(valor) * 10) / 10;
  return `${String(n).replace(".", ",")} %`;
};

const MOTIVOS: Record<string, string> = {
  NO_DATA: "sin datos en el período",
  NOT_RECORDED: "no se registra",
  INSUFFICIENT_HISTORY: "falta historia para calcularlo",
  FORBIDDEN: "tu usuario no tiene permiso para verlo",
};

function valorDe(kpi: ReportKpi, valor: string) {
  switch (kpi.unit) {
    case "money":
      return pesos(valor);
    case "percent":
      return porcentaje(valor);
    default:
      return entero(valor);
  }
}

/** «• Ventas netas: $ 1.234,56 (+12,5 % contra el período anterior: $ 1.097,00)». */
function linea(nombre: string, kpi: ReportKpi | undefined) {
  if (!kpi) return null;
  if (!kpi.available || kpi.value === null)
    return `• ${nombre}: sin dato (${MOTIVOS[kpi.unavailableReason ?? "NO_DATA"] ?? "sin dato"})`;
  const partes = [`• ${nombre}: ${valorDe(kpi, kpi.value)}`];
  if (kpi.estimated) partes.push(" (estimado)");
  // Sin movimiento antes no hay con qué comparar (en la droguería la IA decía «el
  // mismo que el anterior»).
  if (kpi.previous !== null && Number(kpi.previous) === 0)
    partes.push("; en el período anterior no hubo movimiento");
  else if (kpi.previous !== null) {
    const cambio =
      kpi.unit === "percent" && typeof kpi.changePp === "number"
        ? `${kpi.changePp >= 0 ? "+" : ""}${String(Math.round(kpi.changePp * 10) / 10).replace(".", ",")} puntos`
        : typeof kpi.changePct === "number"
          ? `${kpi.changePct >= 0 ? "+" : ""}${porcentaje(kpi.changePct)}`
          : null;
    partes.push(
      `; período anterior: ${valorDe(kpi, kpi.previous)}${cambio ? ` (${cambio})` : ""}`,
    );
  }
  return partes.join("");
}

const lista = (
  titulo: string,
  renglones: (string | null)[],
  vacio?: string,
) => {
  const llenos = renglones.filter((r): r is string => Boolean(r));
  if (!llenos.length) return vacio ? [`${titulo}: ${vacio}`] : [];
  return [`${titulo}:`, ...llenos];
};

/** Los medios de pago llegan con su código (CASH): se dicen en castellano. */
const NOMBRE_DEL_MEDIO: Record<string, string> = {
  CASH: "Efectivo",
  CARD: "Tarjeta",
  TRANSFER: "Transferencia",
  ACCOUNT: "Cuenta corriente",
  MERCADO_PAGO: "Mercado Pago",
  OTHER: "Otro",
};
const medio = (item: ReportBreakdownItem): ReportBreakdownItem => ({
  ...item,
  name: NOMBRE_DEL_MEDIO[item.name] ?? item.name,
});

const parte = (item: ReportBreakdownItem, valor = pesos(item.value)) =>
  `• ${item.name}: ${valor}${item.sharePct !== null ? ` (${porcentaje(item.sharePct)})` : ""}`;

const DIAS_DE_LA_SEMANA = [
  "",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];

const encabezado = (tema: TemaDeReporte, meta: ReportMeta) =>
  `${NOMBRE_DEL_TEMA[tema].toUpperCase()} (del ${fechaCorta(meta.from)} al ${fechaCorta(meta.to)}${meta.previousFrom && meta.previousTo ? `; se compara con el ${fechaCorta(meta.previousFrom)} al ${fechaCorta(meta.previousTo)}` : ""})`;

const avisos = (meta: ReportMeta) =>
  meta.dataQuality.warnings.slice(0, 3).map((aviso) => `Aviso: ${aviso}`);

const juntar = (renglones: (string | null)[]) =>
  renglones.filter((r): r is string => r !== null).join("\n");

/** Cuánto se tarda en pagar o cobrar (SISTEMA-137), general y los más lentos. */
function textoDePlazos(
  titulo: string,
  quien: string,
  p: ReportPaymentBehaviour | undefined,
) {
  if (!p || p.paidMinor === "0") return [];
  const lentos = [...p.rows]
    .filter((r) => r.averageDays !== null)
    .sort((a, b) => (b.averageDays ?? 0) - (a.averageDays ?? 0));
  return [
    `• ${titulo}: ${pesos(p.paidMinor)} en el período${p.averageDays !== null ? `, a ${dias(p.averageDays)} en promedio` : ""}${p.agreedDays !== null ? ` (plazo acordado ${dias(p.agreedDays)})` : ""}${p.onTimePct !== null ? `; a término el ${porcentaje(p.onTimePct)}` : ""}${p.lateMinor !== "0" ? `; pagado tarde ${pesos(p.lateMinor)}` : ""}`,
    ...lista(
      `${quien} que más tardan`,
      lentos
        .slice(0, 5)
        .map(
          (r) =>
            `• ${r.name}: ${dias(r.averageDays ?? 0)}${r.agreedDays !== null ? ` (plazo ${dias(r.agreedDays)})` : ""}, ${pesos(r.paidMinor)}${r.onTimePct !== null ? `, a término ${porcentaje(r.onTimePct)}` : ""}`,
        ),
    ),
  ];
}

const dias = (valor: number) =>
  `${String(Math.round(valor * 10) / 10).replace(".", ",")} días`;

const variacion = (cambio: number | null) =>
  cambio === null
    ? ""
    : ` (${cambio >= 0 ? "+" : ""}${porcentaje(cambio)} contra el período anterior)`;

export function textoDelResumen(r: ReportOverview) {
  const alertas: Record<string, (n: number, umbral: number) => string> = {
    expired: (n) => `• Lotes vencidos con stock: ${entero(n)}`,
    expiring: (n, umbral) =>
      `• Lotes que vencen en ${entero(umbral)} días: ${entero(n)}`,
    lowStock: (n, umbral) =>
      `• Productos con stock bajo (${entero(umbral)} unidades o menos): ${entero(n)}`,
  };
  return juntar([
    encabezado("resumen", r.meta),
    linea("Ventas netas", r.kpis.netSales),
    linea("Ganancia bruta", r.kpis.grossProfit),
    linea("Ticket promedio", r.kpis.averageTicket),
    linea("Unidades vendidas", r.kpis.unitsSold),
    ...lista(
      "Más vendidos por unidades",
      r.charts.topProducts
        .slice(0, 10)
        .map((p) => `• ${p.name}: ${entero(p.units)} u., ${pesos(p.value)}`),
    ),
    ...lista(
      "Ventas por categoría",
      r.charts.salesByCategory.slice(0, 6).map((c) => parte(c)),
    ),
    ...lista(
      "Medios de pago",
      r.charts.paymentMethods.map((m) => parte(medio(m))),
    ),
    ...(r.tables.branches.length > 1
      ? lista(
          "Por sucursal",
          r.tables.branches.map(
            (b) =>
              `• ${b.name}: ${pesos(b.netSalesMinor)}${b.grossProfitMinor !== null ? `, ganancia ${pesos(b.grossProfitMinor)}` : ""}, ${entero(b.tickets)} ventas`,
          ),
        )
      : []),
    ...lista(
      "Alertas",
      r.tables.alerts.map(
        (a) => alertas[a.kind]?.(a.count, a.threshold) ?? null,
      ),
    ),
    r.tables.cashClosures.count
      ? `Cierres de caja: ${entero(r.tables.cashClosures.count)}, diferencia total ${pesos(r.tables.cashClosures.differenceMinor)}`
      : null,
    ...avisos(r.meta),
  ]);
}

export function textoDeVentas(r: ReportSales) {
  const i = r.tables.insights;
  const tramos = r.charts.trend.filter((t) => BigInt(t.value) !== 0n);
  const porImporte = [...tramos].sort((a, b) =>
    BigInt(b.value) > BigInt(a.value)
      ? 1
      : BigInt(b.value) < BigInt(a.value)
        ? -1
        : 0,
  );
  const tramo =
    r.charts.trendUnit === "day"
      ? "Días"
      : r.charts.trendUnit === "week"
        ? "Semanas (desde el lunes)"
        : "Meses";
  return juntar([
    encabezado("ventas", r.meta),
    linea("Ventas netas", r.kpis.netSales),
    linea("Cantidad de ventas", r.kpis.tickets),
    linea("Ticket promedio", r.kpis.averageTicket),
    linea("Unidades vendidas", r.kpis.unitsSold),
    i.peakHour
      ? `• Hora pico: de ${i.peakHour.hour} a ${i.peakHour.hour + 1} h, ${pesos(i.peakHour.amountMinor)}${i.peakHour.sharePct !== null ? ` (${porcentaje(i.peakHour.sharePct)})` : ""}`
      : null,
    i.bestWeekday
      ? `• Mejor día de la semana: ${DIAS_DE_LA_SEMANA[i.bestWeekday.weekday]}, ${pesos(i.bestWeekday.amountMinor)}`
      : null,
    i.topBranch ? `• Sucursal que más vende: ${i.topBranch.name}` : null,
    linea("Descuentos", i.discounts),
    linea("Devoluciones", i.returns),
    i.returnRatePct !== null
      ? `• Devuelto sobre lo facturado: ${porcentaje(i.returnRatePct)}`
      : null,
    i.unitsPerTicket !== null
      ? `• Unidades por venta: ${String(i.unitsPerTicket).replace(".", ",")}`
      : null,
    ...lista(
      `${tramo} con más ventas`,
      porImporte
        .slice(0, 5)
        .map(
          (t) =>
            `• ${fechaCorta(t.bucket)}: ${pesos(t.value)}, ${entero(t.tickets)} ventas`,
        ),
    ),
    ...(porImporte.length > 5
      ? lista(
          `${tramo} con menos ventas`,
          porImporte
            .slice(-3)
            .reverse()
            .map((t) => `• ${fechaCorta(t.bucket)}: ${pesos(t.value)}`),
        )
      : []),
    ...lista(
      "Promedio por día de la semana",
      r.charts.weekdayAverage
        .filter((d) => BigInt(d.averageMinor) > 0n)
        .map(
          (d) => `• ${DIAS_DE_LA_SEMANA[d.weekday]}: ${pesos(d.averageMinor)}`,
        ),
    ),
    ...lista(
      "Más vendidos",
      r.charts.topProducts
        .slice(0, 10)
        .map((p) => `• ${p.name}: ${entero(p.units)} u., ${pesos(p.value)}`),
    ),
    ...lista(
      "Por categoría",
      r.charts.categories.slice(0, 6).map((c) => parte(c)),
    ),
    ...lista(
      "Medios de pago",
      r.charts.paymentMethods.map((m) => parte(medio(m))),
    ),
    ...(r.tables.branches.length > 1
      ? lista(
          "Por sucursal",
          r.tables.branches.map(
            (b) =>
              `• ${b.name}: ${pesos(b.netSalesMinor)}, ${entero(b.tickets)} ventas${b.changePct !== null ? ` (${b.changePct >= 0 ? "+" : ""}${porcentaje(b.changePct)})` : ""}`,
          ),
        )
      : []),
    ...lista(
      "Ventas por laboratorio",
      (r.charts.laboratories ?? [])
        .slice(0, 8)
        .map(
          (l) =>
            `• ${l.name}: ${pesos(l.value)}${l.sharePct !== null ? ` (${porcentaje(l.sharePct)})` : ""}, ${entero(l.units)} u.${variacion(l.changePct)}`,
        ),
    ),
    ...lista(
      "Con factura o sólo comprobante interno",
      (r.charts.documents ?? []).map(
        (d) =>
          `• ${d.name}: ${pesos(d.amountMinor)}, ${entero(d.tickets)} ventas${d.sharePct !== null ? ` (${porcentaje(d.sharePct)})` : ""}`,
      ),
    ),
    ...textoDePedidos(r.tables.orders),
    ...avisos(r.meta),
  ]);
}

/** Pedidos de preventa del período (SISTEMA-137): preventistas y estado. */
function textoDePedidos(o: ReportOrders | undefined) {
  if (!o) return [];
  const d = o.delivery;
  return [
    `• Pedidos de preventa: ${entero(o.totals.orders)} por ${pesos(o.totals.amountMinor)}${o.totals.averageMinor ? `, promedio ${pesos(o.totals.averageMinor)}` : ""}, de ${entero(o.totals.customers)} clientes${o.totals.previousOrders !== null ? `; período anterior: ${entero(o.totals.previousOrders)} pedidos` : ""}`,
    ...lista(
      "Pedidos por preventista",
      o.bySeller
        .slice(0, 8)
        .map(
          (v) =>
            `• ${v.name}: ${entero(v.orders)} pedidos, ${pesos(v.amountMinor)}, ${entero(v.customers)} clientes${v.cancelled ? `, ${entero(v.cancelled)} cancelados` : ""}`,
        ),
    ),
    ...lista(
      "Pedidos de preventa por estado (hoy)",
      o.byStatus
        .filter((x) => x.orders > 0)
        .map(
          (x) => `• ${x.name}: ${entero(x.orders)}, ${pesos(x.amountMinor)}`,
        ),
    ),
    `• Entregas: ${entero(d.delivered)} pedidos entregados${d.averageDays !== null ? `; tardan ${dias(d.averageDays)} desde la carga` : ""}${d.cancelledAmountMinor !== "0" ? `; cancelado ${pesos(d.cancelledAmountMinor)}` : ""}`,
  ];
}

export function textoDeRentabilidad(r: ReportProfitability) {
  const filaDeGanancia = (
    p: ReportProfitability["charts"]["products"][number],
  ) =>
    `• ${p.name}: ganancia ${pesos(p.profitMinor)}${p.marginPct !== null ? `, margen ${porcentaje(p.marginPct)}` : ""}, vendido ${pesos(p.netSalesMinor)} (${entero(p.units)} u.)`;
  const porMargen = r.charts.products
    .filter((p) => p.marginPct !== null && p.units > 0)
    .sort((a, b) => (b.marginPct ?? 0) - (a.marginPct ?? 0));
  const subieron = r.charts.profitChanges.filter(
    (p) => BigInt(p.changeMinor) > 0n,
  );
  const bajaron = r.charts.profitChanges.filter(
    (p) => BigInt(p.changeMinor) < 0n,
  );
  return juntar([
    encabezado("rentabilidad", r.meta),
    "Las cifras son estimadas con el costo de cada lote.",
    linea("Ganancia bruta", r.kpis.grossProfit),
    linea("Margen", r.kpis.marginPct),
    linea("Costo de lo vendido", r.kpis.costOfSales),
    linea("Ganancia por venta", r.kpis.profitPerTicket),
    r.tables.costCoveragePct !== null
      ? `• Ventas con costo conocido: ${porcentaje(r.tables.costCoveragePct)}`
      : null,
    ...lista(
      "Productos que más ganancia dejan",
      r.charts.products.slice(0, 10).map(filaDeGanancia),
    ),
    ...lista(
      "Productos con mejor margen (entre los que más ganancia dejan)",
      porMargen
        .slice(0, 5)
        .map(
          (p) =>
            `• ${p.name}: margen ${porcentaje(p.marginPct!)}, ganancia ${pesos(p.profitMinor)}`,
        ),
    ),
    ...lista(
      "Por categoría",
      r.charts.categories.slice(0, 6).map(filaDeGanancia),
    ),
    ...lista(
      `Vendidos con margen menor al objetivo (${porcentaje(r.tables.marginTargetPct)})`,
      r.tables.lowMargin.slice(0, 8).map(filaDeGanancia),
    ),
    ...lista(
      "Ganancia que más subió contra el período anterior",
      subieron
        .slice(0, 5)
        .map(
          (p) =>
            `• ${p.name}: ${pesos(p.profitMinor)} (antes ${pesos(p.previousProfitMinor)})`,
        ),
    ),
    ...lista(
      "Ganancia que más bajó contra el período anterior",
      bajaron
        .slice(0, 5)
        .map(
          (p) =>
            `• ${p.name}: ${pesos(p.profitMinor)} (antes ${pesos(p.previousProfitMinor)})`,
        ),
    ),
    ...(r.tables.branches.length > 1
      ? lista(
          "Por sucursal",
          r.tables.branches.map(
            (b) =>
              `• ${b.name}: ganancia ${pesos(b.profitMinor)}${b.marginPct !== null ? `, margen ${porcentaje(b.marginPct)}` : ""}`,
          ),
        )
      : []),
    ...lista(
      "Por laboratorio",
      (r.charts.laboratories ?? []).slice(0, 8).map(filaDeGanancia),
    ),
    ...lista(
      "Clientes que más ganancia dejan",
      (r.tables.customers ?? []).slice(0, 6).map(filaDeGanancia),
    ),
    ...lista(
      "Clientes con menor margen",
      [...(r.tables.customers ?? [])]
        .filter((c) => c.marginPct !== null)
        .sort((a, b) => a.marginPct! - b.marginPct!)
        .slice(0, 5)
        .map(filaDeGanancia),
    ),
    ...(r.tables.belowCost
      ? [
          r.tables.belowCost.lines
            ? `• Vendido debajo del costo: ${entero(r.tables.belowCost.lines)} renglones, ${entero(r.tables.belowCost.units)} u., pérdida ${pesos(r.tables.belowCost.lossMinor)}`
            : "• Vendido debajo del costo: nada en el período",
          ...r.tables.belowCost.rows
            .slice(0, 5)
            .map(
              (x) =>
                `  - ${x.product}${x.customer ? ` a ${x.customer}` : ""} el ${fecha(x.soldAt)}: ${entero(x.quantity)} u. a ${pesos(x.unitPriceMinor)} con costo ${pesos(x.unitCostMinor)}, pérdida ${pesos(x.lossMinor)}`,
            ),
        ]
      : []),
    ...avisos(r.meta),
  ]);
}

export function textoDeProductos(r: ReportProducts) {
  const subieron = r.charts.movers.filter((p) => p.change > 0);
  const bajaron = r.charts.movers.filter((p) => p.change < 0);
  return juntar([
    encabezado("productos", r.meta),
    linea("Productos activos", r.kpis.activeProducts),
    linea("Productos que hacen el 80 % de la venta", r.kpis.paretoProducts),
    linea(
      `Productos con stock y sin ventas en ${entero(r.tables.staleDays)} días`,
      r.kpis.staleProducts,
    ),
    linea("Productos con stock bajo", r.kpis.lowStock),
    r.tables.pareto.ofProducts
      ? `• ${entero(r.tables.pareto.products)} de ${entero(r.tables.pareto.ofProducts)} productos vendidos hacen el 80 % de la venta`
      : null,
    ...lista(
      "Clasificación ABC",
      r.charts.abc.map(
        (c) =>
          `• Clase ${c.id}: ${entero(c.products)} productos${c.sharePct !== null ? ` (${porcentaje(c.sharePct)} de la venta)` : ""}`,
      ),
    ),
    ...lista(
      "Más vendidos por unidades",
      r.charts.top
        .slice(0, 10)
        .map(
          (p) =>
            `• ${p.name}: ${entero(p.units)} u., ${pesos(p.netSalesMinor)}${p.profitMinor !== null ? `, ganancia ${pesos(p.profitMinor)}` : ""}, stock ${entero(p.stock)}`,
        ),
    ),
    ...lista(
      "En alza contra el período anterior",
      subieron
        .slice(0, 5)
        .map(
          (p) =>
            `• ${p.name}: ${entero(p.units)} u. (antes ${entero(p.previousUnits)})`,
        ),
    ),
    ...lista(
      "En caída contra el período anterior",
      bajaron
        .slice(0, 5)
        .map(
          (p) =>
            `• ${p.name}: ${entero(p.units)} u. (antes ${entero(p.previousUnits)})`,
        ),
    ),
    ...lista(
      "Sin ventas y con stock (no se mueven)",
      r.tables.stale
        .slice(0, 10)
        .map(
          (p) =>
            `• ${p.name}: stock ${entero(p.stock)}${p.stockValueMinor !== null ? ` (${pesos(p.stockValueMinor)})` : ""}, ${p.lastSaleAt ? `última venta el ${fecha(p.lastSaleAt)}` : "nunca se vendió"}`,
        ),
    ),
    ...lista(
      "Por categoría",
      r.charts.categories.slice(0, 6).map((c) => parte(c)),
    ),
    ...lista(
      "Laboratorios y sus productos más vendidos",
      (r.charts.laboratories ?? []).slice(0, 6).map(
        (l) =>
          `• ${l.name}: ${pesos(l.value)}, ${entero(l.products)} productos${variacion(l.changePct)}${
            l.top.length
              ? `; ${l.top
                  .slice(0, 3)
                  .map((p) => `${p.name} (${entero(p.units)} u.)`)
                  .join(", ")}`
              : ""
          }`,
      ),
    ),
    ...lista(
      "Menos vendidos (de los que se vendieron)",
      [...(r.tables.ranking ?? [])]
        .reverse()
        .slice(0, 5)
        .map(
          (p) =>
            `• ${p.name}: ${entero(p.units)} u., ${pesos(p.netSalesMinor)}`,
        ),
    ),
    ...avisos(r.meta),
  ]);
}

export function textoDeInventario(r: ReportInventory) {
  const h = r.charts.health;
  return juntar([
    `INVENTARIO (stock de hoy${r.tables.showsValue ? ", valorizado a costo" : ""})`,
    linea("Valor del stock", r.kpis.stockValue),
    linea(
      `Productos con stock bajo (${entero(r.tables.lowStockThreshold)} u. o menos)`,
      r.kpis.lowStock,
    ),
    linea("Productos sin stock", r.kpis.outOfStock),
    linea(
      `Lotes que vencen en ${entero(r.tables.expiryWindowDays)} días`,
      r.kpis.expiringLots,
    ),
    `• Unidades vendibles: ${entero(r.tables.units.sellable)}; vencidas: ${entero(r.tables.units.expired)}`,
    `• Productos: ${entero(h.healthy)} bien, ${entero(h.low)} con stock bajo, ${entero(h.out)} sin stock, ${entero(h.expiring)} por vencer, ${entero(h.expired)} vencidos`,
    ...lista(
      "Para reponer (poco stock, con la venta de los últimos 30 días)",
      r.tables.critical
        .slice(0, 10)
        .map(
          (p) =>
            `• ${p.name}: stock ${entero(p.stock)}, vendió ${entero(p.soldLast30)} u. en 30 días${p.coverageDays !== null ? `, alcanza para ${entero(p.coverageDays)} días` : ""}`,
        ),
    ),
    ...lista(
      `Próximos a vencer (${entero(r.tables.expiring.length)} lotes, el más cercano primero)`,
      r.tables.expiring
        .slice(0, 20)
        .map(
          (l) =>
            `• ${l.product} (lote ${l.lot}, ${l.branch}): ${entero(l.quantity)} u., vence el ${fecha(l.expiresAt)} (${l.daysLeft < 0 ? "vencido" : `faltan ${entero(l.daysLeft)} días`})${l.valueMinor !== null ? `, ${pesos(l.valueMinor)}` : ""}`,
        ),
    ),
    ...lista(
      "Vencimientos por mes",
      r.charts.expiryByMonth
        .filter((m) => m.lots > 0)
        .map(
          (m) =>
            `• ${nombreDelMes(m.month)}: ${entero(m.lots)} lotes, ${entero(m.units)} u.${m.valueMinor !== null ? `, ${pesos(m.valueMinor)}` : ""}`,
        ),
    ),
    ...lista(
      "Días de stock por categoría",
      r.charts.stockDays
        .slice(0, 6)
        .map(
          (c) =>
            `• ${c.name}: ${entero(c.units)} u.${c.days !== null ? `, ${entero(c.days)} días` : ", sin ventas"}`,
        ),
    ),
    ...lista(
      "Faltantes con demanda (sin stock y vendidos en 90 días)",
      (r.tables.missing ?? [])
        .slice(0, 10)
        .map(
          (p) =>
            `• ${p.name}${p.laboratory ? ` (${p.laboratory})` : ""}: vendió ${entero(p.soldLast90)} u. en 90 días${p.lastSaleAt ? `, última venta el ${fecha(p.lastSaleAt)}` : ""}`,
        ),
      r.tables.missing ? "ninguno" : undefined,
    ),
    ...(r.tables.overstock
      ? [
          `• Sobrestock (más stock que ${entero(r.tables.overstock.days)} días de venta): ${entero(r.tables.overstock.products)} productos, ${entero(r.tables.overstock.excessUnits)} u. de más${r.tables.overstock.excessValueMinor !== null ? `, ${pesos(r.tables.overstock.excessValueMinor)} parados` : ""}`,
          ...r.tables.overstock.rows
            .slice(0, 8)
            .map(
              (p) =>
                `  - ${p.name}: stock ${entero(p.stock)}, sobran ${entero(p.excessUnits)} u.${p.coverageDays !== null ? ` (alcanza para ${entero(p.coverageDays)} días)` : ""}${p.excessValueMinor !== null ? `, ${pesos(p.excessValueMinor)}` : ""}`,
            ),
        ]
      : []),
    ...lista(
      "Stock por laboratorio",
      (r.charts.laboratories ?? [])
        .slice(0, 8)
        .map(
          (l) =>
            `• ${l.name}: ${entero(l.units)} u.${l.valueMinor !== null ? `, ${pesos(l.valueMinor)}` : ""}${l.days !== null ? `, ${entero(l.days)} días de stock` : ", sin ventas"}${l.expiringUnits ? `, ${entero(l.expiringUnits)} u. por vencer` : ""}`,
        ),
    ),
    ...lista(
      "Stock por sucursal",
      (r.charts.branches ?? []).map(
        (b) =>
          `• ${b.name}: ${entero(b.units)} u., ${entero(b.products)} productos${b.valueMinor !== null ? `, ${pesos(b.valueMinor)}` : ""}`,
      ),
    ),
    ...avisos(r.meta),
  ]);
}

export function textoDeCompras(r: ReportPurchases) {
  return juntar([
    encabezado("compras", r.meta),
    linea("Mercadería recibida", r.kpis.received),
    linea("Proveedores con compras", r.kpis.activeSuppliers),
    linea("Facturas de proveedores pendientes", r.kpis.pendingInvoices),
    linea("Variación de costos", r.kpis.costChange),
    `• Facturado por proveedores en el período: ${pesos(r.tables.invoicedMinor)}`,
    `• Deuda con proveedores: ${pesos(r.tables.pendingTotals.balanceMinor)}, vencido ${pesos(r.tables.pendingTotals.overdueMinor)}`,
    ...lista(
      "A quién le compramos más",
      r.charts.suppliers.slice(0, 8).map((s) => parte(s)),
    ),
    ...lista(
      "Facturas pendientes",
      r.tables.pendingInvoices
        .slice(0, 8)
        .map(
          (f) =>
            `• ${f.supplier} ${f.document}: ${pesos(f.balanceMinor)}${f.dueOn ? `, vence el ${fecha(f.dueOn)}` : ""}${f.daysOverdue > 0 ? ` (${entero(f.daysOverdue)} días vencida)` : ""}`,
        ),
    ),
    ...lista(
      "Calendario de pagos",
      r.charts.duesCalendar.map(
        (d) =>
          `• ${d.name}: ${pesos(d.amountMinor)} (${entero(d.invoices)} facturas)`,
      ),
    ),
    ...lista(
      "Productos que más aumentaron de costo",
      r.tables.costIncreases
        .slice(0, 8)
        .map(
          (p) =>
            `• ${p.name}: de ${pesos(p.previousCostMinor)} a ${pesos(p.currentCostMinor)} (+${porcentaje(p.changePct)})`,
        ),
    ),
    ...lista(
      "Compras sin recibir completas",
      r.tables.pendingReceipts
        .slice(0, 8)
        .map(
          (c) =>
            `• ${c.supplier}${c.reference ? ` (${c.reference})` : ""}: faltan ${entero(c.remaining)} de ${entero(c.ordered)} u., ${pesos(c.remainingValueMinor)}${c.daysWaiting !== null ? `, hace ${entero(c.daysWaiting)} días` : ""}`,
        ),
    ),
    ...lista(
      "Detalle por proveedor",
      (r.tables.supplierDetail ?? [])
        .slice(0, 8)
        .map(
          (p) =>
            `• ${p.name}: recibido ${pesos(p.receivedMinor)} (${entero(p.receipts)} recepciones, ${entero(p.units)} u.), facturado ${pesos(p.invoicedMinor)}, deuda ${pesos(p.balanceMinor)}${p.overdueMinor !== "0" ? `, vencido ${pesos(p.overdueMinor)}` : ""}`,
        ),
    ),
    ...(r.tables.supplierPrices
      ? [
          r.tables.supplierPrices.rows.length
            ? `• Comprado a más de un proveedor: ${entero(r.tables.supplierPrices.rows.length)} productos; pagado de más contra el más barato: ${pesos(r.tables.supplierPrices.extraMinor)}`
            : "• Ningún producto se compró a más de un proveedor en el período",
          ...r.tables.supplierPrices.rows
            .slice(0, 5)
            .map(
              (p) =>
                `  - ${p.name}: más barato ${p.bestSupplier} a ${pesos(p.bestCostMinor)}; ${p.suppliers.map((x) => `${x.name} ${pesos(x.costMinor)}`).join(", ")}; de más ${pesos(p.extraMinor)}`,
            ),
        ]
      : []),
    ...textoDePlazos(
      "Pagado a proveedores",
      "Proveedores a los que",
      r.tables.paymentTerms,
    ),
    ...lista(
      "Compras por laboratorio",
      (r.charts.laboratories ?? []).slice(0, 6).map((l) => parte(l)),
    ),
    ...avisos(r.meta),
  ]);
}

const SEGMENTOS: Record<string, string> = {
  new: "nuevos",
  frequent: "frecuentes",
  regular: "habituales",
  atRisk: "en riesgo",
  lost: "perdidos",
};

/** Atrasos de la deuda que ya pasaron el vencimiento. */
const ATRASOS_VENCIDOS = new Set(["1-30", "31-60", "61-90", "91-120", "120+"]);

/**
 * La deuda vencida dicha en una línea, también cuando no hay: sin ella la IA
 * deducía atrasos de "sin pagos" (SISTEMA-137).
 */
function textoDeLaDeudaVencida(r: ReportCustomers) {
  const vencida = r.charts.aging
    .filter((a) => ATRASOS_VENCIDOS.has(a.id))
    .reduce((total, a) => total + BigInt(a.value), 0n);
  if (vencida <= 0n)
    return "• Deuda vencida hoy: ningún cliente tiene deuda vencida";
  const conAtraso = r.tables.debtors.filter((d) => BigInt(d.overdueMinor) > 0n);
  return `• Deuda vencida hoy: ${pesos(vencida.toString())}${conAtraso.length ? `, de ${entero(conAtraso.length)} ${conAtraso.length === 1 ? "cliente" : "clientes"}` : ""}`;
}

export function textoDeClientes(r: ReportCustomers) {
  const f = r.tables.loyalty;
  return juntar([
    encabezado("clientes", r.meta),
    linea("Clientes identificados que compraron", r.kpis.activeCustomers),
    linea("Saldo de cuentas corrientes (hoy)", r.kpis.accountBalance),
    linea("Cobrado", r.kpis.collected),
    linea("Clientes que deben (hoy)", r.kpis.debtors),
    textoDeLaDeudaVencida(r),
    `• Clientes nuevos en el período: ${entero(f.newCustomers)}; que volvieron a comprar: ${entero(f.returningCustomers)}`,
    f.retentionPct !== null
      ? `• De los clientes del período anterior volvió a comprar el ${porcentaje(f.retentionPct)}`
      : null,
    f.medianDaysBetween !== null
      ? `• Compran cada ${entero(f.medianDaysBetween)} días (mediana)`
      : null,
    f.spendPerCustomerMinor !== null
      ? `• Compra promedio por cliente: ${pesos(f.spendPerCustomerMinor)}`
      : null,
    ...lista(
      "Clientes que más compraron",
      r.charts.topCustomers
        .slice(0, 10)
        .map(
          (c) => `• ${c.name}: ${pesos(c.value)}, ${entero(c.tickets)} compras`,
        ),
    ),
    ...lista(
      "Clientes que más deben (saldo de hoy, no del período)",
      r.tables.debtors
        .slice(0, 10)
        .map(
          (d) =>
            `• ${d.name}: ${pesos(d.balanceMinor)}${BigInt(d.overdueMinor) > 0n ? `, vencido ${pesos(d.overdueMinor)} (${entero(d.oldestDaysOverdue)} días)` : ""}${d.lastPaymentAt ? `, último pago el ${fecha(d.lastPaymentAt)}` : ", sin pagos"}`,
        ),
    ),
    ...lista(
      "Deuda por atraso (hoy)",
      r.charts.aging
        .filter((a) => BigInt(a.value) !== 0n)
        .map((a) => `• ${a.name}: ${pesos(a.value)}`),
    ),
    ...lista(
      "Dejaron de comprar (pasaron su frecuencia habitual)",
      f.toRecover
        .slice(0, 10)
        .map(
          (c) =>
            `• ${c.name}: última compra el ${fecha(c.lastPurchaseAt)}, hace ${entero(c.daysSince)} días${c.usualDays !== null ? ` (suele comprar cada ${entero(c.usualDays)})` : ""}`,
        ),
    ),
    ...lista(
      "Clientes por segmento",
      f.segments.map(
        (s) => `• ${SEGMENTOS[s.id] ?? s.id}: ${entero(s.customers)}`,
      ),
    ),
    ...lista(
      "Últimos cobros",
      r.tables.collections
        .slice(0, 5)
        .map(
          (c) =>
            `• ${c.customer}: ${pesos(c.amountMinor)} el ${fecha(c.createdAt)}`,
        ),
    ),
    ...lista(
      "Clientes que compraron menos que en el período anterior",
      (r.tables.customerChanges ?? [])
        .filter((c) => c.changeMinor.startsWith("-"))
        .slice(0, 8)
        .map(
          (c) =>
            `• ${c.name}: ${pesos(c.currentMinor)} (antes ${pesos(c.previousMinor)}, ${pesos(c.changeMinor)})`,
        ),
    ),
    ...lista(
      "Clientes que compraron más que en el período anterior",
      (r.tables.customerChanges ?? [])
        .filter((c) => !c.changeMinor.startsWith("-"))
        .slice(0, 5)
        .map(
          (c) =>
            `• ${c.name}: ${pesos(c.currentMinor)} (antes ${pesos(c.previousMinor)})`,
        ),
    ),
    ...lista(
      "Qué compran los mejores clientes",
      (r.tables.customerProfiles ?? []).slice(0, 6).map(
        (c) =>
          `• ${c.name}: ${pesos(c.amountMinor)} en ${entero(c.tickets)} compras${c.averageMinor ? ` (promedio ${pesos(c.averageMinor)})` : ""}${c.laboratories.length ? `; laboratorios: ${c.laboratories.map((l) => l.name).join(", ")}` : ""}${
            c.products.length
              ? `; productos: ${c.products
                  .slice(0, 3)
                  .map((p) => p.name)
                  .join(", ")}`
              : ""
          }`,
      ),
    ),
    ...textoDePlazos(
      "Cobrado de cuentas corrientes",
      "Clientes que",
      r.tables.collectionBehaviour,
    ),
    ...avisos(r.meta),
  ]);
}
