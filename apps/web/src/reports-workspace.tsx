import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
} from "react";
import {
  Boxes,
  BookUser,
  ContactRound,
  LayoutDashboard,
  Lock,
  Package,
  Percent,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from "lucide-react";
import {
  ALL_BRANCHES,
  type ReportFilterOptions,
  type ReportTab,
} from "@gestion/contracts";
import { getReportFilterOptions } from "./lib/reports-api";
import {
  argentineToday,
  defaultReportView,
  isTabAllowed,
  readReportView,
  reportTabs,
  restrictedTabs as restricted,
  resolveBranchId,
  resolverEmpresa,
  TODAS_LAS_EMPRESAS,
  writeReportView,
  type ReportView,
} from "./lib/report-view";
import { EmpresasContext, useEmpresas } from "./lib/empresas";
import { ReportEmpresasTab } from "./report-empresas";
import { ReportExportar } from "./report-exportar";
import { ReportFiltersBar } from "./report-filters-bar";
import { workspaceLocation } from "./lib/workspace-location";
import { ReportOverviewTab } from "./report-overview";
import { ReportSalesTab } from "./report-sales";
import { ReportProfitabilityTab } from "./report-profitability";
import { ReportProductsTab } from "./report-products";
import { ReportInventoryTab } from "./report-inventory";
import { ReportPurchasesTab } from "./report-purchases";
import { ReportCustomersTab } from "./report-customers";
import { ReportAccountsTab } from "./report-accounts";
import { usePestanaALaVista } from "./use-pestana-a-la-vista";
import {
  ReportEmptyState,
  ReportErrorState,
  ReportSkeleton,
  reportCardClass,
} from "./report-states";

const tabIcons: Record<ReportTab, LucideIcon> = {
  summary: LayoutDashboard,
  sales: ShoppingCart,
  profitability: Percent,
  products: Package,
  inventory: Boxes,
  purchases: Truck,
  customers: ContactRound,
  accounts: BookUser,
};

/** Todas las pestañas están hechas (SISTEMA-115 y SISTEMA-116). */
const upcoming: Partial<Record<ReportTab, string>> = {};

/**
 * Modulo Reportes: pestanas, filtros globales y contenido de la pestana activa.
 * La vista vive en la URL (`?pagina=reportes&seccion=...`) para poder compartirla.
 * El shell lo conserva montado y oculto (`active` en false) al cambiar de apartado:
 * oculto no consulta y al volver revalida sin vaciar lo que ya se ve.
 */
export function ReportsWorkspace({
  token,
  organizationId: empresaActual,
  search,
  onSearchChange,
  active = true,
}: {
  token: string;
  organizationId: string;
  search: URLSearchParams;
  onSearchChange: (next: URLSearchParams) => void;
  active?: boolean;
}): ReactElement {
  const today = argentineToday();
  const leida = readReportView(search, today);
  // Varias empresas (SISTEMA-178): la actual, otra o todas juntas, sin salir de
  // la empresa en la que se trabaja.
  const contexto = useEmpresas();
  const empresas = useMemo(
    () => contexto.empresas.filter(({ veReportes }) => veReportes),
    [contexto.empresas],
  );
  const empresaId = resolverEmpresa(leida.empresaId, empresas, empresaActual);
  const todas = empresaId === TODAS_LAS_EMPRESAS;
  const organizationId = todas ? empresaActual : empresaId;
  const view = { ...leida, empresaId };
  const contextoDeLaElegida = useMemo(
    () => ({
      ...contexto,
      modulosApagados:
        contexto.empresas.find(({ id }) => id === organizationId)
          ?.modulosApagados ?? contexto.modulosApagados,
      rubro:
        contexto.empresas.find(({ id }) => id === organizationId)?.rubro ??
        contexto.rubro,
    }),
    [contexto, organizationId],
  );
  // Con su empresa: al cambiar no se usan las sucursales de la anterior.
  const memoria = useMemoriaDePantallas();
  const [leidas, setOptions] = useState<
    | {
        organizationId: string;
        options: ReportFilterOptions;
      }
    | undefined
  >(() =>
    memoria?.reportes
      ? { organizationId: empresaActual, options: memoria.reportes }
      : undefined,
  );
  const options =
    leidas?.organizationId === organizationId ? leidas.options : undefined;
  const [error, setError] = useState<string>();

  const loadOptions = useCallback(() => {
    let current = true;
    setError(undefined);
    getReportFilterOptions(token, organizationId)
      .then((next) => {
        if (!current) return;
        if (memoria && organizationId === empresaActual)
          memoria.reportes = next;
        setOptions({ organizationId, options: next });
      })
      .catch((cause: unknown) => {
        if (current)
          setError(
            cause instanceof Error
              ? cause.message
              : "No se pudieron cargar los reportes.",
          );
      });
    return () => {
      current = false;
    };
  }, [token, organizationId, empresaActual, memoria]);
  useEffect(() => {
    if (active && !todas) return loadOptions();
  }, [active, todas, loadOptions]);

  const setView = (next: ReportView) =>
    onSearchChange(
      writeReportView(search, {
        ...next,
        // La actual no hace falta en la dirección.
        empresaId: next.empresaId === empresaActual ? "" : next.empresaId,
      }),
    );

  const branches = useMemo(() => options?.branches ?? [], [options]);
  const branchId = options
    ? resolveBranchId(view.branchId, branches)
    : view.branchId;
  const pestanas = usePestanaALaVista<HTMLElement>(view.tab);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <nav
          ref={pestanas}
          role="tablist"
          aria-label="Reportes"
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-xl border border-niebla-913 bg-white p-1"
        >
          {reportTabs.map((tab) => {
            const Icon = tabIcons[tab.id];
            const allowed = todas || isTabAllowed(tab.id, options?.access);
            const active = view.tab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={allowed ? undefined : restricted[tab.id]?.text}
                onClick={() => {
                  setView({ ...view, tab: tab.id });
                }}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 ease-out ${
                  active
                    ? "bg-marca-970 text-marca-535 ring-1 ring-inset ring-marca-908"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon size={16} aria-hidden />
                {tab.label}
                {allowed ? null : (
                  <Lock size={13} className="text-slate-400" aria-hidden />
                )}
              </button>
            );
          })}
        </nav>
        {!todas &&
        options?.access.export &&
        options.branches.length > 0 &&
        isTabAllowed(view.tab, options.access) ? (
          <ReportExportar
            key={`${organizationId}:${view.tab}`}
            token={token}
            organizationId={organizationId}
            view={{ ...view, branchId }}
          />
        ) : null}
      </div>

      {todas ? (
        <>
          <ReportFiltersBar
            view={view}
            branches={[]}
            empresas={empresas}
            today={today}
            onChange={setView}
            onReset={() =>
              setView({
                ...defaultReportView(today),
                tab: view.tab,
                empresaId,
              })
            }
          />
          <ReportEmpresasTab
            active={active}
            token={token}
            view={view}
            empresas={empresas}
            onElegir={(id, branchId) =>
              setView({
                ...view,
                empresaId: id,
                branchId: branchId ?? ALL_BRANCHES,
              })
            }
          />
        </>
      ) : error ? (
        <ReportErrorState message={error} onRetry={loadOptions} />
      ) : !options ? (
        <ReportSkeleton />
      ) : (
        <>
          <ReportFiltersBar
            view={{ ...view, branchId }}
            branches={branches}
            empresas={empresas}
            today={today}
            onChange={setView}
            onReset={() =>
              setView({
                ...defaultReportView(today),
                tab: view.tab,
                empresaId,
              })
            }
          />
          <div key={`${organizationId}:${view.tab}`}>
            <EmpresasContext.Provider value={contextoDeLaElegida}>
              <ReportTabContent
                active={active}
                tab={view.tab}
                options={options}
                token={token}
                organizationId={organizationId}
                view={{ ...view, branchId }}
                // El Inventario de otra empresa se abre pasándose a ella.
                {...(organizationId === empresaActual
                  ? {
                      onOpenInventory: () =>
                        onSearchChange(workspaceLocation(search, "Inventario")),
                    }
                  : {})}
              />
            </EmpresasContext.Provider>
          </div>
        </>
      )}
    </div>
  );
}

function ReportTabContent({
  active,
  tab,
  options,
  token,
  organizationId,
  view,
  onOpenInventory,
}: {
  active: boolean;
  tab: ReportTab;
  options: ReportFilterOptions;
  token: string;
  organizationId: string;
  view: ReportView;
  onOpenInventory?: () => void;
}): ReactElement {
  if (!options.branches.length)
    return (
      <div className={reportCardClass}>
        <ReportEmptyState
          title="No tenés sucursales asignadas"
          description="Pedile a un administrador que te asigne una sucursal para ver reportes."
        />
      </div>
    );
  if (!isTabAllowed(tab, options.access))
    return (
      <div className={reportCardClass}>
        <ReportEmptyState
          icon={<Lock size={20} aria-hidden />}
          title="No tenés acceso a esta pestaña"
          description={restricted[tab]?.text}
        />
      </div>
    );
  if (tab === "summary")
    return (
      <ReportOverviewTab
        active={active}
        token={token}
        organizationId={organizationId}
        view={view}
        onOpenInventory={onOpenInventory}
      />
    );
  if (tab === "sales")
    return (
      <ReportSalesTab
        active={active}
        token={token}
        organizationId={organizationId}
        view={view}
      />
    );
  const common = { active, token, organizationId, view };
  if (tab === "profitability") return <ReportProfitabilityTab {...common} />;
  if (tab === "products") return <ReportProductsTab {...common} />;
  if (tab === "inventory")
    return <ReportInventoryTab {...common} onOpenInventory={onOpenInventory} />;
  if (tab === "purchases") return <ReportPurchasesTab {...common} />;
  if (tab === "customers") return <ReportCustomersTab {...common} />;
  if (tab === "accounts") return <ReportAccountsTab {...common} />;
  return (
    <div className={reportCardClass}>
      <ReportEmptyState
        title="Pestaña en preparación"
        description={upcoming[tab]}
      />
    </div>
  );
}
