import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { CatalogService } from "../src/catalog/catalog.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Stock inicial al crear un producto (SISTEMA-183): el producto y sus unidades
// se guardan juntos, o no se guarda nada.
describe("producto nuevo con stock inicial (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  const schema = `stock_ini_${randomUUID().replaceAll("-", "")}`;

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
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
  }, 100_000);

  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^stock_ini_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function fixture(permisos = ["CATALOG_MANAGE", "INVENTORY_MANAGE"]) {
    const org = await db.organization.create({ data: { name: "Comercio" } });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Centro", code: "CEN" },
    });
    const supplier = await db.supplier.create({
      data: { organizationId: org.id, name: "Distribuidora" },
    });
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    const codigos = await Promise.all(
      permisos.map((code) =>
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
        code: "ROL",
        name: "Rol",
        permissions: { create: codigos.map((p) => ({ permissionId: p.id })) },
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
    await db.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    type Producto = Parameters<CatalogService["create"]>[2];
    type Stock = NonNullable<Parameters<CatalogService["create"]>[3]>;
    const crear = (producto: Partial<Producto> = {}, stock?: Partial<Stock>) =>
      new CatalogService(db).create(
        user.id,
        org.id,
        {
          name: "Mamadera",
          isMedication: false,
          priceMinor: 9000,
          ...producto,
        },
        stock && {
          branchId: branch.id,
          supplierId: null,
          lotNumber: "A1",
          quantity: 50,
          unitCostMinor: 5000,
          ...stock,
        },
      );
    return {
      org,
      branch,
      supplier,
      crear,
      productos: () => db.product.count({ where: { organizationId: org.id } }),
      lotes: () =>
        db.productLot.findMany({ where: { organizationId: org.id } }),
      movimientos: () =>
        db.inventoryMovement.findMany({ where: { organizationId: org.id } }),
    };
  }

  it("crea el producto con su lote, proveedor, costo y movimiento", async () => {
    const f = await fixture();
    const vence = new Date("2027-05-31");
    const { id } = await f.crear(
      {},
      { supplierId: f.supplier.id, expiresAt: vence },
    );
    expect(await f.lotes()).toMatchObject([
      {
        productId: id,
        branchId: f.branch.id,
        number: "A1",
        quantity: 50,
        unitCostMinor: 5000n,
        expiresAt: vence,
      },
    ]);
    expect(await f.movimientos()).toMatchObject([
      {
        productId: id,
        type: "PURCHASE_RECEIPT",
        quantity: 50,
        supplierId: f.supplier.id,
      },
    ]);
  });

  it("con los dos switches entra al lote interno, sin fecha", async () => {
    const f = await fixture();
    await f.crear(
      { sinLote: true, sinVencimiento: true },
      { lotNumber: "X", expiresAt: new Date("2027-05-31") },
    );
    expect(await f.lotes()).toMatchObject([
      { number: "Sin lote", quantity: 50, expiresAt: null },
    ]);
  });

  it("si el stock no se puede cargar, tampoco queda el producto", async () => {
    const f = await fixture();
    const ajena = await fixture();
    await expect(
      f.crear(
        { isMedication: true, sinLote: true, name: "Ibuprofeno 400" },
        { lotNumber: " " },
      ),
    ).rejects.toThrow("Falta el número de lote");
    await expect(
      f.crear({}, { supplierId: ajena.supplier.id }),
    ).rejects.toThrow("proveedor no está disponible");
    await expect(f.crear({}, { branchId: ajena.branch.id })).rejects.toThrow(
      "sucursal no está disponible",
    );
    expect(await f.productos()).toBe(0);
    expect(await f.lotes()).toEqual([]);
  });

  it("sin permiso de Inventario crea productos, pero no con stock", async () => {
    const f = await fixture(["CATALOG_MANAGE"]);
    await expect(f.crear({}, {})).rejects.toThrow(/permiso/i);
    expect(await f.productos()).toBe(0);
    await f.crear();
    expect(await f.productos()).toBe(1);
    expect(await f.movimientos()).toEqual([]);
  });
});
