import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Test, type TestingModule } from "@nestjs/testing";
import type { Rubro } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { CatalogOfflineService } from "../src/catalog/catalogo-sin-conexion.service";
import { PreciosParaRevisarService } from "../src/catalog/precios-para-revisar.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { costosVigentes } from "../src/inventory/costo-vigente";
import { InventoryService } from "../src/inventory/inventory.service";
import { PrismaService } from "../src/prisma/prisma.service";

// SISTEMA-222: el costo se puede cambiar en Productos aunque haya compras. Vale
// el más nuevo, igual en todos los rubros, sin tocar los lotes ni las compras.
describe("costo editable en Productos (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  const schema = `costo_editable_${randomUUID().replaceAll("-", "")}`;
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
      throw new Error("Could not prepare isolated schema");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
  }, 100000);
  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^costo_editable_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function empresa(rubro: Rubro) {
    const org = await db.organization.create({ data: { name: rubro, rubro } });
    const sucursal = (name: string, code: string) =>
      db.branch.create({ data: { organizationId: org.id, name, code } });
    const centro = await sucursal("Centro", "CEN");
    const norte = await sucursal("Norte", "NOR");
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "t" },
    });
    const permisos = await Promise.all(
      [
        "INVENTORY_MANAGE",
        "CATALOG_READ",
        "CATALOG_MANAGE",
        "CATALOG_PRICE",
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
        name: "Dueño",
        permissions: { create: permisos.map((p) => ({ permissionId: p.id })) },
      },
    });
    await db.userOrganization.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        roles: { create: { roleId: role.id } },
      },
    });
    for (const { id } of [centro, norte])
      await db.userBranch.create({ data: { userId: user.id, branchId: id } });
    const general = await db.priceList.create({
      data: { organizationId: org.id, name: "Precio general" },
    });
    const producto = await db.product.create({
      data: { organizationId: org.id, name: "Producto", saleUnit: "UNIT" },
    });
    await db.productPrice.create({
      data: {
        productId: producto.id,
        priceListId: general.id,
        amountMinor: 600000n,
      },
    });
    const catalogo = new CatalogService(db);
    const inventario = new InventoryService(db, new AuditService(db));
    const id = producto.id;
    return {
      org: org.id,
      dueño: user.id,
      centro: centro.id,
      norte: norte.id,
      id,
      inventario,
      revisar: new PreciosParaRevisarService(db, catalogo),
      sinInternet: new CatalogOfflineService(db, catalogo),
      compra: (branchId: string, lotNumber: string, unitCostMinor: number) =>
        inventario.receive(user.id, {
          organizationId: org.id,
          branchId,
          productId: id,
          supplierId: null,
          lotNumber,
          quantity: 5,
          unitCostMinor,
        }),
      escribir: (manualCostMinor: number | null) =>
        catalogo.updateProduct(user.id, org.id, id, { manualCostMinor }),
      costo: async (branchId = centro.id) => {
        const vale = (
          await costosVigentes(db, {
            organizationId: org.id,
            branchId,
            productIds: [id],
          })
        ).get(id);
        return vale && [vale.costoMinor, vale.origen];
      },
      enLaLista: async () =>
        (await catalogo.list(user.id, org.id)).find((p) => p.id === id)!,
    };
  }

  it.each<Rubro>(["FARMACIA", "PANALERA", "COMERCIO", "VETERINARIA", "OPTICA"])(
    "en %s vale el costo más nuevo",
    async (rubro) => {
      const f = await empresa(rubro);
      await f.compra(f.centro, "A", 400000);
      expect(await f.costo()).toEqual([400000n, "COMPRA"]);

      // Se cambia aunque haya compras, y vale en todas las sucursales.
      await f.compra(f.norte, "N", 390000);
      await f.escribir(450000);
      expect(await f.costo()).toEqual([450000n, "A_MANO"]);
      expect(await f.costo(f.norte)).toEqual([450000n, "A_MANO"]);
      expect(await f.enLaLista()).toMatchObject({
        manualCostMinor: "450000",
        manualCostAt: expect.any(String) as string,
        prices: [{ amountMinor: "600000" }],
      });
      // El lote conserva lo que se pagó: las ganancias no cambian.
      const lotes = await db.productLot.findMany({
        where: { productId: f.id },
        orderBy: { number: "asc" },
      });
      expect(lotes.map((l) => l.unitCostMinor)).toEqual([400000n, 390000n]);

      // Una compra más cara lo reemplaza y el precio queda para revisar.
      await f.compra(f.centro, "B", 500000);
      expect(await f.costo()).toEqual([500000n, "COMPRA"]);
      expect(await f.costo(f.norte)).toEqual([450000n, "A_MANO"]);
      expect(await f.revisar.listar(f.dueño, f.org)).toMatchObject([
        { anteriorMinor: "450000", nuevoMinor: "500000" },
      ]);

      // Una más barata también lo reemplaza, sin aviso.
      await f.compra(f.centro, "C", 420000);
      expect(await f.costo()).toEqual([420000n, "COMPRA"]);
      expect(await f.revisar.listar(f.dueño, f.org)).toEqual([]);
    },
    60000,
  );

  it("borrarlo vuelve a la última compra, y queda quién lo cambió", async () => {
    const f = await empresa("PANALERA");
    await f.compra(f.centro, "A", 400000);
    await f.escribir(450000);
    await f.escribir(null);
    expect(await f.costo()).toEqual([400000n, "COMPRA"]);
    const registros = await db.auditLog.findMany({
      where: { entityId: f.id, action: "PRODUCT_UPDATED" },
      orderBy: { createdAt: "asc" },
    });
    expect(registros).toMatchObject([
      {
        actorId: f.dueño,
        before: { costoVigenteMinor: "400000" },
        after: { manualCostMinor: "450000" },
      },
      {
        actorId: f.dueño,
        before: { costoVigenteMinor: "450000" },
        after: { manualCostMinor: null },
      },
    ]);
  }, 60000);

  it("el de antes, sin fecha, no le gana a una compra", async () => {
    const f = await empresa("COMERCIO");
    await db.product.update({
      where: { id: f.id },
      data: { manualCostMinor: 450000n },
    });
    expect(await f.costo()).toEqual([450000n, "A_MANO"]);
    await f.compra(f.centro, "A", 400000);
    expect(await f.costo()).toEqual([400000n, "COMPRA"]);
  }, 60000);

  it("corregirlo actualiza el aviso abierto de que subió", async () => {
    const f = await empresa("FARMACIA");
    await f.compra(f.centro, "A", 400000);
    await f.compra(f.centro, "B", 500000);
    await f.escribir(480000);
    expect(await f.revisar.listar(f.dueño, f.org)).toMatchObject([
      { anteriorMinor: "400000", nuevoMinor: "480000" },
    ]);
    await f.escribir(400000);
    expect(await f.revisar.listar(f.dueño, f.org)).toEqual([]);
  }, 60000);

  it("escrito sin internet vale desde esa hora, no desde que se envió", async () => {
    const f = await empresa("VETERINARIA");
    await f.compra(f.centro, "A", 400000);
    const sinInternet = (minutos: number, manualCostMinor: number) =>
      f.sinInternet.catalogOffline(f.dueño, f.org, f.centro, {
        tipo: "EDICION",
        productId: f.id,
        cuerpo: { manualCostMinor },
        clientOperationId: randomUUID(),
        occurredAt: new Date(Date.now() - minutos * 60000).toISOString(),
        deviceId: randomUUID(),
      } as Parameters<CatalogOfflineService["catalogOffline"]>[3]);
    // La compra entró después de haberlo escrito.
    await sinInternet(30, 450000);
    expect(await f.costo()).toEqual([400000n, "COMPRA"]);
    await db.inventoryMovement.updateMany({
      where: { productId: f.id },
      data: { occurredAt: new Date(Date.now() - 3600000) },
    });
    expect(await f.costo()).toEqual([450000n, "A_MANO"]);
  }, 60000);
});
