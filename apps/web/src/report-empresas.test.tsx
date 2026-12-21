import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ReportEmpresas, ReportKpi } from "@gestion/contracts";
import { defaultReportView, TODAS_LAS_EMPRESAS } from "./lib/report-view";
import { ReportEmpresasContent, ReportEmpresasTab } from "./report-empresas";
import { ReportFiltersBar } from "./report-filters-bar";

const kpi = (value: string, extra: Partial<ReportKpi> = {}): ReportKpi => ({
  unit: "money",
  available: true,
  value,
  previous: null,
  changePct: null,
  ...extra,
});

const caja = {
  count: 0,
  expectedMinor: "0",
  countedMinor: "0",
  differenceMinor: "0",
};

const datos: ReportEmpresas = {
  meta: {
    from: "2026-12-01",
    to: "2026-12-20",
    comparison: "previous",
    previousFrom: "2026-11-11",
    previousTo: "2026-11-30",
    generatedAt: "2026-12-20T12:00:00.000Z",
    warnings: ["La ganancia no incluye Pañalera Sol: no tenés permiso."],
  },
  kpis: {
    netSales: kpi("500000"),
    grossProfit: kpi("120000", { estimated: true }),
    averageTicket: kpi("50000"),
    tickets: kpi("10", { unit: "count" }),
  },
  trend: {
    unit: "day",
    buckets: ["2026-12-01"],
    empresas: [
      { id: "f", name: "Farmacia Sol", values: ["400000"] },
      { id: "p", name: "Pañalera Sol", values: ["100000"] },
    ],
  },
  paymentMethods: [
    { id: "CASH", name: "CASH", value: "500000", sharePct: 100 },
  ],
  empresas: [
    {
      id: "f",
      name: "Farmacia Sol",
      netSalesMinor: "400000",
      previousNetSalesMinor: "320000",
      changePct: 25,
      grossProfitMinor: "120000",
      tickets: 6,
      averageTicketMinor: "66667",
      unitsSold: 12,
      sharePct: 80,
      cash: {
        count: 2,
        expectedMinor: "90000",
        countedMinor: "85000",
        differenceMinor: "-5000",
      },
      branches: [
        {
          id: "c",
          name: "Centro",
          netSalesMinor: "300000",
          grossProfitMinor: "90000",
          tickets: 4,
          unitsSold: 8,
          sharePct: 75,
        },
        {
          id: "n",
          name: "Norte",
          netSalesMinor: "100000",
          grossProfitMinor: "30000",
          tickets: 2,
          unitsSold: 4,
          sharePct: 25,
        },
      ],
    },
    {
      id: "p",
      name: "Pañalera Sol",
      netSalesMinor: "100000",
      previousNetSalesMinor: null,
      changePct: null,
      grossProfitMinor: null,
      tickets: 4,
      averageTicketMinor: "25000",
      unitsSold: 4,
      sharePct: 20,
      cash: caja,
      branches: [
        {
          id: "u",
          name: "Única",
          netSalesMinor: "100000",
          grossProfitMinor: null,
          tickets: 4,
          unitsSold: 4,
          sharePct: 100,
        },
      ],
    },
  ],
};

const empresas = [
  { id: "f", nombre: "Farmacia Sol" },
  { id: "p", nombre: "Pañalera Sol" },
];

describe("reportes de todas las empresas", () => {
  it("compara las empresas, abre las sucursales y avisa lo que falta", () => {
    const html = renderToStaticMarkup(
      <ReportEmpresasContent data={datos} onElegir={() => {}} />,
    );
    expect(html).toContain("Comparación entre empresas");
    expect(html).toContain("+25 %");
    expect(html).toContain("Centro");
    expect(html).toContain("Norte");
    // Con una sola sucursal no se repite el renglón.
    expect(html).not.toContain("Única");
    expect(html).toContain("La ganancia no incluye Pañalera Sol");
  });

  it("sin permiso de ganancia en ninguna, no muestra la columna", () => {
    const html = renderToStaticMarkup(
      <ReportEmpresasContent
        data={{
          ...datos,
          kpis: {
            ...datos.kpis,
            grossProfit: kpi("", {
              available: false,
              value: null,
              unavailableReason: "FORBIDDEN",
            }),
          },
        }}
        onElegir={() => {}}
      />,
    );
    expect(html).not.toContain("Ganancia");
  });

  it("lo que es de cada empresa pide elegir una", () => {
    const html = renderToStaticMarkup(
      <ReportEmpresasTab
        token="t"
        view={{
          ...defaultReportView("2026-12-20"),
          tab: "inventory",
          empresaId: TODAS_LAS_EMPRESAS,
        }}
        empresas={empresas}
        onElegir={() => {}}
      />,
    );
    expect(html).toContain("Elegí una empresa");
    expect(html).toContain("Pañalera Sol");
  });
});

describe("filtro de empresa", () => {
  const barra = (lista: typeof empresas) =>
    renderToStaticMarkup(
      <ReportFiltersBar
        view={{ ...defaultReportView("2026-12-20"), empresaId: "f" }}
        branches={[{ id: "c", name: "Centro" }]}
        empresas={lista}
        today="2026-12-20"
        onChange={() => {}}
        onReset={() => {}}
      />,
    );

  it("aparece sólo con más de una empresa", () => {
    expect(barra(empresas)).toContain("Farmacia Sol");
    expect(barra(empresas.slice(0, 1))).not.toContain("Farmacia Sol");
  });
});
