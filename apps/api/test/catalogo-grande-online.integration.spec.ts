import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";

import { AccountsService } from "../src/accounts/accounts.service";
import { AuditService } from "../src/audit/audit.service";
import {
  categoriasDelListado,
  laboratoriosDelListado,
  paginaDelListado,
} from "../src/catalogo-online/catalogo-listado";
import {
  CatalogoPublicoService,
  productosVisibles,
} from "../src/catalogo-online/catalogo-publico.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Catálogo online de una farmacia muy grande (SISTEMA-138), en un esquema
// aislado de gestion_dev que se borra al final.
const PRODUCTOS = 34_000;

describe("catálogo online con más de 32.767 productos con stock", () => {
  let db: PrismaService;
  let publico: CatalogoPublicoService;
  const schema = `catalogo_grande_${randomUUID().replaceAll("-", "")}`;
  const org = randomUUID();
  const sucursal = randomUUID();
  const categoria = randomUUID();
  const laboratorio = randomUUID();
  const oferta = randomUUID();

  beforeAll(async () => {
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
        timeout: 180000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error("No se pudo preparar el esquema aislado");
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    publico = new CatalogoPublicoService(
      db,
      new AccountsService(db, new AuditService(db)),
    );
    await db.organization.create({
      data: { id: org, name: "Farmacia enorme", catalogEnabled: true },
    });
    await db.branch.create({
      data: { id: sucursal, organizationId: org, name: "Central", code: "C" },
    });
    await db.category.create({
      data: { id: categoria, organizationId: org, name: "Analgésicos" },
    });
    await db.laboratory.create({
      data: { id: laboratorio, organizationId: org, name: "Bagó" },
    });
    const lista = await db.priceList.create({
      data: { organizationId: org, name: "Precio general" },
    });
    await db.catalogSettings.create({
      data: {
        organizationId: org,
        slug: "enorme",
        branchId: sucursal,
        published: true,
        displayName: "Enorme",
      },
    });
    await db.$executeRawUnsafe(`
      INSERT INTO "Product" (id, "organizationId", name, presentation, "categoryId", "laboratoryId", "updatedAt")
      SELECT gen_random_uuid(), '${org}', 'Producto ' || lpad(g::text, 6, '0'), 'cáps. x 30', '${categoria}', '${laboratorio}', now()
      FROM generate_series(1, ${PRODUCTOS}) g`);
    await db.$executeRawUnsafe(`
      INSERT INTO "ProductPrice" ("productId", "priceListId", "amountMinor", "updatedAt")
      SELECT id, '${lista.id}', 100000, now() FROM "Product"`);
    await db.$executeRawUnsafe(`
      INSERT INTO "ProductLot" (id, "organizationId", "branchId", "productId", number, quantity, "unitCostMinor")
      SELECT gen_random_uuid(), '${org}', '${sucursal}', id, 'L', 5, 100 FROM "Product"`);
    await db.$executeRawUnsafe("ANALYZE");
  }, 240000);

  afterAll(async () => {
    if (/^catalogo_grande_[a-f0-9]{32}$/.test(schema))
      await db?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db?.$disconnect();
  }, 120000);

  it("abre, pagina y busca", async () => {
    const primera = await publico.productos("enorme", undefined, {});
    expect(primera.total).toBe(PRODUCTOS);
    // Filas completas con 2 a 6 columnas (SISTEMA-187).
    expect(primera.items).toHaveLength(60);
    for (const columnas of [2, 3, 4, 5, 6])
      expect(primera.items.length % columnas).toBe(0);
    expect(primera.items[0]).toMatchObject({
      name: "Producto 000001",
      priceMinor: "100000",
      inStock: true,
    });
    const tercera = await publico.productos("enorme", undefined, { pagina: 3 });
    expect(tercera.items[0]!.name).toBe("Producto 000121");
    // Con 7 columnas el sitio pide 63: las páginas siguen sin saltear productos.
    const ancha = await publico.productos("enorme", undefined, {
      pagina: 2,
      porPagina: 63,
    });
    expect(ancha).toMatchObject({ porPagina: 63 });
    expect(ancha.items).toHaveLength(63);
    expect(ancha.items[0]!.name).toBe("Producto 000064");
    // Más allá de la última página: sin productos, pero con el total.
    expect(
      await publico.productos("enorme", undefined, { pagina: 500 * 2 }),
    ).toMatchObject({ total: PRODUCTOS, items: [] });
    const buscados = await publico.productos("enorme", undefined, {
      q: "CAPS bago 00123",
    });
    expect(buscados.total).toBe(11);
    expect(buscados.items[0]!.name).toBe("Producto 000123");
  }, 60000);

  it("muestra categorías, laboratorios y el apartado Ofertas", async () => {
    expect(await publico.categorias("enorme", undefined)).toEqual([
      expect.objectContaining({ id: categoria }),
    ]);
    expect(await publico.laboratorios("enorme", undefined)).toEqual([
      { id: laboratorio, name: "Bagó", productos: PRODUCTOS },
    ]);
    const usuario = await db.user.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "x" },
    });
    await db.offer.create({
      data: {
        id: oferta,
        organizationId: org,
        name: "Todo con descuento",
        type: "PERCENT",
        percentBps: 1000,
        allProducts: true,
        status: "PUBLISHED",
        channel: "BOTH",
        startsAt: new Date(Date.now() - 3600000),
        createdById: usuario.id,
      },
    });
    const ofertas = await publico.productos("enorme", undefined, {
      soloOfertas: true,
    });
    expect(ofertas.total).toBe(PRODUCTOS);
    await db.offer.delete({ where: { id: oferta } });
  }, 60000);

  it("el listado muestra lo mismo que la regla productosVisibles", async () => {
    const muestra = await db.product.findMany({
      take: 60,
      orderBy: { name: "asc" },
      select: { id: true },
    });
    const ids = muestra.map(({ id }) => id);
    await db.product.updateMany({
      where: { id: { in: ids.slice(0, 10) } },
      data: { active: false },
    });
    await db.product.updateMany({
      where: { id: { in: ids.slice(5, 25) } },
      data: { prescriptionRequired: true },
    });
    for (const [i, id] of ids.slice(20, 40).entries())
      await db.productBranchState.create({
        data: {
          organizationId: org,
          branchId: sucursal,
          productId: id,
          status: i % 2 ? "ACTIVE" : "ARCHIVED",
        },
      });
    await db.productLot.updateMany({
      where: { productId: { in: ids.slice(38, 50) } },
      data: { quantity: 0 },
    });
    for (const showPrescription of [true, false]) {
      const catalogo = {
        organizationId: org,
        branchId: sucursal,
        showPrescription,
      };
      const esperados = await db.product.findMany({
        where: { AND: [productosVisibles(catalogo), { id: { in: ids } }] },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true },
      });
      const todos = { desde: 0, cantidad: 100 };
      expect(
        await paginaDelListado(
          db,
          catalogo,
          { conStock: false, grupos: [ids] },
          todos,
        ),
      ).toEqual({
        ids: esperados.map(({ id }) => id),
        total: esperados.length,
      });
      const conStock = await paginaDelListado(
        db,
        catalogo,
        { conStock: true, grupos: [ids] },
        todos,
      );
      const agotados = new Set(ids.slice(38, 50));
      expect(conStock.ids).toEqual(
        esperados.map(({ id }) => id).filter((id) => !agotados.has(id)),
      );
      expect((await categoriasDelListado(db, catalogo, true)).size).toBe(1);
      expect(
        (await laboratoriosDelListado(db, catalogo, true)).get(laboratorio),
      ).toBe(
        (
          await paginaDelListado(
            db,
            catalogo,
            { conStock: true },
            { desde: 0, cantidad: 1 },
          )
        ).total,
      );
    }
  }, 60000);
});
