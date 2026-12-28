import { apiFetch as fetch, guardadaEl, SinConexionError } from "./api-fetch";
import {
  ALL_BRANCHES,
  REPORT_DEFAULTS,
  type ReportFilterOptions,
  type ReportOverview,
  type ReportSales,
  type ReportSalesTrendUnit,
  type ReportTrendUnit,
  type ReportProfitability,
  type ReportProducts,
  type ReportInventory,
  type ReportPurchases,
  type ReportCustomers,
  type ReportEmpresas,
} from "@gestion/contracts";
import {
  argentineToday,
  branchChoices,
  presetRange,
  reportTabs,
  resolveBranchId,
  type ReportView,
} from "./report-view";
import { apiBaseUrl, getReportSummary } from "./api";

/** Mensaje de la API (400/402/403 en español) o uno genérico. */
async function reportError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => null)) as {
    message?: string | string[];
  } | null;
  const message = Array.isArray(body?.message)
    ? body.message[0]
    : body?.message;
  return new Error(
    [400, 402, 403].includes(response.status)
      ? (message ?? fallback)
      : fallback,
  );
}

export async function getReportFilterOptions(
  token: string,
  organizationId: string,
): Promise<ReportFilterOptions> {
  const response = await fetch(
    `${apiBaseUrl}/organizations/${organizationId}/reports/filter-options`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok)
    throw await reportError(
      response,
      "No se pudieron cargar los filtros de reportes.",
    );
  return (await response.json()) as ReportFilterOptions;
}

/** Filtros comunes que viajan en la URL de cada reporte. */
export function reportQuery(view: {
  from: string;
  to: string;
  branchId: string;
  comparison: string;
}) {
  return new URLSearchParams({
    from: view.from,
    to: view.to,
    branchId: view.branchId,
    comparison: view.comparison,
  }).toString();
}

/**
 * Resumen de reportes. Sin conexión (SISTEMA-80, decisión del usuario) se
 * muestra la copia que la PC guardó del servidor, con la hora de esos datos
 * (`guardadaEl`): no incluye lo hecho sin conexión.
 */
export async function getReportOverview(
  token: string,
  organizationId: string,
  view: Parameters<typeof reportQuery>[0],
): Promise<ReportOverview & { guardadaEl?: number }> {
  let response: Response;
  try {
    response = await fetch(
      `${apiBaseUrl}/organizations/${organizationId}/reports/overview?${reportQuery(view)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
  } catch (cause) {
    if (cause instanceof SinConexionError)
      throw new SinConexionError(
        "Sin conexión: este período no está guardado en la PC. Probá con Hoy, Ayer, Últimos 7 días, Últimos 30 días o Este mes.",
      );
    throw cause;
  }
  if (!response.ok)
    throw await reportError(response, "No se pudo cargar el Resumen.");
  const guardada = guardadaEl(response);
  return {
    ...((await response.json()) as ReportOverview),
    ...(guardada ? { guardadaEl: guardada } : {}),
  };
}

/**
 * Pestaña Ventas (SISTEMA-115). Sólo con conexión: sin internet avisa en vez
 * de mostrar datos viejos.
 */
export async function getReportSales(
  token: string,
  organizationId: string,
  view: Parameters<typeof reportQuery>[0] & {
    granularity?: ReportSalesTrendUnit;
  },
): Promise<ReportSales> {
  const query = new URLSearchParams(reportQuery(view));
  if (view.granularity) query.set("granularity", view.granularity);
  let response: Response;
  try {
    response = await fetch(
      `${apiBaseUrl}/organizations/${organizationId}/reports/sales?${query.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
  } catch (cause) {
    if (cause instanceof SinConexionError)
      throw new SinConexionError(
        "Sin conexión: la pestaña Ventas necesita internet. El Resumen sí se puede ver con lo guardado en la PC.",
      );
    throw cause;
  }
  if (!response.ok)
    throw await reportError(response, "No se pudo cargar Ventas.");
  return (await response.json()) as ReportSales;
}

/**
 * Todas las empresas de la persona juntas (SISTEMA-178). La API decide cuáles
 * entran según sus permisos. Sólo con conexión.
 */
export async function getReportEmpresas(
  token: string,
  view: { from: string; to: string; comparison: string },
): Promise<ReportEmpresas> {
  let response: Response;
  try {
    response = await fetch(
      `${apiBaseUrl}/reports/empresas?${new URLSearchParams({
        from: view.from,
        to: view.to,
        comparison: view.comparison,
      }).toString()}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
  } catch (cause) {
    if (cause instanceof SinConexionError)
      throw new SinConexionError(
        "Sin conexión: el reporte de todas las empresas necesita internet. El Resumen de cada una sí se puede ver con lo guardado en la PC.",
      );
    throw cause;
  }
  if (!response.ok)
    throw await reportError(
      response,
      "No se pudo cargar el reporte de tus empresas.",
    );
  return (await response.json()) as ReportEmpresas;
}

/** Ruta de cada pestaña con su tipo de respuesta (SISTEMA-116). */
export type ReportTabResponses = {
  profitability: ReportProfitability;
  products: ReportProducts;
  inventory: ReportInventory;
  purchases: ReportPurchases;
  customers: ReportCustomers;
};

const tabNames: Record<keyof ReportTabResponses, string> = {
  profitability: "Rentabilidad",
  products: "Productos",
  inventory: "Inventario",
  purchases: "Compras",
  customers: "Clientes",
};

/**
 * Carga una pestaña de Reportes. Sólo con conexión: sin internet avisa en vez
 * de mostrar datos viejos (el Resumen sí tiene copia guardada).
 */
export async function getReportTab<K extends keyof ReportTabResponses>(
  tab: K,
  token: string,
  organizationId: string,
  view: Parameters<typeof reportQuery>[0] & {
    granularity?: ReportTrendUnit;
  },
): Promise<ReportTabResponses[K]> {
  const query = new URLSearchParams(reportQuery(view));
  if (view.granularity) query.set("granularity", view.granularity);
  let response: Response;
  try {
    response = await fetch(
      `${apiBaseUrl}/organizations/${organizationId}/reports/${tab}?${query.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
  } catch (cause) {
    if (cause instanceof SinConexionError)
      throw new SinConexionError(
        `Sin conexión: la pestaña ${tabNames[tab]} necesita internet. El Resumen sí se puede ver con lo guardado en la PC.`,
      );
    throw cause;
  }
  if (!response.ok)
    throw await reportError(response, `No se pudo cargar ${tabNames[tab]}.`);
  return (await response.json()) as ReportTabResponses[K];
}

/** «Ventas 2026-12-01 a 2026-12-28.xlsx» */
export function nombreDelExcel(
  view: Pick<ReportView, "tab" | "from" | "to">,
): string {
  const pestana = reportTabs.find(({ id }) => id === view.tab)!.label;
  return `${pestana} ${view.from === view.to ? view.from : `${view.from} a ${view.to}`}.xlsx`;
}

/** El Excel de una pestaña con sus filtros (SISTEMA-217). Sólo con conexión. */
export async function exportarReporte(
  token: string,
  organizationId: string,
  view: ReportView,
): Promise<Blob> {
  const response = await fetch(
    `${apiBaseUrl}/organizations/${organizationId}/reports/exportar/${view.tab}?${reportQuery(view)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok)
    throw await reportError(response, "No se pudo exportar el reporte.");
  return response.blob();
}

/** Períodos que la PC guarda para ver reportes sin conexión. */
export const PERIODOS_GUARDADOS = [
  "today",
  "yesterday",
  "last7",
  "last30",
  "thisMonth",
] as const;

/**
 * Con conexión, deja guardados en la PC los reportes de los períodos
 * habituales, de todas las sucursales y de la actual (SISTEMA-80). De a uno,
 * para no competir con lo que se está usando.
 */
export async function precargarReportes(
  token: string,
  organizationId: string,
  branchId: string,
  hoy = argentineToday(),
  alRecibir?: (opciones: ReportFilterOptions) => void,
  alResumir?: (
    clave: string,
    datos: Awaited<ReturnType<typeof getReportOverview>>,
  ) => void,
) {
  // El resumen de Inicio, para verlo sin conexión (SISTEMA-86).
  await getReportSummary(token, organizationId, branchId).catch(
    () => undefined,
  );
  const opciones = await getReportFilterOptions(token, organizationId);
  alRecibir?.(opciones);
  const sucursales = new Set(
    [resolveBranchId(ALL_BRANCHES, opciones.branches), branchId].filter((id) =>
      branchChoices(opciones.branches).some((c) => c.id === id),
    ),
  );
  for (const periodo of PERIODOS_GUARDADOS)
    for (const sucursal of sucursales) {
      const consulta = {
        ...presetRange(periodo, hoy),
        branchId: sucursal,
        comparison: REPORT_DEFAULTS.comparison,
      };
      const datos = await getReportOverview(
        token,
        organizationId,
        consulta,
      ).catch(() => undefined);
      if (
        datos &&
        periodo === "last30" &&
        sucursal === resolveBranchId(ALL_BRANCHES, opciones.branches)
      )
        alResumir?.(
          JSON.stringify([
            organizationId,
            consulta.from,
            consulta.to,
            sucursal,
            consulta.comparison,
          ]),
          datos,
        );
    }
}
