import { useMemo, useState, type ReactElement, type ReactNode } from "react";
import {
  AlertTriangle,
  Boxes,
  Building2,
  ClipboardList,
  FileText,
  HandCoins,
  PackageX,
  Scale,
  TrendingDown,
  TrendingUp,
  Truck,
  UserRound,
  Users,
} from "lucide-react";
import { IconoLaboratorio } from "./icono-laboratorio";
import type {
  ReportBelowCost,
  ReportBreakdownItem,
  ReportCustomerChange,
  ReportCustomerProfile,
  ReportDocumentSplit,
  ReportLaboratoryProducts,
  ReportLaboratorySalesRow,
  ReportOrders,
  ReportOverstock,
  ReportPaymentBehaviour,
  ReportProductRankingRow,
  ReportProfitRow,
  ReportStockLaboratoryRow,
  ReportSupplierDetailRow,
  ReportSupplierPrices,
  ReportTrendUnit,
} from "@gestion/contracts";
import { rankingOption } from "./lib/report-charts";
import { formatPercent, stackedColumnsOption } from "./lib/report-charts-tabs";
import { reportCategorical, reportStatus } from "./lib/report-chart-theme";
import { formatMoneyMinor } from "./lib/report-format";
import {
  ReportDetailWindow,
  ReportPanel,
  ReportPanelChart,
  ReportSegmented,
  ReportTable,
  type ReportColumn,
} from "./report-panel";
import { ReportSection, ReportStackedBar, ReportStat } from "./report-visuals";
import { useTextosDelRubro } from "./lib/empresas";

/**
 * Detalle de cada pestaña de Reportes (SISTEMA-137, de DRO-48 de la
 * droguería; pedido del usuario: «más detalles pero con datos importantes de
 * la farmacia»): pedidos de preventa, laboratorios, factura o comprobante
 * interno, margen por cliente, ventas a pérdida, sobrestock, faltantes,
 * proveedores y plazos de pago. Cada pieza se muestra sólo si la API la mandó.
 */

const dinero = (minor: string | null | undefined) =>
  minor === null || minor === undefined ? "—" : formatMoneyMinor(minor);
const numero = (value: number | null | undefined, digits = 0) =>
  value === null || value === undefined
    ? "—"
    : value.toLocaleString("es-AR", { maximumFractionDigits: digits });
const dias = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${numero(value, 1)} días`;
const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("es-AR") : "—";
const variacion = (value: number | null) =>
  value === null
    ? "—"
    : `${value > 0 ? "+" : value < 0 ? "−" : ""}${numero(Math.abs(value), 1)} %`;
const tonoVariacion = (value: number | null) =>
  value === null || value === 0
    ? "text-slate-500"
    : value > 0
      ? "text-emerald-700"
      : "text-rose-600";
const esNegativo = (minor: string) => minor.startsWith("-");

/* ------------------------------- Ventas ------------------------------- */

/** Pedidos de preventa: totales, preventistas, estado y entregas. */
export function SeccionPedidos({
  orders,
  comparisonLabel,
  animar,
}: {
  orders: ReportOrders;
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  const { totals, delivery } = orders;
  const anterior =
    comparisonLabel && totals.previousOrders !== null
      ? `${numero(totals.previousOrders)} en ${comparisonLabel.toLowerCase()}`
      : undefined;
  return (
    <ReportSection
      icon={<ClipboardList size={18} aria-hidden />}
      title="Pedidos de preventa"
      description="Pedidos que tomaron los preventistas en el período. Los cancelados no suman al importe."
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportStat
          label="Pedidos"
          value={numero(totals.orders)}
          detail={anterior}
        />
        <ReportStat
          label="Importe pedido"
          value={dinero(totals.amountMinor)}
          detail={
            comparisonLabel && totals.previousAmountMinor !== null
              ? `${dinero(totals.previousAmountMinor)} en ${comparisonLabel.toLowerCase()}`
              : undefined
          }
        />
        <ReportStat
          label="Pedido promedio"
          value={dinero(totals.averageMinor)}
          detail={`${numero(totals.customers)} clientes pidieron`}
        />
        <ReportStat
          label="Días hasta la entrega"
          value={dias(delivery.averageDays)}
          detail={`${numero(delivery.delivered)} pedidos entregados · ${dinero(delivery.cancelledAmountMinor)} cancelado`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <ReportPanel
          animar={animar}
          orden={0}
          title="Por preventista"
          icon={<UserRound size={16} aria-hidden />}
          hint="Pedidos, importe y clientes atendidos por cada preventista."
        >
          <ReportTable
            rows={orders.bySeller}
            rowKey={(row) => row.id ?? "sin-preventista"}
            empty="Sin pedidos en el período"
            minWidth={760}
            columns={[
              { label: "Preventista", render: (row) => row.name },
              {
                label: "Pedidos",
                numeric: true,
                render: (row) => numero(row.orders),
              },
              {
                label: "Importe",
                numeric: true,
                render: (row) => dinero(row.amountMinor),
              },
              {
                label: "Part.",
                numeric: true,
                render: (row) => formatPercent(row.sharePct),
              },
              {
                label: "Promedio",
                numeric: true,
                render: (row) => dinero(row.averageMinor),
              },
              {
                label: "Clientes",
                numeric: true,
                render: (row) => numero(row.customers),
              },
              {
                label: "Entregados",
                numeric: true,
                render: (row) => numero(row.delivered),
              },
              {
                label: "Cancelados",
                numeric: true,
                render: (row) => numero(row.cancelled),
                tone: (row) => (row.cancelled ? "text-rose-600" : ""),
              },
            ]}
          />
        </ReportPanel>
        <ReportPanel
          animar={animar}
          orden={1}
          title="En qué estado están"
          icon={<Truck size={16} aria-hidden />}
          hint="Estado de hoy de los pedidos cargados en el período."
        >
          <ReportStackedBar
            label="Pedidos por estado"
            unit="pedidos"
            parts={orders.byStatus.map((row) => ({
              id: row.id,
              label: row.name,
              value: row.orders,
              color: {
                PENDING: reportStatus.warn,
                IN_DELIVERY: reportStatus.alert,
                DELIVERED: reportStatus.good,
                CANCELLED: reportStatus.neutral,
              }[row.id],
              detail: dinero(row.amountMinor),
            }))}
          />
        </ReportPanel>
      </div>
    </ReportSection>
  );
}

/** Ventas por laboratorio con la variación contra el período comparado. */
export function PanelVentasPorLaboratorio({
  rows,
  comparisonLabel,
  animar,
}: {
  rows: readonly ReportLaboratorySalesRow[];
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  const option = useMemo(
    () =>
      rankingOption(
        rows.slice(0, 10).map((row) => ({
          name: row.name,
          value: Number(row.value),
          share: row.sharePct,
        })),
        "money",
      ),
    [rows],
  );
  return (
    <ReportPanel
      animar={animar}
      title={t("Ventas por laboratorio")}
      icon={<IconoLaboratorio size={16} aria-hidden />}
      hint={t(
        "Ventas netas de devoluciones de los productos de cada laboratorio.",
      )}
    >
      <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
        <ReportPanelChart
          tipo="barras"
          option={option}
          label={t("Laboratorios más vendidos")}
          height={Math.max(180, Math.min(10, rows.length) * 34)}
        />
        <ReportTable
          rows={rows}
          rowKey={(row) => row.id ?? "sin-laboratorio"}
          empty="Sin ventas de productos"
          minWidth={620}
          columns={[
            { label: t("Laboratorio"), render: (row) => row.name },
            {
              label: "Ventas",
              numeric: true,
              render: (row) => dinero(row.value),
            },
            {
              label: "Part.",
              numeric: true,
              render: (row) => formatPercent(row.sharePct),
            },
            {
              label: "Unidades",
              numeric: true,
              render: (row) => numero(row.units),
            },
            {
              label: "Productos",
              numeric: true,
              render: (row) => numero(row.products),
            },
            ...(comparisonLabel
              ? [
                  {
                    label: "Variación",
                    numeric: true,
                    render: (row: ReportLaboratorySalesRow) =>
                      variacion(row.changePct),
                    tone: (row: ReportLaboratorySalesRow) =>
                      tonoVariacion(row.changePct),
                  },
                ]
              : []),
          ]}
        />
      </div>
    </ReportPanel>
  );
}

/** Con factura C o sólo comprobante interno: parte del total y evolución. */
export function PanelComprobantes({
  documents,
  trend,
  unit,
  animar,
}: {
  documents: readonly ReportDocumentSplit[];
  trend: readonly {
    bucket: string;
    invoiceMinor: string;
    internalMinor: string;
  }[];
  unit: ReportTrendUnit;
  animar: boolean;
}): ReactElement {
  const option = useMemo(
    () =>
      stackedColumnsOption(
        trend.map((row) => row.bucket),
        unit,
        [
          {
            id: "factura",
            name: "Con factura",
            color: reportCategorical[1],
            values: trend.map((row) => Number(row.invoiceMinor)),
          },
          {
            id: "interno",
            name: "Comprobante interno",
            color: reportCategorical[2],
            values: trend.map((row) => Number(row.internalMinor)),
          },
        ],
      ),
    [trend, unit],
  );
  return (
    <ReportPanel
      animar={animar}
      title="Con factura o comprobante interno"
      icon={<FileText size={16} aria-hidden />}
      hint="Lo vendido según el comprobante de cada venta: factura de ARCA o sólo el comprobante interno."
    >
      <div className="grid gap-5 xl:grid-cols-[1fr_1.6fr]">
        <div className="space-y-3">
          <ReportStackedBar
            label="Ventas por comprobante"
            unit="ventas"
            parts={documents.map((row, index) => ({
              id: row.id,
              label: row.name,
              value: row.tickets,
              color: index ? reportCategorical[2] : reportCategorical[1],
              detail: `${dinero(row.amountMinor)} · ${formatPercent(row.sharePct)} de lo facturado`,
            }))}
          />
        </div>
        <ReportPanelChart
          tipo="barras"
          option={option}
          label="Evolución de lo vendido con factura y con comprobante interno"
          height={240}
        />
      </div>
    </ReportPanel>
  );
}

/* ---------------------------- Rentabilidad ---------------------------- */

const columnasDeMargen = <T extends ReportProfitRow>(
  nombre: string,
  objetivo: number,
): ReportColumn<T>[] => [
  { label: nombre, render: (row) => row.name },
  {
    label: "Ventas con costo",
    numeric: true,
    render: (row) => dinero(row.netSalesMinor),
  },
  { label: "Costo", numeric: true, render: (row) => dinero(row.costMinor) },
  {
    label: "Ganancia",
    numeric: true,
    render: (row) => dinero(row.profitMinor),
    tone: (row) => (esNegativo(row.profitMinor) ? "text-rose-600" : ""),
  },
  {
    label: "Margen",
    numeric: true,
    render: (row) => formatPercent(row.marginPct),
    tone: (row) =>
      row.marginPct !== null && row.marginPct < objetivo
        ? "text-rose-600 font-semibold"
        : "",
  },
  { label: "Unidades", numeric: true, render: (row) => numero(row.units) },
];

export function PanelMargenPorLaboratorio({
  rows,
  target,
  animar,
}: {
  rows: readonly ReportProfitRow[];
  target: number;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  return (
    <ReportPanel
      animar={animar}
      title={t("Margen por laboratorio")}
      icon={<IconoLaboratorio size={16} aria-hidden />}
      hint={`Ganancia estimada con el costo del lote. En rojo, debajo del objetivo de ${target} %.`}
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id ?? "sin-laboratorio"}
        empty="Sin ventas con costo"
        minWidth={720}
        columns={columnasDeMargen<ReportProfitRow>(t("Laboratorio"), target)}
      />
    </ReportPanel>
  );
}

export function PanelMargenPorCliente({
  rows,
  target,
  animar,
}: {
  rows: readonly (ReportProfitRow & { tickets: number })[];
  target: number;
  animar: boolean;
}): ReactElement {
  const [orden, setOrden] = useState<"ganancia" | "margen">("ganancia");
  const filas = useMemo(
    () =>
      orden === "ganancia"
        ? rows
        : [...rows]
            .filter((row) => row.marginPct !== null)
            .sort((a, b) => a.marginPct! - b.marginPct!),
    [rows, orden],
  );
  return (
    <ReportPanel
      animar={animar}
      title="Ganancia por cliente"
      icon={<Users size={16} aria-hidden />}
      hint="Cuánto deja cada cliente identificado (las ventas a consumidor final no entran). Con «Menor margen» primero los que compran más barato (listas de precios u ofertas)."
      action={
        <ReportSegmented
          label="Ordenar clientes por"
          value={orden}
          options={[
            { id: "ganancia", label: "Mayor ganancia" },
            { id: "margen", label: "Menor margen" },
          ]}
          onChange={setOrden}
        />
      }
    >
      <ReportTable
        rows={filas}
        rowKey={(row) => row.id ?? row.name}
        empty="Sin ventas a clientes identificados"
        minWidth={860}
        columns={[
          ...columnasDeMargen<ReportProfitRow & { tickets: number }>(
            "Cliente",
            target,
          ),
          {
            label: "Compras",
            numeric: true,
            render: (row) => numero(row.tickets),
          },
          {
            label: "Ganancia por compra",
            numeric: true,
            render: (row) =>
              row.tickets
                ? dinero(
                    (BigInt(row.profitMinor) / BigInt(row.tickets)).toString(),
                  )
                : "—",
          },
        ]}
      />
    </ReportPanel>
  );
}

export function PanelDebajoDelCosto({
  data,
  animar,
}: {
  data: ReportBelowCost;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Vendido debajo del costo"
      icon={<AlertTriangle size={16} aria-hidden />}
      hint="Renglones cuyo precio final quedó por debajo del costo del lote. Revisá ofertas, descuentos y precios de lista."
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <ReportStat
          label="Pérdida"
          value={dinero(data.lossMinor)}
          tone={data.lines ? "bad" : "good"}
        />
        <ReportStat label="Renglones" value={numero(data.lines)} />
        <ReportStat label="Unidades" value={numero(data.units)} />
      </div>
      <ReportTable
        rows={data.rows}
        rowKey={(row) => row.id}
        empty="Nada se vendió debajo del costo en el período."
        minWidth={860}
        columns={[
          { label: "Fecha", render: (row) => fecha(row.soldAt) },
          { label: "Producto", render: (row) => row.product },
          { label: "Cliente", render: (row) => row.customer ?? "—" },
          {
            label: "Cantidad",
            numeric: true,
            render: (row) => numero(row.quantity),
          },
          {
            label: "Precio",
            numeric: true,
            render: (row) => dinero(row.unitPriceMinor),
          },
          {
            label: "Costo",
            numeric: true,
            render: (row) => dinero(row.unitCostMinor),
          },
          {
            label: "Pérdida",
            numeric: true,
            render: (row) => dinero(row.lossMinor),
            tone: () => "text-rose-600 font-semibold",
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ------------------------------ Productos ----------------------------- */

/** Laboratorios con sus productos: la fila abre los más vendidos de cada uno. */
export function PanelLaboratoriosConProductos({
  rows,
  comparisonLabel,
  animar,
}: {
  rows: readonly ReportLaboratoryProducts[];
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  const [abierto, setAbierto] = useState<ReportLaboratoryProducts | null>(null);
  const enAlza = comparisonLabel
    ? rows
        .filter((row) => row.changePct !== null)
        .slice()
        .sort((a, b) => b.changePct! - a.changePct!)
    : [];
  return (
    <ReportPanel
      animar={animar}
      title={t("Laboratorios y sus productos")}
      icon={<IconoLaboratorio size={16} aria-hidden />}
      hint={t("Tocá un laboratorio para ver sus productos más vendidos.")}
    >
      {comparisonLabel && enAlza.length ? (
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <ReportStat
            label={t("Laboratorio que más creció")}
            value={enAlza[0]!.name}
            tone="good"
            detail={`${variacion(enAlza[0]!.changePct)} contra ${comparisonLabel.toLowerCase()}`}
          />
          <ReportStat
            label={t("Laboratorio que más cayó")}
            value={enAlza[enAlza.length - 1]!.name}
            tone={
              (enAlza[enAlza.length - 1]!.changePct ?? 0) < 0
                ? "bad"
                : "neutral"
            }
            detail={`${variacion(enAlza[enAlza.length - 1]!.changePct)} contra ${comparisonLabel.toLowerCase()}`}
          />
        </div>
      ) : null}
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id ?? "sin-laboratorio"}
        empty="Sin ventas de productos"
        minWidth={680}
        columns={[
          {
            label: t("Laboratorio"),
            render: (row) => (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setAbierto(row)}
                className="font-medium text-marca-535 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                {row.name}
              </button>
            ),
          },
          {
            label: "Ventas",
            numeric: true,
            render: (row) => dinero(row.value),
          },
          {
            label: "Part.",
            numeric: true,
            render: (row) => formatPercent(row.sharePct),
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          {
            label: "Productos",
            numeric: true,
            render: (row) => numero(row.products),
          },
          ...(comparisonLabel
            ? [
                {
                  label: "Variación",
                  numeric: true,
                  render: (row: ReportLaboratoryProducts) =>
                    variacion(row.changePct),
                  tone: (row: ReportLaboratoryProducts) =>
                    tonoVariacion(row.changePct),
                },
              ]
            : []),
        ]}
      />
      {abierto ? (
        <ReportDetailWindow
          title={abierto.name}
          subtitle={`${dinero(abierto.value)} en ventas · ${numero(abierto.products)} productos vendidos`}
          icon={<IconoLaboratorio size={18} aria-hidden />}
          onClose={() => setAbierto(null)}
        >
          <ReportTable
            rows={abierto.top}
            rowKey={(row) => row.id}
            empty="Sin productos"
            columns={[
              { label: "Producto", render: (row) => row.name },
              {
                label: "Unidades",
                numeric: true,
                render: (row) => numero(row.units),
              },
              {
                label: "Ventas",
                numeric: true,
                render: (row) => dinero(row.value),
              },
            ]}
          />
        </ReportDetailWindow>
      ) : null}
    </ReportPanel>
  );
}

/** Todos los productos vendidos, con laboratorio, clase ABC y variación. */
export function PanelRankingDeProductos({
  rows,
  comparisonLabel,
  animar,
}: {
  rows: readonly ReportProductRankingRow[];
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  const [clase, setClase] = useState<"todos" | "A" | "B" | "C">("todos");
  const filas =
    clase === "todos" ? rows : rows.filter((row) => row.abc === clase);
  const conGanancia = rows.some((row) => row.profitMinor !== null);
  return (
    <ReportPanel
      animar={animar}
      title="Todos los productos vendidos"
      icon={<Boxes size={16} aria-hidden />}
      hint="De mayor a menor venta. A: hacen el 80 % de la venta; B: hasta el 95 %; C: el resto."
      action={
        <ReportSegmented
          label="Mostrar clase"
          value={clase}
          options={[
            { id: "todos", label: `Todos (${rows.length})` },
            { id: "A", label: "A" },
            { id: "B", label: "B" },
            { id: "C", label: "C" },
          ]}
          onChange={setClase}
        />
      }
    >
      <ReportTable
        rows={filas}
        rowKey={(row) => row.id}
        empty="Sin productos en esta clase"
        minWidth={1040}
        columns={[
          { label: "Producto", render: (row) => row.name },
          { label: t("Laboratorio"), render: (row) => row.laboratory ?? "—" },
          { label: "Clase", render: (row) => row.abc },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          ...(comparisonLabel
            ? [
                {
                  label: "Antes",
                  numeric: true,
                  render: (row: ReportProductRankingRow) =>
                    numero(row.previousUnits),
                },
              ]
            : []),
          {
            label: "Ventas",
            numeric: true,
            render: (row) => dinero(row.netSalesMinor),
          },
          {
            label: "Part.",
            numeric: true,
            render: (row) => formatPercent(row.sharePct),
          },
          ...(conGanancia
            ? [
                {
                  label: "Margen",
                  numeric: true,
                  render: (row: ReportProductRankingRow) =>
                    formatPercent(row.marginPct),
                },
              ]
            : []),
          { label: "Stock", numeric: true, render: (row) => numero(row.stock) },
        ]}
      />
    </ReportPanel>
  );
}

/* ----------------------------- Inventario ----------------------------- */

export function PanelStockPorLaboratorio({
  rows,
  showsValue,
  expiryWindowDays,
  animar,
}: {
  rows: readonly ReportStockLaboratoryRow[];
  showsValue: boolean;
  expiryWindowDays: number;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  return (
    <ReportPanel
      animar={animar}
      title={t("Stock por laboratorio")}
      icon={<IconoLaboratorio size={16} aria-hidden />}
      hint={`Stock vendible, cuántos días dura con la venta de los últimos 30 días y lo que vence en ${expiryWindowDays} días (o ya venció).`}
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id ?? "sin-laboratorio"}
        empty="Sin stock"
        minWidth={820}
        columns={[
          { label: t("Laboratorio"), render: (row) => row.name },
          {
            label: "Productos",
            numeric: true,
            render: (row) => numero(row.products),
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          ...(showsValue
            ? [
                {
                  label: "Capital",
                  numeric: true,
                  render: (row: ReportStockLaboratoryRow) =>
                    dinero(row.valueMinor),
                },
              ]
            : []),
          {
            label: "Días de stock",
            numeric: true,
            render: (row) =>
              row.days === null ? "Sin ventas" : numero(row.days),
            tone: (row) =>
              row.days === null || row.days > 120 ? "text-amber-700" : "",
          },
          {
            label: "Por vencer",
            numeric: true,
            render: (row) =>
              row.expiringUnits
                ? `${numero(row.expiringUnits)} u.${showsValue ? ` · ${dinero(row.expiringValueMinor)}` : ""}`
                : "—",
            tone: (row) => (row.expiringUnits ? "text-rose-600" : ""),
          },
        ]}
      />
    </ReportPanel>
  );
}

export function PanelStockPorSucursal({
  rows,
  animar,
}: {
  rows: readonly {
    id: string;
    name: string;
    products: number;
    units: number;
    valueMinor: string | null;
  }[];
  animar: boolean;
}): ReactElement {
  const conValor = rows.some((row) => row.valueMinor !== null);
  return (
    <ReportPanel
      animar={animar}
      title="Stock por sucursal"
      icon={<Building2 size={16} aria-hidden />}
      hint="Stock vendible de cada depósito."
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id}
        empty="Sin sucursales"
        minWidth={480}
        columns={[
          { label: "Sucursal", render: (row) => row.name },
          {
            label: "Productos",
            numeric: true,
            render: (row) => numero(row.products),
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          ...(conValor
            ? [
                {
                  label: "Capital",
                  numeric: true,
                  render: (row: { valueMinor: string | null }) =>
                    dinero(row.valueMinor),
                },
              ]
            : []),
        ]}
      />
    </ReportPanel>
  );
}

export function PanelSobrestock({
  data,
  animar,
}: {
  data: ReportOverstock;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  return (
    <ReportPanel
      animar={animar}
      title="Sobrestock"
      icon={<Scale size={16} aria-hidden />}
      hint={`Productos con más stock que el que se vende en ${data.days} días (venta de los últimos 30). Lo que sobra es plata parada: frená la compra o armá una oferta.`}
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <ReportStat label="Productos" value={numero(data.products)} />
        <ReportStat label="Unidades de más" value={numero(data.excessUnits)} />
        {data.excessValueMinor !== null ? (
          <ReportStat
            label="Capital de más"
            value={dinero(data.excessValueMinor)}
            tone={data.products ? "bad" : "neutral"}
          />
        ) : null}
      </div>
      <ReportTable
        rows={data.rows}
        rowKey={(row) => row.id}
        empty="No hay productos con stock de más."
        minWidth={880}
        columns={[
          { label: "Producto", render: (row) => row.name },
          { label: t("Laboratorio"), render: (row) => row.laboratory ?? "—" },
          { label: "Stock", numeric: true, render: (row) => numero(row.stock) },
          {
            label: "Venta diaria",
            numeric: true,
            render: (row) =>
              row.dailyUnits === null
                ? "Sin ventas en 30 días"
                : numero(row.dailyUnits, 1),
          },
          {
            label: "Alcanza para",
            numeric: true,
            render: (row) =>
              row.coverageDays === null
                ? "—"
                : `${numero(row.coverageDays)} días`,
          },
          {
            label: "Sobran",
            numeric: true,
            render: (row) => `${numero(row.excessUnits)} u.`,
            tone: () => "font-semibold text-amber-700",
          },
          ...(data.excessValueMinor !== null
            ? [
                {
                  label: "Capital de más",
                  numeric: true,
                  render: (row: ReportOverstock["rows"][number]) =>
                    dinero(row.excessValueMinor),
                },
              ]
            : []),
        ]}
      />
    </ReportPanel>
  );
}

export function PanelFaltantes({
  rows,
  animar,
}: {
  rows: readonly {
    id: string;
    name: string;
    laboratory: string | null;
    soldLast90: number;
    dailyUnits: number | null;
    lastSaleAt: string | null;
  }[];
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  return (
    <ReportPanel
      animar={animar}
      title="Faltantes con demanda"
      icon={<PackageX size={16} aria-hidden />}
      hint="Sin stock y vendidos en los últimos 90 días: cada día sin reponer es venta que se pierde. Los que más se venden, primero."
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id}
        empty="No falta nada de lo que se vende."
        minWidth={680}
        columns={[
          { label: "Producto", render: (row) => row.name },
          { label: t("Laboratorio"), render: (row) => row.laboratory ?? "—" },
          {
            label: "Vendido en 90 días",
            numeric: true,
            render: (row) => `${numero(row.soldLast90)} u.`,
          },
          {
            label: "Venta diaria",
            numeric: true,
            render: (row) => numero(row.dailyUnits, 1),
          },
          { label: "Última venta", render: (row) => fecha(row.lastSaleAt) },
        ]}
      />
    </ReportPanel>
  );
}

/* ------------------------------- Compras ------------------------------ */

export function PanelDetalleDeProveedores({
  rows,
  animar,
}: {
  rows: readonly ReportSupplierDetailRow[];
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Detalle por proveedor"
      icon={<Truck size={16} aria-hidden />}
      hint="Lo recibido y lo facturado en el período, y lo que se le debe hoy a cada uno."
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id}
        empty="Sin movimientos con proveedores"
        minWidth={980}
        columns={[
          { label: "Proveedor", render: (row) => row.name },
          {
            label: "Recepciones",
            numeric: true,
            render: (row) => numero(row.receipts),
          },
          {
            label: "Productos",
            numeric: true,
            render: (row) => numero(row.products),
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          {
            label: "Recibido",
            numeric: true,
            render: (row) => dinero(row.receivedMinor),
          },
          {
            label: "Part.",
            numeric: true,
            render: (row) => formatPercent(row.sharePct),
          },
          {
            label: "Facturado",
            numeric: true,
            render: (row) => dinero(row.invoicedMinor),
          },
          {
            label: "Deuda",
            numeric: true,
            render: (row) => dinero(row.balanceMinor),
          },
          {
            label: "Vencido",
            numeric: true,
            render: (row) => dinero(row.overdueMinor),
            tone: (row) =>
              row.overdueMinor !== "0" ? "text-rose-600 font-semibold" : "",
          },
        ]}
      />
    </ReportPanel>
  );
}

export function PanelComprasPorLaboratorio({
  rows,
  animar,
}: {
  rows: readonly ReportBreakdownItem[];
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  const option = useMemo(
    () =>
      rankingOption(
        rows.slice(0, 12).map((row) => ({
          name: row.name,
          value: Number(row.value),
          share: row.sharePct,
        })),
        "money",
      ),
    [rows],
  );
  return (
    <ReportPanel
      animar={animar}
      title={t("Compras por laboratorio")}
      icon={<IconoLaboratorio size={16} aria-hidden />}
      hint={t(
        "Lo recibido (cantidad × costo) de los productos de cada laboratorio.",
      )}
    >
      <ReportPanelChart
        tipo="barras"
        option={option}
        label={t("Compras por laboratorio")}
        height={Math.max(180, Math.min(12, rows.length) * 32)}
      />
    </ReportPanel>
  );
}

export function PanelPreciosPorProveedor({
  data,
  animar,
}: {
  data: ReportSupplierPrices;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="¿A quién conviene comprarle?"
      icon={<Scale size={16} aria-hidden />}
      hint="Productos recibidos de 2 o más proveedores en el período: costo promedio de cada uno y lo que se pagó de más por no comprarle todo al más barato."
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <ReportStat
          label="Pagado de más"
          value={dinero(data.extraMinor)}
          tone={data.extraMinor !== "0" ? "bad" : "good"}
        />
        <ReportStat
          label="Productos con varios proveedores"
          value={numero(data.rows.length)}
        />
      </div>
      <ReportTable
        rows={data.rows}
        rowKey={(row) => row.id}
        empty="Ningún producto se compró a más de un proveedor en el período."
        minWidth={940}
        columns={[
          { label: "Producto", render: (row) => row.name },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          { label: "Más barato", render: (row) => row.bestSupplier },
          {
            label: "Su costo",
            numeric: true,
            render: (row) => dinero(row.bestCostMinor),
          },
          {
            label: "Cada proveedor",
            render: (row) => (
              <span className="text-xs text-slate-600">
                {row.suppliers
                  .map(
                    (proveedor) =>
                      `${proveedor.name}: ${dinero(proveedor.costMinor)} (${numero(proveedor.units)} u.)`,
                  )
                  .join(" · ")}
              </span>
            ),
          },
          {
            label: "De más",
            numeric: true,
            render: (row) => dinero(row.extraMinor),
            tone: (row) =>
              row.extraMinor !== "0" ? "text-rose-600 font-semibold" : "",
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ------------------------ Plazos de pago y cobro ----------------------- */

/** Cuánto se tarda en pagar (a proveedores o de los clientes) y si es a término. */
export function PanelPlazos({
  data,
  title,
  hint,
  party,
  paidLabel,
  icon,
  animar,
}: {
  data: ReportPaymentBehaviour;
  title: string;
  hint: string;
  party: string;
  paidLabel: string;
  icon?: ReactNode;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title={title}
      icon={icon ?? <HandCoins size={16} aria-hidden />}
      hint={hint}
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <ReportStat label={paidLabel} value={dinero(data.paidMinor)} />
        <ReportStat label="Días promedio" value={dias(data.averageDays)} />
        <ReportStat label="Plazo acordado" value={dias(data.agreedDays)} />
        <ReportStat
          label="A término"
          value={formatPercent(data.onTimePct)}
          tone={
            data.onTimePct === null
              ? "neutral"
              : data.onTimePct >= 80
                ? "good"
                : "bad"
          }
        />
        <ReportStat
          label="Pagado tarde"
          value={dinero(data.lateMinor)}
          tone={data.lateMinor !== "0" ? "bad" : "neutral"}
        />
      </div>
      <ReportTable
        rows={data.rows}
        rowKey={(row) => row.id}
        empty="Sin pagos en el período."
        minWidth={760}
        columns={[
          { label: party, render: (row) => row.name },
          {
            label: paidLabel,
            numeric: true,
            render: (row) => dinero(row.paidMinor),
          },
          {
            label: "Días promedio",
            numeric: true,
            render: (row) => numero(row.averageDays, 1),
            tone: (row) =>
              row.agreedDays !== null &&
              row.averageDays !== null &&
              row.averageDays > row.agreedDays
                ? "text-rose-600 font-semibold"
                : "",
          },
          {
            label: "Plazo acordado",
            numeric: true,
            render: (row) => numero(row.agreedDays, 1),
          },
          {
            label: "A término",
            numeric: true,
            render: (row) => formatPercent(row.onTimePct),
            tone: (row) =>
              row.onTimePct !== null && row.onTimePct < 80
                ? "text-rose-600"
                : "",
          },
          {
            label: "Pagado tarde",
            numeric: true,
            render: (row) => dinero(row.lateMinor),
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ------------------------------ Clientes ------------------------------ */

export function PanelCambiosDeClientes({
  rows,
  comparisonLabel,
  animar,
}: {
  rows: readonly ReportCustomerChange[];
  comparisonLabel: string;
  animar: boolean;
}): ReactElement {
  const bajan = rows.filter((row) => esNegativo(row.changeMinor));
  const suben = rows.filter((row) => !esNegativo(row.changeMinor));
  const columnas: ReportColumn<ReportCustomerChange>[] = [
    { label: "Cliente", render: (row) => row.name },
    {
      label: "Ahora",
      numeric: true,
      render: (row) => dinero(row.currentMinor),
    },
    {
      label: "Antes",
      numeric: true,
      render: (row) => dinero(row.previousMinor),
    },
    {
      label: "Diferencia",
      numeric: true,
      render: (row) => dinero(row.changeMinor),
      tone: (row) =>
        esNegativo(row.changeMinor)
          ? "text-rose-600 font-semibold"
          : "text-emerald-700 font-semibold",
    },
    {
      label: "Variación",
      numeric: true,
      render: (row) =>
        row.changePct === null ? "Nueva" : variacion(row.changePct),
    },
    { label: "Última compra", render: (row) => fecha(row.lastPurchaseAt) },
  ];
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ReportPanel
        animar={animar}
        orden={0}
        title="Clientes que compraron menos"
        icon={<TrendingDown size={16} aria-hidden />}
        hint={`Contra ${comparisonLabel.toLowerCase()}. Llamalas antes de perderlas.`}
      >
        <ReportTable
          rows={bajan}
          rowKey={(row) => row.id}
          empty="Ningún cliente compró menos."
          minWidth={640}
          columns={columnas}
        />
      </ReportPanel>
      <ReportPanel
        animar={animar}
        orden={1}
        title="Clientes que compraron más"
        icon={<TrendingUp size={16} aria-hidden />}
        hint={`Contra ${comparisonLabel.toLowerCase()}.`}
      >
        <ReportTable
          rows={suben}
          rowKey={(row) => row.id}
          empty="Ningún cliente compró más."
          minWidth={640}
          columns={columnas}
        />
      </ReportPanel>
    </div>
  );
}

export function PanelPerfilesDeClientes({
  rows,
  animar,
}: {
  rows: readonly ReportCustomerProfile[];
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  const lista = (
    items: readonly { name: string; sharePct: number | null }[],
  ) =>
    items.length ? (
      <span className="block min-w-44 text-xs text-slate-600">
        {items
          .map((item) => `${item.name} (${formatPercent(item.sharePct)})`)
          .join(" · ")}
      </span>
    ) : (
      "—"
    );
  return (
    <ReportPanel
      animar={animar}
      title="Qué compra cada cliente"
      icon={<Users size={16} aria-hidden />}
      hint={t(
        "Las 20 que más compraron: sus laboratorios, categorías y productos principales. Sirve para ofrecerles lo que les falta.",
      )}
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id}
        empty="Sin ventas a clientes identificados"
        minWidth={1280}
        columns={[
          { label: "Cliente", render: (row) => row.name },
          {
            label: "Compró",
            numeric: true,
            render: (row) => dinero(row.amountMinor),
          },
          {
            label: "Compras",
            numeric: true,
            render: (row) => numero(row.tickets),
          },
          {
            label: "Promedio",
            numeric: true,
            render: (row) => dinero(row.averageMinor),
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          { label: "Última", render: (row) => fecha(row.lastPurchaseAt) },
          {
            label: t("Laboratorios"),
            render: (row) => lista(row.laboratories),
          },
          { label: "Categorías", render: (row) => lista(row.categories) },
          {
            label: "Productos",
            render: (row) =>
              row.products.length ? (
                <span className="block min-w-44 text-xs text-slate-600">
                  {row.products
                    .map((item) => `${item.name} (${numero(item.units)})`)
                    .join(" · ")}
                </span>
              ) : (
                "—"
              ),
          },
        ]}
      />
    </ReportPanel>
  );
}
