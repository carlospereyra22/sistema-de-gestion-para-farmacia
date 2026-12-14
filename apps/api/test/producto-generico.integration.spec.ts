import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { concederDerivados } from "./support/permisos-derivados";

// Medicamento genérico (SISTEMA-127): sólo un medicamento puede serlo, se
// audita el cambio y la base rechaza un genérico que no sea medicamento.
describe("medicamento genérico (base local, rollback)", () => {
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

  it("guarda el genérico, lo apaga si deja de ser medicamento y lo audita", async () => {
    const rollback = new Error("ROLLBACK_GENERICO");
    await expect(
      prisma.$transaction(
        async (tx) => {
          const org = await tx.organization.create({
            data: { name: "Genéricos" },
          });
          const user = await tx.user.create({
            data: {
              email: `${randomUUID()}@example.invalid`,
              passwordHash: "t",
            },
          });
          const permission = await tx.permission.upsert({
            where: { code: "CATALOG_MANAGE" },
            update: {},
            create: { code: "CATALOG_MANAGE", description: "CATALOG_MANAGE" },
          });
          const role = await tx.role.create({
            data: {
              organizationId: org.id,
              code: "ADMIN",
              name: "Admin",
              permissions: { create: { permissionId: permission.id } },
            },
          });
          await concederDerivados(tx, role.id);
          await tx.userOrganization.create({
            data: {
              organizationId: org.id,
              userId: user.id,
              roles: { create: { roleId: role.id } },
            },
          });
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
          const generico = (id: string) =>
            tx.product
              .findUniqueOrThrow({ where: { id }, select: { isGeneric: true } })
              .then((p) => p.isGeneric);

          // Alta: un medicamento genérico queda marcado.
          const { id } = await catalog.create(user.id, org.id, {
            name: "OMEPRAZOL GENERICO",
            isMedication: true,
            isGeneric: true,
            priceMinor: 350_000,
          });
          expect(await generico(id)).toBe(true);

          // Alta: algo que no es medicamento nunca queda genérico.
          const otro = await catalog.create(user.id, org.id, {
            name: "ALCOHOL EN GEL",
            isMedication: false,
            isGeneric: true,
            priceMinor: 120_000,
          });
          expect(await generico(otro.id)).toBe(false);

          // Edición sin tocar el genérico: se conserva.
          await catalog.updateProduct(user.id, org.id, id, {
            name: "OMEPRAZOL 20 MG",
          });
          expect(await generico(id)).toBe(true);

          // Al dejar de ser medicamento se apaga y queda auditado.
          await catalog.updateProduct(user.id, org.id, id, {
            isMedication: false,
          });
          expect(await generico(id)).toBe(false);
          const audit = await tx.auditLog.findFirstOrThrow({
            where: {
              entityId: id,
              action: "PRODUCT_CLASSIFICATION_UPDATED",
            },
            orderBy: { createdAt: "desc" },
          });
          expect(audit.before).toMatchObject({ isGeneric: true });
          expect(audit.after).toMatchObject({ isGeneric: false });

          // La base tampoco acepta un genérico que no es medicamento.
          await expect(
            tx.$executeRaw`UPDATE "Product" SET "isGeneric" = true WHERE id = ${id}::uuid`,
          ).rejects.toThrow(/Product_isGeneric_medication_check/);

          throw rollback;
        },
        { timeout: 30_000 },
      ),
    ).rejects.toBe(rollback);
  });
});
