import { randomUUID } from "node:crypto";
import { Test, type TestingModule } from "@nestjs/testing";
import { Prisma } from "@prisma/client";
import { AppModule } from "../src/app.module";
import type { AlfaBetaService } from "../src/catalog/alfabeta.service";
import { CatalogService } from "../src/catalog/catalog.service";
import { ClavesDrogaService } from "../src/catalog/claves-droga.service";
import { EquivalentesService } from "../src/catalog/equivalentes.service";
import { MedicineCatalogService } from "../src/catalog/medicine-catalog.service";
import { MedicineReferenceController } from "../src/catalog/medicine-reference.controller";
import { PrismaService } from "../src/prisma/prisma.service";
import { concederDerivados } from "./support/permisos-derivados";

// Un medicamento cargado desde una factura, sólo con el nombre (SISTEMA-221):
// entra como tal y tiene prospecto y equivalencias.
describe("medicamento por el nombre (base local, rollback)", () => {
  let app: TestingModule;
  let prisma: PrismaService;
  const NOMBRE = "ZIDOFENAC 100 MG X 15 CAPS- VENT 3";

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

  async function conDatos(
    modulosApagados: string[],
    probar: (f: Awaited<ReturnType<typeof preparar>>) => Promise<void>,
  ) {
    const rollback = new Error("ROLLBACK_POR_NOMBRE");
    await expect(
      prisma.$transaction(
        async (tx) => {
          await probar(await preparar(tx, modulosApagados));
          throw rollback;
        },
        { timeout: 30_000 },
      ),
    ).rejects.toBe(rollback);
  }

  async function preparar(
    tx: Prisma.TransactionClient,
    modulosApagados: string[],
  ) {
    const org = await tx.organization.create({
      data: { name: "Por nombre", modulosApagados },
    });
    const branch = await tx.branch.create({
      data: { organizationId: org.id, name: "Centro", code: "CEN" },
    });
    const user = await tx.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "t" },
    });
    const permisos = await Promise.all(
      ["CATALOG_READ", "CATALOG_MANAGE"].map((code) =>
        tx.permission.upsert({
          where: { code },
          update: {},
          create: { code, description: code },
        }),
      ),
    );
    const role = await tx.role.create({
      data: {
        organizationId: org.id,
        code: "ADMIN",
        name: "Admin",
        permissions: { create: permisos.map((p) => ({ permissionId: p.id })) },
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
    await tx.userBranch.create({
      data: { userId: user.id, branchId: branch.id },
    });
    const categoria = await tx.category.create({
      data: { organizationId: org.id, name: "Medicamentos" },
    });
    // La base: una marca con esa droga, dosis y forma.
    await tx.medicineActiveGuide.create({
      data: {
        activeKey: "zidofenac",
        activeIngredient: "zidofenac",
        therapeuticAction: "Antiinflamatorio",
        usage: "Dolor e inflamación",
      },
    });
    await tx.medicineCatalogItem.create({
      data: {
        externalKey: `ab-T${randomUUID().slice(0, 8)}`,
        name: "ZIDOX",
        presentation: "100 mg cáps.x 30",
        laboratory: "Vent 3",
        pharmaceuticalForm: "Cápsulas/Softgels",
        guideKey: "zidofenac",
        activeIngredient: "zidofenac",
        saleCondition: "Venta Bajo Receta",
        therapeuticAction: "Antiinflamatorio",
        priceSource: "official",
        priceMinor: 900_000n,
      },
    });
    const scoped = new Proxy(tx, {
      get(target, key) {
        return key === "$transaction"
          ? (fn: (client: Prisma.TransactionClient) => Promise<unknown>) =>
              fn(tx)
          : Reflect.get(target, key);
      },
    }) as unknown as PrismaService;
    const claves = new ClavesDrogaService(scoped);
    const catalog = new CatalogService(scoped, claves);
    const base = new MedicineCatalogService(scoped, {} as AlfaBetaService);
    const controller = new MedicineReferenceController(
      catalog,
      { fichaTerapeutica: () => Promise.resolve(null) } as never,
      {} as never,
      {} as never,
      base,
      { deProducto: () => Promise.resolve(null) } as never,
      {} as never,
    );
    const request = { auth: { sub: user.id } } as never;
    return {
      tx,
      org,
      user,
      categoria,
      catalog,
      ver: (id: string) => tx.product.findUniqueOrThrow({ where: { id } }),
      ficha: (q: string) => controller.ficha(request, org.id, { q }),
      porNombre: (q: string, productoId?: string) =>
        controller.porNombre(request, org.id, { q, productoId }),
      equivalentes: (productoId: string, nombre: string) =>
        new EquivalentesService(scoped, catalog, claves).buscar(
          user.id,
          org.id,
          branch.id,
          { codigos: [], nombre, productoId },
        ),
    };
  }

  it("el alta de una factura entra como medicamento, con prospecto y equivalencias", () =>
    conDatos([], async (f) => {
      const { id } = await f.catalog.create(f.user.id, f.org.id, {
        name: NOMBRE,
        priceMinor: 250_000,
        generateInternalBarcode: true,
      });
      expect(await f.ver(id)).toMatchObject({
        name: NOMBRE,
        isMedication: true,
        activeIngredient: "Zidofenac",
        concentration: "100 mg",
        pharmaceuticalForm: "Cápsulas",
        categoryId: f.categoria.id,
        vatRate: "EXENTO",
      });
      // Aunque el producto no tenga la droga cargada: alcanza con el nombre.
      expect((await f.ficha(NOMBRE)).guia).toMatchObject({
        activeIngredient: "zidofenac",
      });
      const { equivalentes } = await f.equivalentes(id, NOMBRE);
      expect(equivalentes.map((e) => e.nombre)).toEqual(["ZIDOX"]);
    }));

  it("también por la marca y sin la unidad", () =>
    conDatos([], async (f) => {
      const { id } = await f.catalog.create(f.user.id, f.org.id, {
        name: "ZIDOX 100 X 15 CAPS",
        priceMinor: 250_000,
        generateInternalBarcode: true,
      });
      expect(await f.ver(id)).toMatchObject({
        isMedication: true,
        activeIngredient: "Zidofenac",
        concentration: "100 mg",
        pharmaceuticalForm: "Cápsulas",
      });
      expect((await f.ficha("ZIDOX 100 X 15 CAPS")).guia).toMatchObject({
        activeIngredient: "zidofenac",
      });
    }));

  it("marcado a mano sin la droga, se completa", () =>
    conDatos([], async (f) => {
      const { id } = await f.catalog.create(f.user.id, f.org.id, {
        name: "ZIDOFENAC 100MG X 15CAPS -SAVA",
        isMedication: true,
        priceMinor: 250_000,
        generateInternalBarcode: true,
      });
      expect(await f.ver(id)).toMatchObject({
        activeIngredient: "Zidofenac",
        concentration: "100 mg",
        // La categoría que se dejó vacía a mano queda vacía.
        categoryId: null,
      });
    }));

  it("respeta lo que se dice a mano", () =>
    conDatos([], async (f) => {
      const { id } = await f.catalog.create(f.user.id, f.org.id, {
        name: NOMBRE,
        isMedication: false,
        priceMinor: 250_000,
      });
      expect((await f.ver(id)).isMedication).toBe(false);
      // Nunca lo desmarcaron: al editarlo se propone.
      expect((await f.porNombre(NOMBRE, id)).medicamento).toMatchObject({
        activeIngredient: "Zidofenac",
      });
      await f.catalog.updateProduct(f.user.id, f.org.id, id, {
        isMedication: true,
      });
      await f.catalog.updateProduct(f.user.id, f.org.id, id, {
        isMedication: false,
      });
      expect((await f.porNombre(NOMBRE, id)).medicamento).toBeNull();
    }));

  it("en un comercio que no vende medicamentos no cambia nada", () =>
    conDatos(["MEDICAMENTOS"], async (f) => {
      const { id } = await f.catalog.create(f.user.id, f.org.id, {
        name: NOMBRE,
        priceMinor: 250_000,
      });
      expect(await f.ver(id)).toMatchObject({
        isMedication: false,
        activeIngredient: null,
      });
      expect((await f.porNombre(NOMBRE)).medicamento).toBeNull();
    }));
});
