import type {
  ReportCustomers,
  ReportInventory,
  ReportKpi,
  ReportMeta,
  ReportOverview,
  ReportProfitability,
} from "@gestion/contracts";

import {
  diasPorReglas,
  esPreguntaDeReporte,
  pideUnRanking,
  periodoPorReglas,
  rangoDeReporte,
  temasPorReglas,
  textoDeClientes,
  textoDeInventario,
  textoDelResumen,
  textoDeRentabilidad,
} from "./consultas-reportes";

// Miércoles 9/12/2026 a las 15 h de Argentina.
const ahora = new Date("2026-12-09T18:00:00Z");

describe("temasPorReglas (SISTEMA-137: preguntas del negocio)", () => {
  it.each([
    ["¿Qué cliente es el que más me debe?", "clientes"],
    ["¿Quién tiene más fiado?", "clientes"],
    ["¿Cuál es el que más compra?", "clientes"],
    ["¿Quién me compra más?", "clientes"],
    ["¿Qué producto es el que más vendo?", "productos"],
    ["¿Con cuál tengo mayor rentabilidad?", "rentabilidad"],
    ["¿Cuáles tengo con poco stock?", "inventario"],
    ["¿Qué vence en los próximos meses?", "inventario"],
    ["¿A qué proveedor le compramos más?", "compras"],
    ["¿Cómo venimos este mes?", "resumen"],
    ["¿Cuál es la hora pico de ventas?", "ventas"],
  ])("«%s» va a %s", (pregunta, tema) => {
    expect(temasPorReglas(pregunta)[0]).toBe(tema);
    expect(esPreguntaDeReporte(pregunta)).toBe(true);
  });

  it("la deuda vencida es de cuentas corrientes, no de lotes", () => {
    expect(
      temasPorReglas("¿Qué clientes tienen deuda vencida hace más de 30 días?"),
    ).toEqual(["clientes"]);
    expect(temasPorReglas("¿quién tiene saldos vencidos?")).toEqual([
      "clientes",
    ]);
    expect(temasPorReglas("¿qué productos están vencidos?")).toContain(
      "inventario",
    );
  });

  it("un saludo o una pregunta sin tema no es de reportes", () => {
    expect(esPreguntaDeReporte("hola")).toBe(false);
    expect(esPreguntaDeReporte("¿qué podés hacer?")).toBe(false);
  });

  it("como mucho tres pestañas por pregunta", () => {
    expect(
      temasPorReglas(
        "ventas, ganancia, stock, clientes, proveedores y productos",
      ),
    ).toHaveLength(3);
  });
});

describe("periodos", () => {
  it("cualquier cantidad de días, semanas, meses o años (hasta 366 días)", () => {
    expect(diasPorReglas("¿y en los últimos 60 días?")).toBe(60);
    expect(diasPorReglas("las últimas 6 semanas")).toBe(42);
    expect(diasPorReglas("los últimos cuatro meses")).toBe(120);
    expect(diasPorReglas("ventas de 45 días para atrás")).toBe(45);
    expect(diasPorReglas("los últimos 2 años")).toBe(366);
    expect(diasPorReglas("¿qué cliente me debe más?")).toBeNull();
    expect(rangoDeReporte("ultimos_30", ahora, { dias: 60 })).toEqual({
      desde: "2026-10-11",
      hasta: "2026-12-09",
      nombre: "los últimos 60 días",
    });
  });

  it("lee el período del mensaje", () => {
    expect(periodoPorReglas("¿cuánto vendimos hoy?")).toBe("hoy");
    expect(periodoPorReglas("ventas del mes pasado")).toBe("mes_pasado");
    expect(periodoPorReglas("lo que va del año")).toBe("anio");
    expect(periodoPorReglas("los últimos 3 meses")).toBe("ultimos_90");
    expect(periodoPorReglas("¿qué cliente me debe más?")).toBeNull();
  });

  it("arma desde y hasta de cada período", () => {
    expect(rangoDeReporte("hoy", ahora)).toMatchObject({
      desde: "2026-12-09",
      hasta: "2026-12-09",
    });
    expect(rangoDeReporte("semana", ahora)).toMatchObject({
      desde: "2026-12-07",
      hasta: "2026-12-09",
    });
    expect(rangoDeReporte("semana_pasada", ahora)).toMatchObject({
      desde: "2026-11-30",
      hasta: "2026-12-06",
    });
    expect(rangoDeReporte("mes_pasado", ahora)).toMatchObject({
      desde: "2026-11-01",
      hasta: "2026-11-30",
    });
    expect(rangoDeReporte("ultimos_30", ahora)).toMatchObject({
      desde: "2026-11-10",
      hasta: "2026-12-09",
    });
    expect(rangoDeReporte("anio_pasado", ahora)).toMatchObject({
      desde: "2025-01-01",
      hasta: "2025-12-31",
    });
  });

  it("las fechas dichas mandan, sin pasar de hoy ni de 366 días", () => {
    expect(
      rangoDeReporte("mes", ahora, {
        desde: "2026-11-01",
        hasta: "2026-11-30",
      }),
    ).toEqual({
      desde: "2026-11-01",
      hasta: "2026-11-30",
      nombre: "del 1/11 al 30/11",
    });
    expect(
      rangoDeReporte("mes", ahora, { desde: "2026-12-01", hasta: "2027-01-31" })
        .hasta,
    ).toBe("2026-12-09");
    expect(rangoDeReporte("mes", ahora, { desde: "2020-01-01" }).desde).toBe(
      "2025-12-09",
    );
    // Una fecha imposible no se usa: va el período.
    expect(rangoDeReporte("hoy", ahora, { desde: "2026-02-30" }).desde).toBe(
      "2026-12-09",
    );
  });
});

const meta: ReportMeta = {
  report: "customers",
  currency: "ARS",
  timezone: "America/Argentina/Buenos_Aires",
  from: "2026-11-10",
  to: "2026-12-09",
  comparison: "previous",
  previousFrom: "2026-10-11",
  previousTo: "2026-11-09",
  branchIds: ["b"],
  generatedAt: "2026-12-09T18:00:00Z",
  dataQuality: { partial: false, warnings: [] },
};

const kpi = (
  unit: ReportKpi["unit"],
  value: string,
  previous: string | null = null,
  changePct: number | null = null,
): ReportKpi => ({ unit, available: true, value, previous, changePct });

describe("de cada pestaña a texto", () => {
  it("resumen: los medios de pago van en castellano, no con su código", () => {
    const reporte = {
      meta,
      kpis: {
        netSales: kpi("money", "7059600"),
        grossProfit: kpi("money", "2421006"),
        averageTicket: kpi("money", "3529800"),
        unitsSold: kpi("count", "5"),
      },
      charts: {
        topProducts: [],
        salesByCategory: [],
        paymentMethods: [
          { id: "CASH", name: "CASH", value: "5000000", sharePct: 70.8 },
          {
            id: "MERCADO_PAGO",
            name: "MERCADO_PAGO",
            value: "2059600",
            sharePct: 29.2,
          },
        ],
      },
      tables: {
        branches: [],
        alerts: [],
        cashClosures: { count: 0, differenceMinor: "0" },
      },
    } as unknown as ReportOverview;
    const texto = textoDelResumen(reporte);
    expect(texto).toContain("• Efectivo:");
    expect(texto).toContain("• Mercado Pago:");
    expect(texto).not.toContain("CASH");
  });

  it("clientes: la que más debe y la que más compra, con sus importes", () => {
    const reporte = {
      meta,
      kpis: {
        activeCustomers: kpi("count", "12", "10", 20),
        accountBalance: kpi("money", "50000000"),
        collected: kpi("money", "1234567"),
        debtors: kpi("count", "3"),
      },
      charts: {
        trendUnit: "day",
        trend: [],
        topCustomers: [
          {
            id: "a",
            name: "Juan Pérez",
            value: "9000000",
            sharePct: 40,
            tickets: 7,
          },
        ],
        aging: [{ id: "0", name: "Al día", value: "0" }],
      },
      tables: {
        debtors: [
          {
            id: "b",
            name: "Clínica San Martín",
            balanceMinor: "4500050",
            overdueMinor: "100000",
            oldestDaysOverdue: 12,
            // 23:30 del 4/12 en Argentina.
            lastPaymentAt: "2026-12-05T02:30:00Z",
          },
        ],
        collections: [],
        loyalty: {
          identifiedSharePct: 100,
          returningPct: null,
          retentionPct: 75,
          newCustomers: 2,
          returningCustomers: 10,
          medianDaysBetween: 7,
          purchasesPerCustomer: null,
          spendPerCustomerMinor: null,
          segments: [],
          newVsReturning: [],
          frequency: [],
          cohorts: [],
          toRecover: [],
        },
      },
    } as unknown as ReportCustomers;
    const texto = textoDeClientes(reporte).replace(/\u00a0/g, " ");
    expect(texto).toContain("CLIENTES Y CUENTAS CORRIENTES (del 10/11 al 9/12");
    expect(texto).toContain(
      "• Clientes identificados que compraron: 12; período anterior: 10 (+20 %)",
    );
    expect(texto).toContain("• Juan Pérez: $ 90.000,00, 7 compras");
    expect(texto).toContain(
      "• Clínica San Martín: $ 45.000,50, vencido $ 1.000,00 (12 días), último pago el 4/12",
    );
    // Lo que está en cero no se lista.
    expect(texto).not.toContain("Al día");
    // Lo que se debe es de hoy, no del período.
    expect(texto).toContain("Clientes que más deben (saldo de hoy");
    expect(texto).toContain(
      "• Deuda vencida hoy: ningún cliente tiene deuda vencida",
    );

    // Con atraso, el total vencido y cuántos clientes lo deben.
    const conAtraso = {
      ...reporte,
      charts: {
        ...reporte.charts,
        aging: [
          { id: "current", name: "Al día", value: "500000" },
          { id: "1-30", name: "1 a 30 días", value: "60000" },
          { id: "31-60", name: "31 a 60 días", value: "40000" },
        ],
      },
    } as ReportCustomers;
    expect(textoDeClientes(conAtraso).replace(/\u00a0/g, " ")).toContain(
      "• Deuda vencida hoy: $ 1.000,00, de 1 cliente",
    );
  });

  it("rentabilidad: la que más ganancia deja y la de mejor margen", () => {
    const fila = (name: string, profit: string, margin: number) => ({
      id: name,
      name,
      netSalesMinor: "1000000",
      costMinor: "0",
      profitMinor: profit,
      marginPct: margin,
      units: 10,
    });
    const reporte = {
      meta: { ...meta, report: "profitability" },
      kpis: {
        grossProfit: { ...kpi("money", "300000"), estimated: true },
        marginPct: { ...kpi("percent", "31.94", "30"), changePp: 1.94 },
        costOfSales: kpi("money", "700000"),
        profitPerTicket: kpi("money", "5000"),
      },
      charts: {
        trendUnit: "day",
        trend: [],
        products: [
          fila("Actron 600", "200000", 20),
          fila("Ibupirac", "100000", 45.5),
        ],
        categories: [],
        profitChanges: [],
      },
      tables: {
        branches: [],
        lowMargin: [],
        marginTargetPct: 25,
        costCoveragePct: 98.2,
      },
    } as unknown as ReportProfitability;
    const texto = textoDeRentabilidad(reporte).replace(/\u00a0/g, " ");
    expect(texto).toContain("• Ganancia bruta: $ 3.000,00 (estimado)");
    expect(texto).toContain(
      "• Margen: 31,9 %; período anterior: 30 % (+1,9 puntos)",
    );
    expect(texto).toMatch(
      /Productos que más ganancia dejan:\n• Actron 600: ganancia \$ 2\.000,00, margen 20 %/,
    );
    expect(texto).toMatch(
      /Productos con mejor margen[^\n]*\n• Ibupirac: margen 45,5 %/,
    );
  });

  it("inventario: lo que tiene poco stock y lo que vence", () => {
    const reporte = {
      meta: { ...meta, report: "inventory" },
      kpis: {
        stockValue: kpi("money", "100000000"),
        lowStock: kpi("count", "4"),
        outOfStock: kpi("count", "1"),
        expiringLots: kpi("count", "2"),
      },
      charts: {
        trendUnit: "day",
        trend: [],
        categories: [],
        health: { healthy: 90, low: 4, out: 1, expiring: 2, expired: 0 },
        stockDays: [],
        expiryByMonth: [],
      },
      tables: {
        expiring: [
          {
            lotId: "l",
            product: "Amoxidal 500",
            lot: "A12",
            branch: "Central",
            expiresAt: "2027-01-15",
            quantity: 30,
            daysLeft: 37,
            valueMinor: null,
          },
        ],
        critical: [
          {
            id: "p",
            name: "Actron 600",
            stock: 3,
            soldLast30: 1200,
            dailyUnits: 40,
            coverageDays: 0,
          },
        ],
        lowStockThreshold: 5,
        expiryWindowDays: 90,
        units: { sellable: 15000, expired: 0 },
        showsValue: true,
      },
    } as unknown as ReportInventory;
    const texto = textoDeInventario(reporte).replace(/\u00a0/g, " ");
    expect(texto).toContain("• Productos con stock bajo (5 u. o menos): 4");
    expect(texto).toContain(
      "• Actron 600: stock 3, vendió 1.200 u. en 30 días, alcanza para 0 días",
    );
    expect(texto).toContain(
      "• Amoxidal 500 (lote A12, Central): 30 u., vence el 15/1 (faltan 37 días)",
    );
  });
});

describe("ruteo de preguntas (SISTEMA-137)", () => {
  it("rankings de compras", () => {
    expect(pideUnRanking("¿A qué proveedor le compramos más?")).toBe(true);
    expect(pideUnRanking("¿Qué productos aumentaron de costo?")).toBe(true);
    expect(pideUnRanking("¿cuál fue la última compra?")).toBe(false);
  });
});

describe("preguntas del detalle de cada pestaña (SISTEMA-137)", () => {
  it.each([
    ["¿qué tengo de sobrestock?", "inventario"],
    ["¿cuánta plata parada tengo en stock de más?", "inventario"],
    ["¿qué vendí debajo del costo?", "rentabilidad"],
    ["¿qué laboratorio vendo más?", "ventas"],
    ["¿cuánto vendí con factura y cuánto con comprobante interno?", "ventas"],
    ["¿qué preventista vendió más?", "ventas"],
    ["¿cuántos pedidos de preventa se entregaron?", "ventas"],
    ["¿qué clientes compraron menos este mes?", "clientes"],
    ["¿cuánto tardan en pagar los clientes de cuenta corriente?", "clientes"],
    ["¿a qué proveedor conviene comprarle el ibuprofeno?", "compras"],
  ])("«%s» va a %s", (pregunta, tema) => {
    expect(temasPorReglas(pregunta)).toContain(tema);
  });
});
