import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { CatalogService } from "../src/catalog/catalog.service";

// Costo a mano e IVA del producto (SISTEMA-132, de DRO-17 y DRO-31 de la
// droguería): un producto sin compras puede tener un costo a mano, que sólo
// ve y cambia quien tiene COST_READ. El IVA arranca en 21 % (o exento si es
// medicamento) y se cambia en la ficha.
describe("costo a mano e IVA del producto (base local, rollback)", () => {
  let app: TestingModule;
  let prisma: PrismaService;
  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Local test DB only");
    prisma = app.get(PrismaService);
    await prisma.$connect();
  });
  afterAll(async () => {
    await app?.close();
  });

  it("guarda el costo a mano con permiso de costos y el IVA del producto", async () => {
    const rollback = new Error("ROLLBACK_COSTO_MANUAL_IVA");
    await expect(
      prisma.$transaction(
        async (tx) => {
          const org = await tx.organization.create({
            data: { name: "Costo manual" },
          });
          const permiso = (code: string) =>
            tx.permission.upsert({
              where: { code },
              update: {},
              create: { code, description: code },
            });
          const [catalogManage, catalogRead, costRead] = await Promise.all([
            permiso("CATALOG_MANAGE"),
            permiso("CATALOG_READ"),
            permiso("COST_READ"),
          ]);
          // Uno ve costos; el otro administra el catálogo pero no ve costos.
          const usuario = async (code: string, permisos: { id: string }[]) => {
            const user = await tx.user.create({
              data: {
                email: `${randomUUID()}@example.invalid`,
                passwordHash: "t",
              },
            });
            const role = await tx.role.create({
              data: {
                organizationId: org.id,
                code,
                name: code,
                permissions: {
                  create: permisos.map((p) => ({ permissionId: p.id })),
                },
              },
            });
            await tx.userOrganization.create({
              data: {
                organizationId: org.id,
                userId: user.id,
                roles: { create: { roleId: role.id } },
              },
            });
            return user.id;
          };
          const dueño = await usuario("ADMIN", [
            catalogManage,
            catalogRead,
            costRead,
          ]);
          const encargado = await usuario("ENCARGADO", [
            catalogManage,
            catalogRead,
          ]);
          const scoped = new Proxy(tx, {
            get(target, key) {
              return key === "$transaction"
                ? (
                    fn: (client: Prisma.TransactionClient) => Promise<unknown>,
                  ) => fn(tx)
                : Reflect.get(target, key);
            },
          }) as unknown as PrismaService;
          const catalog = new CatalogService(scoped);
          const producto = (id: string) =>
            tx.product.findUniqueOrThrow({ where: { id } });

          const { id } = await catalog.create(dueño, org.id, {
            name: "SHAMPOO SUAVE 400 ML",
            priceMinor: 450_000,
            saleUnit: "UNIT",
            manualCostMinor: 300_000,
          });
          expect((await producto(id)).manualCostMinor).toBe(300_000n);
          // Sin IVA elegido: no medicamento, 21 %.
          expect((await producto(id)).vatRate).toBe("IVA_21");

          const { id: remedio } = await catalog.create(dueño, org.id, {
            name: "IBUPROFENO 400 X 10",
            isMedication: true,
            priceMinor: 150_000,
          });
          expect((await producto(remedio)).manualCostMinor).toBeNull();
          expect((await producto(remedio)).vatRate).toBe("EXENTO");

          await catalog.updateProduct(dueño, org.id, id, {
            manualCostMinor: 320_000,
            vatRate: "IVA_10_5",
          });
          expect((await producto(id)).manualCostMinor).toBe(320_000n);
          expect((await producto(id)).vatRate).toBe("IVA_10_5");
          // Sin el campo, la edición no toca el costo.
          await catalog.updateProduct(dueño, org.id, id, { name: "SHAMPOO" });
          expect((await producto(id)).manualCostMinor).toBe(320_000n);

          // Sin COST_READ: no lo ve en el catálogo y no lo puede cambiar.
          const visto = (lista: { id: string; manualCostMinor: unknown }[]) =>
            lista.find((p) => p.id === id)?.manualCostMinor;
          expect(visto(await catalog.list(dueño, org.id))).toBe("320000");
          expect(visto(await catalog.list(encargado, org.id))).toBeNull();
          await expect(
            catalog.updateProduct(encargado, org.id, id, {
              manualCostMinor: 1,
            }),
          ).rejects.toThrow("No tenés permiso");
          // El resto de la ficha sí la edita.
          await catalog.updateProduct(encargado, org.id, id, {
            vatRate: "EXENTO",
          });
          expect((await producto(id)).vatRate).toBe("EXENTO");
          expect((await producto(id)).manualCostMinor).toBe(320_000n);

          await catalog.updateProduct(dueño, org.id, id, {
            manualCostMinor: null,
          });
          expect((await producto(id)).manualCostMinor).toBeNull();

          await expect(
            tx.$executeRaw`UPDATE "Product" SET "manualCostMinor" = -1 WHERE id = ${id}::uuid`,
          ).rejects.toThrow();
          throw rollback;
        },
        { timeout: 60_000 },
      ),
    ).rejects.toBe(rollback);
  });
});
