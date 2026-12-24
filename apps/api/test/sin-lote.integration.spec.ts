import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { CatalogService } from "../src/catalog/catalog.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { InventoryService } from "../src/inventory/inventory.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { PurchasesService } from "../src/purchases/purchases.service";
import { ReportSalesData } from "../src/reports/report-sales-data";
import { SalesService } from "../src/sales/sales.service";
import { TransfersService } from "../src/transfers/transfers.service";

// Productos sin lote y/o sin vencimiento (SISTEMA-183): dos opciones separadas.
// Sin lote, el stock va a un lote interno por costo y vencimiento.
describe("productos sin lote o sin vencimiento (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  let otra: PrismaService;
  const schema = `sin_lote_${randomUUID().replaceAll("-", "")}`;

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
        timeout: 90_000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0) throw new Error("No se pudo preparar el esquema");
    const environment = { databaseUrl: url.toString() } as EnvironmentService;
    db = new PrismaService(environment);
    otra = new PrismaService(environment);
    await Promise.all([db.$connect(), otra.$connect()]);
  }, 100_000);

  afterAll(async () => {
    await Promise.all([db?.$disconnect(), otra?.$disconnect()]);
    if (app && /^sin_lote_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function fixture() {
    const org = await db.organization.create({ data: { name: "Pañalera" } });
    const sucursal = (name: string, code: string) =>
      db.branch.create({ data: { organizationId: org.id, name, code } });
    const branch = await sucursal("Centro", "CEN");
    const norte = await sucursal("Norte", "NOR");
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    const permisos = await Promise.all(
      [
        "CATALOG_MANAGE",
        "CATALOG_PRICE",
        "CATALOG_READ",
        "PURCHASE_MANAGE",
        "PURCHASE_RECEIVE",
        "PURCHASE_READ",
        "SALE_MANAGE",
        "INVENTORY_READ",
        "INVENTORY_MANAGE",
        "INVENTORY_ADJUST",
        "COST_READ",
      ].map((code) =>
        db.permission.upsert({
          where: { code },
          update: {},
          create: { code, description: code },
        }),
      ),
    );
    const role = await db.role.create({
      data: {
        organizationId: org.id,
        code: "ADMIN",
        name: "Admin",
        permissions: { create: permisos.map((p) => ({ permissionId: p.id })) },
      },
    });
    await db.userOrganization.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        displayName: "Ana",
        roles: { create: { roleId: role.id } },
      },
    });
    for (const { id } of [branch, norte])
      await db.userBranch.create({ data: { userId: user.id, branchId: id } });
    const supplier = await db.supplier.create({
      data: { organizationId: org.id, name: "Distribuidora" },
    });
    const register = await db.cashRegister.create({
      data: { branchId: branch.id, name: "Mostrador" },
    });
    const session = await db.cashSession.create({
      data: {
        cashRegisterId: register.id,
        openedById: user.id,
        openingAmountMinor: 0n,
      },
    });
    const audit = new AuditService(db);
    const catalog = new CatalogService(db);
    const { id: panal } = await catalog.create(user.id, org.id, {
      name: "Pañal XG x 50",
      isMedication: false,
      sinLote: true,
      sinVencimiento: true,
      priceMinor: 2_000_000,
    });
    const recibir = (
      costo: number,
      quantity: number,
      extra: {
        lotNumber?: string;
        productId?: string;
        branchId?: string;
        expiresAt?: Date;
      } = {},
      cliente = db,
    ) =>
      new InventoryService(cliente, new AuditService(cliente)).receive(
        user.id,
        {
          organizationId: org.id,
          branchId: branch.id,
          productId: panal,
          supplierId: supplier.id,
          lotNumber: "",
          quantity,
          unitCostMinor: costo,
          ...extra,
        },
      );
    const comprar = (costo: number, quantity: number) =>
      new PurchasesService(db, audit).direct(user.id, org.id, branch.id, {
        supplierId: supplier.id,
        clientOperationId: randomUUID(),
        items: [{ productId: panal, quantity, unitCostMinor: costo }],
        receipts: [
          {
            productId: panal,
            quantity,
            lotNumber: "Sin lote",
            expiresAt: new Date("2027-01-31"),
          },
        ],
      });
    const vender = (quantity: number) =>
      new SalesService(db, audit).complete(user.id, org.id, branch.id, {
        clientOperationId: randomUUID(),
        items: [{ productId: panal, quantity }],
        payments: [
          {
            method: "CASH",
            amountMinor: quantity * 2_000_000,
            cashSessionId: session.id,
          },
        ],
      });
    const lotes = async (branchId = branch.id, productId = panal) =>
      (
        await db.productLot.findMany({
          where: { branchId, productId },
          orderBy: { createdAt: "asc" },
        })
      ).map((l) => [
        l.number,
        l.quantity,
        Number(l.unitCostMinor),
        l.expiresAt,
      ]);
    const costoVendido = async () =>
      (
        await new ReportSalesData(db).branchTotals(
          Prisma.sql`s."organizationId" = ${org.id}::uuid`,
          Prisma.sql`cr."organizationId" = ${org.id}::uuid`,
        )
      ).get(branch.id)!.cost;
    return {
      org,
      branch,
      norte,
      user,
      supplier,
      audit,
      catalog,
      inventory: new InventoryService(db, audit),
      panal,
      recibir,
      comprar,
      vender,
      lotes,
      costoVendido,
    };
  }

  it("un lote interno por costo, y comprar más caro no cambia la ganancia ya hecha", async () => {
    const f = await fixture();
    // Lo que se mande de lote o vencimiento no cuenta.
    await f.recibir(1000, 10, {
      lotNumber: "X",
      expiresAt: new Date("2027-01-31"),
    });
    await f.comprar(1000, 5);
    expect(await f.lotes()).toEqual([["Sin lote", 15, 1000, null]]);
    await f.vender(4);
    expect(await f.costoVendido()).toBe(4000n);

    await f.comprar(1500, 5);
    await f.recibir(1500, 1);
    expect(await f.lotes()).toEqual([
      ["Sin lote", 11, 1000, null],
      ["Sin lote 2", 6, 1500, null],
    ]);
    expect(await f.costoVendido()).toBe(4000n);

    // Sale primero lo más viejo: 11 a 1000 y 1 a 1500.
    await f.vender(12);
    expect((await f.lotes()).map(([, cantidad]) => cantidad)).toEqual([0, 5]);
    expect(await f.costoVendido()).toBe(16_500n);
  });

  it("sumar por ajuste con otro costo no le cambia el costo al lote", async () => {
    const f = await fixture();
    const lote = await f.recibir(1000, 10);
    const ajustar = (unitCostMinor?: number) =>
      f.inventory.adjust(f.user.id, {
        organizationId: f.org.id,
        branchId: f.branch.id,
        lotId: lote.id,
        quantity: 2,
        reason: "Conteo",
        supplierId: f.supplier.id,
        unitCostMinor,
      });
    await ajustar();
    await ajustar(1200);
    expect(await f.lotes()).toEqual([
      ["Sin lote", 12, 1000, null],
      ["Sin lote 2", 2, 1200, null],
    ]);
  });

  it("de un lote interno sólo se corrige el costo", async () => {
    const f = await fixture();
    const lote = await f.recibir(1000, 10);
    const corregir = (number: string, expiresAt: string | null) =>
      f.inventory.editLot(f.user.id, f.org.id, f.branch.id, lote.id, {
        number,
        expiresAt,
        expectedVersion: 0,
        reason: "Corrección",
        unitCostMinor: "1100",
      });
    await expect(corregir("L-1", null)).rejects.toThrow("no lleva lote");
    await expect(corregir("Sin lote", "2027-01-31")).rejects.toThrow(
      "no lleva vencimiento",
    );
    await corregir("Sin lote", null);
    expect(await f.lotes()).toEqual([["Sin lote", 10, 1100, null]]);
  });

  it("al transferir entra al lote interno de su costo en el destino", async () => {
    const f = await fixture();
    // En Norte «Sin lote» tiene otro costo.
    await f.recibir(900, 3, { branchId: f.norte.id });
    const lote = await f.recibir(1000, 10);
    const transfers = new TransfersService(db, f.audit, f.catalog);
    const { id } = await transfers.create(f.user.id, f.org.id, f.branch.id, {
      destinationBranchId: f.norte.id,
      items: [{ lotId: lote.id, quantity: 4 }],
    });
    await transfers.dispatch(f.user.id, f.org.id, f.branch.id, id);
    await transfers.receive(f.user.id, f.org.id, f.norte.id, id);
    expect(await f.lotes()).toEqual([["Sin lote", 6, 1000, null]]);
    expect(await f.lotes(f.norte.id)).toEqual([
      ["Sin lote", 3, 900, null],
      ["Sin lote 2", 4, 1000, null],
    ]);
  });

  it("dos ingresos a la vez no crean dos lotes ni pierden unidades", async () => {
    const f = await fixture();
    await Promise.all([
      f.recibir(1000, 3),
      f.recibir(1000, 4, {}, otra),
      f.recibir(1000, 5),
    ]);
    expect(await f.lotes()).toEqual([["Sin lote", 12, 1000, null]]);
  });

  it("lo ya cargado con lote queda igual y, al apagarlo, vuelve a usar el lote", async () => {
    const f = await fixture();
    const { id } = await f.catalog.create(f.user.id, f.org.id, {
      name: "Mamadera",
      isMedication: false,
      priceMinor: 100_000,
    });
    const vence = new Date("2027-05-31");
    await f.recibir(500, 2, {
      productId: id,
      lotNumber: "A1",
      expiresAt: vence,
    });
    const cambiar = (valor: boolean) =>
      f.catalog.updateProduct(f.user.id, f.org.id, id, {
        sinLote: valor,
        sinVencimiento: valor,
      });
    await cambiar(true);
    await f.recibir(500, 3, { productId: id, lotNumber: "A1" });
    await cambiar(false);
    await f.recibir(500, 1, { productId: id, lotNumber: "A2" });
    expect(await f.lotes(f.branch.id, id)).toEqual([
      ["A1", 2, 500, vence],
      ["Sin lote", 3, 500, null],
      ["A2", 1, 500, null],
    ]);
  });

  it("sólo sin lote: no pide número, pero separa y guarda cada vencimiento", async () => {
    const f = await fixture();
    const { id } = await f.catalog.create(f.user.id, f.org.id, {
      name: "Toallitas húmedas",
      isMedication: false,
      sinLote: true,
      priceMinor: 100_000,
    });
    const enero = new Date("2027-01-31");
    const marzo = new Date("2027-03-31");
    const lote = await f.recibir(500, 2, { productId: id, expiresAt: enero });
    await f.recibir(500, 3, { productId: id, expiresAt: marzo });
    await f.recibir(500, 4, { productId: id, expiresAt: enero });
    expect(await f.lotes(f.branch.id, id)).toEqual([
      ["Sin lote", 6, 500, enero],
      ["Sin lote 2", 3, 500, marzo],
    ]);
    // El vencimiento se puede corregir; el número, no.
    const corregir = (number: string) =>
      f.inventory.editLot(f.user.id, f.org.id, f.branch.id, lote.id, {
        number,
        expiresAt: "2027-02-28",
        expectedVersion: 1,
        reason: "Corrección",
      });
    await expect(corregir("L-1")).rejects.toThrow("no lleva lote");
    await corregir("Sin lote");
    expect((await f.lotes(f.branch.id, id))[0]![3]).toEqual(
      new Date("2027-02-28"),
    );
  });

  it("sólo sin vencimiento: sigue pidiendo el lote e ignora la fecha", async () => {
    const f = await fixture();
    const vence = new Date("2027-01-31");
    const { id } = await f.catalog.create(f.user.id, f.org.id, {
      name: "Chupete",
      isMedication: false,
      priceMinor: 100_000,
    });
    await f.recibir(500, 1, {
      productId: id,
      lotNumber: "A1",
      expiresAt: vence,
    });
    await f.catalog.updateProduct(f.user.id, f.org.id, id, {
      sinVencimiento: true,
    });
    await f.recibir(500, 2, { productId: id, lotNumber: "A1" });
    await f.recibir(500, 3, {
      productId: id,
      lotNumber: "B2",
      expiresAt: vence,
    });
    expect(await f.lotes(f.branch.id, id)).toEqual([
      ["A1", 3, 500, vence],
      ["B2", 3, 500, null],
    ]);
  });

  it("un medicamento nunca queda sin lote ni sin vencimiento", async () => {
    const f = await fixture();
    const marcado = (id: string) =>
      db.product
        .findUniqueOrThrow({ where: { id } })
        .then((p) => [p.sinLote, p.sinVencimiento]);
    const { id } = await f.catalog.create(f.user.id, f.org.id, {
      name: "Ibuprofeno 400",
      isMedication: true,
      sinLote: true,
      sinVencimiento: true,
      priceMinor: 100_000,
    });
    expect(await marcado(id)).toEqual([false, false]);
    // Se apaga al pasar a medicamento, y la base tampoco lo acepta.
    await f.catalog.updateProduct(f.user.id, f.org.id, f.panal, {
      isMedication: true,
    });
    expect(await marcado(f.panal)).toEqual([false, false]);
    await expect(
      db.$executeRaw`UPDATE "Product" SET "sinLote" = true WHERE id = ${id}::uuid`,
    ).rejects.toThrow(/sinLote_medication_check/);
    await expect(
      db.$executeRaw`UPDATE "Product" SET "sinVencimiento" = true WHERE id = ${id}::uuid`,
    ).rejects.toThrow(/sinVencimiento_medication_check/);
  });
});
