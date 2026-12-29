import { useState, type ReactElement } from "react";
import { Layers, Palette, Percent } from "lucide-react";
import type {
  ReportFamilySales,
  ReportProfitRow,
  ReportVariantGroup,
  ReportVariantSales,
} from "@gestion/contracts";
import { rankingOption } from "./lib/report-charts";
import { formatPercent } from "./lib/report-charts-tabs";
import { formatMoneyMinor } from "./lib/report-format";
import { columnasDeMargen } from "./report-columnas-margen";
import {
  ReportPanel,
  ReportPanelChart,
  ReportSegmented,
  ReportTable,
  type ReportColumn,
} from "./report-panel";

/**
 * Familias, talles y colores (SISTEMA-201), para todos los rubros. Se ven sólo
 * si la API los mandó.
 */

const numero = (value: number) => value.toLocaleString("es-AR");
const variacion = (value: number | null) =>
  value === null
    ? "—"
    : `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`;
const tono = (value: number | null) =>
  value === null || value === 0
    ? "text-slate-500"
    : value > 0
      ? "text-emerald-700"
      : "text-rose-600";

const columnaDeVariacion = <T extends { changePct: number | null }>(
  comparisonLabel: string | null,
): ReportColumn<T>[] =>
  comparisonLabel
    ? [
        {
          label: `vs ${comparisonLabel.toLowerCase()}`,
          numeric: true,
          render: (row) => variacion(row.changePct),
          tone: (row) => tono(row.changePct),
        },
      ]
    : [];

/** Cada familia: cuánto vende y si trae otras compras. */
export function PanelFamilias({
  rows,
  comparisonLabel,
  animar,
}: {
  rows: readonly ReportFamilySales[];
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Ventas por familia"
      matiz="violeta"
      icon={<Layers size={16} aria-hidden />}
      hint="Cada categoría principal con sus subcategorías. «Llevan algo más»: de los tickets con esa familia, cuántos suman otra. Las que más arrastran conviene tenerlas siempre y a la vista."
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id ?? "sin-categoria"}
        empty="Sin ventas de productos en el período."
        minWidth={820}
        columns={[
          { label: "Familia", render: (row) => row.name },
          {
            label: "Venta neta",
            numeric: true,
            render: (row) => formatMoneyMinor(row.amountMinor),
          },
          {
            label: "Parte",
            numeric: true,
            render: (row) => formatPercent(row.sharePct),
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          {
            label: "Tickets",
            numeric: true,
            render: (row) => numero(row.tickets),
          },
          {
            label: "Llevan algo más",
            numeric: true,
            render: (row) => formatPercent(row.withOthersPct),
          },
          {
            label: "Ticket promedio",
            numeric: true,
            render: (row) =>
              row.averageTicketMinor === null
                ? "—"
                : formatMoneyMinor(row.averageTicketMinor),
          },
          ...columnaDeVariacion<ReportFamilySales>(comparisonLabel),
        ]}
      />
    </ReportPanel>
  );
}

/** Cuál se mira: si el elegido ya no está (otro período), el primero. */
function useGrupo<T>(groups: readonly ReportVariantGroup<T>[]) {
  const [elegido, setElegido] = useState<string>();
  const grupo = groups.find(({ id }) => id === elegido) ?? groups[0]!;
  const selector =
    groups.length > 1 ? (
      <ReportSegmented
        label="Ver por"
        value={grupo.id as string}
        options={groups.map(({ id, name }) => ({
          id: id as string,
          label: name,
        }))}
        onChange={setElegido}
      />
    ) : undefined;
  return { grupo, selector };
}

/** Todavía no se vendió nada con talle ni color: el panel se ve igual. */
const SIN_GRUPOS: readonly ReportVariantGroup<ReportVariantSales>[] = [
  { id: "SIZE", name: "Talles", rows: [] },
];

/** Qué talles y colores se venden, para saber cuáles reponer. */
export function PanelTallesYColores({
  groups,
  comparisonLabel,
  animar,
}: {
  groups: readonly ReportVariantGroup<ReportVariantSales>[];
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  const { grupo, selector } = useGrupo(groups.length ? groups : SIN_GRUPOS);
  return (
    <ReportPanel
      animar={animar}
      title="Qué talles y colores se venden"
      matiz="cian"
      icon={<Palette size={16} aria-hidden />}
      hint="Unidades netas de devoluciones, para armar el próximo pedido. El talle de un pañal sale del nombre del producto («… XG x 48»); si el nombre no lo dice, no entra."
      action={selector}
    >
      <p className="mb-2 text-xs font-semibold text-slate-700">{grupo.name}</p>
      <div
        className={
          grupo.rows.length ? "grid gap-5 xl:grid-cols-[1fr_1.4fr]" : ""
        }
      >
        {grupo.rows.length ? (
          <ReportPanelChart
            tipo="barras"
            option={rankingOption(
              grupo.rows.slice(0, 10).map((row) => ({
                name: row.name,
                value: row.units,
                share: row.sharePct,
              })),
              "units",
            )}
            label={`${grupo.name} más vendidos`}
            height={Math.max(160, Math.min(10, grupo.rows.length) * 34)}
          />
        ) : null}
        <ReportTable
          rows={grupo.rows}
          rowKey={(row) => row.id}
          empty="Sin ventas en el período."
          minWidth={520}
          columns={[
            { label: grupo.name, render: (row) => row.name },
            {
              label: "Unidades",
              numeric: true,
              render: (row) => numero(row.units),
            },
            {
              label: "Parte",
              numeric: true,
              render: (row) => formatPercent(row.sharePct),
            },
            {
              label: "Venta neta",
              numeric: true,
              render: (row) => formatMoneyMinor(row.amountMinor),
            },
            ...columnaDeVariacion<ReportVariantSales>(comparisonLabel),
          ]}
        />
      </div>
    </ReportPanel>
  );
}

/** Ganancia y margen por familia, talle o color. */
export function PanelMargenDeTienda({
  families,
  variants,
  target,
  animar,
}: {
  families: readonly ReportProfitRow[];
  variants: readonly ReportVariantGroup<ReportProfitRow>[];
  target: number;
  animar: boolean;
}): ReactElement {
  const { grupo, selector } = useGrupo<ReportProfitRow>([
    { id: "FAMILY" as never, name: "Familias", rows: [...families] },
    ...variants,
  ]);
  return (
    <ReportPanel
      animar={animar}
      title="Margen por familia, talle y color"
      matiz="esmeralda"
      icon={<Percent size={16} aria-hidden />}
      hint={`Ganancia estimada con el costo del lote. En rojo, debajo del objetivo de ${target} %. Una familia que deja poco puede convenir igual si trae otras compras: miralo en Ventas.`}
      action={selector}
    >
      <ReportTable
        rows={grupo.rows}
        rowKey={(row) => row.id ?? "sin-categoria"}
        empty="Sin ventas con costo en el período."
        minWidth={720}
        columns={columnasDeMargen<ReportProfitRow>(grupo.name, target)}
      />
    </ReportPanel>
  );
}
