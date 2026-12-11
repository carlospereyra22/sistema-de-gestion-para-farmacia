import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  ReportCreditUse,
  ReportPointsProgram,
  ReportStockLosses,
} from "@gestion/contracts";
import {
  PanelCanales,
  PanelCostosPorLaboratorio,
  PanelImpactoDeDescuentos,
  PanelJuntos,
  PanelPerdidas,
  PanelPromociones,
  PanelPuntos,
  PanelReceta,
  PanelRiesgoDeVencimiento,
  PanelUsoDelCredito,
} from "./report-farmacia";

const perdidas: ReportStockLosses = {
  expired: {
    lots: 2,
    units: 14,
    valueMinor: "350000",
    previousValueMinor: "100000",
    laboratories: [{ id: "l1", name: "Bagó", units: 14, valueMinor: "350000" }],
    rows: [
      {
        lotId: "lote-1",
        product: "Amoxicilina 500",
        laboratory: "Bagó",
        lot: "A123",
        branch: "Casa Central",
        expiredOn: "2026-12-05",
        units: 10,
        valueMinor: "250000",
      },
    ],
  },
  adjustments: {
    outUnits: 3,
    outValueMinor: "45000",
    inUnits: 1,
    inValueMinor: "15000",
    previousOutValueMinor: null,
    rows: [
      {
        id: "p1",
        name: "Alcohol en gel",
        outUnits: 3,
        inUnits: 1,
        outValueMinor: "45000",
      },
    ],
  },
};

const puntos: ReportPointsProgram = {
  earned: 1200,
  redeemed: 300,
  expired: 50,
  adjusted: 0,
  customersEarning: 8,
  customersRedeeming: 2,
  redeemRatePct: 25,
  outstandingPoints: 900,
  outstandingValueMinor: "90000",
  customersWithBalance: 6,
  expiringSoon: 120,
  byChannel: [
    { id: "POS", name: "Farmacia", earned: 1000, redeemed: 300 },
    { id: "CATALOG", name: "Catálogo online", earned: 200, redeemed: 0 },
  ],
  top: [
    {
      id: "c1",
      name: "Ana Pérez",
      balance: 500,
      earned: 400,
      redeemed: 100,
      lastMovementAt: "2026-12-01T15:00:00.000Z",
    },
  ],
};

const credito: ReportCreditUse = {
  customers: 3,
  blocked: 1,
  overLimit: 0,
  nearLimit: 1,
  limitMinor: "2000000",
  availableMinor: "500000",
  rows: [
    {
      id: "c1",
      name: "Juan Moroso",
      balanceMinor: "300000",
      limitMinor: null,
      usedPct: null,
      overdueMinor: "300000",
      oldestDaysOverdue: 15,
      allowsOverdue: false,
      status: "blocked",
    },
    {
      id: "c2",
      name: "Laura Cerca",
      balanceMinor: "900000",
      limitMinor: "1000000",
      usedPct: 90,
      overdueMinor: "0",
      oldestDaysOverdue: 0,
      allowsOverdue: true,
      status: "nearLimit",
    },
  ],
};

describe("análisis de farmacia en Reportes (SISTEMA-137)", () => {
  it("canales: mostrador, catálogo y preventa con la variación", () => {
    const html = renderToStaticMarkup(
      <PanelCanales
        channels={[
          {
            id: "COUNTER",
            name: "Mostrador",
            tickets: 10,
            amountMinor: "100000",
            averageMinor: "10000",
            sharePct: 62.5,
            previousAmountMinor: "80000",
            changePct: 25,
          },
          {
            id: "CATALOG",
            name: "Catálogo online",
            tickets: 3,
            amountMinor: "60000",
            averageMinor: "20000",
            sharePct: 37.5,
            previousAmountMinor: "0",
            changePct: null,
          },
        ]}
        trend={[
          {
            bucket: "2026-12-01",
            counterMinor: "100000",
            catalogMinor: "60000",
            preventaMinor: "0",
          },
        ]}
        unit="day"
        comparisonLabel="Período anterior"
        animar={false}
      />,
    );
    expect(html).toContain("Canales de venta");
    expect(html).toContain("Catálogo online");
    expect(html).toContain("vs período anterior");
    expect(html).toContain("+25 %");
  });

  it("bajo receta y venta libre: venta, unidades y tickets", () => {
    const html = renderToStaticMarkup(
      <PanelReceta
        rows={[
          {
            id: "RX",
            name: "Bajo receta",
            amountMinor: "750000",
            units: 30,
            tickets: 20,
            sharePct: 75,
            previousAmountMinor: null,
            changePct: null,
          },
          {
            id: "OTC",
            name: "Venta libre",
            amountMinor: "250000",
            units: 50,
            tickets: 40,
            sharePct: 25,
            previousAmountMinor: null,
            changePct: null,
          },
        ]}
        comparisonLabel={null}
        animar={false}
      />,
    );
    expect(html).toContain("Bajo receta y venta libre");
    expect(html).toContain("Venta libre");
    expect(html).not.toContain("vs ");
  });

  it("ofertas y puntos: descuento de cada oferta y canjes", () => {
    const html = renderToStaticMarkup(
      <PanelPromociones
        data={{
          offers: {
            sales: 4,
            units: 8,
            grossMinor: "100000",
            discountMinor: "20000",
            rows: [
              {
                id: "o1",
                name: "2x1 protector solar",
                label: "2x1",
                sales: 4,
                units: 8,
                grossMinor: "100000",
                discountMinor: "20000",
                discountPct: 20,
              },
            ],
          },
          points: {
            sales: 2,
            discountMinor: "5000",
            earned: 300,
            redeemed: 50,
          },
        }}
        animar={false}
      />,
    );
    expect(html).toContain("2x1 protector solar");
    expect(html).toContain("Descuento por puntos");
    expect(html).toContain("2 ventas con canje");
  });

  it("descuentos: margen a lista contra el real y los puntos perdidos", () => {
    const html = renderToStaticMarkup(
      <PanelImpactoDeDescuentos
        data={{
          listMinor: "1000000",
          manualMinor: "50000",
          offersMinor: "30000",
          pointsMinor: "20000",
          netMinor: "900000",
          costMinor: "600000",
          profitMinor: "300000",
          marginPct: 33.3,
          listMarginPct: 40,
        }}
        animar={false}
      />,
    );
    expect(html).toContain("Margen a precio de lista");
    expect(html).toContain("6,7 pp");
  });

  it("productos que se llevan juntos", () => {
    const html = renderToStaticMarkup(
      <PanelJuntos
        rows={[
          {
            a: { id: "a", name: "Ibuprofeno" },
            b: { id: "b", name: "Agua mineral" },
            tickets: 5,
            aWithBPct: 25,
            bWithAPct: 50,
          },
        ]}
        animar={false}
      />,
    );
    expect(html).toContain("Productos que se llevan juntos");
    expect(html).toContain("Agua mineral");
  });

  it("pérdidas: vencido sin vender por laboratorio y mermas", () => {
    const html = renderToStaticMarkup(
      <PanelPerdidas
        data={perdidas}
        comparisonLabel="Período anterior"
        animar={false}
      />,
    );
    expect(html).toContain("Pérdida por vencimientos y mermas");
    expect(html).toContain("Amoxicilina 500");
    expect(html).toContain("5/12/2026");
    expect(html).toContain("Alcohol en gel");
    expect(html).toContain("período anterior");
  });

  it("pérdidas sin permiso de costos muestran unidades", () => {
    const html = renderToStaticMarkup(
      <PanelPerdidas
        data={{
          ...perdidas,
          expired: { ...perdidas.expired, valueMinor: null },
        }}
        comparisonLabel={null}
        animar={false}
      />,
    );
    expect(html).toContain("14 u.");
  });

  it("riesgo de vencimiento: lo que no se alcanza a vender", () => {
    const html = renderToStaticMarkup(
      <PanelRiesgoDeVencimiento
        data={{
          days: 90,
          products: 1,
          units: 10,
          valueMinor: "20000",
          rows: [
            {
              id: "p1",
              name: "Jarabe para la tos",
              laboratory: null,
              expiringUnits: 30,
              firstExpiresAt: "2027-01-10",
              dailyUnits: 0.5,
              sellableUnits: 20,
              atRiskUnits: 10,
              atRiskValueMinor: "20000",
            },
          ],
        }}
        animar={false}
      />,
    );
    expect(html).toContain("próximos 90 días");
    expect(html).toContain("Jarabe para la tos");
  });

  it("aumento de costos por laboratorio", () => {
    const html = renderToStaticMarkup(
      <PanelCostosPorLaboratorio
        rows={[
          {
            id: "l1",
            name: "Roemmers",
            products: 4,
            units: 40,
            changePct: 8.5,
            extraMinor: "34000",
          },
        ]}
        animar={false}
      />,
    );
    expect(html).toContain("Roemmers");
    expect(html).toContain("+8,5 %");
  });

  it("programa de puntos: saldo, vencimientos y canales", () => {
    const html = renderToStaticMarkup(
      <PanelPuntos data={puntos} animar={false} />,
    );
    expect(html).toContain("Programa de puntos");
    expect(html).toContain("Ana Pérez");
    expect(html).toContain("Vencen en 30 días");
    expect(html).toContain("Catálogo online");
  });

  it("uso del crédito: frenados por deuda vencida y cerca del límite", () => {
    const html = renderToStaticMarkup(
      <PanelUsoDelCredito data={credito} animar={false} />,
    );
    expect(html).toContain("Frenado por deuda vencida");
    expect(html).toContain("Cerca del límite");
    expect(html).toContain("Sin límite");
    expect(html).toContain("Juan Moroso");
  });
});
