import type {
  ReportBreakdownItem,
  ReportCashClosureGroup,
  ReportCustomers,
  ReportInventory,
  ReportKpi,
  ReportMeta,
  ReportOverview,
  ReportPaymentBehaviour,
  ReportProducts,
  ReportProfitability,
  ReportProfitRow,
  ReportPurchases,
  ReportSales,
  ReportTab,
} from "@gestion/contracts";
import type { Celda, Hoja, TipoDeCelda } from "./planilla-xlsx";
import { argentineDate } from "./report-period";

/**
 * Qué tablas lleva el Excel de cada pestaña de Reportes (SISTEMA-217). Puro:
 * recibe lo mismo que ve la pantalla, así los números coinciden y lo que el
 * usuario no puede ver (costos, ganancias) tampoco sale.
 */

export type DatosDePestana = {
  summary: ReportOverview;
  sales: ReportSales;
  profitability: ReportProfitability;
  products: ReportProducts;
  inventory: ReportInventory;
  purchases: ReportPurchases;
  customers: ReportCustomers;
  accounts: ReportCustomers;
};

export const NOMBRE_DE_PESTANA: Record<ReportTab, string> = {
  summary: "Resumen",
  sales: "Ventas",
  profitability: "Rentabilidad",
  products: "Productos",
  inventory: "Inventario",
  purchases: "Compras",
  customers: "Clientes",
  accounts: "Cuentas corrientes",
};

export type ContextoDeTablas = {
  /** Sin medicamentos, el laboratorio es la marca y no hay receta. */
  conMedicamentos: boolean;
  sucursales: string[];
};

type Valor = string | number | null | undefined;
type Columna<T> = readonly [string, TipoDeCelda, (fila: T) => Valor];

const MEDIOS: Record<string, string> = {
  CASH: "Efectivo",
  CARD: "Tarjeta",
  TRANSFER: "Transferencia",
  ACCOUNT: "Cuenta corriente",
  OTHER: "Otro",
  MERCADO_PAGO: "Mercado Pago",
};
const DIAS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
const CREDITO = {
  blocked: "Frenado por deuda vencida",
  overLimit: "Pasado del límite",
  nearLimit: "Cerca del límite",
  ok: "Al día",
};
const FIDELIDAD = {
  new: "Nuevo",
  frequent: "Frecuente",
  regular: "Regular",
  atRisk: "En riesgo",
  lost: "Perdido",
};
const COMPARACION = {
  previous: "Período anterior",
  yearAgo: "Mismo período del año anterior",
  none: "Sin comparar",
};

/** Fecha civil de Argentina, venga como día, como mes o como instante. */
function fechaCivil(valor: string): string {
  if (/^\d{4}-\d{2}$/.test(valor)) return `${valor}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const instante = new Date(valor);
  return Number.isNaN(instante.getTime()) ? valor : argentineDate(instante);
}

const celda = (tipo: TipoDeCelda, valor: Valor): Celda => ({
  tipo,
  valor:
    valor === undefined || valor === null
      ? null
      : tipo === "fecha"
        ? fechaCivil(String(valor))
        : valor,
});

/** Una tabla; sin filas no se agrega. Una columna sin permiso queda afuera. */
function hoja<T>(
  nombre: string,
  filas: readonly T[] | null | undefined,
  columnas: readonly (Columna<T> | false)[],
): Hoja[] {
  if (!filas?.length) return [];
  const visibles = columnas.filter((columna) => columna !== false);
  return [
    {
      nombre,
      titulos: visibles.map(([titulo]) => titulo),
      filas: filas.map((fila) =>
        visibles.map(([, tipo, leer]) => celda(tipo, leer(fila))),
      ),
    },
  ];
}

const KPIS: Record<string, string> = {
  netSales: "Ventas netas",
  grossProfit: "Ganancia bruta estimada",
  averageTicket: "Ticket promedio",
  unitsSold: "Unidades vendidas",
  tickets: "Tickets",
  marginPct: "Margen bruto",
  costOfSales: "Costo de ventas",
  profitPerTicket: "Ganancia por ticket",
  activeProducts: "Productos activos",
  paretoProducts: "Hacen el 80 % de la venta",
  staleProducts: "Productos parados",
  lowStock: "Stock bajo",
  stockValue: "Capital en stock",
  outOfStock: "Sin stock",
  expiringLots: "Lotes por vencer",
  received: "Compras recibidas",
  activeSuppliers: "Proveedores activos",
  pendingInvoices: "Facturas pendientes",
  costChange: "Variación de costos",
  activeCustomers: "Clientes con compras",
  accountBalance: "Saldo a cobrar",
  collected: "Cobrado en el período",
  debtors: "Clientes con deuda",
};
const TIPO_DE_KPI: Record<ReportKpi["unit"], TipoDeCelda> = {
  money: "importe",
  percent: "porcentaje",
  count: "entero",
  units: "entero",
};

/** Primera hoja: qué se exportó y los indicadores de arriba de la pantalla. */
function hojaDeDatos(
  pestana: ReportTab,
  meta: ReportMeta,
  kpis: Record<string, ReportKpi>,
  sucursales: string[],
): Hoja {
  const texto = (dato: string, valor: string): Celda[] => [
    celda("texto", dato),
    celda("texto", valor),
  ];
  const dia = (fecha: string) => fecha.split("-").reverse().join("/");
  const comparado = Boolean(meta.previousFrom && meta.previousTo);
  return {
    nombre: "Datos",
    titulos: [
      "Dato",
      "Período",
      ...(comparado ? ["Comparado", "Variación"] : []),
    ],
    filas: [
      texto("Reporte", NOMBRE_DE_PESTANA[pestana]),
      texto("Período", `${dia(meta.from)} a ${dia(meta.to)}`),
      texto("Sucursales", sucursales.join(", ")),
      texto(
        "Comparado con",
        comparado
          ? `${COMPARACION[meta.comparison]} (${dia(meta.previousFrom!)} a ${dia(meta.previousTo!)})`
          : COMPARACION.none,
      ),
      ...Object.entries(kpis)
        .filter(([, kpi]) => kpi.available)
        .map(([id, kpi]) => {
          const tipo = TIPO_DE_KPI[kpi.unit];
          return [
            celda("texto", KPIS[id] ?? id),
            celda(tipo, kpi.value),
            ...(comparado
              ? [celda(tipo, kpi.previous), celda("porcentaje", kpi.changePct)]
              : []),
          ];
        }),
    ],
  };
}

const parte: Columna<{ sharePct: number | null }> = [
  "Parte",
  "porcentaje",
  (f) => f.sharePct,
];
const reparto = (
  titulo: string,
  importe: string,
): Columna<ReportBreakdownItem>[] => [
  [titulo, "texto", (f) => f.name],
  [importe, "importe", (f) => f.value],
  parte,
];
const medios: Columna<ReportBreakdownItem>[] = [
  ["Medio", "texto", (f) => (f.id && MEDIOS[f.id]) ?? MEDIOS[f.name] ?? f.name],
  ["Importe", "importe", (f) => f.value],
  parte,
];
const ganancia = (titulo: string): Columna<ReportProfitRow>[] => [
  [titulo, "texto", (f) => f.name],
  ["Unidades", "entero", (f) => f.units],
  ["Ventas con costo", "importe", (f) => f.netSalesMinor],
  ["Costo", "importe", (f) => f.costMinor],
  ["Ganancia", "importe", (f) => f.profitMinor],
  ["Margen", "porcentaje", (f) => f.marginPct],
];
const cierres: Columna<ReportCashClosureGroup>[] = [
  ["Fecha", "fecha", (f) => f.period],
  ["Cierres", "entero", (f) => f.count],
  ["Esperado", "importe", (f) => f.expectedMinor],
  ["Contado", "importe", (f) => f.countedMinor],
  ["Diferencia", "importe", (f) => f.differenceMinor],
];
const plazos = (
  titulo: string,
): Columna<ReportPaymentBehaviour["rows"][0]>[] => [
  [titulo, "texto", (f) => f.name],
  ["Pagado", "importe", (f) => f.paidMinor],
  ["Días promedio", "decimal", (f) => f.averageDays],
  ["Plazo acordado", "decimal", (f) => f.agreedDays],
  ["A término", "porcentaje", (f) => f.onTimePct],
  ["Pagado tarde", "importe", (f) => f.lateMinor],
];

const resumen = ({ charts, tables }: ReportOverview): Hoja[] => {
  const conGanancia = tables.branches.some((f) => f.grossProfitMinor !== null);
  return [
    ...hoja("Evolución", charts.salesTrend, [
      ["Fecha", "fecha", (f) => f.bucket],
      ["Ventas netas", "importe", (f) => f.value],
      ["Período comparado", "importe", (f) => f.previous],
    ]),
    ...hoja("Sucursales", tables.branches, [
      ["Sucursal", "texto", (f) => f.name],
      ["Ventas netas", "importe", (f) => f.netSalesMinor],
      conGanancia && ["Ganancia", "importe", (f) => f.grossProfitMinor],
      ["Tickets", "entero", (f) => f.tickets],
      ["Unidades", "entero", (f) => f.unitsSold],
      parte,
    ]),
    ...hoja("Medios de pago", charts.paymentMethods, medios),
    ...hoja(
      "Categorías",
      charts.salesByCategory,
      reparto("Categoría", "Ventas"),
    ),
    ...hoja("Más vendidos", charts.topProducts, [
      ["Producto", "texto", (f) => f.name],
      ["Unidades", "entero", (f) => f.units],
      ["Ventas", "importe", (f) => f.value],
      parte,
    ]),
    ...hoja("Cierres de caja", tables.cashClosures.daily, cierres),
  ];
};

const ventas = (
  { charts, tables }: ReportSales,
  { conMedicamentos }: ContextoDeTablas,
  marca: string,
): Hoja[] => [
  ...hoja("Evolución", charts.trend, [
    ["Fecha", "fecha", (f) => f.bucket],
    ["Ventas netas", "importe", (f) => f.value],
    ["Tickets", "entero", (f) => f.tickets],
    ["Ventas comparadas", "importe", (f) => f.previous],
    ["Tickets comparados", "entero", (f) => f.previousTickets],
  ]),
  ...hoja("Sucursales", tables.branches, [
    ["Sucursal", "texto", (f) => f.name],
    ["Ventas netas", "importe", (f) => f.netSalesMinor],
    ["Período comparado", "importe", (f) => f.previousNetSalesMinor],
    ["Variación", "porcentaje", (f) => f.changePct],
    ["Tickets", "entero", (f) => f.tickets],
    ["Ticket promedio", "importe", (f) => f.averageTicketMinor],
    ["Unidades", "entero", (f) => f.unitsSold],
    parte,
  ]),
  ...hoja("Más vendidos", charts.topProducts, [
    ["Producto", "texto", (f) => f.name],
    ["Unidades", "entero", (f) => f.units],
    ["Ventas", "importe", (f) => f.value],
    parte,
  ]),
  ...hoja("Categorías", charts.categories, [
    ["Categoría", "texto", (f) => f.name],
    ["Unidades", "entero", (f) => f.units],
    ["Ventas", "importe", (f) => f.value],
    parte,
  ]),
  ...hoja(`${marca}s`, charts.laboratories, [
    [marca, "texto", (f) => f.name],
    ["Ventas", "importe", (f) => f.value],
    ["Unidades", "entero", (f) => f.units],
    ["Productos", "entero", (f) => f.products],
    parte,
    ["Período comparado", "importe", (f) => f.previousValue],
    ["Variación", "porcentaje", (f) => f.changePct],
  ]),
  ...hoja("Familias", charts.families, [
    ["Familia", "texto", (f) => f.name],
    ["Ventas", "importe", (f) => f.amountMinor],
    ["Unidades", "entero", (f) => f.units],
    ["Tickets", "entero", (f) => f.tickets],
    ["Llevan algo más", "porcentaje", (f) => f.withOthersPct],
    ["Ticket promedio", "importe", (f) => f.averageTicketMinor],
    parte,
  ]),
  ...hoja(
    "Talles y colores",
    charts.variants?.flatMap((grupo) =>
      grupo.rows.map((fila) => ({ ...fila, grupo: grupo.name })),
    ),
    [
      ["Grupo", "texto", (f) => f.grupo],
      ["Opción", "texto", (f) => f.name],
      ["Unidades", "entero", (f) => f.units],
      ["Ventas", "importe", (f) => f.amountMinor],
      parte,
    ],
  ),
  ...(conMedicamentos
    ? hoja("Receta y venta libre", charts.prescription, [
        ["Tipo", "texto", (f) => f.name],
        ["Ventas", "importe", (f) => f.amountMinor],
        ["Unidades", "entero", (f) => f.units],
        ["Tickets", "entero", (f) => f.tickets],
        parte,
      ])
    : []),
  ...hoja("Medios de pago", charts.paymentMethods, medios),
  ...hoja(
    "Por hora",
    charts.byHour.filter((f) => f.tickets > 0),
    [
      ["Hora", "texto", (f) => `${String(f.hour).padStart(2, "0")}:00`],
      ["Facturado", "importe", (f) => f.amountMinor],
      ["Tickets", "entero", (f) => f.tickets],
    ],
  ),
  ...hoja("Por día de la semana", charts.weekdayAverage, [
    ["Día", "texto", (f) => DIAS[f.weekday - 1]],
    ["Venta promedio", "importe", (f) => f.averageMinor],
  ]),
  ...hoja("Comprobantes", charts.documents, [
    ["Comprobante", "texto", (f) => f.name],
    ["Tickets", "entero", (f) => f.tickets],
    ["Importe", "importe", (f) => f.amountMinor],
    parte,
  ]),
  ...hoja("Canales", charts.channels, [
    ["Canal", "texto", (f) => f.name],
    ["Facturado", "importe", (f) => f.amountMinor],
    ["Ventas", "entero", (f) => f.tickets],
    ["Ticket promedio", "importe", (f) => f.averageMinor],
    parte,
  ]),
  ...hoja("Preventistas", tables.orders?.bySeller, [
    ["Preventista", "texto", (f) => f.name],
    ["Pedidos", "entero", (f) => f.orders],
    ["Importe", "importe", (f) => f.amountMinor],
    ["Clientes", "entero", (f) => f.customers],
    ["Entregados", "entero", (f) => f.delivered],
    ["Cancelados", "entero", (f) => f.cancelled],
    parte,
  ]),
  ...hoja("Ofertas", tables.promotions?.offers.rows, [
    ["Oferta", "texto", (f) => f.name],
    ["Tipo", "texto", (f) => f.label],
    ["Ventas", "entero", (f) => f.sales],
    ["Unidades", "entero", (f) => f.units],
    ["De lista", "importe", (f) => f.grossMinor],
    ["Descuento", "importe", (f) => f.discountMinor],
  ]),
];

const rentabilidad = (
  { charts, tables }: ReportProfitability,
  { conMedicamentos }: ContextoDeTablas,
  marca: string,
): Hoja[] => [
  ...hoja("Evolución", charts.trend, [
    ["Fecha", "fecha", (f) => f.bucket],
    ["Ventas netas", "importe", (f) => f.netSalesMinor],
    ["Ganancia", "importe", (f) => f.profitMinor],
    ["Margen", "porcentaje", (f) => f.marginPct],
  ]),
  ...hoja("Sucursales", tables.branches, ganancia("Sucursal")),
  ...hoja("Productos", charts.products, ganancia("Producto")),
  ...hoja("Categorías", charts.categories, ganancia("Categoría")),
  ...hoja("Familias", charts.families, ganancia("Familia")),
  ...hoja(`${marca}s`, charts.laboratories, ganancia(marca)),
  ...(conMedicamentos
    ? hoja("Receta y venta libre", charts.prescription, ganancia("Tipo"))
    : []),
  ...hoja("Clientes", tables.customers, [
    ...ganancia("Cliente"),
    ["Compras", "entero", (f) => f.tickets],
  ]),
  ...hoja("Margen bajo", tables.lowMargin, ganancia("Producto")),
  ...hoja("Debajo del costo", tables.belowCost?.rows, [
    ["Fecha", "fecha", (f) => f.soldAt],
    ["Producto", "texto", (f) => f.product],
    ["Cliente", "texto", (f) => f.customer],
    ["Cantidad", "entero", (f) => f.quantity],
    ["Precio", "importe", (f) => f.unitPriceMinor],
    ["Costo", "importe", (f) => f.unitCostMinor],
    ["Pérdida", "importe", (f) => f.lossMinor],
  ]),
];

const productos = (
  { charts, tables }: ReportProducts,
  _: ContextoDeTablas,
  marca: string,
): Hoja[] => {
  const conCosto = tables.ranking?.some((f) => f.profitMinor !== null) ?? false;
  return [
    ...hoja("Vendidos", tables.ranking, [
      ["Producto", "texto", (f) => f.name],
      ["Categoría", "texto", (f) => f.category],
      [marca, "texto", (f) => f.laboratory],
      ["Clase", "texto", (f) => f.abc],
      ["Unidades", "entero", (f) => f.units],
      ["Unidades comparadas", "entero", (f) => f.previousUnits],
      ["Ventas", "importe", (f) => f.netSalesMinor],
      parte,
      conCosto && ["Ganancia", "importe", (f) => f.profitMinor],
      conCosto && ["Margen", "porcentaje", (f) => f.marginPct],
      ["Stock", "entero", (f) => f.stock],
    ]),
    ...hoja("Parados", tables.stale, [
      ["Producto", "texto", (f) => f.name],
      ["Categoría", "texto", (f) => f.category],
      ["Stock", "entero", (f) => f.stock],
      tables.stale.some((f) => f.stockValueMinor !== null) && [
        "A costo",
        "importe",
        (f) => f.stockValueMinor,
      ],
      ["Última venta", "fecha", (f) => f.lastSaleAt],
      ["Días sin venta", "entero", (f) => f.daysWithoutSales],
    ]),
    ...hoja("Categorías", charts.categories, reparto("Categoría", "Ventas")),
    ...hoja(`${marca}s`, charts.laboratories, [
      [marca, "texto", (f) => f.name],
      ["Ventas", "importe", (f) => f.value],
      ["Unidades", "entero", (f) => f.units],
      ["Productos", "entero", (f) => f.products],
      parte,
    ]),
    ...hoja("Se llevan juntos", tables.together, [
      ["Producto", "texto", (f) => f.a.name],
      ["Se lleva con", "texto", (f) => f.b.name],
      ["Tickets juntos", "entero", (f) => f.tickets],
    ]),
  ];
};

const inventario = (
  { charts, tables }: ReportInventory,
  _: ContextoDeTablas,
  marca: string,
): Hoja[] => {
  const conValor = tables.showsValue;
  return [
    ...hoja("Evolución", charts.trend, [
      ["Al cierre de", "fecha", (f) => f.bucket],
      ["Unidades", "entero", (f) => f.units],
      conValor && ["A costo", "importe", (f) => f.valueMinor],
    ]),
    ...hoja("Por vencer", tables.expiring, [
      ["Producto", "texto", (f) => f.product],
      ["Lote", "texto", (f) => f.lot],
      ["Sucursal", "texto", (f) => f.branch],
      ["Vence", "fecha", (f) => f.expiresAt],
      ["Unidades", "entero", (f) => f.quantity],
      ["Días", "entero", (f) => f.daysLeft],
      conValor && ["A costo", "importe", (f) => f.valueMinor],
    ]),
    ...hoja("Stock crítico", tables.critical, [
      ["Producto", "texto", (f) => f.name],
      ["Stock", "entero", (f) => f.stock],
      ["Vendido en 30 días", "entero", (f) => f.soldLast30],
      ["Días que alcanza", "decimal", (f) => f.coverageDays],
    ]),
    ...hoja("Faltantes", tables.missing, [
      ["Producto", "texto", (f) => f.name],
      [marca, "texto", (f) => f.laboratory],
      ["Vendido en 90 días", "entero", (f) => f.soldLast90],
      ["Venta diaria", "decimal", (f) => f.dailyUnits],
      ["Última venta", "fecha", (f) => f.lastSaleAt],
    ]),
    ...hoja("Sobrestock", tables.overstock?.rows, [
      ["Producto", "texto", (f) => f.name],
      [marca, "texto", (f) => f.laboratory],
      ["Stock", "entero", (f) => f.stock],
      ["Venta diaria", "decimal", (f) => f.dailyUnits],
      ["Días que alcanza", "decimal", (f) => f.coverageDays],
      ["Sobran", "entero", (f) => f.excessUnits],
      conValor && ["Capital de más", "importe", (f) => f.excessValueMinor],
    ]),
    ...hoja("Categorías", charts.categories, [
      ["Categoría", "texto", (f) => f.name],
      ["Unidades", "entero", (f) => f.units],
      conValor && ["A costo", "importe", (f) => f.value],
      parte,
    ]),
    ...hoja(`${marca}s`, charts.laboratories, [
      [marca, "texto", (f) => f.name],
      ["Productos", "entero", (f) => f.products],
      ["Unidades", "entero", (f) => f.units],
      conValor && ["Capital", "importe", (f) => f.valueMinor],
      ["Días de stock", "decimal", (f) => f.days],
      ["Por vencer", "entero", (f) => f.expiringUnits],
    ]),
    ...hoja("Sucursales", charts.branches, [
      ["Sucursal", "texto", (f) => f.name],
      ["Productos", "entero", (f) => f.products],
      ["Unidades", "entero", (f) => f.units],
      conValor && ["Capital", "importe", (f) => f.valueMinor],
    ]),
    ...hoja("Vencidos", tables.losses?.expired.rows, [
      ["Producto", "texto", (f) => f.product],
      [marca, "texto", (f) => f.laboratory],
      ["Lote", "texto", (f) => f.lot],
      ["Sucursal", "texto", (f) => f.branch],
      ["Venció", "fecha", (f) => f.expiredOn],
      ["Unidades", "entero", (f) => f.units],
      conValor && ["Valor", "importe", (f) => f.valueMinor],
    ]),
    ...hoja("Mermas y ajustes", tables.losses?.adjustments.rows, [
      ["Producto", "texto", (f) => f.name],
      ["Salieron", "entero", (f) => f.outUnits],
      ["Entraron", "entero", (f) => f.inUnits],
      conValor && ["Valor que salió", "importe", (f) => f.outValueMinor],
    ]),
  ];
};

const compras = (
  { charts, tables }: ReportPurchases,
  _: ContextoDeTablas,
  marca: string,
): Hoja[] => [
  ...hoja("Evolución", charts.trend, [
    ["Fecha", "fecha", (f) => f.bucket],
    ["Recibido", "importe", (f) => f.value],
    ["Período comparado", "importe", (f) => f.previous],
  ]),
  ...hoja("Proveedores", tables.supplierDetail, [
    ["Proveedor", "texto", (f) => f.name],
    ["Recepciones", "entero", (f) => f.receipts],
    ["Productos", "entero", (f) => f.products],
    ["Unidades", "entero", (f) => f.units],
    ["Recibido", "importe", (f) => f.receivedMinor],
    parte,
    ["Facturado", "importe", (f) => f.invoicedMinor],
    ["Deuda", "importe", (f) => f.balanceMinor],
    ["Vencido", "importe", (f) => f.overdueMinor],
  ]),
  ...hoja("Facturas pendientes", tables.pendingInvoices, [
    ["Proveedor", "texto", (f) => f.supplier],
    ["Comprobante", "texto", (f) => f.document],
    ["Emitida", "fecha", (f) => f.issuedOn],
    ["Vence", "fecha", (f) => f.dueOn],
    ["Saldo", "importe", (f) => f.balanceMinor],
    ["Días de atraso", "entero", (f) => f.daysOverdue],
  ]),
  ...hoja("Sin recibir", tables.pendingReceipts, [
    ["Proveedor", "texto", (f) => f.supplier],
    ["Referencia", "texto", (f) => f.reference],
    ["Pedido el", "fecha", (f) => f.orderedAt],
    ["Pedidas", "entero", (f) => f.ordered],
    ["Recibidas", "entero", (f) => f.received],
    ["Faltan", "entero", (f) => f.remaining],
    ["A costo", "importe", (f) => f.remainingValueMinor],
  ]),
  ...hoja("Aumentos de costo", tables.costIncreases, [
    ["Producto", "texto", (f) => f.name],
    ["Costo anterior", "importe", (f) => f.previousCostMinor],
    ["Costo actual", "importe", (f) => f.currentCostMinor],
    ["Aumento", "porcentaje", (f) => f.changePct],
  ]),
  ...hoja(`${marca}s`, charts.laboratories, reparto(marca, "Recibido")),
  ...hoja("Comparar proveedores", tables.supplierPrices?.rows, [
    ["Producto", "texto", (f) => f.name],
    ["Unidades", "entero", (f) => f.units],
    ["Más barato", "texto", (f) => f.bestSupplier],
    ["Su costo", "importe", (f) => f.bestCostMinor],
    ["Pagado de más", "importe", (f) => f.extraMinor],
  ]),
  ...hoja("Plazos de pago", tables.paymentTerms?.rows, plazos("Proveedor")),
];

const clientes = ({ charts, tables }: ReportCustomers): Hoja[] => [
  ...hoja("Mejores clientes", charts.topCustomers, [
    ["Cliente", "texto", (f) => f.name],
    ["Compras", "entero", (f) => f.tickets],
    ["Facturado", "importe", (f) => f.value],
    parte,
  ]),
  ...hoja("Para recuperar", tables.loyalty.toRecover, [
    ["Cliente", "texto", (f) => f.name],
    ["Estado", "texto", (f) => FIDELIDAD[f.segment]],
    ["Última compra", "fecha", (f) => f.lastPurchaseAt],
    ["Días sin venir", "entero", (f) => f.daysSince],
    ["Compras", "entero", (f) => f.purchases],
    ["Compró en total", "importe", (f) => f.lifetimeMinor],
  ]),
  ...hoja("Cambios", tables.customerChanges, [
    ["Cliente", "texto", (f) => f.name],
    ["Ahora", "importe", (f) => f.currentMinor],
    ["Antes", "importe", (f) => f.previousMinor],
    ["Diferencia", "importe", (f) => f.changeMinor],
    ["Variación", "porcentaje", (f) => f.changePct],
    ["Última compra", "fecha", (f) => f.lastPurchaseAt],
  ]),
  ...hoja("Qué compran", tables.customerProfiles, [
    ["Cliente", "texto", (f) => f.name],
    ["Compró", "importe", (f) => f.amountMinor],
    ["Compras", "entero", (f) => f.tickets],
    ["Promedio", "importe", (f) => f.averageMinor],
    ["Unidades", "entero", (f) => f.units],
    ["Última compra", "fecha", (f) => f.lastPurchaseAt],
    ["Productos", "texto", (f) => f.products.map((p) => p.name).join(", ")],
  ]),
  ...hoja("Puntos", tables.points?.top, [
    ["Cliente", "texto", (f) => f.name],
    ["Saldo", "entero", (f) => f.balance],
    ["Sumó", "entero", (f) => f.earned],
    ["Canjeó", "entero", (f) => f.redeemed],
    ["Último movimiento", "fecha", (f) => f.lastMovementAt],
  ]),
];

const cuentas = ({ charts, tables }: ReportCustomers): Hoja[] => [
  ...hoja("Deudores", tables.debtors, [
    ["Cliente", "texto", (f) => f.name],
    ["Saldo", "importe", (f) => f.balanceMinor],
    ["Vencido", "importe", (f) => f.overdueMinor],
    ["Días de atraso", "entero", (f) => f.oldestDaysOverdue],
    ["Último pago", "fecha", (f) => f.lastPaymentAt],
  ]),
  ...hoja("Antigüedad", charts.aging, [
    ["Atraso", "texto", (f) => f.name],
    ["Saldo", "importe", (f) => f.value],
  ]),
  ...hoja("Fiado y cobrado", charts.trend, [
    ["Fecha", "fecha", (f) => f.bucket],
    ["Fiado", "importe", (f) => f.soldOnAccountMinor],
    ["Cobrado", "importe", (f) => f.collectedMinor],
  ]),
  ...hoja("Últimos cobros", tables.collections, [
    ["Fecha", "fecha", (f) => f.createdAt],
    ["Cliente", "texto", (f) => f.customer],
    ["Sucursal", "texto", (f) => f.branch],
    ["Medio", "texto", (f) => MEDIOS[f.method] ?? f.method],
    ["Importe", "importe", (f) => f.amountMinor],
  ]),
  ...hoja("Uso del crédito", tables.creditUse?.rows, [
    ["Cliente", "texto", (f) => f.name],
    ["Estado", "texto", (f) => CREDITO[f.status]],
    ["Saldo", "importe", (f) => f.balanceMinor],
    ["Límite", "importe", (f) => f.limitMinor],
    ["Usado", "porcentaje", (f) => f.usedPct],
    ["Vencido", "importe", (f) => f.overdueMinor],
    ["Días de atraso", "entero", (f) => f.oldestDaysOverdue],
  ]),
  ...hoja(
    "Plazos de pago",
    tables.collectionBehaviour?.rows,
    plazos("Cliente"),
  ),
];

const ARMADO: {
  [K in ReportTab]: (
    datos: DatosDePestana[K],
    contexto: ContextoDeTablas,
    marca: string,
  ) => Hoja[];
} = {
  summary: resumen,
  sales: ventas,
  profitability: rentabilidad,
  products: productos,
  inventory: inventario,
  purchases: compras,
  customers: clientes,
  accounts: cuentas,
};

export function hojasDeLaPestana<K extends ReportTab>(
  pestana: K,
  datos: DatosDePestana[K],
  contexto: ContextoDeTablas,
): Hoja[] {
  const marca = contexto.conMedicamentos ? "Laboratorio" : "Marca";
  const hojas = [
    hojaDeDatos(pestana, datos.meta, datos.kpis, contexto.sucursales),
    ...ARMADO[pestana](datos, contexto, marca),
  ];
  if (contexto.conMedicamentos) return hojas;
  // Fuera de la farmacia el laboratorio es la marca, también en los datos.
  for (const { filas } of hojas)
    for (const celda of filas.flat())
      if (celda.valor === "Sin laboratorio") celda.valor = "Sin marca";
  return hojas;
}
