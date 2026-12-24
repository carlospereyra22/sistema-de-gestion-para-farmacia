/**
 * Contrato compartido de Reportes. Las formulas de cada metrica estan en
 * docs/REPORTS_PLAN.md ("Mapa de metricas"); este archivo solo define formas.
 * Solo tipos: las constantes (REPORT_TABS, REPORT_DEFAULTS, ALL_BRANCHES) viven en
 * index.ts porque la API carga este paquete desde el codigo fuente.
 */

/** Centavos enteros como string: "123456" = $1.234,56. Nunca float. */
export type MoneyMinor = string;

export type ReportTab =
  | "summary"
  | "sales"
  | "profitability"
  | "products"
  | "inventory"
  | "purchases"
  | "customers"
  | "accounts";

export type ReportComparison = "previous" | "yearAgo" | "none";
export type ReportGranularity = "hour" | "day" | "week" | "month";
export type ReportPaymentMethod =
  "CASH" | "CARD" | "TRANSFER" | "ACCOUNT" | "OTHER" | "MERCADO_PAGO";
export type ReportExpiryWindowDays = 30 | 60 | 90;

/**
 * Filtros comunes. `from` y `to` son fechas civiles de Argentina (YYYY-MM-DD),
 * ambas inclusivas; la API consulta `[from, to + 1 dia)`. Cada endpoint documenta
 * cuales filtros opcionales acepta y rechaza los que no aplican.
 */
export type ReportFilters = {
  from: string;
  to: string;
  /** UUID de una sucursal autorizada o `ALL_BRANCHES`. */
  branchId: string;
  comparison: ReportComparison;
  granularity?: ReportGranularity;
  categoryIds?: string[];
  laboratoryIds?: string[];
  supplierIds?: string[];
  paymentMethods?: ReportPaymentMethod[];
  lowStockThreshold?: number;
  staleDays?: number;
  expiryWindowDays?: ReportExpiryWindowDays;
};

export type ReportOption = { id: string; name: string };

/** Opciones de filtro ya limitadas a lo que el usuario puede ver. */
export type ReportFilterOptions = {
  /** Sucursales activas autorizadas. Con 2 o mas la UI ofrece "Todas". */
  branches: ReportOption[];
  categories: (ReportOption & { parentId: string | null })[];
  laboratories: ReportOption[];
  suppliers: ReportOption[];
  /** Que puede ver/hacer el usuario, segun sus permisos. */
  access: {
    profitability: boolean;
    purchases: boolean;
    customers: boolean;
    export: boolean;
  };
};

/** Por que una metrica no tiene valor; la UI muestra un texto para cada caso. */
export type ReportUnavailableReason =
  "NO_DATA" | "NOT_RECORDED" | "INSUFFICIENT_HISTORY" | "FORBIDDEN";

export type ReportKpiUnit = "money" | "count" | "percent" | "units";

/**
 * Indicador con comparacion. `value`/`previous` van como string: centavos para
 * `money`, entero para `count`/`units`, y decimal con punto para `percent` ("31.9").
 * `changePct` es null si no hay base de comparacion valida (anterior 0 o ausente).
 */
export type ReportKpi = {
  unit: ReportKpiUnit;
  available: boolean;
  unavailableReason?: ReportUnavailableReason;
  value: string | null;
  previous: string | null;
  changePct: number | null;
  /** Solo para porcentajes: diferencia en puntos porcentuales (actual − anterior). */
  changePp?: number | null;
  /** true cuando la cifra es una estimacion (por ejemplo, costo por lote). */
  estimated?: boolean;
};

export type ReportDataQuality = {
  partial: boolean;
  /** Textos en espanol listos para mostrar como aviso. */
  warnings: string[];
};

export type ReportMeta = {
  report: ReportTab;
  currency: "ARS";
  timezone: string;
  from: string;
  to: string;
  comparison: ReportComparison;
  /** Periodo comparado ya resuelto; null si `comparison` es "none". */
  previousFrom: string | null;
  previousTo: string | null;
  /** Sucursales que realmente entraron en el calculo. */
  branchIds: string[];
  generatedAt: string;
  dataQuality: ReportDataQuality;
};

/** Punto de una serie temporal; `bucket` es la fecha/hora local del grupo. */
export type ReportSeriesPoint = {
  bucket: string;
  value: string;
  previous?: string | null;
};

/** Parte de un total (categoria, medio de pago, sucursal, proveedor...). */
export type ReportBreakdownItem = {
  id: string | null;
  name: string;
  value: string;
  sharePct: number | null;
};

/** Forma general de la respuesta de cada pestana. */
export type ReportResponse<
  TKpis extends string,
  TCharts extends Record<string, unknown> = Record<string, never>,
  TTables extends Record<string, unknown> = Record<string, never>,
> = {
  meta: ReportMeta;
  kpis: Record<TKpis, ReportKpi>;
  charts: TCharts;
  tables: TTables;
};

/** Detalle paginado para drill-down. */
export type ReportPage<TRow> = {
  rows: TRow[];
  total: number;
  page: number;
  pageSize: number;
};

/** Totales de cierres de caja de un grupo (dia o mes, en hora de Argentina). */
export type ReportCashClosureGroup = {
  period: string;
  count: number;
  expectedMinor: MoneyMinor;
  countedMinor: MoneyMinor;
  differenceMinor: MoneyMinor;
};

export type ReportCashClosures = Omit<ReportCashClosureGroup, "period"> & {
  daily: ReportCashClosureGroup[];
  monthly: ReportCashClosureGroup[];
};

export type ReportOverviewKpi =
  "netSales" | "grossProfit" | "averageTicket" | "unitsSold";

/** Fila de la tabla por sucursal; `grossProfitMinor` es null sin permiso de costos. */
export type ReportBranchRow = {
  id: string;
  name: string;
  netSalesMinor: MoneyMinor;
  grossProfitMinor: MoneyMinor | null;
  tickets: number;
  unitsSold: number;
  sharePct: number | null;
};

export type ReportAlert = {
  kind: "expired" | "expiring" | "lowStock";
  /** Cantidad de lotes (vencidos/por vencer) o productos (stock bajo). */
  count: number;
  /** Ventana o umbral aplicado: dias para vencimientos, unidades para stock bajo. */
  threshold: number;
};

/** Pestana Resumen. Formulas en docs/REPORTS_PLAN.md. */
export type ReportOverview = ReportResponse<
  ReportOverviewKpi,
  {
    /** Ventas netas por periodo; `previous` alineado por posicion. */
    salesTrend: ReportSeriesPoint[];
    trendGranularity: "day" | "month";
    salesByCategory: ReportBreakdownItem[];
    /** Sobre ventas facturadas (el vuelto se resta al efectivo). */
    paymentMethods: ReportBreakdownItem[];
    /** Top 10 por unidades; `units` netas de devoluciones. */
    topProducts: (ReportBreakdownItem & { units: number })[];
  },
  {
    branches: ReportBranchRow[];
    alerts: ReportAlert[];
    cashClosures: ReportCashClosures;
  }
>;

export type ReportSalesKpi =
  "netSales" | "tickets" | "averageTicket" | "unitsSold";

/** Agrupación de la evolución de Ventas; la hora tiene su propio gráfico. */
export type ReportSalesTrendUnit = "day" | "week" | "month";

/** Fila de la tabla por sucursal de Ventas (SISTEMA-115). */
export type ReportSalesBranchRow = {
  id: string;
  name: string;
  netSalesMinor: MoneyMinor;
  /** Ventas netas del período comparado; null sin comparación. */
  previousNetSalesMinor: MoneyMinor | null;
  changePct: number | null;
  tickets: number;
  /** Facturado / tickets; null sin tickets. */
  averageTicketMinor: MoneyMinor | null;
  unitsSold: number;
  sharePct: number | null;
};

/**
 * Pestaña Ventas (SISTEMA-115). Hora y día de la semana usan lo facturado por
 * la hora local de confirmación; las devoluciones no tienen hora de venta.
 */
export type ReportSales = ReportResponse<
  ReportSalesKpi,
  {
    trendUnit: ReportSalesTrendUnit;
    /** Ventas netas y tickets por tramo; `previous*` alineado por posición. */
    trend: (ReportSeriesPoint & {
      tickets: number;
      previousTickets: number | null;
    })[];
    /** Con 2 o más sucursales: ventas netas de cada una, alineadas con `trend`. */
    branchTrend: { id: string; name: string; values: MoneyMinor[] }[];
    /** 24 horas (0 a 23): facturado y tickets del período y del comparado. */
    byHour: {
      hour: number;
      amountMinor: MoneyMinor;
      tickets: number;
      previousAmountMinor: MoneyMinor | null;
    }[];
    /** Sólo celdas con ventas. `weekday`: 1 = lunes … 7 = domingo. */
    heatmap: {
      weekday: number;
      hour: number;
      amountMinor: MoneyMinor;
      tickets: number;
    }[];
    paymentMethods: ReportBreakdownItem[];
    categories: (ReportBreakdownItem & { units: number })[];
    /** Hasta 40 por unidades netas, con su venta neta (para ordenar por importe). */
    topProducts: (ReportBreakdownItem & { units: number })[];
    /** Tickets por importe (SISTEMA-118): cuántos y cuánto suman en cada rango. */
    ticketSizes: {
      id: string;
      name: string;
      tickets: number;
      amountMinor: MoneyMinor;
    }[];
    /**
     * Venta promedio de cada día de la semana (1 = lunes): facturado del día
     * dividido las veces que ese día cayó en el período.
     */
    weekdayAverage: {
      weekday: number;
      averageMinor: MoneyMinor;
      days: number;
    }[];
    /** Ventas netas por laboratorio, con el período comparado (SISTEMA-137). */
    laboratories?: ReportLaboratorySalesRow[];
    /** Con factura C o sólo comprobante interno (SISTEMA-137). */
    documents?: ReportDocumentSplit[];
    /** Lo facturado de cada tipo de comprobante por tramo (SISTEMA-137). */
    documentTrend?: {
      bucket: string;
      invoiceMinor: MoneyMinor;
      internalMinor: MoneyMinor;
    }[];
    /** Mostrador, catálogo online y preventa (SISTEMA-137). */
    channels?: ReportSalesChannel[];
    /** Lo facturado por canal en cada tramo (SISTEMA-137). */
    channelTrend?: {
      bucket: string;
      counterMinor: MoneyMinor;
      catalogMinor: MoneyMinor;
      preventaMinor: MoneyMinor;
    }[];
    /** Bajo receta y venta libre (SISTEMA-137). */
    prescription?: ReportPrescriptionSplit[];
    /** Cada familia y lo que arrastra (SISTEMA-201). */
    families?: ReportFamilySales[];
    /** Talles de pañal, talles y colores (SISTEMA-201). */
    variants?: ReportVariantGroup<ReportVariantSales>[];
  },
  {
    branches: ReportSalesBranchRow[];
    /** Pedidos de preventa del período: preventistas, estado y entregas (SISTEMA-137). */
    orders?: ReportOrders;
    /** Ofertas aplicadas y puntos canjeados (SISTEMA-137). */
    promotions?: ReportPromotions;
    /** Lectura rápida del período. */
    insights: {
      peakHour: {
        hour: number;
        amountMinor: MoneyMinor;
        sharePct: number | null;
      } | null;
      bestWeekday: {
        weekday: number;
        amountMinor: MoneyMinor;
        sharePct: number | null;
      } | null;
      /** Sólo con 2 o más sucursales. */
      topBranch: { id: string; name: string; sharePct: number | null } | null;
      discounts: ReportKpi;
      returns: ReportKpi;
      /** Devuelto / facturado × 100. */
      returnRatePct: number | null;
      /** Unidades por ticket, con un decimal. */
      unitsPerTicket: number | null;
    };
  }
>;

/** Agrupación temporal de las pestañas con evolución (SISTEMA-116). */
export type ReportTrendUnit = "day" | "week" | "month";

/* ---------------------------- Rentabilidad ---------------------------- */

export type ReportProfitabilityKpi =
  "grossProfit" | "marginPct" | "costOfSales" | "profitPerTicket";

/** Ventas netas con costo, costo y ganancia de un grupo (producto, categoría...). */
export type ReportProfitRow = {
  id: string | null;
  name: string;
  /** Ventas netas de las líneas con costo de lote. */
  netSalesMinor: MoneyMinor;
  costMinor: MoneyMinor;
  profitMinor: MoneyMinor;
  /** Ganancia / ventas con costo × 100; null sin ventas. Ponderado por importe. */
  marginPct: number | null;
  units: number;
};

/** Pestaña Rentabilidad (SISTEMA-116). Cifras estimadas por costo de lote. */
export type ReportProfitability = ReportResponse<
  ReportProfitabilityKpi,
  {
    trendUnit: ReportTrendUnit;
    trend: {
      bucket: string;
      profitMinor: MoneyMinor;
      netSalesMinor: MoneyMinor;
      marginPct: number | null;
    }[];
    /** Hasta 20, ordenados por ganancia. */
    products: ReportProfitRow[];
    categories: ReportProfitRow[];
    /**
     * Productos cuya ganancia más cambió contra el período comparado
     * (SISTEMA-118): hasta 8 que más ganaron y 8 que más perdieron.
     */
    profitChanges: {
      id: string;
      name: string;
      profitMinor: MoneyMinor;
      previousProfitMinor: MoneyMinor;
      changeMinor: MoneyMinor;
    }[];
    /** Ganancia y margen de cada laboratorio (SISTEMA-137). */
    laboratories?: ReportProfitRow[];
    /** Ganancia y margen de bajo receta y venta libre (SISTEMA-137). */
    prescription?: ReportProfitRow[];
    /** Ganancia por familia (SISTEMA-201). */
    families?: ReportProfitRow[];
    /** Ganancia por talle y color (SISTEMA-201). */
    variants?: ReportVariantGroup<ReportProfitRow>[];
  },
  {
    /** Cada sucursal con su margen y la variación en puntos porcentuales. */
    branches: (ReportProfitRow & {
      previousMarginPct: number | null;
      changePp: number | null;
      sharePct: number | null;
    })[];
    /** Productos vendidos con margen por debajo del objetivo. */
    lowMargin: ReportProfitRow[];
    marginTargetPct: number;
    /** Ventas netas con costo / ventas netas × 100. */
    costCoveragePct: number | null;
    /** Ganancia y margen de cada cliente identificado, hasta 50 por ganancia (SISTEMA-137). */
    customers?: (ReportProfitRow & { tickets: number })[];
    /** Renglones vendidos por debajo del costo del lote (SISTEMA-137). */
    belowCost?: ReportBelowCost;
    /** Cuánto margen se fue en descuentos manuales, ofertas y puntos (SISTEMA-137). */
    discountImpact?: ReportDiscountImpact;
  }
>;

/* ------------------------------ Productos ----------------------------- */

export type ReportProductsKpi =
  "activeProducts" | "paretoProducts" | "staleProducts" | "lowStock";

export type ReportProductRow = {
  id: string;
  name: string;
  category: string | null;
  units: number;
  netSalesMinor: MoneyMinor;
  /** null sin permiso de costos o sin costo de lote. */
  profitMinor: MoneyMinor | null;
  marginPct: number | null;
  /** Stock vendible actual en las sucursales del alcance. */
  stock: number;
  /** Unidades vendidas / stock actual: aproximada (no reconstruye el promedio). */
  rotation: number | null;
};

/** Pestaña Productos (SISTEMA-116). */
export type ReportProducts = ReportResponse<
  ReportProductsKpi,
  {
    /** Hasta 20, por unidades netas. */
    top: ReportProductRow[];
    categories: ReportBreakdownItem[];
    /** Productos con ventas y stock, para rotación contra margen (o ventas). */
    rotation: ReportProductRow[];
    /**
     * Curva de Pareto (SISTEMA-117): todos los productos vendidos (hasta 300),
     * de mayor a menor venta, con su clase ABC.
     */
    pareto: {
      name: string;
      valueMinor: MoneyMinor;
      cumulativePct: number;
      abc: "A" | "B" | "C";
    }[];
    /** Clasificación ABC: A hasta el 80 % de la venta, B hasta el 95 %, C el resto. */
    abc: { id: "A" | "B" | "C"; products: number; sharePct: number | null }[];
    /**
     * Productos en alza y en caída (SISTEMA-118): diferencia de unidades contra
     * el período comparado; hasta 8 de cada lado.
     */
    movers: {
      id: string;
      name: string;
      units: number;
      previousUnits: number;
      change: number;
    }[];
    /** Laboratorios con sus productos más vendidos (SISTEMA-137). */
    laboratories?: ReportLaboratoryProducts[];
  },
  {
    /**
     * Todos los productos vendidos (hasta 300) de mayor a menor venta, con su
     * laboratorio, clase ABC y unidades del período comparado (SISTEMA-137).
     */
    ranking?: ReportProductRankingRow[];
    /** Productos activos con stock y sin ventas en `staleDays` días. */
    stale: {
      id: string;
      name: string;
      category: string | null;
      stock: number;
      /** Stock × costo; null sin permiso de costos. */
      stockValueMinor: MoneyMinor | null;
      lastSaleAt: string | null;
      daysWithoutSales: number | null;
    }[];
    staleDays: number;
    /** Cuántos productos hacen el 80 % de las ventas netas y sobre cuántos con ventas. */
    pareto: { products: number; ofProducts: number; sharePct: number | null };
    /** Productos que se llevan juntos en el mismo ticket, hasta 20 (SISTEMA-137). */
    together?: ReportBasketPair[];
  }
>;

/* ----------------------------- Inventario ----------------------------- */

export type ReportInventoryKpi =
  "stockValue" | "lowStock" | "outOfStock" | "expiringLots";

/** Pestaña Inventario (SISTEMA-116). Estado actual; la evolución usa movimientos. */
export type ReportInventory = ReportResponse<
  ReportInventoryKpi,
  {
    trendUnit: ReportTrendUnit;
    /**
     * Stock al cierre de cada tramo, reconstruido con InventoryMovement.
     * `valueMinor` es null sin permiso de costos.
     */
    trend: { bucket: string; units: number; valueMinor: MoneyMinor | null }[];
    /** Valor a costo (o unidades sin permiso) por categoría. */
    categories: (ReportBreakdownItem & { units: number })[];
    /** Salud del stock (SISTEMA-117): productos por estado. */
    health: {
      healthy: number;
      low: number;
      out: number;
      expiring: number;
      expired: number;
    };
    /**
     * Días de stock por categoría (SISTEMA-118): unidades vendibles / venta
     * diaria de los últimos 30 días. null si no se vendió.
     */
    stockDays: {
      id: string | null;
      name: string;
      units: number;
      days: number | null;
    }[];
    /** Vencimientos de los próximos 6 meses (y lo ya vencido como "vencido"). */
    expiryByMonth: {
      month: string;
      lots: number;
      units: number;
      valueMinor: MoneyMinor | null;
    }[];
    /** Stock, días de stock y vencimientos por laboratorio (SISTEMA-137). */
    laboratories?: ReportStockLaboratoryRow[];
    /** Con 2 o más sucursales: el stock de cada una (SISTEMA-137). */
    branches?: {
      id: string;
      name: string;
      products: number;
      units: number;
      valueMinor: MoneyMinor | null;
    }[];
  },
  {
    expiring: {
      lotId: string;
      product: string;
      lot: string;
      branch: string;
      expiresAt: string;
      quantity: number;
      daysLeft: number;
      valueMinor: MoneyMinor | null;
    }[];
    /** Productos con poco stock: unidades, venta diaria y días que alcanza. */
    critical: {
      id: string;
      name: string;
      stock: number;
      /** Unidades vendidas en los últimos 30 días. */
      soldLast30: number;
      dailyUnits: number | null;
      coverageDays: number | null;
    }[];
    lowStockThreshold: number;
    expiryWindowDays: number;
    /** Unidades vendibles, vencidas y totales. */
    units: { sellable: number; expired: number };
    showsValue: boolean;
    /** Productos con más stock que el que se vende en `days` días (SISTEMA-137). */
    overstock?: ReportOverstock;
    /** Productos sin stock que se vendían en los últimos 90 días (SISTEMA-137). */
    missing?: {
      id: string;
      name: string;
      laboratory: string | null;
      soldLast90: number;
      dailyUnits: number | null;
      lastSaleAt: string | null;
    }[];
    /** Pérdida por vencimientos y ajustes manuales del período (SISTEMA-137). */
    losses?: ReportStockLosses;
    /** Lotes que no se van a vender antes de vencer (SISTEMA-137). */
    expiryRisk?: ReportExpiryRisk;
  }
>;

/* ------------------------------- Compras ------------------------------ */

export type ReportPurchasesKpi =
  "received" | "activeSuppliers" | "pendingInvoices" | "costChange";

/** Pestaña Compras (SISTEMA-116). Lo recibido y lo facturado nunca se suman. */
export type ReportPurchases = ReportResponse<
  ReportPurchasesKpi,
  {
    trendUnit: ReportTrendUnit;
    trend: ReportSeriesPoint[];
    suppliers: ReportBreakdownItem[];
    /**
     * Compras contra costo de lo vendido por tramo (SISTEMA-118); el costo es
     * null sin permiso de costos.
     */
    buyVsSell: {
      bucket: string;
      receivedMinor: MoneyMinor;
      soldCostMinor: MoneyMinor | null;
    }[];
    /** Calendario de pagos (SISTEMA-117): saldo por cuándo vence. */
    duesCalendar: {
      id: string;
      name: string;
      amountMinor: MoneyMinor;
      invoices: number;
    }[];
    /** Lo recibido por laboratorio del producto (SISTEMA-137). */
    laboratories?: ReportBreakdownItem[];
  },
  {
    /** Facturado por proveedores en el período (aparte de lo recibido). */
    invoicedMinor: MoneyMinor;
    pendingInvoices: {
      id: string;
      supplier: string;
      document: string;
      issuedOn: string;
      dueOn: string | null;
      balanceMinor: MoneyMinor;
      daysOverdue: number;
    }[];
    /** Saldo pendiente total y vencido. */
    pendingTotals: { balanceMinor: MoneyMinor; overdueMinor: MoneyMinor };
    costIncreases: {
      id: string;
      name: string;
      previousCostMinor: MoneyMinor;
      currentCostMinor: MoneyMinor;
      changePct: number;
    }[];
    pendingReceipts: {
      purchaseId: string;
      supplier: string;
      reference: string | null;
      orderedAt: string | null;
      ordered: number;
      received: number;
      remaining: number;
      remainingValueMinor: MoneyMinor;
      daysWaiting: number | null;
    }[];
    /** Resumen de cada proveedor: recibido, facturado y deuda (SISTEMA-137). */
    supplierDetail?: ReportSupplierDetailRow[];
    /** El mismo producto recibido de 2 o más proveedores en el período (SISTEMA-137). */
    supplierPrices?: ReportSupplierPrices;
    /** Cuánto se tarda en pagar a cada proveedor y si se paga a término (SISTEMA-137). */
    paymentTerms?: ReportPaymentBehaviour;
    /** Aumento de costos por laboratorio (SISTEMA-137). */
    costByLaboratory?: ReportCostByLaboratory[];
  }
>;

/* ------------------------------ Clientes ------------------------------ */

export type ReportCustomersKpi =
  "activeCustomers" | "accountBalance" | "collected" | "debtors";

/** Segmentos de fidelidad (SISTEMA-117), según la última compra y la frecuencia. */
export type ReportLoyaltySegment =
  "new" | "frequent" | "regular" | "atRisk" | "lost";

/**
 * Fidelidad de clientes (SISTEMA-117). Sólo ventas con cliente identificado:
 * `identifiedSharePct` dice cuánto de lo facturado tiene cliente.
 */
export type ReportLoyalty = {
  identifiedSharePct: number | null;
  /** Clientes del período que ya habían comprado antes / clientes del período. */
  returningPct: number | null;
  /** De los clientes del período comparado, cuántos volvieron en éste. */
  retentionPct: number | null;
  newCustomers: number;
  returningCustomers: number;
  /** Mediana de días entre compras, de clientes con 2 o más compras. */
  medianDaysBetween: number | null;
  /** Compras promedio por cliente en el período, con un decimal. */
  purchasesPerCustomer: number | null;
  /** Facturado promedio por cliente en el período. */
  spendPerCustomerMinor: MoneyMinor | null;
  segments: {
    id: ReportLoyaltySegment;
    customers: number;
    /** Facturado histórico hasta el fin del período. */
    lifetimeMinor: MoneyMinor;
  }[];
  /** Clientes distintos por tramo: nuevos (primera compra) y recurrentes. */
  newVsReturning: {
    bucket: string;
    newCount: number;
    returningCount: number;
  }[];
  /** Cuántos clientes compran cada tantos días (promedio entre compras). */
  frequency: { id: string; name: string; customers: number }[];
  /**
   * Cohortes por mes de primera compra (hasta 6): `retention[i]` es el % que
   * volvió a comprar en el mes i+1 después; null si ese mes todavía no llegó.
   */
  cohorts: { month: string; customers: number; retention: (number | null)[] }[];
  /** Clientes que superaron su frecuencia habitual sin volver. */
  toRecover: {
    id: string;
    name: string;
    lastPurchaseAt: string;
    daysSince: number;
    usualDays: number | null;
    purchases: number;
    lifetimeMinor: MoneyMinor;
    segment: ReportLoyaltySegment;
  }[];
};

/** Pestaña Clientes y cuentas corrientes (SISTEMA-116). Sin DNI, CUIT ni teléfono. */
export type ReportCustomers = ReportResponse<
  ReportCustomersKpi,
  {
    trendUnit: ReportTrendUnit;
    /** Vendido a cuenta y cobrado por tramo (nunca se suman entre sí). */
    trend: {
      bucket: string;
      soldOnAccountMinor: MoneyMinor;
      collectedMinor: MoneyMinor;
      previousCollectedMinor: MoneyMinor | null;
    }[];
    topCustomers: (ReportBreakdownItem & { tickets: number })[];
    /** Saldo por atraso: al día, 1–30, 31–60, 61–90, 91–120, >120 y sin vencimiento. */
    aging: { id: string; name: string; value: MoneyMinor }[];
  },
  {
    debtors: {
      id: string;
      name: string;
      balanceMinor: MoneyMinor;
      overdueMinor: MoneyMinor;
      oldestDaysOverdue: number;
      lastPaymentAt: string | null;
    }[];
    loyalty: ReportLoyalty;
    collections: {
      id: string;
      customer: string;
      branch: string;
      createdAt: string;
      amountMinor: MoneyMinor;
      method: string;
    }[];
    /** Clientes que más compraron y más dejaron de comprar contra el período comparado (SISTEMA-137). */
    customerChanges?: ReportCustomerChange[];
    /** Qué compra cada uno de los mejores clientes (SISTEMA-137). */
    customerProfiles?: ReportCustomerProfile[];
    /** Cuánto tardan en pagar los clientes de cuenta corriente y si pagan a término (SISTEMA-137). */
    collectionBehaviour?: ReportPaymentBehaviour;
    /** Programa de puntos; sólo si la farmacia usa puntos (SISTEMA-137). */
    points?: ReportPointsProgram;
    /** Uso del crédito y clientes frenados por deuda vencida (SISTEMA-137). */
    creditUse?: ReportCreditUse;
  }
>;

/* -------------------------- Detalle (SISTEMA-137) ------------------------- */

/** Ventas de un laboratorio; `id` null = productos sin laboratorio. */
export type ReportLaboratorySalesRow = {
  id: string | null;
  name: string;
  value: MoneyMinor;
  units: number;
  /** Productos distintos vendidos. */
  products: number;
  sharePct: number | null;
  previousValue: MoneyMinor | null;
  changePct: number | null;
};

export type ReportDocumentSplit = {
  id: "INVOICE" | "INTERNAL";
  name: string;
  tickets: number;
  amountMinor: MoneyMinor;
  sharePct: number | null;
};

export type ReportOrderStatus =
  "PENDING" | "IN_DELIVERY" | "DELIVERED" | "CANCELLED";

/**
 * Pedidos de preventa del período (fecha de carga), de las sucursales del
 * alcance (SISTEMA-137). Sólo con el módulo Preventa habilitado.
 */
export type ReportOrders = {
  totals: {
    orders: number;
    amountMinor: MoneyMinor;
    averageMinor: MoneyMinor | null;
    customers: number;
    previousOrders: number | null;
    previousAmountMinor: MoneyMinor | null;
  };
  /** Por preventista. */
  bySeller: {
    id: string | null;
    name: string;
    orders: number;
    amountMinor: MoneyMinor;
    averageMinor: MoneyMinor | null;
    customers: number;
    delivered: number;
    cancelled: number;
    sharePct: number | null;
  }[];
  byStatus: {
    id: ReportOrderStatus;
    name: string;
    orders: number;
    amountMinor: MoneyMinor;
  }[];
  delivery: {
    delivered: number;
    /** Días promedio entre la carga y la entrega. */
    averageDays: number | null;
    cancelledAmountMinor: MoneyMinor;
  };
};

export type ReportBelowCost = {
  lines: number;
  units: number;
  lossMinor: MoneyMinor;
  /** Hasta 50, de mayor a menor pérdida. */
  rows: {
    id: string;
    soldAt: string;
    product: string;
    customer: string | null;
    quantity: number;
    unitPriceMinor: MoneyMinor;
    unitCostMinor: MoneyMinor;
    lossMinor: MoneyMinor;
  }[];
};

export type ReportLaboratoryProducts = ReportLaboratorySalesRow & {
  /** Hasta 10 productos del laboratorio, por venta. */
  top: { id: string; name: string; units: number; value: MoneyMinor }[];
};

export type ReportProductRankingRow = ReportProductRow & {
  laboratory: string | null;
  abc: "A" | "B" | "C";
  sharePct: number | null;
  previousUnits: number | null;
};

export type ReportStockLaboratoryRow = {
  id: string | null;
  name: string;
  products: number;
  units: number;
  valueMinor: MoneyMinor | null;
  /** Unidades / venta diaria de los últimos 30 días; null si no se vendió. */
  days: number | null;
  /** Unidades que vencen dentro de la ventana elegida (y las vencidas). */
  expiringUnits: number;
  expiringValueMinor: MoneyMinor | null;
};

export type ReportOverstock = {
  /** Días de venta que se consideran suficientes. */
  days: number;
  products: number;
  excessUnits: number;
  excessValueMinor: MoneyMinor | null;
  /** Hasta 50, de mayor a menor sobrante. */
  rows: {
    id: string;
    name: string;
    laboratory: string | null;
    stock: number;
    dailyUnits: number | null;
    coverageDays: number | null;
    excessUnits: number;
    excessValueMinor: MoneyMinor | null;
  }[];
};

export type ReportSupplierDetailRow = {
  id: string;
  name: string;
  receipts: number;
  products: number;
  units: number;
  receivedMinor: MoneyMinor;
  sharePct: number | null;
  invoicedMinor: MoneyMinor;
  balanceMinor: MoneyMinor;
  overdueMinor: MoneyMinor;
};

export type ReportSupplierPrices = {
  /** Lo que se pagó de más por no comprar al proveedor más barato. */
  extraMinor: MoneyMinor;
  /** Hasta 40, de mayor a menor diferencia. */
  rows: {
    id: string;
    name: string;
    units: number;
    bestSupplier: string;
    bestCostMinor: MoneyMinor;
    extraMinor: MoneyMinor;
    suppliers: { name: string; costMinor: MoneyMinor; units: number }[];
  }[];
};

/**
 * Comportamiento de pago (de los clientes o a los proveedores) con lo pagado
 * en el período: días desde la venta/factura y si se pagó al vencimiento.
 */
export type ReportPaymentBehaviour = {
  paidMinor: MoneyMinor;
  /** Días promedio ponderados por importe. */
  averageDays: number | null;
  /** Plazo acordado promedio (vencimiento − emisión), ponderado. */
  agreedDays: number | null;
  /** Pagado hasta el vencimiento / pagado con vencimiento × 100. */
  onTimePct: number | null;
  lateMinor: MoneyMinor;
  /** Hasta 30, de mayor a menor importe. */
  rows: {
    id: string;
    name: string;
    paidMinor: MoneyMinor;
    averageDays: number | null;
    agreedDays: number | null;
    onTimePct: number | null;
    lateMinor: MoneyMinor;
  }[];
};

export type ReportCustomerChange = {
  id: string;
  name: string;
  currentMinor: MoneyMinor;
  previousMinor: MoneyMinor;
  changeMinor: MoneyMinor;
  changePct: number | null;
  lastPurchaseAt: string | null;
};

export type ReportCustomerProfile = {
  id: string;
  name: string;
  amountMinor: MoneyMinor;
  tickets: number;
  averageMinor: MoneyMinor | null;
  units: number;
  lastPurchaseAt: string | null;
  /** Hasta 3 de cada uno, por importe. */
  laboratories: {
    name: string;
    amountMinor: MoneyMinor;
    sharePct: number | null;
  }[];
  categories: {
    name: string;
    amountMinor: MoneyMinor;
    sharePct: number | null;
  }[];
  /** Hasta 5, por unidades. */
  products: { name: string; units: number }[];
};

/* -------------------- Análisis de farmacia (SISTEMA-137) -------------------- */

/** Por dónde entró la venta: mostrador (POS), catálogo online o preventa. */
export type ReportSalesChannelId = "COUNTER" | "CATALOG" | "PREVENTA";

export type ReportSalesChannel = {
  id: ReportSalesChannelId;
  name: string;
  tickets: number;
  /** Facturado (total de los comprobantes, sin restar devoluciones). */
  amountMinor: MoneyMinor;
  averageMinor: MoneyMinor | null;
  sharePct: number | null;
  previousAmountMinor: MoneyMinor | null;
  changePct: number | null;
};

/** Bajo receta, venta libre u otros conceptos (renglones sin producto). */
export type ReportPrescriptionId = "RX" | "OTC" | "OTHER";

export type ReportPrescriptionSplit = {
  id: ReportPrescriptionId;
  name: string;
  /** Venta neta de devoluciones. */
  amountMinor: MoneyMinor;
  units: number;
  /** Tickets con al menos un renglón de este tipo. */
  tickets: number;
  sharePct: number | null;
  previousAmountMinor: MoneyMinor | null;
  changePct: number | null;
};

/**
 * Una familia es la categoría principal con sus subcategorías (SISTEMA-201).
 */
export type ReportFamilySales = {
  id: string | null;
  name: string;
  /** Venta neta de devoluciones. */
  amountMinor: MoneyMinor;
  units: number;
  /** Tickets que llevan algo de la familia. */
  tickets: number;
  /** De esos, los que llevan también algo de otra familia. */
  withOthersPct: number | null;
  /** Importe promedio de esos tickets, enteros. */
  averageTicketMinor: MoneyMinor | null;
  sharePct: number | null;
  previousAmountMinor: MoneyMinor | null;
  changePct: number | null;
};

export type ReportVariantGroupId = "DIAPER" | "ADULT_DIAPER" | "SIZE" | "COLOR";

export type ReportVariantGroup<Row> = {
  id: ReportVariantGroupId;
  name: string;
  rows: Row[];
};

export type ReportVariantSales = {
  id: string;
  name: string;
  units: number;
  amountMinor: MoneyMinor;
  /** Parte de las unidades de su grupo. */
  sharePct: number | null;
  previousUnits: number | null;
  /** Variación de las unidades. */
  changePct: number | null;
};

/** Ofertas aplicadas y puntos canjeados en las ventas del período. */
export type ReportPromotions = {
  offers: {
    /** Ventas con al menos una oferta. */
    sales: number;
    units: number;
    /** Precio de lista de los renglones con oferta. */
    grossMinor: MoneyMinor;
    discountMinor: MoneyMinor;
    /** Hasta 30, por descuento. */
    rows: {
      id: string;
      name: string;
      label: string;
      sales: number;
      units: number;
      grossMinor: MoneyMinor;
      discountMinor: MoneyMinor;
      /** Descuento / precio de lista × 100. */
      discountPct: number | null;
    }[];
  };
  /** null si la farmacia no usa puntos. */
  points: {
    /** Ventas en las que se canjearon puntos. */
    sales: number;
    discountMinor: MoneyMinor;
    earned: number;
    redeemed: number;
  } | null;
};

/** Cuánto margen se fue en descuentos (renglones con costo de lote). */
export type ReportDiscountImpact = {
  /** Precio de lista × cantidad. */
  listMinor: MoneyMinor;
  manualMinor: MoneyMinor;
  offersMinor: MoneyMinor;
  pointsMinor: MoneyMinor;
  netMinor: MoneyMinor;
  costMinor: MoneyMinor;
  profitMinor: MoneyMinor;
  marginPct: number | null;
  /** El margen que habría quedado a precio de lista. */
  listMarginPct: number | null;
};

/** Dos productos que salen en el mismo ticket. */
export type ReportBasketPair = {
  a: { id: string; name: string };
  b: { id: string; name: string };
  tickets: number;
  /** De los tickets con A, cuántos llevaron también B (%). */
  aWithBPct: number | null;
  /** De los tickets con B, cuántos llevaron también A (%). */
  bWithAPct: number | null;
};

/** Lo que se perdió por vencimientos y ajustes manuales en el período. */
export type ReportStockLosses = {
  /**
   * Lotes que vencieron en el período con las unidades que les quedaban ese
   * día (las que no se vendieron a tiempo), al costo del lote.
   */
  expired: {
    lots: number;
    units: number;
    valueMinor: MoneyMinor | null;
    previousValueMinor: MoneyMinor | null;
    laboratories: {
      id: string | null;
      name: string;
      units: number;
      valueMinor: MoneyMinor | null;
    }[];
    /** Hasta 50, por valor (o unidades sin permiso de costos). */
    rows: {
      lotId: string;
      product: string;
      laboratory: string | null;
      lot: string;
      branch: string;
      expiredOn: string;
      units: number;
      valueMinor: MoneyMinor | null;
    }[];
  };
  /** Ajustes manuales de stock (roturas, faltantes, sobrantes...). */
  adjustments: {
    outUnits: number;
    outValueMinor: MoneyMinor | null;
    inUnits: number;
    inValueMinor: MoneyMinor | null;
    previousOutValueMinor: MoneyMinor | null;
    /** Hasta 30, por lo que salió. */
    rows: {
      id: string;
      name: string;
      outUnits: number;
      inUnits: number;
      outValueMinor: MoneyMinor | null;
    }[];
  };
};

/** Lotes que van a vencer antes de que se alcancen a vender al ritmo actual. */
export type ReportExpiryRisk = {
  days: number;
  products: number;
  units: number;
  valueMinor: MoneyMinor | null;
  /** Hasta 50, por valor en riesgo (o unidades). */
  rows: {
    id: string;
    name: string;
    laboratory: string | null;
    /** Unidades que vencen dentro de la ventana. */
    expiringUnits: number;
    firstExpiresAt: string;
    /** Venta diaria de los últimos 30 días; null si no se vendió. */
    dailyUnits: number | null;
    /** Unidades que se venderían antes de vencer. */
    sellableUnits: number;
    atRiskUnits: number;
    atRiskValueMinor: MoneyMinor | null;
  }[];
};

/** Aumento de costos de lo comprado por laboratorio (último costo contra el anterior). */
export type ReportCostByLaboratory = {
  id: string | null;
  name: string;
  products: number;
  units: number;
  /** Variación ponderada por lo comprado. */
  changePct: number | null;
  /** (costo actual − anterior) × unidades compradas. */
  extraMinor: MoneyMinor;
};

/** Programa de puntos: lo del período y el saldo que queda por canjear. */
export type ReportPointsProgram = {
  earned: number;
  redeemed: number;
  expired: number;
  /** Anulaciones y ajustes manuales (con signo). */
  adjusted: number;
  customersEarning: number;
  customersRedeeming: number;
  /** Canjeado / sumado × 100. */
  redeemRatePct: number | null;
  /** Saldo de todos los clientes hoy y lo que vale en descuentos. */
  outstandingPoints: number;
  outstandingValueMinor: MoneyMinor;
  customersWithBalance: number;
  /** Puntos que vencen en los próximos 30 días. */
  expiringSoon: number;
  byChannel: {
    id: "POS" | "CATALOG";
    name: string;
    earned: number;
    redeemed: number;
  }[];
  /** Hasta 20 clientes con más saldo. */
  top: {
    id: string;
    name: string;
    balance: number;
    earned: number;
    redeemed: number;
    lastMovementAt: string | null;
  }[];
};

export type ReportCreditStatus = "blocked" | "overLimit" | "nearLimit" | "ok";

/** Uso del crédito de cuenta corriente, de toda la organización. */
export type ReportCreditUse = {
  /** Clientes con cuenta corriente habilitada. */
  customers: number;
  /** Con deuda vencida y sin «Permitir seguir comprando con deuda vencida». */
  blocked: number;
  overLimit: number;
  /** Usan el 80 % o más del límite. */
  nearLimit: number;
  limitMinor: MoneyMinor;
  availableMinor: MoneyMinor;
  /** Hasta 50: primero los frenados y pasados de límite. */
  rows: {
    id: string;
    name: string;
    balanceMinor: MoneyMinor;
    /** null = sin límite. */
    limitMinor: MoneyMinor | null;
    usedPct: number | null;
    overdueMinor: MoneyMinor;
    oldestDaysOverdue: number;
    allowsOverdue: boolean;
    status: ReportCreditStatus;
  }[];
};

/** Una empresa dentro del reporte conjunto (SISTEMA-178). */
export type ReportEmpresaRow = {
  id: string;
  name: string;
  netSalesMinor: MoneyMinor;
  /** Ventas netas del período comparado; null sin comparación. */
  previousNetSalesMinor: MoneyMinor | null;
  changePct: number | null;
  /** null sin permiso de ganancias en esa empresa. */
  grossProfitMinor: MoneyMinor | null;
  tickets: number;
  averageTicketMinor: MoneyMinor | null;
  unitsSold: number;
  sharePct: number | null;
  cash: {
    count: number;
    expectedMinor: MoneyMinor;
    countedMinor: MoneyMinor;
    differenceMinor: MoneyMinor;
  };
  branches: ReportBranchRow[];
};

/**
 * Todas las empresas de una persona juntas (SISTEMA-178): sólo lo que se puede
 * sumar entre empresas. Productos, stock y clientes se ven en cada una.
 */
export type ReportEmpresas = {
  meta: {
    from: string;
    to: string;
    comparison: ReportComparison;
    previousFrom: string | null;
    previousTo: string | null;
    generatedAt: string;
    warnings: string[];
  };
  kpis: Record<
    "netSales" | "grossProfit" | "averageTicket" | "tickets",
    ReportKpi
  >;
  trend: {
    unit: "day" | "month";
    buckets: string[];
    /** Ventas netas de cada empresa, alineadas con `buckets`. */
    empresas: { id: string; name: string; values: MoneyMinor[] }[];
  };
  paymentMethods: ReportBreakdownItem[];
  empresas: ReportEmpresaRow[];
};
