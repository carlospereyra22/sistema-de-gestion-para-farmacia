import { useMemo, type ReactElement } from "react";
import {
  CalendarX,
  CreditCard,
  Gift,
  Hourglass,
  Percent,
  Pill,
  ShoppingBasket,
  Store,
  Tag,
  TrendingUp,
} from "lucide-react";
import type {
  ReportBasketPair,
  ReportCostByLaboratory,
  ReportCreditStatus,
  ReportCreditUse,
  ReportDiscountImpact,
  ReportExpiryRisk,
  ReportPointsProgram,
  ReportPrescriptionSplit,
  ReportProfitRow,
  ReportPromotions,
  ReportSalesChannel,
  ReportStockLosses,
  ReportTrendUnit,
} from "@gestion/contracts";
import { formatPercent, stackedColumnsOption } from "./lib/report-charts-tabs";
import { reportCategorical } from "./lib/report-chart-theme";
import { formatMoneyMinor } from "./lib/report-format";
import { ReportPanel, ReportPanelChart, ReportTable } from "./report-panel";
import { ReportStackedBar, ReportStat } from "./report-visuals";
import { useTextosDelRubro } from "./lib/empresas";

/**
 * Análisis propios de farmacia en Reportes (SISTEMA-137): canales de venta,
 * bajo receta y venta libre, ofertas y puntos, descuentos, productos que se
 * llevan juntos, vencimientos y mermas, costos por laboratorio, programa de
 * puntos y uso del crédito. Cada panel se muestra sólo si la API lo mandó.
 */

const dinero = (minor: string | null | undefined) =>
  minor === null || minor === undefined ? "—" : formatMoneyMinor(minor);
const numero = (value: number | null | undefined, digits = 0) =>
  value === null || value === undefined
    ? "—"
    : value.toLocaleString("es-AR", { maximumFractionDigits: digits });
const fecha = (value: string | null) =>
  value
    ? new Date(
        value.length === 10 ? `${value}T12:00:00` : value,
      ).toLocaleDateString("es-AR")
    : "—";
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
/** En costos y pérdidas, subir es malo. */
const tonoDeAumento = (value: number | null) =>
  value === null || value === 0
    ? "text-slate-500"
    : value > 0
      ? "text-rose-600"
      : "text-emerald-700";

/* ------------------------------- Ventas ------------------------------- */

const COLOR_DE_CANAL = {
  COUNTER: reportCategorical[0],
  CATALOG: reportCategorical[1],
  PREVENTA: reportCategorical[2],
} as const;

/** Mostrador, catálogo online y preventa. */
export function PanelCanales({
  channels,
  trend,
  unit,
  comparisonLabel,
  animar,
}: {
  channels: readonly ReportSalesChannel[];
  trend: readonly {
    bucket: string;
    counterMinor: string;
    catalogMinor: string;
    preventaMinor: string;
  }[];
  unit: ReportTrendUnit;
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  const option = useMemo(
    () =>
      stackedColumnsOption(
        trend.map((row) => row.bucket),
        unit,
        [
          {
            id: "mostrador",
            name: "Mostrador",
            color: COLOR_DE_CANAL.COUNTER,
            values: trend.map((row) => Number(row.counterMinor)),
          },
          {
            id: "catalogo",
            name: "Tienda online",
            color: COLOR_DE_CANAL.CATALOG,
            values: trend.map((row) => Number(row.catalogMinor)),
          },
          {
            id: "preventa",
            name: "Preventa",
            color: COLOR_DE_CANAL.PREVENTA,
            values: trend.map((row) => Number(row.preventaMinor)),
          },
        ],
      ),
    [trend, unit],
  );
  return (
    <ReportPanel
      animar={animar}
      title="Canales de venta"
      matiz="indigo"
      icon={<Store size={16} aria-hidden />}
      hint="Lo facturado en el mostrador, por pedidos de la tienda online y por entregas de preventa."
    >
      <div className="grid gap-5 xl:grid-cols-[1fr_1.6fr]">
        <ReportStackedBar
          label="Ventas por canal"
          unit="ventas"
          parts={channels.map((row) => ({
            id: row.id,
            label: row.name,
            value: row.tickets,
            color: COLOR_DE_CANAL[row.id],
            detail: `${dinero(row.amountMinor)} · ${formatPercent(row.sharePct)} de lo facturado`,
          }))}
        />
        <ReportPanelChart
          tipo="barras"
          option={option}
          label="Evolución de lo facturado por canal"
          height={240}
        />
      </div>
      <div className="mt-4">
        <ReportTable
          rows={channels}
          rowKey={(row) => row.id}
          empty="Sin ventas en el período."
          minWidth={620}
          columns={[
            { label: "Canal", render: (row) => row.name },
            {
              label: "Facturado",
              numeric: true,
              render: (row) => dinero(row.amountMinor),
            },
            {
              label: "Ventas",
              numeric: true,
              render: (row) => numero(row.tickets),
            },
            {
              label: "Ticket promedio",
              numeric: true,
              render: (row) => dinero(row.averageMinor),
            },
            {
              label: "Parte",
              numeric: true,
              render: (row) => formatPercent(row.sharePct),
            },
            ...(comparisonLabel
              ? [
                  {
                    label: `vs ${comparisonLabel.toLowerCase()}`,
                    numeric: true,
                    render: (row: ReportSalesChannel) =>
                      variacion(row.changePct),
                    tone: (row: ReportSalesChannel) =>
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

const COLOR_DE_TIPO = {
  RX: reportCategorical[3],
  OTC: reportCategorical[4],
  OTHER: reportCategorical[5],
} as const;

/** Bajo receta, venta libre y otros conceptos. */
export function PanelReceta({
  rows,
  comparisonLabel,
  animar,
}: {
  rows: readonly ReportPrescriptionSplit[];
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Bajo receta y venta libre"
      matiz="fucsia"
      icon={<Pill size={16} aria-hidden />}
      hint="Según el producto: «Requiere receta» en la ficha. Venta neta de devoluciones; un ticket con los dos tipos cuenta en ambos."
    >
      <div className="grid gap-5 xl:grid-cols-[1fr_1.6fr]">
        <ReportStackedBar
          label="Unidades por tipo de venta"
          unit="unidades"
          parts={rows.map((row) => ({
            id: row.id,
            label: row.name,
            value: Math.max(0, row.units),
            color: COLOR_DE_TIPO[row.id],
            detail: `${dinero(row.amountMinor)} · ${formatPercent(row.sharePct)} de la venta`,
          }))}
        />
        <ReportTable
          rows={rows}
          rowKey={(row) => row.id}
          empty="Sin ventas en el período."
          minWidth={560}
          columns={[
            { label: "Tipo", render: (row) => row.name },
            {
              label: "Venta neta",
              numeric: true,
              render: (row) => dinero(row.amountMinor),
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
              label: "Parte",
              numeric: true,
              render: (row) => formatPercent(row.sharePct),
            },
            ...(comparisonLabel
              ? [
                  {
                    label: `vs ${comparisonLabel.toLowerCase()}`,
                    numeric: true,
                    render: (row: ReportPrescriptionSplit) =>
                      variacion(row.changePct),
                    tone: (row: ReportPrescriptionSplit) =>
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

/** Ofertas aplicadas y descuento por puntos. */
export function PanelPromociones({
  data,
  animar,
}: {
  data: ReportPromotions;
  animar: boolean;
}): ReactElement {
  const { offers, points } = data;
  return (
    <ReportPanel
      animar={animar}
      title="Ofertas y puntos"
      matiz="naranja"
      icon={<Tag size={16} aria-hidden />}
      hint="Cuánto se descontó con cada oferta sobre el precio de lista y cuánto con puntos canjeados."
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportStat
          label="Ventas con oferta"
          value={numero(offers.sales)}
          detail={`${numero(offers.units)} unidades`}
        />
        <ReportStat
          label="Descuento por ofertas"
          value={dinero(offers.discountMinor)}
          detail={`sobre ${dinero(offers.grossMinor)} de lista`}
        />
        {points ? (
          <>
            <ReportStat
              label="Descuento por puntos"
              value={dinero(points.discountMinor)}
              detail={`${numero(points.sales)} ventas con canje`}
            />
            <ReportStat
              label="Puntos en ventas"
              value={`${numero(points.earned)} / ${numero(points.redeemed)}`}
              detail="sumados / canjeados"
            />
          </>
        ) : null}
      </div>
      <ReportTable
        rows={offers.rows}
        rowKey={(row) => row.id}
        empty="No se aplicaron ofertas en el período."
        minWidth={720}
        columns={[
          { label: "Oferta", render: (row) => row.name },
          { label: "Tipo", render: (row) => row.label },
          {
            label: "Ventas",
            numeric: true,
            render: (row) => numero(row.sales),
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          {
            label: "De lista",
            numeric: true,
            render: (row) => dinero(row.grossMinor),
          },
          {
            label: "Descuento",
            numeric: true,
            render: (row) => dinero(row.discountMinor),
          },
          {
            label: "% desc.",
            numeric: true,
            render: (row) => formatPercent(row.discountPct),
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ---------------------------- Rentabilidad ---------------------------- */

/** Margen de bajo receta y venta libre. */
export function PanelMargenPorReceta({
  rows,
  target,
  animar,
}: {
  rows: readonly ReportProfitRow[];
  target: number;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Margen bajo receta y venta libre"
      matiz="esmeralda"
      icon={<Pill size={16} aria-hidden />}
      hint="Ganancia estimada con el costo del lote de cada renglón vendido."
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id ?? row.name}
        empty="Sin ventas con costo en el período."
        minWidth={620}
        columns={[
          { label: "Tipo", render: (row) => row.name },
          {
            label: "Ventas con costo",
            numeric: true,
            render: (row) => dinero(row.netSalesMinor),
          },
          {
            label: "Costo",
            numeric: true,
            render: (row) => dinero(row.costMinor),
          },
          {
            label: "Ganancia",
            numeric: true,
            render: (row) => dinero(row.profitMinor),
            tone: (row) =>
              row.profitMinor.startsWith("-") ? "text-rose-600" : "",
          },
          {
            label: "Margen",
            numeric: true,
            render: (row) => formatPercent(row.marginPct),
            tone: (row) =>
              row.marginPct !== null && row.marginPct < target
                ? "text-rose-600 font-semibold"
                : "",
          },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
        ]}
      />
    </ReportPanel>
  );
}

/** Cuánto margen se fue en descuentos. */
export function PanelImpactoDeDescuentos({
  data,
  animar,
}: {
  data: ReportDiscountImpact;
  animar: boolean;
}): ReactElement {
  const perdido =
    data.listMarginPct !== null && data.marginPct !== null
      ? Math.round((data.listMarginPct - data.marginPct) * 10) / 10
      : null;
  return (
    <ReportPanel
      animar={animar}
      title="¿Cuánto margen se va en descuentos?"
      matiz="naranja"
      icon={<Percent size={16} aria-hidden />}
      hint="Sobre lo facturado con costo de lote, sin restar devoluciones: lo que se habría ganado a precio de lista y lo que se descontó."
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportStat
          label="Margen a precio de lista"
          value={formatPercent(data.listMarginPct)}
          detail={`${dinero(data.listMinor)} de lista`}
        />
        <ReportStat
          label="Margen real"
          value={formatPercent(data.marginPct)}
          detail={`${dinero(data.profitMinor)} de ganancia`}
          tone={perdido !== null && perdido > 0 ? "bad" : "neutral"}
        />
        <ReportStat
          label="Puntos de margen perdidos"
          value={perdido === null ? "—" : `${numero(perdido, 1)} pp`}
        />
        <ReportStat label="Costo" value={dinero(data.costMinor)} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <ReportStat
          label="Descuentos manuales"
          value={dinero(data.manualMinor)}
        />
        <ReportStat label="Ofertas" value={dinero(data.offersMinor)} />
        <ReportStat label="Puntos canjeados" value={dinero(data.pointsMinor)} />
      </div>
    </ReportPanel>
  );
}

/* ------------------------------ Productos ----------------------------- */

/** Productos que salen juntos en el mismo ticket. */
export function PanelJuntos({
  rows,
  animar,
}: {
  rows: readonly ReportBasketPair[];
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Productos que se llevan juntos"
      matiz="azul"
      icon={<ShoppingBasket size={16} aria-hidden />}
      hint="Pares que aparecen en el mismo ticket al menos 2 veces: sirven para ubicarlos cerca, armar combos y sugerir al vender."
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => `${row.a.id}-${row.b.id}`}
        empty="Todavía no hay productos que se repitan juntos en los tickets del período."
        minWidth={720}
        columns={[
          { label: "Producto", render: (row) => row.a.name },
          { label: "Se lleva con", render: (row) => row.b.name },
          {
            label: "Tickets juntos",
            numeric: true,
            render: (row) => numero(row.tickets),
          },
          {
            label: "De los del 1.º",
            numeric: true,
            render: (row) => formatPercent(row.aWithBPct),
          },
          {
            label: "De los del 2.º",
            numeric: true,
            render: (row) => formatPercent(row.bWithAPct),
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ----------------------------- Inventario ----------------------------- */

/** Lo que se perdió por vencimientos y ajustes manuales. */
export function PanelPerdidas({
  data,
  comparisonLabel,
  animar,
}: {
  data: ReportStockLosses;
  comparisonLabel: string | null;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  const { expired, adjustments } = data;
  const contra = (actual: string | null, antes: string | null) =>
    comparisonLabel && actual !== null && antes !== null
      ? `${dinero(antes)} ${comparisonLabel.toLowerCase()}`
      : undefined;
  return (
    <ReportPanel
      animar={animar}
      title="Pérdida por vencimientos y mermas"
      matiz="rosa"
      icon={<CalendarX size={16} aria-hidden />}
      hint="Vencidos: lotes que vencieron en el período con las unidades que les quedaban ese día, al costo del lote. Mermas: ajustes manuales de stock."
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportStat
          label="Vencido sin vender"
          value={
            expired.valueMinor === null
              ? `${numero(expired.units)} u.`
              : dinero(expired.valueMinor)
          }
          detail={contra(expired.valueMinor, expired.previousValueMinor)}
          tone={expired.units ? "bad" : "good"}
        />
        <ReportStat
          label="Lotes vencidos"
          value={numero(expired.lots)}
          detail={`${numero(expired.units)} unidades`}
        />
        <ReportStat
          label="Mermas (salidas)"
          value={
            adjustments.outValueMinor === null
              ? `${numero(adjustments.outUnits)} u.`
              : dinero(adjustments.outValueMinor)
          }
          detail={contra(
            adjustments.outValueMinor,
            adjustments.previousOutValueMinor,
          )}
          tone={adjustments.outUnits ? "bad" : "neutral"}
        />
        <ReportStat
          label="Ajustes que sumaron"
          value={
            adjustments.inValueMinor === null
              ? `${numero(adjustments.inUnits)} u.`
              : dinero(adjustments.inValueMinor)
          }
          detail={`${numero(adjustments.inUnits)} unidades`}
        />
      </div>
      {expired.laboratories.length ? (
        <div className="mb-4">
          <ReportTable
            rows={expired.laboratories}
            rowKey={(row) => row.id ?? "none"}
            empty=""
            minWidth={420}
            columns={[
              { label: t("Laboratorio"), render: (row) => row.name },
              {
                label: "Unidades vencidas",
                numeric: true,
                render: (row) => numero(row.units),
              },
              {
                label: "Valor",
                numeric: true,
                render: (row) => dinero(row.valueMinor),
              },
            ]}
          />
        </div>
      ) : null}
      <ReportTable
        rows={expired.rows}
        rowKey={(row) => row.lotId}
        empty="No venció nada con stock en el período."
        minWidth={820}
        columns={[
          { label: "Producto", render: (row) => row.product },
          { label: t("Laboratorio"), render: (row) => row.laboratory ?? "—" },
          { label: "Lote", render: (row) => row.lot },
          { label: "Sucursal", render: (row) => row.branch },
          { label: "Venció", render: (row) => fecha(row.expiredOn) },
          {
            label: "Unidades",
            numeric: true,
            render: (row) => numero(row.units),
          },
          {
            label: "Valor",
            numeric: true,
            render: (row) => dinero(row.valueMinor),
            tone: () => "text-rose-600",
          },
        ]}
      />
      {adjustments.rows.length ? (
        <div className="mt-4">
          <ReportTable
            rows={adjustments.rows}
            rowKey={(row) => row.id}
            empty=""
            minWidth={560}
            columns={[
              { label: "Producto con mermas", render: (row) => row.name },
              {
                label: "Salieron",
                numeric: true,
                render: (row) => numero(row.outUnits),
              },
              {
                label: "Entraron",
                numeric: true,
                render: (row) => numero(row.inUnits),
              },
              {
                label: "Valor que salió",
                numeric: true,
                render: (row) => dinero(row.outValueMinor),
              },
            ]}
          />
        </div>
      ) : null}
    </ReportPanel>
  );
}

/** Lotes que no se van a alcanzar a vender antes de vencer. */
export function PanelRiesgoDeVencimiento({
  data,
  animar,
}: {
  data: ReportExpiryRisk;
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  return (
    <ReportPanel
      animar={animar}
      title="Riesgo de vencimiento"
      matiz="rosa"
      icon={<Hourglass size={16} aria-hidden />}
      hint={`Lotes que vencen en los próximos ${data.days} días y que, al ritmo de venta de los últimos 30 días, no se alcanzan a vender. Conviene ponerlos en oferta, moverlos o devolverlos.`}
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <ReportStat
          label="En riesgo"
          value={
            data.valueMinor === null
              ? `${numero(data.units)} u.`
              : dinero(data.valueMinor)
          }
          tone="bad"
        />
        <ReportStat label="Productos" value={numero(data.products)} />
        <ReportStat label="Unidades" value={numero(data.units)} />
      </div>
      <ReportTable
        rows={data.rows}
        rowKey={(row) => row.id}
        empty="Todo lo que vence se alcanza a vender."
        minWidth={860}
        columns={[
          { label: "Producto", render: (row) => row.name },
          { label: t("Laboratorio"), render: (row) => row.laboratory ?? "—" },
          { label: "Vence", render: (row) => fecha(row.firstExpiresAt) },
          {
            label: "Por vencer",
            numeric: true,
            render: (row) => numero(row.expiringUnits),
          },
          {
            label: "Venta diaria",
            numeric: true,
            render: (row) => numero(row.dailyUnits, 1),
          },
          {
            label: "Se venden",
            numeric: true,
            render: (row) => numero(row.sellableUnits),
          },
          {
            label: "En riesgo",
            numeric: true,
            render: (row) => numero(row.atRiskUnits),
            tone: () => "text-rose-600 font-semibold",
          },
          {
            label: "Valor",
            numeric: true,
            render: (row) => dinero(row.atRiskValueMinor),
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ------------------------------- Compras ------------------------------ */

/** Aumento de costos por laboratorio. */
export function PanelCostosPorLaboratorio({
  rows,
  animar,
}: {
  rows: readonly ReportCostByLaboratory[];
  animar: boolean;
}): ReactElement {
  const t = useTextosDelRubro();
  return (
    <ReportPanel
      animar={animar}
      title={t("Aumento de costos por laboratorio")}
      matiz="naranja"
      icon={<TrendingUp size={16} aria-hidden />}
      hint="Último costo de cada producto comprado en el período contra el último costo anterior, ponderado por lo comprado. «De más» es lo que se pagó por la diferencia."
    >
      <ReportTable
        rows={rows}
        rowKey={(row) => row.id ?? "none"}
        empty="No hay productos comprados en el período que se hayan comprado antes."
        minWidth={600}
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
          {
            label: "Variación",
            numeric: true,
            render: (row) => variacion(row.changePct),
            tone: (row) => tonoDeAumento(row.changePct),
          },
          {
            label: "De más",
            numeric: true,
            render: (row) => dinero(row.extraMinor),
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ------------------------------ Clientes ------------------------------ */

/** Programa de puntos. */
export function PanelPuntos({
  data,
  animar,
}: {
  data: ReportPointsProgram;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Programa de puntos"
      matiz="violeta"
      icon={<Gift size={16} aria-hidden />}
      hint="Lo sumado, canjeado y vencido en el período, y el saldo que tienen hoy los clientes (de toda la empresa: el saldo de cada cliente es uno solo)."
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportStat
          label="Sumados"
          value={numero(data.earned)}
          detail={`${numero(data.customersEarning)} clientes`}
        />
        <ReportStat
          label="Canjeados"
          value={numero(data.redeemed)}
          detail={`${numero(data.customersRedeeming)} clientes · ${formatPercent(data.redeemRatePct)} de lo sumado`}
        />
        <ReportStat
          label="Saldo por canjear"
          value={numero(data.outstandingPoints)}
          detail={`${dinero(data.outstandingValueMinor)} en descuentos · ${numero(data.customersWithBalance)} clientes`}
        />
        <ReportStat
          label="Vencen en 30 días"
          value={numero(data.expiringSoon)}
          detail={`Vencieron ${numero(data.expired)} en el período`}
          tone={data.expiringSoon ? "bad" : "neutral"}
        />
      </div>
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        {data.byChannel.map((canal) => (
          <ReportStat
            key={canal.id}
            label={canal.name}
            value={`${numero(canal.earned)} / ${numero(canal.redeemed)}`}
            detail="sumados / canjeados"
          />
        ))}
      </div>
      <ReportTable
        rows={data.top}
        rowKey={(row) => row.id}
        empty="Ningún cliente tiene puntos para canjear."
        minWidth={620}
        columns={[
          { label: "Cliente", render: (row) => row.name },
          {
            label: "Saldo",
            numeric: true,
            render: (row) => numero(row.balance),
          },
          {
            label: "Sumó en el período",
            numeric: true,
            render: (row) => numero(row.earned),
          },
          {
            label: "Canjeó",
            numeric: true,
            render: (row) => numero(row.redeemed),
          },
          {
            label: "Último movimiento",
            render: (row) => fecha(row.lastMovementAt),
          },
        ]}
      />
    </ReportPanel>
  );
}

/* ------------------------- Cuentas corrientes ------------------------- */

const ESTADO_DE_CREDITO: Record<
  ReportCreditStatus,
  { label: string; tone: string }
> = {
  blocked: {
    label: "Frenado por deuda vencida",
    tone: "text-rose-600 font-semibold",
  },
  overLimit: { label: "Pasado del límite", tone: "text-rose-600" },
  nearLimit: { label: "Cerca del límite", tone: "text-amber-700" },
  ok: { label: "Al día", tone: "text-slate-600" },
};

/** Uso del crédito y clientes frenados por deuda vencida. */
export function PanelUsoDelCredito({
  data,
  animar,
}: {
  data: ReportCreditUse;
  animar: boolean;
}): ReactElement {
  return (
    <ReportPanel
      animar={animar}
      title="Uso del crédito"
      matiz="ambar"
      icon={<CreditCard size={16} aria-hidden />}
      hint="Clientes con cuenta corriente de toda la empresa. Frenado: tiene deuda vencida y no tiene «Permitir seguir comprando con deuda vencida»; no puede comprar a cuenta hasta pagar."
    >
      <div className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ReportStat
          label="Frenados por deuda vencida"
          value={numero(data.blocked)}
          tone={data.blocked ? "bad" : "good"}
          detail={`de ${numero(data.customers)} con cuenta corriente`}
        />
        <ReportStat
          label="Pasados del límite"
          value={numero(data.overLimit)}
          tone={data.overLimit ? "bad" : "neutral"}
        />
        <ReportStat label="Cerca del límite" value={numero(data.nearLimit)} />
        <ReportStat
          label="Crédito disponible"
          value={dinero(data.availableMinor)}
          detail={`de ${dinero(data.limitMinor)} de límites`}
        />
      </div>
      <ReportTable
        rows={data.rows}
        rowKey={(row) => row.id}
        empty="Ningún cliente usa su crédito."
        minWidth={860}
        columns={[
          { label: "Cliente", render: (row) => row.name },
          {
            label: "Estado",
            render: (row) => ESTADO_DE_CREDITO[row.status].label,
            tone: (row) => ESTADO_DE_CREDITO[row.status].tone,
          },
          {
            label: "Saldo",
            numeric: true,
            render: (row) => dinero(row.balanceMinor),
          },
          {
            label: "Límite",
            numeric: true,
            render: (row) =>
              row.limitMinor === null ? "Sin límite" : dinero(row.limitMinor),
          },
          {
            label: "Usado",
            numeric: true,
            render: (row) => formatPercent(row.usedPct),
          },
          {
            label: "Vencido",
            numeric: true,
            render: (row) => dinero(row.overdueMinor),
            tone: (row) => (row.overdueMinor !== "0" ? "text-rose-600" : ""),
          },
          {
            label: "Días de atraso",
            numeric: true,
            render: (row) =>
              row.oldestDaysOverdue ? numero(row.oldestDaysOverdue) : "—",
          },
          {
            label: "Puede comprar con deuda",
            render: (row) => (row.allowsOverdue ? "Sí" : "No"),
          },
        ]}
      />
    </ReportPanel>
  );
}
