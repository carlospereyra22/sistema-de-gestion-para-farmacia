import {
  aumentoPorLaboratorio,
  canalesDeVenta,
  paresDeProductos,
  riesgoDeVencimiento,
  usoDelCredito,
  ventaPorReceta,
} from "./report-farmacia";

describe("análisis de farmacia en Reportes (SISTEMA-137)", () => {
  describe("canales de venta", () => {
    it("separa mostrador, catálogo y preventa con el período comparado y la evolución", () => {
      const resultado = canalesDeVenta(
        [
          {
            channel: "COUNTER",
            bucket: "2026-12-01",
            tickets: 8,
            amount: 80000n,
          },
          {
            channel: "COUNTER",
            bucket: "2026-12-02",
            tickets: 2,
            amount: 20000n,
          },
          {
            channel: "CATALOG",
            bucket: "2026-12-02",
            tickets: 4,
            amount: 60000n,
          },
          {
            channel: "PREVENTA",
            bucket: "2026-12-01",
            tickets: 1,
            amount: 40000n,
          },
        ],
        [
          {
            channel: "CATALOG",
            bucket: "2026-11-01",
            tickets: 2,
            amount: 30000n,
          },
        ],
        ["2026-12-01", "2026-12-02"],
      )!;
      expect(resultado.channels).toEqual([
        {
          id: "COUNTER",
          name: "Mostrador",
          tickets: 10,
          amountMinor: "100000",
          averageMinor: "10000",
          sharePct: 50,
          previousAmountMinor: "0",
          changePct: null,
        },
        {
          id: "CATALOG",
          name: "Catálogo online",
          tickets: 4,
          amountMinor: "60000",
          averageMinor: "15000",
          sharePct: 30,
          previousAmountMinor: "30000",
          changePct: 100,
        },
        {
          id: "PREVENTA",
          name: "Preventa",
          tickets: 1,
          amountMinor: "40000",
          averageMinor: "40000",
          sharePct: 20,
          previousAmountMinor: "0",
          changePct: null,
        },
      ]);
      expect(resultado.channelTrend).toEqual([
        {
          bucket: "2026-12-01",
          counterMinor: "80000",
          catalogMinor: "0",
          preventaMinor: "40000",
        },
        {
          bucket: "2026-12-02",
          counterMinor: "20000",
          catalogMinor: "60000",
          preventaMinor: "0",
        },
      ]);
    });

    it("no muestra canales si todo se vendió por mostrador", () => {
      expect(
        canalesDeVenta(
          [
            {
              channel: "COUNTER",
              bucket: "2026-12-01",
              tickets: 3,
              amount: 9000n,
            },
          ],
          null,
          ["2026-12-01"],
        ),
      ).toBeNull();
    });
  });

  describe("bajo receta y venta libre", () => {
    it("reparte la venta y sólo agrega otros conceptos si hubo", () => {
      expect(
        ventaPorReceta(
          [
            { kind: "RX", amount: 75000n, units: 5, tickets: 4 },
            { kind: "OTC", amount: 25000n, units: 10, tickets: 7 },
          ],
          [{ kind: "RX", amount: 50000n, units: 3, tickets: 3 }],
        ),
      ).toEqual([
        {
          id: "RX",
          name: "Bajo receta",
          amountMinor: "75000",
          units: 5,
          tickets: 4,
          sharePct: 75,
          previousAmountMinor: "50000",
          changePct: 50,
        },
        {
          id: "OTC",
          name: "Venta libre",
          amountMinor: "25000",
          units: 10,
          tickets: 7,
          sharePct: 25,
          previousAmountMinor: "0",
          changePct: null,
        },
      ]);
    });

    it("incluye otros conceptos cuando se vendieron renglones sin producto", () => {
      const filas = ventaPorReceta(
        [{ kind: "OTHER", amount: 1000n, units: 1, tickets: 1 }],
        null,
      )!;
      expect(filas.map((fila) => fila.id)).toEqual(["RX", "OTC", "OTHER"]);
      expect(filas[2]!.sharePct).toBe(100);
    });

    it("no devuelve nada sin ventas", () => {
      expect(ventaPorReceta([], null)).toBeNull();
    });
  });

  describe("riesgo de vencimiento", () => {
    it("despacha primero lo que vence antes y deja en riesgo lo que no se alcanza a vender", () => {
      // 2 por día: en 10 días se venden 20 del lote que vence antes (tiene 30)
      // y sobran 10; el otro, a 20 días, alcanza a vender sus 15.
      expect(
        riesgoDeVencimiento(
          [
            { quantity: 15, sellingDays: 20, cost: 100n },
            { quantity: 30, sellingDays: 10, cost: 200n },
          ],
          2,
        ),
      ).toEqual({
        expiringUnits: 45,
        sellable: 35,
        atRisk: 10,
        atRiskValue: 2000n,
      });
    });

    it("sin ventas recientes todo queda en riesgo", () => {
      expect(
        riesgoDeVencimiento(
          [{ quantity: 4, sellingDays: 30, cost: 50n }],
          null,
        ),
      ).toEqual({
        expiringUnits: 4,
        sellable: 0,
        atRisk: 4,
        atRiskValue: 200n,
      });
    });
  });

  it("calcula el aumento de costos de cada laboratorio ponderado por lo comprado", () => {
    expect(
      aumentoPorLaboratorio(
        [
          { lab: "bago", current: 1100n, previous: 1000n, quantity: 10 },
          { lab: "bago", current: 2000n, previous: 2000n, quantity: 10 },
          { lab: "none", current: 500n, previous: 1000n, quantity: 2 },
          { lab: "roemmers", current: 900n, previous: 0n, quantity: 5 },
        ],
        (lab) => (lab === "none" ? "Sin laboratorio" : "Bagó"),
      ),
    ).toEqual([
      {
        id: "bago",
        name: "Bagó",
        products: 2,
        units: 20,
        changePct: 3.3,
        extraMinor: "1000",
      },
      {
        id: null,
        name: "Sin laboratorio",
        products: 1,
        units: 2,
        changePct: -50,
        extraMinor: "-1000",
      },
    ]);
  });

  it("dice qué tan seguido se llevan juntos dos productos", () => {
    expect(
      paresDeProductos(
        [
          {
            a: "ibu",
            aName: "Ibuprofeno",
            b: "agua",
            bName: "Agua",
            tickets: 3,
          },
        ],
        new Map([
          ["ibu", 10],
          ["agua", 4],
        ]),
      ),
    ).toEqual([
      {
        a: { id: "ibu", name: "Ibuprofeno" },
        b: { id: "agua", name: "Agua" },
        tickets: 3,
        aWithBPct: 30,
        bWithAPct: 75,
      },
    ]);
  });

  describe("uso del crédito", () => {
    const cliente = {
      balance: 0n,
      limit: null as bigint | null,
      allowsOverdue: false,
      overdue: 0n,
      oldestDaysOverdue: 0,
    };

    it("marca frenados, pasados de límite y cerca del límite, y ordena por gravedad", () => {
      const uso = usoDelCredito([
        { ...cliente, id: "ok", name: "Al día", balance: 1000n, limit: 10000n },
        {
          ...cliente,
          id: "cerca",
          name: "Cerca",
          balance: 8500n,
          limit: 10000n,
        },
        {
          ...cliente,
          id: "pasado",
          name: "Pasado",
          balance: 12000n,
          limit: 10000n,
        },
        {
          ...cliente,
          id: "frenado",
          name: "Frenado",
          balance: 3000n,
          overdue: 3000n,
          oldestDaysOverdue: 12,
        },
        {
          ...cliente,
          id: "permitido",
          name: "Con permiso",
          balance: 2000n,
          overdue: 2000n,
          allowsOverdue: true,
        },
        { ...cliente, id: "sin-deuda", name: "Sin deuda", limit: 5000n },
      ]);
      expect(uso).toMatchObject({
        customers: 6,
        blocked: 1,
        overLimit: 1,
        nearLimit: 1,
        limitMinor: "35000",
        availableMinor: "15500",
      });
      expect(uso.rows.map((row) => [row.id, row.status])).toEqual([
        ["frenado", "blocked"],
        ["pasado", "overLimit"],
        ["cerca", "nearLimit"],
        ["permitido", "ok"],
        ["ok", "ok"],
      ]);
      expect(uso.rows[2]).toMatchObject({ usedPct: 85, limitMinor: "10000" });
      expect(uso.rows[0]).toMatchObject({ limitMinor: null, usedPct: null });
    });
  });
});
