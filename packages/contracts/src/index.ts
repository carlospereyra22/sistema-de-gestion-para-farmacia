import type {
  ReportComparison,
  ReportExpiryWindowDays,
  ReportTab,
} from "./reports";

export type { ThermalTicket } from "./thermal-ticket";
export type {
  MoneyMinor,
  ReportBreakdownItem,
  ReportComparison,
  ReportDataQuality,
  ReportExpiryWindowDays,
  ReportFilterOptions,
  ReportFilters,
  ReportGranularity,
  ReportKpi,
  ReportKpiUnit,
  ReportMeta,
  ReportOption,
  ReportAlert,
  ReportBranchRow,
  ReportCashClosureGroup,
  ReportCashClosures,
  ReportOverview,
  ReportSales,
  ReportSalesBranchRow,
  ReportSalesChannel,
  ReportSalesChannelId,
  ReportPrescriptionId,
  ReportPrescriptionSplit,
  ReportPromotions,
  ReportDiscountImpact,
  ReportBasketPair,
  ReportStockLosses,
  ReportExpiryRisk,
  ReportCostByLaboratory,
  ReportPointsProgram,
  ReportCreditStatus,
  ReportCreditUse,
  ReportSalesKpi,
  ReportSalesTrendUnit,
  ReportTrendUnit,
  ReportProfitability,
  ReportProfitabilityKpi,
  ReportProfitRow,
  ReportProducts,
  ReportProductsKpi,
  ReportProductRow,
  ReportInventory,
  ReportInventoryKpi,
  ReportPurchases,
  ReportPurchasesKpi,
  ReportCustomers,
  ReportCustomersKpi,
  ReportLoyalty,
  ReportLoyaltySegment,
  ReportOverviewKpi,
  ReportPage,
  ReportPaymentMethod,
  ReportResponse,
  ReportSeriesPoint,
  ReportTab,
  ReportUnavailableReason,
  ReportLaboratorySalesRow,
  ReportDocumentSplit,
  ReportOrderStatus,
  ReportOrders,
  ReportBelowCost,
  ReportLaboratoryProducts,
  ReportProductRankingRow,
  ReportStockLaboratoryRow,
  ReportOverstock,
  ReportSupplierDetailRow,
  ReportSupplierPrices,
  ReportPaymentBehaviour,
  ReportCustomerChange,
  ReportCustomerProfile,
} from "./reports";
// Los valores van aca: los demas archivos solo exportan tipos (la API los carga sin compilar).
export const REPORT_TABS = [
  "summary",
  "sales",
  "profitability",
  "products",
  "inventory",
  "purchases",
  "customers",
  "accounts",
] as const satisfies readonly ReportTab[];
export const REPORT_DEFAULTS = {
  timezone: "America/Argentina/Buenos_Aires",
  rangeDays: 30,
  maxRangeDays: 366,
  comparison: "previous",
  lowStockThreshold: 5,
  staleDays: 30,
  expiryWindowDays: 90,
} as const satisfies {
  timezone: string;
  rangeDays: number;
  maxRangeDays: number;
  comparison: ReportComparison;
  lowStockThreshold: number;
  staleDays: number;
  expiryWindowDays: ReportExpiryWindowDays;
};
/** Valor de `branchId` para pedir todas las sucursales autorizadas del usuario. */
export const ALL_BRANCHES = "all";
export type {
  SaleFiscalOptions,
  SaleFiscalCapabilities,
} from "./sale-fiscal-options";
export type HealthResponse =
  | {
      status: "ok";
      database: "ok";
    }
  | {
      status: "error";
      database: "unavailable";
      message: string;
    };
export const CATEGORY_ICONS = [
  "auto",
  "tag",
  "pill",
  "sparkles",
  "shield",
  "bag",
  "spray",
  "heart",
  "box",
  "baby",
  "thermometer",
  "bandage",
  "syringe",
  "stethoscope",
  "first-aid",
  "oral-care",
  "eye",
  "ear",
  "drops",
  "scissors",
  "sun",
  "leaf",
  "bottle",
  "flask",
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
export const CATEGORY_COLORS = [
  "auto",
  "teal",
  "blue",
  "violet",
  "rose",
  "amber",
  "emerald",
  "slate",
  "red",
  "orange",
  "yellow",
  "lime",
  "cyan",
  "indigo",
  "fuchsia",
  "brown",
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export type {
  AccionOfertaAsistente,
  ArchivoAlAsistenteGestion,
  CampoDeCliente,
  CampoDeProveedor,
  BorradorAsistenteGestion,
  ColaDeInventarioAsistente,
  DireccionDeAjuste,
  EleccionAsistenteGestion,
  ElegidosAsistenteGestion,
  EstadoAsistenteGestion,
  MedioCobroAsistente,
  MedioPagoAsistente,
  ModoIngresoStock,
  OpcionAsistenteGestion,
  PantallaDelAsistente,
  PedidoAlAsistenteGestion,
  RenglonBorradorPedido,
  RenglonIngresoStock,
  RespuestaAsistenteGestion,
  TurnoAsistenteGestion,
} from "./asistente-gestion";
