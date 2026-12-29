import { matizDePago } from "./lib/matices";
import { useMemo, type CSSProperties, type ReactElement } from "react";
import {
  Building2,
  ChevronRight,
  CreditCard,
  Lock,
  Receipt,
  ReceiptText,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { ReportEmpresaRow, ReportEmpresas } from "@gestion/contracts";
import { paymentLabels, rankingOption } from "./lib/report-charts";
import { branchTrendOption } from "./lib/report-charts-ventas";
import { formatMoneyMinor } from "./lib/report-format";
import { getReportEmpresas } from "./lib/reports-api";
import { etiquetaDeComparacion, type ReportView } from "./lib/report-view";
import { useReportResult } from "./lib/use-report-result";
import { ReportKpiCard } from "./report-kpi";
import {
  ReportPanel as Panel,
  ReportPanelChart as Chart,
  ReportTable,
  ReportUpdatingFrame,
  ReportWarnings,
} from "./report-panel";
import {
  ReportEmptyState,
  ReportErrorState,
  ReportSkeleton,
  reportCardClass,
} from "./report-states";

type Elegir = (empresaId: string, branchId?: string) => void;

/**
 * Reportes de todas las empresas juntas (SISTEMA-178): lo que se puede sumar
 * entre empresas (ventas, ganancia, cobros y caja). Productos, stock y clientes
 * son de cada una: se eligen desde acá.
 */
export function ReportEmpresasTab({
  token,
  view,
  empresas,
  onElegir,
  active = true,
}: {
  token: string;
  view: ReportView;
  empresas: readonly { id: string; nombre: string }[];
  onElegir: Elegir;
  active?: boolean;
}): ReactElement {
  const { from, to, comparison, tab } = view;
  const resumen = tab === "summary";
  const { data, error, actualizando, animar, load } = useReportResult({
    nombre: "empresas",
    active: active && resumen,
    organizationId: "todas",
    filtros: [from, to, comparison],
    cargar: () => getReportEmpresas(token, { from, to, comparison }),
    errorPorDefecto: "No se pudo cargar el reporte de tus empresas.",
  });
  if (!resumen)
    return (
      <div className={reportCardClass}>
        <ReportEmptyState
          icon={<Building2 size={20} aria-hidden />}
          title="Elegí una empresa"
          description="Este detalle es de cada empresa: tienen productos, stock y clientes distintos. Las ventas, la ganancia y la caja de todas juntas están en Resumen."
        />
        <div className="flex flex-wrap justify-center gap-2 px-4 pb-6">
          {empresas.map(({ id, nombre }) => (
            <button
              key={id}
              type="button"
              onClick={() => onElegir(id)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:border-teal-300 hover:bg-teal-50/40"
            >
              <Building2 size={15} aria-hidden className="text-teal-600" />
              {nombre}
            </button>
          ))}
        </div>
      </div>
    );
  if (!data || animar === undefined)
    return error ? (
      <ReportErrorState message={error} onRetry={load} />
    ) : (
      <ReportSkeleton />
    );
  return (
    <ReportUpdatingFrame actualizando={actualizando}>
      <ReportEmpresasContent data={data} animar={animar} onElegir={onElegir} />
    </ReportUpdatingFrame>
  );
}

const variacion = (pct: number | null) =>
  pct === null ? "—" : `${pct > 0 ? "+" : ""}${pct.toLocaleString("es-AR")} %`;

/** Contenido ya cargado (separado para poder testearlo sin red). */
export function ReportEmpresasContent({
  data,
  animar = false,
  onElegir,
}: {
  data: ReportEmpresas;
  animar?: boolean;
  onElegir: Elegir;
}): ReactElement {
  const { kpis, trend, paymentMethods, empresas, meta } = data;
  const comparada = etiquetaDeComparacion(meta.comparison);
  const showProfit = kpis.grossProfit.unavailableReason !== "FORBIDDEN";
  const empty = kpis.netSales.value === "0" && kpis.tickets.value === "0";
  const options = useMemo(
    () => ({
      trend: branchTrendOption(trend.buckets, trend.empresas, trend.unit),
      payments: rankingOption(
        paymentMethods.map((item) => ({
          name: paymentLabels[item.name] ?? item.name,
          value: Number(item.value),
          share: item.sharePct,
          matiz: matizDePago[item.name],
        })),
        "money",
      ),
    }),
    [trend, paymentMethods],
  );
  const conCaja = empresas.filter(({ cash }) => cash.count > 0);
  return (
    <div className="space-y-4">
      <div
        className={`grid gap-3 sm:grid-cols-2 ${showProfit ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}
      >
        <ReportKpiCard
          animar={animar}
          orden={0}
          label="Ventas netas"
          icon={<ReceiptText size={18} aria-hidden />}
          kpi={kpis.netSales}
          help="Ventas confirmadas de todas tus empresas menos devoluciones."
        />
        {showProfit ? (
          <ReportKpiCard
            animar={animar}
            orden={1}
            label="Ganancia bruta estimada"
            matiz="esmeralda"
            icon={<TrendingUp size={18} aria-hidden />}
            kpi={kpis.grossProfit}
            help="Ventas netas con costo menos el costo de los lotes vendidos. No descuenta gastos fijos ni impuestos."
          />
        ) : null}
        <ReportKpiCard
          animar={animar}
          orden={2}
          label="Ticket promedio"
          matiz="azul"
          icon={<Wallet size={18} aria-hidden />}
          kpi={kpis.averageTicket}
          help="Total facturado dividido la cantidad de ventas confirmadas."
        />
        <ReportKpiCard
          animar={animar}
          orden={3}
          label="Ventas hechas"
          icon={<Receipt size={18} aria-hidden />}
          kpi={kpis.tickets}
          help="Cantidad de ventas confirmadas en el período."
        />
      </div>
      <ReportWarnings warnings={meta.warnings} />

      {empty ? (
        <div className={reportCardClass}>
          <ReportEmptyState
            title="Sin ventas para el período"
            description="Probá con otro rango de fechas."
          />
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <Panel
            animar={animar}
            orden={0}
            title="Evolución por empresa"
            matiz="indigo"
            icon={<TrendingUp size={16} aria-hidden />}
            hint={`Ventas netas por ${trend.unit === "day" ? "día" : "mes"}`}
          >
            <Chart
              tipo="linea"
              option={options.trend}
              label="Evolución de ventas netas de cada empresa"
            />
          </Panel>
          <Panel
            animar={animar}
            orden={1}
            title="Medios de pago"
            matiz="violeta"
            icon={<CreditCard size={16} aria-hidden />}
            hint="Sobre lo facturado entre todas; el vuelto se descuenta del efectivo."
          >
            {paymentMethods.length ? (
              <Chart
                tipo="barras"
                option={options.payments}
                label="Ventas por medio de pago"
                height={Math.max(150, paymentMethods.length * 44)}
              />
            ) : (
              <ReportEmptyState title="Sin cobros en el período" />
            )}
          </Panel>
        </div>
      )}

      <Panel
        animar={animar}
        orden={0}
        title="Comparación entre empresas"
        matiz="indigo"
        icon={<Building2 size={16} aria-hidden />}
        hint="Tocá una empresa o una sucursal para ver sus reportes completos."
      >
        <TablaDeEmpresas
          empresas={empresas}
          total={kpis.netSales.value}
          conGanancia={showProfit}
          gananciaTotal={kpis.grossProfit.value}
          comparada={comparada}
          onElegir={onElegir}
        />
      </Panel>

      <Panel
        animar={animar}
        orden={1}
        title="Cierres de caja"
        matiz="ambar"
        icon={<Lock size={16} aria-hidden />}
        hint="Cajas cerradas en el período, por empresa."
      >
        <ReportTable<ReportEmpresaRow>
          rows={conCaja}
          rowKey={(row) => row.id}
          empty="No se cerraron cajas en el período."
          columns={[
            { label: "Empresa", render: (row) => row.name },
            {
              label: "Cierres",
              numeric: true,
              render: (row) => row.cash.count,
            },
            {
              label: "Esperado",
              numeric: true,
              render: (row) => formatMoneyMinor(row.cash.expectedMinor),
            },
            {
              label: "Contado",
              numeric: true,
              render: (row) => formatMoneyMinor(row.cash.countedMinor),
            },
            {
              label: "Diferencia",
              numeric: true,
              render: (row) => formatMoneyMinor(row.cash.differenceMinor),
              tone: (row) =>
                row.cash.differenceMinor.startsWith("-") ? "text-rose-600" : "",
            },
          ]}
        />
      </Panel>
    </div>
  );
}

function TablaDeEmpresas({
  empresas,
  total,
  conGanancia,
  gananciaTotal,
  comparada,
  onElegir,
}: {
  empresas: readonly ReportEmpresaRow[];
  total: string | null;
  conGanancia: boolean;
  gananciaTotal: string | null;
  comparada: string | null;
  onElegir: Elegir;
}) {
  const numero = "px-3 py-2 text-right tabular-nums";
  const plata = (minor: string | null) =>
    minor === null ? "—" : formatMoneyMinor(minor);
  const Nombre = ({
    texto,
    chico,
    onClick,
  }: {
    texto: string;
    chico?: boolean;
    onClick: () => void;
  }) => (
    <button
      type="button"
      onClick={onClick}
      title={`Ver los reportes de ${texto}`}
      className={`group inline-flex items-center gap-1 text-left hover:text-marca-535 hover:underline ${chico ? "pl-5 text-slate-600" : "font-semibold text-slate-900"}`}
    >
      <span>{texto}</span>
      <ChevronRight
        size={14}
        aria-hidden
        className="text-slate-400 group-hover:text-marca-535"
      />
    </button>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-sm">
        <thead className="bg-slate-50 text-left text-[11px] uppercase text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Empresa</th>
            <th className="px-3 py-2 text-right font-semibold">Ventas netas</th>
            {comparada ? (
              <th
                className="px-3 py-2 text-right font-semibold"
                title={`Contra: ${comparada}`}
              >
                Variación
              </th>
            ) : null}
            {conGanancia ? (
              <th className="px-3 py-2 text-right font-semibold">
                Ganancia est.
              </th>
            ) : null}
            <th className="px-3 py-2 text-right font-semibold">Ventas</th>
            <th className="px-3 py-2 text-right font-semibold">
              Ticket promedio
            </th>
            <th className="px-3 py-2 text-right font-semibold">%</th>
          </tr>
        </thead>
        {empresas.map((empresa, indice) => (
          <tbody key={empresa.id}>
            <tr
              className="reportes-fila border-t border-slate-200"
              style={{ "--fila": indice } as CSSProperties}
            >
              <td className="px-3 py-2">
                <Nombre
                  texto={empresa.name}
                  onClick={() => onElegir(empresa.id)}
                />
              </td>
              <td className={`${numero} font-semibold`}>
                {plata(empresa.netSalesMinor)}
              </td>
              {comparada ? (
                <td
                  className={`${numero} ${
                    empresa.changePct === null || empresa.changePct === 0
                      ? "text-slate-500"
                      : empresa.changePct > 0
                        ? "text-emerald-700"
                        : "text-rose-600"
                  }`}
                >
                  {variacion(empresa.changePct)}
                </td>
              ) : null}
              {conGanancia ? (
                <td className={numero}>{plata(empresa.grossProfitMinor)}</td>
              ) : null}
              <td className={numero}>
                {empresa.tickets.toLocaleString("es-AR")}
              </td>
              <td className={numero}>{plata(empresa.averageTicketMinor)}</td>
              <td className={`${numero} text-slate-500`}>
                {empresa.sharePct?.toLocaleString("es-AR") ?? "—"}
              </td>
            </tr>
            {/* Con una sola sucursal el renglón repetiría la empresa. */}
            {empresa.branches.length > 1
              ? empresa.branches.map((sucursal) => (
                  <tr key={sucursal.id} className="text-[13px] text-slate-600">
                    <td className="px-3 py-1.5">
                      <Nombre
                        chico
                        texto={sucursal.name}
                        onClick={() => onElegir(empresa.id, sucursal.id)}
                      />
                    </td>
                    <td className={numero}>{plata(sucursal.netSalesMinor)}</td>
                    {comparada ? <td /> : null}
                    {conGanancia ? (
                      <td className={numero}>
                        {plata(sucursal.grossProfitMinor)}
                      </td>
                    ) : null}
                    <td className={numero}>
                      {sucursal.tickets.toLocaleString("es-AR")}
                    </td>
                    <td />
                    <td />
                  </tr>
                ))
              : null}
          </tbody>
        ))}
        {empresas.length > 1 ? (
          <tfoot>
            <tr className="border-t border-marca-908 bg-teal-50 font-semibold">
              <td className="px-3 py-2">Total</td>
              <td className={numero}>{plata(total)}</td>
              {comparada ? <td /> : null}
              {conGanancia ? (
                <td className={numero}>{plata(gananciaTotal)}</td>
              ) : null}
              <td className={numero}>
                {empresas
                  .reduce((suma, { tickets }) => suma + tickets, 0)
                  .toLocaleString("es-AR")}
              </td>
              <td />
              <td className={numero}>100</td>
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
