import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Test, type TestingModule } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { AuditService } from "../src/audit/audit.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PartiesService } from "../src/parties/parties.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { PurchasesService } from "../src/purchases/purchases.service";

// SISTEMA-204: un proveedor con plazos distintos según el producto y la deuda
// de una recepción separada en un vencimiento por plazo.
describe("plazos por producto de un proveedor (esquema aislado)", () => {
  let app: TestingModule;
  let db: PrismaService;
  const schema = `plazos_proveedor_${randomUUID().replaceAll("-", "")}`;
  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Sólo base local de desarrollo");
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
      throw new Error("No se pudo preparar el esquema aislado");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
  }, 100000);
  afterAll(async () => {
    await db?.$disconnect();
    if (app && /^plazos_proveedor_[a-f0-9]{32}$/.test(schema))
      await app
        .get(PrismaService)
        .$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await app?.close();
  });

  async function fixture(
    codigos = [
      "PARTY_READ",
      "SUPPLIER_MANAGE",
      "PURCHASE_READ",
      "PURCHASE_MANAGE",
      "PURCHASE_RECEIVE",
      "PAYABLE_MANAGE",
    ],
  ) {
    const org = await db.organization.create({ data: { name: "Plazos" } });
    const branch = await db.branch.create({
      data: { organizationId: org.id, name: "Central", code: "PLZ" },
    });
    const user = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    const permissions = await Promise.all(
      codigos.map((code) =>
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
        code: "COMPRAS",
        name: "Compras",
        permissions: {
          create: permissions.map((p) => ({ permissionId: p.id })),
        },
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
    const supplier = await db.supplier.create({
      data: {
        organizationId: org.id,
        name: "Droguería",
        accountEnabled: true,
        accountTermDays: 30,
      },
    });
    const madre = await db.category.create({
      data: { organizationId: org.id, name: "Perfumería" },
    });
    const hija = await db.category.create({
      data: { organizationId: org.id, name: "Cremas", parentId: madre.id },
    });
    const [leche, crema] = await Promise.all([
      db.product.create({ data: { organizationId: org.id, name: "Leche" } }),
      db.product.create({
        data: { organizationId: org.id, name: "Crema", categoryId: hija.id },
      }),
    ]);
    const parties = new PartiesService(db);
    const guardar = async (
      plazos: Parameters<PartiesService["guardarPlazos"]>[3]["plazos"],
      expectedUpdatedAt?: string,
    ) =>
      parties.guardarPlazos(user.id, org.id, supplier.id, {
        plazos,
        expectedUpdatedAt:
          expectedUpdatedAt ??
          (
            await db.supplier.findUniqueOrThrow({ where: { id: supplier.id } })
          ).updatedAt.toISOString(),
      });
    return {
      org,
      branch,
      user,
      supplier,
      madre,
      hija,
      leche,
      crema,
      parties,
      guardar,
      // El mismo armado que usa la aplicación, contra el esquema aislado.
      purchases: new PurchasesService(db, new AuditService(db)),
    };
  }

  it("se guardan, se leen con sus subcategorías y quedan auditados", async () => {
    const f = await fixture();
    await f.guardar([
      { tipo: "PRODUCTO", id: f.leche.id, dias: 7 },
      { tipo: "CATEGORIA", id: f.madre.id, dias: 60 },
    ]);
    const [proveedor] = (await f.parties.list(
      f.user.id,
      f.org.id,
      "suppliers",
    )) as { plazos: unknown[] }[];
    expect(proveedor?.plazos).toEqual([
      { tipo: "PRODUCTO", id: f.leche.id, nombre: "Leche", dias: 7 },
      {
        tipo: "CATEGORIA",
        id: f.madre.id,
        nombre: "Perfumería",
        dias: 60,
        subcategorias: [f.hija.id],
      },
    ]);
    expect(
      await db.auditLog.count({
        where: {
          entityId: f.supplier.id,
          action: "SUPPLIER_PRODUCT_TERMS_UPDATED",
        },
      }),
    ).toBe(1);
    // Guardar de nuevo reemplaza la lista.
    await f.guardar([]);
    expect(
      await db.plazoProveedor.count({ where: { supplierId: f.supplier.id } }),
    ).toBe(0);
  });

  it("rechaza lo de otra empresa, una edición vieja y a quien no tiene permiso", async () => {
    const f = await fixture();
    const otra = await fixture();
    await expect(
      f.guardar([{ tipo: "PRODUCTO", id: otra.leche.id, dias: 7 }]),
    ).rejects.toThrow("ya no está disponible");
    await expect(
      f.guardar(
        [{ tipo: "PRODUCTO", id: f.leche.id, dias: 7 }],
        new Date(0).toISOString(),
      ),
    ).rejects.toThrow("El proveedor cambió");
    const sinPermiso = await fixture(["PARTY_READ"]);
    await expect(
      sinPermiso.guardar([
        { tipo: "PRODUCTO", id: sinPermiso.leche.id, dias: 7 },
      ]),
    ).rejects.toThrow();
    // La base tampoco deja un renglón con dos destinos.
    await expect(
      db.plazoProveedor.create({
        data: {
          organizationId: f.org.id,
          supplierId: f.supplier.id,
          productId: f.leche.id,
          categoryId: f.madre.id,
          dias: 7,
        },
      }),
    ).rejects.toThrow();
  });

  it("la recepción registra un vencimiento por plazo, y sólo si suman el total", async () => {
    const f = await fixture();
    const compra = (dues: { dueOn: string; amountMinor: string }[]) =>
      f.purchases.direct(f.user.id, f.org.id, f.branch.id, {
        clientOperationId: randomUUID(),
        supplierId: f.supplier.id,
        items: [
          { productId: f.leche.id, quantity: 2, unitCostMinor: 1000 },
          { productId: f.crema.id, quantity: 1, unitCostMinor: 3000 },
        ],
        receipts: [
          { productId: f.leche.id, quantity: 2, lotNumber: "A" },
          { productId: f.crema.id, quantity: 1, lotNumber: "B" },
        ],
        debt: { amountMinor: "5000", dueOn: "2099-01-07", dues },
      });
    await compra([
      { dueOn: "2099-01-07", amountMinor: "2000" },
      { dueOn: "2099-03-01", amountMinor: "3000" },
    ]);
    const deuda = await db.supplierPayableInvoice.findFirstOrThrow({
      where: { organizationId: f.org.id },
      include: { dues: { orderBy: { sequence: "asc" } } },
    });
    expect(deuda.amountMinor).toBe(5000n);
    expect(
      deuda.dues.map((d) => [
        d.dueOn?.toISOString().slice(0, 10),
        d.amountMinor,
      ]),
    ).toEqual([
      ["2099-01-07", 2000n],
      ["2099-03-01", 3000n],
    ]);
    // Si no suman, no entra ni la deuda ni la mercadería.
    const antes = await db.purchaseReceipt.count();
    await expect(
      compra([{ dueOn: "2099-01-07", amountMinor: "4999" }]),
    ).rejects.toThrow("debe coincidir con el total");
    expect(await db.purchaseReceipt.count()).toBe(antes);
  });
});
