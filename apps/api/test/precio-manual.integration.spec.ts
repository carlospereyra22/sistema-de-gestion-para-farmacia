import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { concederDerivados } from "./support/permisos-derivados";

// Precio manual en medicamentos vinculados (SISTEMA-103): se puede editar y
// queda fuera de la actualización automática hasta volver al automático.
describe("precio manual de un medicamento vinculado (base local, rollback)", () => {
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

  it("edita a mano, no lo pisa sin la marca y vuelve al automático", async () => {
    const rollback = new Error("ROLLBACK_PRECIO_MANUAL");
    await expect(
      prisma.$transaction(
        async (tx) => {
          const org = await tx.organization.create({
            data: { name: "Precio manual" },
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
          const { id } = await catalog.create(user.id, org.id, {
            name: "BUSCAPINA DUO",
            isMedication: true,
            priceMinor: 1_127_800,
            saleUnit: "BOX",
            externalReferenceSource: "official",
            externalReferenceName: "BUSCAPINA DUO",
            externalReferencePresentation: "comp.rec.x 10",
            externalReferencePriceMinor: 1_127_800,
          });
          const precio = async () =>
            (
              await tx.productPrice.findFirstOrThrow({
                where: { productId: id },
              })
            ).amountMinor;

          await expect(
            catalog.updateProduct(user.id, org.id, id, {
              priceMinor: 1_200_000,
            }),
          ).rejects.toThrow("sincronizado");

          await catalog.updateProduct(user.id, org.id, id, {
            priceMinor: 1_200_000,
            priceManual: true,
          });
          expect(await precio()).toBe(1_200_000n);
          expect(
            (await tx.product.findUniqueOrThrow({ where: { id } })).priceManual,
          ).toBe(true);

          await catalog.updateProduct(user.id, org.id, id, {
            priceManual: false,
          });
          expect(await precio()).toBe(1_127_800n);

          // Aumento sobre el PVP (SISTEMA-205): precio exacto y sigue solo.
          const ficha = () => tx.product.findUniqueOrThrow({ where: { id } });
          await catalog.updateProduct(user.id, org.id, id, {
            priceMinor: 1_200_000,
            aumentoPvpMinor: 1_127_800,
          });
          expect(await precio()).toBe(1_200_000n);
          expect(await ficha()).toMatchObject({
            priceManual: false,
            aumentoPrecioMinor: 1_200_000n,
            aumentoPvpMinor: 1_127_800n,
          });
          // Editar otra cosa, con el precio de siempre, no lo toca.
          await catalog.updateProduct(user.id, org.id, id, {
            brand: "Boehringer",
            priceMinor: 1_200_000,
            priceDivisor: null,
          });
          expect(await precio()).toBe(1_200_000n);
          expect((await ficha()).aumentoPvpMinor).toBe(1_127_800n);
          // Cargado sin conexión con un PVP viejo: vale la proporción.
          await catalog.updateProduct(user.id, org.id, id, {
            priceMinor: 600_000,
            aumentoPvpMinor: 563_900,
          });
          expect(await precio()).toBe(1_200_000n);
          // Fijo, y de vuelta al PVP.
          await catalog.updateProduct(user.id, org.id, id, {
            priceMinor: 1_300_000,
            priceManual: true,
          });
          expect(await ficha()).toMatchObject({
            priceManual: true,
            aumentoPvpMinor: null,
          });
          await catalog.updateProduct(user.id, org.id, id, {
            priceManual: false,
            aumentoPvpMinor: null,
          });
          expect(await precio()).toBe(1_127_800n);
          expect((await ficha()).aumentoPvpMinor).toBeNull();

          // Pañalera: lo vinculado se vende por unidad y también sigue al PVP.
          await tx.organization.update({
            where: { id: org.id },
            data: { rubro: "PANALERA" },
          });
          const lata = await catalog.create(user.id, org.id, {
            name: "SANCOR BEBE 1",
            isMedication: true,
            priceMinor: 250_000,
            saleUnit: "UNIT",
            externalReferenceSource: "official",
            externalReferenceName: "SANCOR BEBE 1",
            externalReferencePresentation: "lata x 800 g",
            externalReferencePriceMinor: 235_200,
            aumentoPvpMinor: 235_200,
          });
          expect(
            await tx.product.findUniqueOrThrow({
              where: { id: lata.id },
              include: { prices: true },
            }),
          ).toMatchObject({
            aumentoPrecioMinor: 250_000n,
            aumentoPvpMinor: 235_200n,
            prices: [{ amountMinor: 250_000n }],
          });
          throw rollback;
        },
        { timeout: 60_000 },
      ),
    ).rejects.toBe(rollback);
  });
});
