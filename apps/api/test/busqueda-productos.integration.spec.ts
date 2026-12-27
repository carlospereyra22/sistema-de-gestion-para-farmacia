import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";
import type { EnvironmentService } from "../src/config/environment.service";
import {
  ambitoDeSucursal,
  compactarCambios,
  versionesDeCambios,
} from "../src/catalog/catalogo-cambios";

// SISTEMA-177: búsqueda por texto en la base y versiones del catálogo por parte
// sin recorrer el catálogo (disparadores de la migración busqueda_productos).
describe("búsqueda de productos y cambios por parte (esquema aislado)", () => {
  let db: PrismaService;
  let otra: PrismaService;
  let publica: PrismaService;
  const schema = `busqueda_productos_${randomUUID().replaceAll("-", "")}`;
  const org = randomUUID();
  const ajena = randomUUID();
  const sucursal = randomUUID();
  const laboratorio = randomUUID();
  let lista = "";

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Sólo base local de desarrollo");
    publica = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    url.searchParams.set("schema", schema);
    const result = spawnSync(
      process.execPath,
      [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
      {
        env: { ...process.env, DATABASE_URL: url.toString() },
        timeout: 120000,
        stdio: "pipe",
      },
    );
    if (result.status !== 0)
      throw new Error(
        "No se pudo preparar el esquema aislado: " +
          String(result.stderr).replaceAll(url.toString(), "[base]"),
      );
    const entorno = { databaseUrl: url.toString() } as EnvironmentService;
    db = new PrismaService(entorno);
    otra = new PrismaService(entorno);
    await Promise.all([db.$connect(), otra.$connect(), publica.$connect()]);
    await db.organization.createMany({
      data: [
        { id: org, name: "Farmacia" },
        { id: ajena, name: "Otra farmacia" },
      ],
    });
    await db.branch.create({
      data: { id: sucursal, organizationId: org, name: "Central", code: "C" },
    });
    await db.laboratory.create({
      data: { id: laboratorio, organizationId: org, name: "Bagó" },
    });
    lista = (
      await db.priceList.create({
        data: { organizationId: org, name: "Precio general" },
      })
    ).id;
  }, 130000);

  afterAll(async () => {
    await Promise.all([db?.$disconnect(), otra?.$disconnect()]);
    if (/^busqueda_productos_[a-f0-9]{32}$/.test(schema))
      await publica?.$executeRawUnsafe(
        `DROP SCHEMA IF EXISTS "${schema}" CASCADE`,
      );
    await publica?.$disconnect();
  });

  const texto = async (id: string) =>
    (
      await db.$queryRaw<{ t: string | null }[]>`
        SELECT "textoBusqueda" AS t FROM "Product" WHERE id = ${id}::uuid`
    )[0]?.t;
  const cambios = (ambito: string) =>
    db.$queryRaw<{ parte: string; n: bigint }[]>`
      SELECT parte, count(*) AS n FROM "CatalogoCambio"
      WHERE "organizationId" = ${org}::uuid AND ambito = ${ambito}
      GROUP BY parte ORDER BY parte`;

  it("arma el texto sin acentos con laboratorio y códigos, y lo sigue", async () => {
    const producto = await db.product.create({
      data: {
        organizationId: org,
        name: "Ibuprofeno Ácido 400",
        brand: "Ibupirac",
        activeIngredient: "Ibuprofeno",
        presentation: "Comprimidos x 20",
        laboratoryId: laboratorio,
      },
    });
    expect(await texto(producto.id)).toBe(
      "ibuprofeno acido 400 ibupirac bago ibuprofeno comprimidos x 20",
    );
    await db.productBarcode.create({
      data: { organizationId: org, productId: producto.id, code: "7791234" },
    });
    expect(await texto(producto.id)).toContain("7791234");
    await db.laboratory.update({
      where: { id: laboratorio },
      data: { name: "Roemmers" },
    });
    expect(await texto(producto.id)).toContain("roemmers");
    await db.productBarcode.deleteMany({ where: { productId: producto.id } });
    expect(await texto(producto.id)).not.toContain("7791234");
    // Un cambio que no toca el texto no lo recalcula, pero tampoco lo borra.
    await db.product.update({
      where: { id: producto.id },
      data: { active: false },
    });
    expect(await texto(producto.id)).toContain("roemmers");
  });

  it("busca por organización con el índice de trigramas", async () => {
    await db.product.createMany({
      data: [
        { organizationId: org, name: "Amoxicilina 500" },
        { organizationId: ajena, name: "Amoxicilina 500" },
      ],
    });
    const encontrados = await db.$queryRaw<{ name: string }[]>`
      SELECT name FROM "Product"
      WHERE "organizationId" = ${org}::uuid
        AND "textoBusqueda" LIKE '%' || texto_busqueda('AMOXI') || '%'`;
    expect(encontrados).toEqual([{ name: "Amoxicilina 500" }]);
    // Con pocas filas el planificador elige otro índice; que se use con
    // catálogos grandes se mide en test/rendimiento-catalogo (RENDIMIENTO.md).
    const indice = await db.$queryRaw<{ def: string }[]>`
      SELECT indexdef AS def FROM pg_indexes
      WHERE schemaname = current_schema()
        AND indexname = 'Product_organizationId_textoBusqueda_idx'`;
    expect(indice[0]?.def).toMatch(
      /USING gin \("organizationId", "textoBusqueda" (public\.)?gin_trgm_ops\)/,
    );
  });

  it("anota una fila por parte tocada en cada sentencia", async () => {
    await db.$executeRaw`DELETE FROM "CatalogoCambio"`;
    const ids = Array.from({ length: 40 }, () => randomUUID());
    const primero = ids[0]!;
    await db.product.createMany({
      data: ids.map((id, i) => ({
        id,
        organizationId: org,
        name: `Producto ${i}`,
      })),
    });
    const partes = new Set(ids.map((id) => id.slice(0, 2)));
    expect((await cambios("producto")).map((c) => c.parte).sort()).toEqual(
      [...partes].sort(),
    );
    // Un cambio masivo de precios: una fila por parte, no una por producto.
    await db.productPrice.createMany({
      data: ids.map((productId) => ({
        productId,
        priceListId: lista,
        amountMinor: 100n,
      })),
    });
    await db.productPrice.updateMany({
      where: { priceListId: lista },
      data: { amountMinor: 200n },
    });
    const deLaLista = await cambios(`lista:${lista}`);
    expect(deLaLista.map((c) => c.parte).sort()).toEqual([...partes].sort());
    expect(deLaLista.every((c) => c.n === 2n)).toBe(true);
    await db.productLot.create({
      data: {
        organizationId: org,
        branchId: sucursal,
        productId: primero,
        number: "L1",
        quantity: 5,
        unitCostMinor: 0n,
      },
    });
    expect(await cambios(`sucursal:${sucursal}`)).toEqual([
      { parte: primero.slice(0, 2), n: 1n },
    ]);
    // Nada de la otra farmacia.
    const ajenos = await db.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM "CatalogoCambio" WHERE "organizationId" = ${ajena}::uuid`;
    expect(ajenos[0]?.n).toBe(0n);
  });

  it("dos ventas Serializable de la misma parte no chocan por el registro de cambios", async () => {
    const a = `aa${randomUUID().slice(2)}`;
    const b = `aa${randomUUID().slice(2)}`;
    await db.product.createMany({
      data: [a, b].map((id) => ({ id, organizationId: org, name: id })),
    });
    const [loteA, loteB] = await Promise.all(
      [a, b].map((productId) =>
        db.productLot.create({
          data: {
            organizationId: org,
            branchId: sucursal,
            productId,
            number: "S",
            quantity: 10,
            unitCostMinor: 0n,
          },
        }),
      ),
    );
    // Cada una descuenta su lote y espera a la otra antes de confirmar.
    let listas = 0;
    const esperarALaOtra = async () => {
      listas += 1;
      while (listas < 2) await new Promise((r) => setTimeout(r, 20));
    };
    const vender = (cliente: PrismaService, lote: string) =>
      cliente.$transaction(
        async (tx) => {
          await tx.productLot.update({
            where: { id: lote },
            data: { quantity: { decrement: 1 } },
          });
          await esperarALaOtra();
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    await expect(
      Promise.all([vender(db, loteA!.id), vender(otra, loteB!.id)]),
    ).resolves.toBeDefined();
  });

  it("lee las versiones por parte y la limpieza no las cambia", async () => {
    const ambito = ambitoDeSucursal(sucursal);
    const antes = (await versionesDeCambios(db, org, [ambito])).get(ambito)!;
    expect(Object.keys(antes)).toHaveLength(256);
    expect(Object.values(antes).some((v) => v !== "0")).toBe(true);
    // Todas las filas menos la última de cada parte se pueden borrar.
    await db.$executeRaw`UPDATE "CatalogoCambio" SET "creadoEn" = now() - interval '1 hour'`;
    expect(await compactarCambios(db)).toBeGreaterThan(0);
    expect((await versionesDeCambios(db, org, [ambito])).get(ambito)).toEqual(
      antes,
    );
    const quedan = await db.$queryRaw<{ n: bigint; partes: bigint }[]>`
      SELECT count(*) AS n,
        count(DISTINCT ("organizationId", ambito, parte)) AS partes
      FROM "CatalogoCambio"`;
    expect(quedan[0]?.n).toBe(quedan[0]?.partes);
  });

  it("busca cada parte por el índice, sin recorrer las demás", async () => {
    // Cada PC lo pide todo el tiempo: comparando la parte como text leía 40
    // veces más (SISTEMA-210).
    let consulta: Prisma.Sql | undefined;
    await versionesDeCambios(
      {
        $queryRaw: (sql: Prisma.Sql) => {
          consulta = sql;
          return Promise.resolve([]);
        },
      } as unknown as Parameters<typeof versionesDeCambios>[0],
      org,
      [ambitoDeSucursal(sucursal)],
    );
    const plan = await db.$transaction(async (tx) => {
      // Con pocas filas conviene recorrer la tabla: acá importa si PUEDE usarlo.
      await tx.$executeRaw`SET LOCAL enable_seqscan = off`;
      return tx.$queryRaw<{ "QUERY PLAN": string }[]>(
        Prisma.sql`EXPLAIN ${consulta!}`,
      );
    });
    const texto = plan.map((fila) => fila["QUERY PLAN"]).join("\n");
    expect(texto).toMatch(/Index Cond: .*parte = p\.parte/);
    expect(texto).not.toContain("(parte)::text");
  });
});
