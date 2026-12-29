import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/prisma/prisma.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { AjusteMasivoPrecios } from "../src/catalog/ajuste-masivo-precios";

// Ajuste masivo hecho por la base (SISTEMA-175): una instrucción para todos
// los precios del alcance, sólo dentro de la farmacia. Datos dentro de una
// transacción que se deshace al final.
describe("Ajuste masivo de precios en la base (SISTEMA-175)", () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const host = new URL(process.env.DATABASE_URL!).hostname;
    if (!["localhost", "127.0.0.1", "::1"].includes(host))
      throw new Error("Local database required");
    prisma = moduleRef.get(PrismaService);
    await prisma.$connect();
  });
  afterAll(async () => {
    await moduleRef?.close();
  });

  it("ajusta todos, los filtrados o los elegidos, sin tocar otra farmacia", async () => {
    const deshacer = new Error("DESHACER_AJUSTE_MASIVO");
    await expect(
      prisma.$transaction(
        async (tx) => {
          const org = await tx.organization.create({
            data: { name: "Ajuste masivo" },
          });
          const otra = await tx.organization.create({
            data: { name: "Otra farmacia" },
          });
          const user = await tx.user.create({
            data: {
              email: `${randomUUID()}@example.invalid`,
              passwordHash: "test-only",
            },
          });
          const permisos = await tx.permission.findMany({
            where: { code: { in: ["CATALOG_PRICE", "CATALOG_READ"] } },
          });
          const role = await tx.role.create({
            data: {
              organizationId: org.id,
              name: "Precios",
              code: "PRECIOS",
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
          const general = await tx.priceList.create({
            data: { organizationId: org.id, name: "Precio general" },
          });
          const mayorista = await tx.priceList.create({
            data: { organizationId: org.id, name: "Mayorista" },
          });
          const ajena = await tx.priceList.create({
            data: { organizationId: otra.id, name: "Precio general" },
          });
          const lab = await tx.laboratory.create({
            data: { organizationId: org.id, name: "Lab Uno" },
          });
          const madre = await tx.category.create({
            data: { organizationId: org.id, name: "Medicamentos" },
          });
          const hija = await tx.category.create({
            data: {
              organizationId: org.id,
              name: "Venta libre",
              parentId: madre.id,
            },
          });
          const nieta = await tx.category.create({
            data: {
              organizationId: org.id,
              name: "Analgésicos",
              parentId: hija.id,
            },
          });
          const producto = (
            organizationId: string,
            name: string,
            listas: { id: string; monto: bigint }[],
            extra: Partial<Prisma.ProductUncheckedCreateInput> = {},
          ) =>
            tx.product.create({
              data: {
                organizationId,
                name,
                ...extra,
                prices: {
                  create: listas.map((l) => ({
                    priceListId: l.id,
                    amountMinor: l.monto,
                  })),
                },
              },
            });
          const ibu = await producto(
            org.id,
            "Ibuprofeno 400",
            [
              { id: general.id, monto: 1000n },
              { id: mayorista.id, monto: 900n },
            ],
            {
              laboratoryId: lab.id,
              externalReferenceSource: "PADRON",
              externalReferenceName: "IBUPROFENO",
            },
          );
          await tx.productBarcode.create({
            data: {
              organizationId: org.id,
              productId: ibu.id,
              code: "7790001",
            },
          });
          const para = await producto(org.id, "Paracetamol 500", [
            { id: general.id, monto: 2005n },
            { id: mayorista.id, monto: 1500n },
          ]);
          const inactivo = await producto(
            org.id,
            "Inactivo",
            [{ id: mayorista.id, monto: 100n }],
            { active: false },
          );
          const ajeno = await producto(otra.id, "Ibuprofeno ajeno", [
            { id: ajena.id, monto: 1000n },
          ]);
          const scoped = new Proxy(tx, {
            get(target, property) {
              return property === "$transaction"
                ? (
                    callback: (
                      transaction: Prisma.TransactionClient,
                    ) => Promise<unknown>,
                  ) => callback(tx)
                : Reflect.get(target, property);
            },
          }) as unknown as PrismaService;
          const ajuste = new AjusteMasivoPrecios(
            scoped,
            new CatalogService(scoped),
          );
          const precio = async (productId: string, priceListId: string) =>
            (
              await tx.productPrice.findUniqueOrThrow({
                where: { productId_priceListId: { productId, priceListId } },
              })
            ).amountMinor;

          // Vista previa: cuenta sólo los activos de esta farmacia.
          const vista = await ajuste.vistaPrevia(
            user.id,
            org.id,
            mayorista.id,
            {
              mode: "PERCENT",
              value: 1000,
            },
          );
          expect(vista).toMatchObject({ cantidad: 2, cambian: 2 });
          expect(vista.ejemplos.map((e) => e.amountMinor)).toEqual([
            "990",
            "1650",
          ]);
          await ajuste.aplicar(user.id, org.id, mayorista.id, {
            mode: "PERCENT",
            value: 1000,
            requestId: randomUUID(),
            esperados: vista.cantidad,
            listaActualizada: vista.listaActualizada,
          });
          expect(await precio(ibu.id, mayorista.id)).toBe(990n);
          expect(await precio(para.id, mayorista.id)).toBe(1650n);
          expect(await precio(inactivo.id, mayorista.id)).toBe(100n);
          expect(await precio(ibu.id, general.id)).toBe(1000n);

          // Sin cuánto ajustar muestra los elegidos con su precio actual
          // (SISTEMA-209); aplicar un ajuste cero se rechaza.
          const sinAjuste = await ajuste.vistaPrevia(
            user.id,
            org.id,
            mayorista.id,
            { mode: "PERCENT", value: 0 },
          );
          expect(sinAjuste).toMatchObject({
            cantidad: 2,
            cambian: 0,
            problema: null,
          });
          expect(
            sinAjuste.ejemplos.every((e) => e.amountMinor === e.expectedMinor),
          ).toBe(true);
          await expect(
            ajuste.aplicar(user.id, org.id, mayorista.id, {
              mode: "PERCENT",
              value: 0,
              requestId: randomUUID(),
              esperados: 2,
              listaActualizada: sinAjuste.listaActualizada,
            }),
          ).rejects.toThrow("distinto de cero");

          // Filtro por código de barras y por laboratorio, monto fijo.
          const porCodigo = await ajuste.vistaPrevia(
            user.id,
            org.id,
            general.id,
            { mode: "FIXED", value: 50, q: "7790001" },
          );
          expect(porCodigo).toMatchObject({ cantidad: 1, pasanAMano: 1 });
          const pedido = {
            mode: "FIXED" as const,
            value: 50,
            q: "7790001",
            requestId: randomUUID(),
            esperados: 1,
            listaActualizada: porCodigo.listaActualizada,
          };
          await expect(
            ajuste.aplicar(user.id, org.id, general.id, pedido),
          ).resolves.toMatchObject({ cambiados: 1, pasaronAMano: 1 });
          // El mismo pedido otra vez no repite el ajuste.
          await expect(
            ajuste.aplicar(user.id, org.id, general.id, pedido),
          ).resolves.toMatchObject({ repetido: true });
          expect(await precio(ibu.id, general.id)).toBe(1050n);
          expect(await precio(para.id, general.id)).toBe(2005n);
          const ibuDespues = await tx.product.findUniqueOrThrow({
            where: { id: ibu.id },
          });
          expect(ibuDespues.priceManual).toBe(true);
          expect(
            await tx.auditLog.count({
              where: {
                entityId: ibu.id,
                action: "PRODUCT_UPDATED",
                after: { path: ["origen"], equals: "LISTA_PRECIO_GENERAL" },
              },
            }),
          ).toBe(1);

          // Elegidos a mano y "todos menos": baja con redondeo.
          const lista = await tx.priceList.findUniqueOrThrow({
            where: { id: general.id },
          });
          await ajuste.aplicar(user.id, org.id, general.id, {
            mode: "PERCENT",
            value: -1000,
            excluirIds: [ibu.id],
            requestId: randomUUID(),
            esperados: 1,
            listaActualizada: lista.updatedAt.toISOString(),
          });
          // 2005 * 0,9 = 1804,5 → 1805 (como increasedPrice).
          expect(await precio(para.id, general.id)).toBe(1805n);
          expect(await precio(ibu.id, general.id)).toBe(1050n);

          // La lista cambió desde la vista previa: se vuelve a revisar.
          await expect(
            ajuste.aplicar(user.id, org.id, general.id, {
              mode: "PERCENT",
              value: 500,
              requestId: randomUUID(),
              esperados: 2,
              listaActualizada: lista.updatedAt.toISOString(),
            }),
          ).rejects.toThrow("cambió");

          // Una baja fija que deja precios negativos se rechaza entera.
          const negativa = await ajuste.vistaPrevia(
            user.id,
            org.id,
            general.id,
            { mode: "FIXED", value: -1500 },
          );
          expect(negativa.fueraDeRango).toBe(1);
          expect(negativa.problema).toContain("negativos");

          // La lista de otra farmacia no se puede ajustar desde esta.
          await expect(
            ajuste.vistaPrevia(user.id, org.id, ajena.id, {
              mode: "PERCENT",
              value: 1000,
            }),
          ).rejects.toThrow("Lista no disponible");
          expect(await precio(ajeno.id, ajena.id)).toBe(1000n);

          // Una categoría entera (con sus subcategorías), un laboratorio y sólo
          // los genéricos (SISTEMA-209).
          await tx.product.update({
            where: { id: ibu.id },
            data: { categoryId: nieta.id },
          });
          await tx.product.update({
            where: { id: para.id },
            data: {
              categoryId: madre.id,
              isMedication: true,
              isGeneric: true,
            },
          });
          const alcanza = async (
            alcance: Partial<Parameters<typeof ajuste.vistaPrevia>[3]>,
          ) =>
            (
              await ajuste.vistaPrevia(user.id, org.id, mayorista.id, {
                mode: "PERCENT",
                value: 1000,
                ...alcance,
              })
            ).ejemplos.map((e) => e.productId);
          // Tildados y después sacados con la cruz (SISTEMA-221).
          expect(
            await alcanza({ soloIds: [ibu.id, para.id], excluirIds: [ibu.id] }),
          ).toEqual([para.id]);
          expect(
            await alcanza({ soloIds: [ibu.id], excluirIds: [ibu.id] }),
          ).toEqual([]);
          expect(await alcanza({ categoryId: madre.id })).toEqual([
            ibu.id,
            para.id,
          ]);
          expect(await alcanza({ categoryId: hija.id })).toEqual([ibu.id]);
          expect(await alcanza({ laboratoryId: lab.id })).toEqual([ibu.id]);
          expect(await alcanza({ generico: true })).toEqual([para.id]);
          expect(await alcanza({ generico: false })).toHaveLength(2);
          expect(
            await alcanza({ categoryId: hija.id, generico: true }),
          ).toEqual([]);
          const genericos = await ajuste.vistaPrevia(
            user.id,
            org.id,
            mayorista.id,
            { mode: "PERCENT", value: 1000, generico: true },
          );
          const antesIbu = await precio(ibu.id, mayorista.id);
          await expect(
            ajuste.aplicar(user.id, org.id, mayorista.id, {
              mode: "PERCENT",
              value: 1000,
              categoryId: madre.id,
              generico: true,
              requestId: randomUUID(),
              esperados: 1,
              listaActualizada: genericos.listaActualizada,
            }),
          ).resolves.toMatchObject({ cambiados: 1 });
          expect(await precio(para.id, mayorista.id)).toBe(1815n);
          expect(await precio(ibu.id, mayorista.id)).toBe(antesIbu);
          throw deshacer;
        },
        { timeout: 60000 },
      ),
    ).rejects.toBe(deshacer);
  });
});
