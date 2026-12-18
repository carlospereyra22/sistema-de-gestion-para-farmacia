import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { concederDerivados } from "./support/permisos-derivados";

// Código interno antes de guardar (SISTEMA-164): se ve y se imprime sin escribir
// nada; el producto guardado queda con ese mismo código.
describe("código interno propuesto (base local, rollback)", () => {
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

  it("descartado no deja rastro y guardado es el que se imprimió", async () => {
    const rollback = new Error("ROLLBACK_CODIGO_INTERNO");
    await expect(
      prisma.$transaction(
        async (tx) => {
          const org = await tx.organization.create({
            data: { name: "Código interno" },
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
          const codigos = () =>
            tx.productBarcode.findMany({ where: { organizationId: org.id } });

          // Se genera y se cancela: en la base no quedó nada.
          const descartado = await catalog.proponerCodigoInterno(
            user.id,
            org.id,
          );
          expect(descartado.code).toMatch(/^SG\d{12}$/);
          expect(await codigos()).toHaveLength(0);
          expect(
            await tx.product.count({ where: { organizationId: org.id } }),
          ).toBe(0);

          // Se genera y se guarda: vale el código que ya se imprimió.
          const propuesto = await catalog.proponerCodigoInterno(
            user.id,
            org.id,
          );
          expect(propuesto.code).not.toBe(descartado.code);
          const alta = {
            name: "Alcohol en gel",
            priceMinor: 120000,
            generateInternalBarcode: true,
            productId: propuesto.productId,
          };
          expect(await catalog.create(user.id, org.id, alta)).toEqual({
            id: propuesto.productId,
          });
          expect(await codigos()).toEqual([
            expect.objectContaining({
              code: propuesto.code,
              productId: propuesto.productId,
              kind: "INTERNAL",
            }),
          ]);
          await expect(catalog.create(user.id, org.id, alta)).rejects.toThrow(
            "ya se guardó",
          );

          // Al editar uno ya guardado, se propone el suyo.
          expect(
            await catalog.proponerCodigoInterno(
              user.id,
              org.id,
              propuesto.productId,
            ),
          ).toEqual(propuesto);
          throw rollback;
        },
        { timeout: 30_000 },
      ),
    ).rejects.toBe(rollback);
  });
});
