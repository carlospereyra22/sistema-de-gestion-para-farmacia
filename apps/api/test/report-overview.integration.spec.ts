import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { ReportAccessService } from "../src/reports/report-access.service";
import { ReportOverviewService } from "../src/reports/report-overview.service";
import { ReportEmpresasService } from "../src/reports/report-empresas.service";
import { ReportDetalleData } from "../src/reports/report-detalle-data";
import { ReportSalesData } from "../src/reports/report-sales-data";
import { ReportSalesService } from "../src/reports/report-sales.service";
import { ReportProfitabilityService } from "../src/reports/report-profitability.service";
import { ReportProductsService } from "../src/reports/report-products.service";
import { ReportInventoryService } from "../src/reports/report-inventory.service";
import { ReportPurchasesService } from "../src/reports/report-purchases.service";
import { ReportCustomersService } from "../src/reports/report-customers.service";

/**
 * Caso armado a mano (octubre 2026, importes en centavos):
 * - V1 Centro 10/10: 3 u. de A a 1000 (lote costo 400). Paga 2000 efectivo + 1500
 *   transferencia: vuelto 500 -> efectivo neto 1500. El 25/10 devuelve 1 u.
 * - V2 Norte 20/10: concepto manual 1000 (sin lote ni producto), tarjeta.
 * - V3 Centro 31/10 23:59 local: 1 u. de A a 1000, cuenta corriente.
 * - Excluidas: anulada del 12/10 y venta del 01/11 00:00 local.
 * - Periodo anterior (31/08 a 30/09): 1 u. de A a 2000.
 */
describe("report overview isolated schema", () => {
  let app: TestingModule, db: PrismaService, reports: ReportOverviewService;
  let salesReport: ReportSalesService;
  const schema = `report_overview_${randomUUID().replaceAll("-", "")}`;
  const now = new Date("2026-11-05T12:00:00Z");
  const october = { from: "2026-10-01", to: "2026-10-31" };
  let fixture: Awaited<ReturnType<typeof seed>>;

  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Local test DB only");
    url.searchParams.set("schema", schema);
    const result = spawnSync(
      process.execPath,
      [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
      {
        env: { ...process.env, DATABASE_URL: url.toString() },
        timeout: 90000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error(
        "Could not prepare isolated schema: " +
          String(result.stderr).replaceAll(url.toString(), "[database]"),
      );
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    reports = new ReportOverviewService(
      db,
      new ReportAccessService(db),
      new ReportSalesData(db),
    );
    salesReport = new ReportSalesService(
      db,
      new ReportAccessService(db),
      new ReportSalesData(db),
      new ReportDetalleData(db),
    );
    fixture = await seed();
  }, 100000);
  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^report_overview_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function user(
    orgId: string,
    codes: string[],
    branchIds: string[],
  ): Promise<string> {
    const created = await db.user.create({
      data: { email: randomUUID() + "@example.invalid", passwordHash: "x" },
    });
    const permissions = await Promise.all(
      codes.map((code) =>
        db.permission.upsert({
          where: { code },
          update: {},
          create: { code, description: code },
        }),
      ),
    );
    const role = await db.role.create({
      data: {
        organizationId: orgId,
        code: `R${randomUUID().slice(0, 8)}`,
        name: "Test",
        permissions: {
          create: permissions.map((p) => ({ permissionId: p.id })),
        },
      },
    });
    await db.userOrganization.create({
      data: {
        userId: created.id,
        organizationId: orgId,
        roles: { create: { roleId: role.id } },
      },
    });
    for (const branchId of branchIds)
      await db.userBranch.create({ data: { userId: created.id, branchId } });
    return created.id;
  }

  async function seed() {
    const org = await db.organization.create({ data: { name: "Resumen" } });
    const [centro, norte] = await Promise.all(
      ["Centro", "Norte"].map((name, index) =>
        db.branch.create({
          data: { organizationId: org.id, name, code: `R${index}` },
        }),
      ),
    );
    const owner = await user(
      org.id,
      ["REPORT_READ", "REPORT_PROFIT_READ"],
      [centro!.id, norte!.id],
    );
    const category = await db.category.create({
      data: { organizationId: org.id, name: "Analgésicos" },
    });
    const product = await db.product.create({
      data: {
        organizationId: org.id,
        name: "Producto A",
        categoryId: category.id,
      },
    });
    const lot = await db.productLot.create({
      data: {
        organizationId: org.id,
        branchId: centro!.id,
        productId: product.id,
        number: "L1",
        quantity: 3,
        unitCostMinor: 400n,
        expiresAt: new Date("2026-12-01"),
      },
    });
    const register = await db.cashRegister.create({
      data: { branchId: centro!.id, name: "Caja 1" },
    });
    const session = await db.cashSession.create({
      data: {
        cashRegisterId: register.id,
        openedById: owner,
        openingAmountMinor: 1000n,
        openedAt: new Date("2026-10-10T11:00:00Z"),
        closedAt: new Date("2026-10-10T23:00:00Z"),
        closingAmountMinor: 2400n,
      },
    });
    await db.cashMovement.create({
      data: {
        cashSessionId: session.id,
        type: "OUT",
        amountMinor: 500n,
        reason: "Vuelto",
        actorId: owner,
      },
    });
    const sale = (data: {
      branchId: string;
      status?: "COMPLETED" | "CANCELLED";
      completedAt: string;
      totalMinor: bigint;
      items: {
        productId?: string;
        description?: string;
        lotId?: string;
        quantity: number;
        unitPriceMinor: bigint;
      }[];
      payments: {
        method: "CASH" | "CARD" | "TRANSFER" | "ACCOUNT";
        amountMinor: bigint;
        cashSessionId?: string;
      }[];
    }) =>
      db.sale.create({
        data: {
          organizationId: org.id,
          branchId: data.branchId,
          status: data.status ?? "COMPLETED",
          totalMinor: data.totalMinor,
          completedAt: new Date(data.completedAt),
          items: { create: data.items },
          payments: { create: data.payments },
        },
        include: { items: true },
      });
    const v1 = await sale({
      branchId: centro!.id,
      completedAt: "2026-10-10T13:00:00Z",
      totalMinor: 3000n,
      items: [
        {
          productId: product.id,
          lotId: lot.id,
          quantity: 3,
          unitPriceMinor: 1000n,
        },
      ],
      payments: [
        { method: "CASH", amountMinor: 2000n, cashSessionId: session.id },
        { method: "TRANSFER", amountMinor: 1500n, cashSessionId: session.id },
      ],
    });
    await sale({
      branchId: norte!.id,
      completedAt: "2026-10-20T13:00:00Z",
      totalMinor: 1000n,
      items: [
        { description: "Concepto manual", quantity: 1, unitPriceMinor: 1000n },
      ],
      payments: [{ method: "CARD", amountMinor: 1000n }],
    });
    await sale({
      branchId: centro!.id,
      completedAt: "2026-11-01T02:59:00Z",
      totalMinor: 1000n,
      items: [
        {
          productId: product.id,
          lotId: lot.id,
          quantity: 1,
          unitPriceMinor: 1000n,
        },
      ],
      payments: [{ method: "ACCOUNT", amountMinor: 1000n }],
    });
    await sale({
      branchId: centro!.id,
      status: "CANCELLED",
      completedAt: "2026-10-12T13:00:00Z",
      totalMinor: 9999n,
      items: [{ productId: product.id, quantity: 9, unitPriceMinor: 1111n }],
      payments: [{ method: "CASH", amountMinor: 9999n }],
    });
    await sale({
      branchId: centro!.id,
      completedAt: "2026-11-01T03:00:00Z",
      totalMinor: 7777n,
      items: [{ productId: product.id, quantity: 7, unitPriceMinor: 1111n }],
      payments: [{ method: "CASH", amountMinor: 7777n }],
    });
    await sale({
      branchId: centro!.id,
      completedAt: "2026-09-15T13:00:00Z",
      totalMinor: 2000n,
      items: [
        {
          productId: product.id,
          lotId: lot.id,
          quantity: 1,
          unitPriceMinor: 2000n,
        },
      ],
      payments: [{ method: "CASH", amountMinor: 2000n }],
    });
    await db.customerReturn.create({
      data: {
        organizationId: org.id,
        branchId: centro!.id,
        saleId: v1.id,
        actorId: owner,
        reason: "Devolucion",
        createdAt: new Date("2026-10-25T13:00:00Z"),
        items: { create: { saleItemId: v1.items[0]!.id, quantity: 1 } },
      },
    });
    return { org, centro: centro!, norte: norte!, owner };
  }

  it("KPIs con devoluciones, anuladas, limites de dia y comparacion", async () => {
    const result = await reports.overview(
      fixture.owner,
      fixture.org.id,
      october,
      now,
    );
    expect(result.kpis.netSales).toMatchObject({
      value: "4000",
      previous: "2000",
      changePct: 100,
    });
    expect(result.kpis.averageTicket.value).toBe("1667");
    expect(result.kpis.unitsSold).toMatchObject({ value: "3", previous: "1" });
    expect(result.kpis.grossProfit).toMatchObject({
      value: "1800",
      previous: "1600",
      changePct: 12.5,
      estimated: true,
    });
    expect(result.meta.dataQuality.warnings[0]).toContain("75");
  });

  it("pago mixto con vuelto: los medios suman lo facturado, nunca el doble", async () => {
    const result = await reports.overview(
      fixture.owner,
      fixture.org.id,
      october,
      now,
    );
    const methods = Object.fromEntries(
      result.charts.paymentMethods.map((item) => [item.id, item.value]),
    );
    expect(methods).toEqual({
      CASH: "1500",
      TRANSFER: "1500",
      CARD: "1000",
      ACCOUNT: "1000",
    });
  });

  it("graficos y tabla concilian con los KPIs", async () => {
    const result = await reports.overview(
      fixture.owner,
      fixture.org.id,
      october,
      now,
    );
    const sum = (values: string[]) =>
      values.reduce((total, value) => total + BigInt(value), 0n).toString();
    expect(result.charts.salesTrend).toHaveLength(31);
    expect(sum(result.charts.salesTrend.map((point) => point.value))).toBe(
      "4000",
    );
    expect(sum(result.charts.salesByCategory.map((item) => item.value))).toBe(
      "4000",
    );
    expect(result.charts.salesByCategory.map((item) => item.name)).toEqual([
      "Analgésicos",
      "Conceptos manuales",
    ]);
    expect(sum(result.tables.branches.map((row) => row.netSalesMinor))).toBe(
      "4000",
    );
    expect(
      result.tables.branches.map((row) => [
        row.name,
        row.netSalesMinor,
        row.tickets,
        row.sharePct,
      ]),
    ).toEqual([
      ["Centro", "3000", 2, 75],
      ["Norte", "1000", 1, 25],
    ]);
    expect(result.charts.topProducts).toEqual([
      expect.objectContaining({ name: "Producto A", units: 3, value: "3000" }),
    ]);
  });

  it("alertas y cierres de caja", async () => {
    const result = await reports.overview(
      fixture.owner,
      fixture.org.id,
      october,
      now,
    );
    expect(result.tables.alerts).toEqual([
      { kind: "expired", count: 0, threshold: 0 },
      { kind: "expiring", count: 1, threshold: 90 },
      { kind: "lowStock", count: 1, threshold: 5 },
    ]);
    // Esperado: 1000 fondo + 2000 efectivo cobrado − 500 vuelto = 2500; contado 2400.
    expect(result.tables.cashClosures).toMatchObject({
      count: 1,
      expectedMinor: "2500",
      countedMinor: "2400",
      differenceMinor: "-100",
    });
  });

  it("sin permiso de costos no envia ganancia", async () => {
    const limited = await user(
      fixture.org.id,
      ["REPORT_READ"],
      [fixture.centro.id, fixture.norte.id],
    );
    const result = await reports.overview(
      limited,
      fixture.org.id,
      october,
      now,
    );
    expect(result.kpis.grossProfit).toMatchObject({
      available: false,
      unavailableReason: "FORBIDDEN",
      value: null,
    });
    expect(
      result.tables.branches.every((row) => row.grossProfitMinor === null),
    ).toBe(true);
    expect(result.meta.dataQuality.warnings).toEqual([]);
  });

  it("un usuario de una sola sucursal ve solo esa", async () => {
    const single = await user(
      fixture.org.id,
      ["REPORT_READ"],
      [fixture.centro.id],
    );
    const result = await reports.overview(
      single,
      fixture.org.id,
      { ...october, branchId: "all" },
      now,
    );
    expect(result.meta.branchIds).toEqual([fixture.centro.id]);
    expect(result.kpis.netSales.value).toBe("3000");
  });

  it("rechaza filtros que el Resumen no usa", async () => {
    await expect(
      reports.overview(
        fixture.owner,
        fixture.org.id,
        { ...october, staleDays: 30 },
        now,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  describe("todas las empresas juntas (SISTEMA-178)", () => {
    /** Otra empresa de la misma persona, con una venta de 2000 el 15/10. */
    async function segunda(userId: string, codes: string[]) {
      const org = await db.organization.create({
        data: { name: "Pañalera", rubro: "PANALERA" },
      });
      const branch = await db.branch.create({
        data: { organizationId: org.id, name: "Única", code: "U" },
      });
      const permissions = await db.permission.findMany({
        where: { code: { in: codes } },
      });
      const role = await db.role.create({
        data: {
          organizationId: org.id,
          code: "R",
          name: "Test",
          permissions: {
            create: permissions.map((p) => ({ permissionId: p.id })),
          },
        },
      });
      await db.userOrganization.create({
        data: {
          userId,
          organizationId: org.id,
          roles: { create: { roleId: role.id } },
        },
      });
      await db.userBranch.create({ data: { userId, branchId: branch.id } });
      await db.sale.create({
        data: {
          organizationId: org.id,
          branchId: branch.id,
          status: "COMPLETED",
          totalMinor: 2000n,
          completedAt: new Date("2026-10-15T13:00:00Z"),
          items: {
            create: [
              { description: "Pañales", quantity: 1, unitPriceMinor: 2000n },
            ],
          },
          payments: { create: [{ method: "CASH", amountMinor: 2000n }] },
        },
      });
      return org;
    }
    const servicio = () =>
      new ReportEmpresasService(
        db,
        new ReportAccessService(db),
        new ReportSalesData(db),
      );
    const persona = () =>
      user(
        fixture.org.id,
        ["REPORT_READ", "REPORT_PROFIT_READ"],
        [fixture.centro.id, fixture.norte.id],
      );

    it("suma las dos y cada una coincide con su Resumen", async () => {
      const duenio = await persona();
      const otra = await segunda(duenio, ["REPORT_READ", "REPORT_PROFIT_READ"]);
      const [juntas, una, dos] = await Promise.all([
        servicio().empresas(duenio, october, now),
        reports.overview(duenio, fixture.org.id, october, now),
        reports.overview(duenio, otra.id, october, now),
      ]);
      expect(juntas.kpis.netSales.value).toBe("6000");
      expect(juntas.kpis.tickets.value).toBe("4");
      expect(
        juntas.empresas.map((e) => [
          e.name,
          e.netSalesMinor,
          e.grossProfitMinor,
        ]),
      ).toEqual([
        ["Resumen", una.kpis.netSales.value, una.kpis.grossProfit.value],
        ["Pañalera", dos.kpis.netSales.value, "0"],
      ]);
      expect(juntas.empresas[0]!.cash).toMatchObject({
        count: 1,
        differenceMinor: "-100",
      });
      expect(juntas.empresas[0]!.branches).toHaveLength(2);
      const medios = Object.fromEntries(
        juntas.paymentMethods.map(({ id, value }) => [id, value]),
      );
      expect(medios.CASH).toBe("3500");
      for (const serie of juntas.trend.empresas)
        expect(serie.values).toHaveLength(juntas.trend.buckets.length);
    });

    it("deja afuera la empresa donde no ve reportes o ya no está", async () => {
      const duenio = await persona();
      const otra = await segunda(duenio, []);
      const sinPermiso = await servicio().empresas(duenio, october, now);
      expect(sinPermiso.empresas.map(({ name }) => name)).toEqual(["Resumen"]);
      await db.userOrganization.updateMany({
        where: { userId: duenio, organizationId: { not: otra.id } },
        data: { active: false },
      });
      await expect(servicio().empresas(duenio, october, now)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it("sin permiso de ganancia en una, la suma la excluye y avisa", async () => {
      const duenio = await persona();
      await segunda(duenio, ["REPORT_READ"]);
      const r = await servicio().empresas(duenio, october, now);
      expect(r.kpis.grossProfit.value).toBe("1800");
      expect(
        r.empresas.find(({ name }) => name === "Pañalera")?.grossProfitMinor,
      ).toBeNull();
      expect(r.meta.warnings.join(" ")).toContain("no incluye Pañalera");
    });

    it("una empresa bloqueada por el abono no se suma y se avisa", async () => {
      const duenio = await persona();
      const otra = await segunda(duenio, ["REPORT_READ"]);
      const plan = await db.subscriptionPlan.findFirstOrThrow();
      await db.organizationSubscription.create({
        data: {
          organizationId: otra.id,
          planId: plan.id,
          trialEndsAt: new Date("2026-01-01"),
          suspendedAt: new Date("2026-02-01"),
        },
      });
      const r = await servicio().empresas(duenio, october, now);
      expect(r.empresas.map(({ name }) => name)).toEqual(["Resumen"]);
      expect(r.meta.warnings.join(" ")).toContain("No se suma Pañalera");
    });
  });

  // Pestaña Ventas (SISTEMA-115) sobre el mismo caso. 10/10 y 31/10 son sábado
  // y 20/10 martes; V1 y V2 a las 10 local, V3 a las 23:59 local.
  it("Ventas: KPIs iguales al Resumen y lectura rápida del período", async () => {
    const [sales, overview] = await Promise.all([
      salesReport.sales(fixture.owner, fixture.org.id, october, now),
      reports.overview(fixture.owner, fixture.org.id, october, now),
    ]);
    expect(sales.kpis.netSales).toEqual(overview.kpis.netSales);
    expect(sales.kpis.averageTicket).toEqual(overview.kpis.averageTicket);
    expect(sales.kpis.unitsSold).toEqual(overview.kpis.unitsSold);
    expect(sales.kpis.tickets).toMatchObject({ value: "3", previous: "1" });
    expect(sales.charts.paymentMethods).toEqual(overview.charts.paymentMethods);
    expect(sales.tables.insights).toMatchObject({
      peakHour: { hour: 10, amountMinor: "4000", sharePct: 80 },
      bestWeekday: { weekday: 6, amountMinor: "4000", sharePct: 80 },
      topBranch: { id: fixture.centro.id, sharePct: 75 },
      returns: { value: "1000", previous: "0" },
      returnRatePct: 20,
      unitsPerTicket: 1,
    });
  });

  it("Ventas: hora, mapa de calor y sucursales concilian", async () => {
    const result = await salesReport.sales(
      fixture.owner,
      fixture.org.id,
      october,
      now,
    );
    const sum = (values: string[]) =>
      values.reduce((total, value) => total + BigInt(value), 0n).toString();
    // Facturado (5000), no neto: las devoluciones no tienen hora de venta.
    expect(result.charts.byHour).toHaveLength(24);
    expect(sum(result.charts.byHour.map((row) => row.amountMinor))).toBe(
      "5000",
    );
    expect(result.charts.byHour[10]).toMatchObject({
      amountMinor: "4000",
      tickets: 2,
      previousAmountMinor: "2000",
    });
    // 3 tickets: 3000, 1000 y 1000 centavos (todos hasta $5.000).
    expect(result.charts.ticketSizes[0]).toMatchObject({
      id: "5k",
      tickets: 3,
      amountMinor: "5000",
    });
    // Octubre tiene 5 sábados: 4000 / 5 = 800 de promedio.
    expect(result.charts.weekdayAverage[5]).toEqual({
      weekday: 6,
      averageMinor: "800",
      days: 5,
    });
    expect(result.charts.heatmap).toEqual([
      { weekday: 2, hour: 10, amountMinor: "1000", tickets: 1 },
      { weekday: 6, hour: 10, amountMinor: "3000", tickets: 1 },
      { weekday: 6, hour: 23, amountMinor: "1000", tickets: 1 },
    ]);
    const centro = result.tables.branches.find(
      (row) => row.id === fixture.centro.id,
    );
    expect(centro).toMatchObject({
      netSalesMinor: "3000",
      previousNetSalesMinor: "2000",
      changePct: 50,
      tickets: 2,
      averageTicketMinor: "2000",
    });
    expect(sum(result.tables.branches.map((row) => row.netSalesMinor))).toBe(
      result.kpis.netSales.value,
    );
    // Con dos sucursales hay una línea por sucursal que suma su neto.
    expect(result.charts.branchTrend).toHaveLength(2);
    for (const line of result.charts.branchTrend)
      expect(sum(line.values)).toBe(
        result.tables.branches.find((row) => row.id === line.id)!.netSalesMinor,
      );
  });

  it("Ventas: agrupa por semana y rechaza la hora en la evolución", async () => {
    const weekly = await salesReport.sales(
      fixture.owner,
      fixture.org.id,
      { ...october, granularity: "week" },
      now,
    );
    expect(weekly.charts.trendUnit).toBe("week");
    expect(weekly.charts.trend.map((row) => row.bucket)).toEqual([
      "2026-09-28",
      "2026-10-05",
      "2026-10-12",
      "2026-10-19",
      "2026-10-26",
    ]);
    expect(
      weekly.charts.trend
        .reduce((total, row) => total + BigInt(row.value), 0n)
        .toString(),
    ).toBe("4000");
    await expect(
      salesReport.sales(
        fixture.owner,
        fixture.org.id,
        { ...october, granularity: "hour" },
        now,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  // Resto de las pestañas (SISTEMA-116) sobre el mismo caso.
  const services = () => {
    const access = new ReportAccessService(db);
    const data = new ReportSalesData(db);
    const detalle = new ReportDetalleData(db);
    return {
      profitability: new ReportProfitabilityService(db, access, data, detalle),
      products: new ReportProductsService(db, access, data, detalle),
      inventory: new ReportInventoryService(db, access, detalle),
      purchases: new ReportPurchasesService(db, access, detalle),
      customers: new ReportCustomersService(db, access, detalle),
    };
  };

  it("Rentabilidad: misma ganancia que el Resumen y margen ponderado", async () => {
    const [result, overview] = await Promise.all([
      services().profitability.profitability(
        fixture.owner,
        fixture.org.id,
        october,
        now,
      ),
      reports.overview(fixture.owner, fixture.org.id, october, now),
    ]);
    expect(result.kpis.grossProfit.value).toBe(overview.kpis.grossProfit.value);
    // Ventas con costo 3000, costo 1200: margen 60 %; anterior 2000/400: 80 %.
    expect(result.kpis.marginPct).toMatchObject({
      value: "60",
      previous: "80",
      changePp: -20,
    });
    expect(result.kpis.costOfSales.value).toBe("1200");
    const sum = (values: string[]) =>
      values.reduce((total, value) => total + BigInt(value), 0n).toString();
    expect(sum(result.charts.trend.map((row) => row.profitMinor))).toBe("1800");
    expect(sum(result.tables.branches.map((row) => row.profitMinor))).toBe(
      "1800",
    );
    expect(result.tables.costCoveragePct).toBe(75);
  });

  it("Rentabilidad exige el permiso de costos", async () => {
    const limited = await user(
      fixture.org.id,
      ["REPORT_READ"],
      [fixture.centro.id],
    );
    await expect(
      services().profitability.profitability(
        limited,
        fixture.org.id,
        october,
        now,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("Productos: top, Pareto y stock del alcance", async () => {
    const result = await services().products.products(
      fixture.owner,
      fixture.org.id,
      october,
      now,
    );
    expect(result.charts.top[0]).toMatchObject({ units: 3 });
    expect(result.kpis.paretoProducts.value).toBe("1");
    expect(result.tables.pareto.ofProducts).toBe(1);
    expect(Number(result.kpis.activeProducts.value)).toBeGreaterThan(0);
  });

  it("Inventario, Compras y Clientes responden con permisos y exigen los suyos", async () => {
    const full = await user(
      fixture.org.id,
      ["REPORT_READ", "REPORT_PROFIT_READ", "PURCHASE_READ", "ACCOUNT_READ"],
      [fixture.centro.id, fixture.norte.id],
    );
    const tabs = services();
    const inventory = await tabs.inventory.inventory(
      full,
      fixture.org.id,
      october,
      now,
    );
    expect(inventory.charts.trend).toHaveLength(31);
    expect(inventory.tables.showsValue).toBe(true);
    const purchases = await tabs.purchases.purchases(
      full,
      fixture.org.id,
      october,
      now,
    );
    expect(purchases.meta.report).toBe("purchases");
    const customers = await tabs.customers.customers(
      full,
      fixture.org.id,
      october,
      now,
    );
    expect(customers.charts.aging).toHaveLength(7);
    // Fidelidad (SISTEMA-117) también corre contra la base real.
    expect(customers.tables.loyalty.segments).toHaveLength(5);
    expect(customers.tables.loyalty.newVsReturning).toHaveLength(31);
    expect(inventory.charts.expiryByMonth).toHaveLength(7);
    expect(purchases.charts.duesCalendar).toHaveLength(7);
    expect(purchases.charts.buyVsSell).toHaveLength(31);
    expect(inventory.charts.stockDays.every((row) => row.units > 0)).toBe(true);
    await expect(
      tabs.purchases.purchases(fixture.owner, fixture.org.id, october, now),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      tabs.customers.customers(fixture.owner, fixture.org.id, october, now),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("detalle de droguería: laboratorios, comprobantes y sobrestock concilian (SISTEMA-137)", async () => {
    const full = await user(
      fixture.org.id,
      ["REPORT_READ", "REPORT_PROFIT_READ", "PURCHASE_READ", "ACCOUNT_READ"],
      [fixture.centro.id, fixture.norte.id],
    );
    const tabs = services();
    const sum = (values: readonly string[]) =>
      values.reduce((total, value) => total + BigInt(value), 0n).toString();
    const [sales, profitability, products, inventory, purchases, customers] =
      await Promise.all([
        salesReport.sales(full, fixture.org.id, october, now),
        tabs.profitability.profitability(full, fixture.org.id, october, now),
        tabs.products.products(full, fixture.org.id, october, now),
        tabs.inventory.inventory(full, fixture.org.id, october, now),
        tabs.purchases.purchases(full, fixture.org.id, october, now),
        tabs.customers.customers(full, fixture.org.id, october, now),
      ]);
    // Los comprobantes suman todos los tickets; sin preventa no hay pedidos.
    expect(
      sales.charts.documents?.reduce((total, row) => total + row.tickets, 0),
    ).toBe(3);
    expect(sales.tables.orders).toBeUndefined();
    // La ganancia por laboratorio es la misma que la total.
    expect(
      sum(
        profitability.charts.laboratories?.map((row) => row.profitMinor) ?? [],
      ),
    ).toBe("1800");
    expect(products.tables.ranking?.[0]).toMatchObject({ units: 3, abc: "A" });
    expect(
      sum(products.charts.laboratories?.map((row) => row.value) ?? []),
    ).toBe(products.tables.ranking?.[0]?.netSalesMinor);
    // El stock por laboratorio es el stock vendible.
    expect(
      inventory.charts.laboratories?.reduce(
        (total, row) => total + row.units,
        0,
      ),
    ).toBe(inventory.tables.units.sellable);
    expect(inventory.tables.overstock?.days).toBe(90);
    expect(inventory.charts.branches).toHaveLength(2);
    expect(purchases.tables.paymentTerms?.rows).toEqual(expect.any(Array));
    expect(purchases.tables.supplierPrices?.extraMinor).toEqual(
      expect.any(String),
    );
    expect(customers.tables.collectionBehaviour?.rows).toEqual(
      expect.any(Array),
    );
    expect(customers.tables.customerChanges).toEqual(expect.any(Array));
  });
});
