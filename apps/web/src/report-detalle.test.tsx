import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReportOrders, ReportPaymentBehaviour } from "@gestion/contracts";
import {
  PanelCambiosDeClientes,
  PanelLaboratoriosConProductos,
  PanelPlazos,
  PanelSobrestock,
  SeccionPedidos,
} from "./report-detalle";

const pedidos: ReportOrders = {
  totals: {
    orders: 12,
    amountMinor: "1200000",
    averageMinor: "100000",
    customers: 5,
    previousOrders: 8,
    previousAmountMinor: "800000",
  },
  bySeller: [
    {
      id: "v1",
      name: "Juana Preventista",
      orders: 10,
      amountMinor: "1000000",
      averageMinor: "100000",
      customers: 4,
      delivered: 8,
      cancelled: 1,
      sharePct: 83.3,
    },
  ],
  byStatus: [
    { id: "DELIVERED", name: "Entregado", orders: 8, amountMinor: "800000" },
    { id: "PENDING", name: "Pendiente", orders: 3, amountMinor: "350000" },
    { id: "CANCELLED", name: "Cancelado", orders: 1, amountMinor: "50000" },
  ],
  delivery: {
    delivered: 8,
    averageDays: 1.5,
    cancelledAmountMinor: "50000",
  },
};

const plazos: ReportPaymentBehaviour = {
  paidMinor: "500000",
  averageDays: 32.5,
  agreedDays: 30,
  onTimePct: 60,
  lateMinor: "200000",
  rows: [
    {
      id: "c1",
      name: "María Gómez",
      paidMinor: "500000",
      averageDays: 32.5,
      agreedDays: 30,
      onTimePct: 60,
      lateMinor: "200000",
    },
  ],
};

describe("detalle de la farmacia en Reportes (SISTEMA-137)", () => {
  it("pedidos de preventa: preventistas, días hasta la entrega y estados", () => {
    const html = renderToStaticMarkup(
      <SeccionPedidos
        orders={pedidos}
        comparisonLabel="Período anterior"
        animar={false}
      />,
    );
    expect(html).toContain("Pedidos de preventa");
    expect(html).toContain("Juana Preventista");
    expect(html).toContain("1,5 días");
    expect(html).toContain("8 en período anterior");
    expect(html).toContain("Por preventista");
    expect(html).toContain("En qué estado están");
  });

  it("plazos: días promedio contra el plazo acordado y lo pagado tarde", () => {
    const html = renderToStaticMarkup(
      <PanelPlazos
        data={plazos}
        title="¿Cuánto tardan en pagarte?"
        hint="Cobros del período."
        party="Cliente"
        paidLabel="Cobrado"
        animar={false}
      />,
    );
    expect(html).toContain("32,5 días");
    expect(html).toContain("María Gómez");
    // Tarda más que lo acordado: en rojo.
    expect(html).toMatch(/text-rose-600 font-semibold">32,5/);
  });

  it("laboratorios: el nombre abre sus productos y se marcan el que más creció y el que más cayó", () => {
    const html = renderToStaticMarkup(
      <PanelLaboratoriosConProductos
        comparisonLabel="Período anterior"
        animar={false}
        rows={[
          {
            id: "l1",
            name: "Bagó",
            value: "300000",
            units: 30,
            products: 3,
            sharePct: 75,
            previousValue: "200000",
            changePct: 50,
            top: [
              { id: "p1", name: "Amoxidal 500", units: 20, value: "200000" },
            ],
          },
          {
            id: "l2",
            name: "Roemmers",
            value: "100000",
            units: 10,
            products: 1,
            sharePct: 25,
            previousValue: "200000",
            changePct: -50,
            top: [],
          },
        ]}
      />,
    );
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain("Laboratorio que más creció");
    expect(html).toContain("+50 %");
    expect(html).toContain("−50 %");
    // Los productos se arman recién al abrir la ventana.
    expect(html).not.toContain("Amoxidal 500");
  });

  it("sobrestock sin permiso de costos no muestra capital", () => {
    const html = renderToStaticMarkup(
      <PanelSobrestock
        animar={false}
        data={{
          days: 90,
          products: 1,
          excessUnits: 40,
          excessValueMinor: null,
          rows: [
            {
              id: "p1",
              name: "Ibuprofeno 400",
              laboratory: null,
              stock: 100,
              dailyUnits: 0.6,
              coverageDays: 166,
              excessUnits: 46,
              excessValueMinor: null,
            },
          ],
        }}
      />,
    );
    expect(html).toContain("Ibuprofeno 400");
    expect(html).toContain("46 u.");
    expect(html).not.toContain("Capital de más");
  });

  it("clientes: separa los que compraron menos de los que compraron más", () => {
    const html = renderToStaticMarkup(
      <PanelCambiosDeClientes
        comparisonLabel="Período anterior"
        animar={false}
        rows={[
          {
            id: "a",
            name: "Juan Pérez",
            currentMinor: "50000",
            previousMinor: "200000",
            changeMinor: "-150000",
            changePct: -75,
            lastPurchaseAt: null,
          },
          {
            id: "b",
            name: "Clínica Norte",
            currentMinor: "100000",
            previousMinor: "0",
            changeMinor: "100000",
            changePct: null,
            lastPurchaseAt: null,
          },
        ]}
      />,
    );
    const [menos, mas] = html.split("Clientes que compraron más");
    expect(menos).toContain("Juan Pérez");
    expect(mas).toContain("Clínica Norte");
    expect(mas).toContain("Nueva");
  });
});
