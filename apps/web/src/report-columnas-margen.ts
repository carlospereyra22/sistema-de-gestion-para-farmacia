import type { ReportProfitRow } from "@gestion/contracts";
import { formatPercent } from "./lib/report-charts-tabs";
import { formatMoneyMinor } from "./lib/report-format";
import type { ReportColumn } from "./report-panel";

/** Venta, costo, ganancia y margen: las mismas columnas en cada tabla. */
export const columnasDeMargen = <T extends ReportProfitRow>(
  nombre: string,
  objetivo: number,
): ReportColumn<T>[] => [
  { label: nombre, render: (row) => row.name },
  {
    label: "Ventas con costo",
    numeric: true,
    render: (row) => formatMoneyMinor(row.netSalesMinor),
  },
  {
    label: "Costo",
    numeric: true,
    render: (row) => formatMoneyMinor(row.costMinor),
  },
  {
    label: "Ganancia",
    numeric: true,
    render: (row) => formatMoneyMinor(row.profitMinor),
    tone: (row) => (row.profitMinor.startsWith("-") ? "text-rose-600" : ""),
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
  {
    label: "Unidades",
    numeric: true,
    render: (row) => row.units.toLocaleString("es-AR"),
  },
];
