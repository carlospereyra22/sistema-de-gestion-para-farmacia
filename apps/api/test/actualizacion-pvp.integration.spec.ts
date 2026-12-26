import type { ListasPreciosService } from "../src/catalog/listas-precios.service";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { AuditService } from "../src/audit/audit.service";
import type { AlfaBetaService } from "../src/catalog/alfabeta.service";
import { CatalogPriceRefreshService } from "../src/catalog/catalog-price-refresh.service";
import { expectedSalePrice } from "../src/catalog/fractional-price";
import type { MedicineCatalogService } from "../src/catalog/medicine-catalog.service";
import type {
  MedicineReference,
  MedicineReferenceService,
} from "../src/catalog/medicine-reference.service";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

// Actualización de PVP para muchas farmacias (SISTEMA-138), en un esquema
// aislado de gestion_dev que se borra al final. No sale a internet.
describe("actualización de PVP (esquema aislado)", () => {
  let db: PrismaService;
  const schema = `pvp_${randomUUID().replaceAll("-", "")}`;
  const farmacias = [randomUUID(), randomUUID(), randomUUID()];
  const listas = new Map<string, string>();
  let referencias: MedicineReference[] = [];

  const referencia = (
    n: number,
    cambios: Partial<MedicineReference> = {},
  ): MedicineReference => ({
    source: "official",
    name: `REMEDIO ${n}`,
    presentation: "comp. x 30",
    laboratory: "Lab",
    activeIngredient: "droga",
    barcode: "",
    troquel: "",
    priceMinor: 1_000_000 + n * 100,
    pamiPriceMinor: null,
    updatedAt: null,
    saleType: "",
    ...cambios,
  });

  const servicio = () =>
    new CatalogPriceRefreshService(
      db,
      {} as MedicineReferenceService,
      new AuditService(db),
      {} as AlfaBetaService,
      {
        references: async () => referencias,
      } as unknown as MedicineCatalogService,
      {} as ListasPreciosService,
    );
  /** Corrida global sin descargar nada: la base de PVP ya está al día. */
  const correr = async () => {
    const s = servicio();
    Object.assign(s, {
      downloadOfficial: async () => ({ status: "SUCCEEDED", rows: 0 }),
      refreshPadron: async () => ({ complete: true }),
      refreshSecundarias: async () => ({
        message: "",
        complete: true,
        cambio: false,
      }),
    });
    return s.refreshAll();
  };
  const producto = async (
    organizationId: string,
    n: number,
    datos: Record<string, unknown> = {},
    precio: bigint | null = 500_000n,
  ) => {
    const creado = await db.product.create({
      data: {
        organizationId,
        name: `P ${n}`,
        externalReferenceSource: "official",
        externalReferenceName: `REMEDIO ${n}`,
        externalReferencePresentation: "comp. x 30",
        externalReferencePriceMinor: 500_000n,
        ...datos,
      },
    });
    if (precio !== null)
      await db.productPrice.create({
        data: {
          productId: creado.id,
          priceListId: listas.get(organizationId)!,
          amountMinor: precio,
        },
      });
    return creado;
  };
  const estado = async (id: string) => {
    const p = await db.product.findUniqueOrThrow({
      where: { id },
      include: { prices: true },
    });
    return {
      referencia: p.externalReferencePriceMinor,
      venta: p.prices[0]?.amountMinor ?? null,
      revisado: p.externalReferenceCheckedAt,
      modificado: p.updatedAt,
    };
  };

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
    for (const [i, id] of farmacias.entries()) {
      await db.organization.create({ data: { id, name: `Farmacia ${i + 1}` } });
      const lista = await db.priceList.create({
        data: { organizationId: id, name: "Precio general" },
      });
      listas.set(id, lista.id);
    }
  }, 240000);

  beforeEach(async () => {
    referencias = [];
    await db.$executeRawUnsafe(
      'TRUNCATE "Product", "AuditLog", "PriceRefreshRun" CASCADE',
    );
  });

  afterAll(async () => {
    if (/^pvp_[a-f0-9]{32}$/.test(schema))
      await db?.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db?.$disconnect();
  }, 120000);

  it("un remedio cambia en todas las farmacias, cada una con su regla", async () => {
    referencias = [referencia(1, { priceMinor: 1_100_000 })];
    const caja = await producto(farmacias[0]!, 1);
    const blister = await producto(farmacias[1]!, 1, {
      saleUnit: "BLISTER",
      priceDivisor: 2,
    });
    const conRecargo = await producto(farmacias[2]!, 1, {
      saleUnit: "BLISTER",
      priceDivisor: 2,
      priceMarkupBps: 1000,
    });
    const manual = await producto(farmacias[0]!, 1, { priceManual: true });
    const sinFraccionar = await producto(farmacias[1]!, 1, {
      saleUnit: "BLISTER",
    });
    const inactivo = await producto(farmacias[2]!, 1, { active: false });

    expect(await correr()).toMatchObject({ checked: 5, updated: 5 });

    expect((await estado(caja.id)).venta).toBe(1_100_000n);
    expect((await estado(blister.id)).venta).toBe(550_000n);
    expect((await estado(conRecargo.id)).venta).toBe(605_000n);
    for (const p of [manual, sinFraccionar]) {
      const actual = await estado(p.id);
      expect(actual.venta).toBe(500_000n);
      expect(actual.referencia).toBe(1_100_000n);
    }
    expect((await estado(inactivo.id)).referencia).toBe(500_000n);
  });

  it("con aumento propio, el precio se mueve en la misma proporción que el PVP (SISTEMA-205)", async () => {
    referencias = [referencia(1, { priceMinor: 550_000 })];
    // PVP 5.000 vendido a 5.314,80; por unidad (pañalera) y al mismo PVP.
    const caja = await producto(
      farmacias[0]!,
      1,
      { aumentoPrecioMinor: 531_480n, aumentoPvpMinor: 500_000n },
      531_480n,
    );
    const unidad = await producto(farmacias[1]!, 1, {
      saleUnit: "UNIT",
      aumentoPrecioMinor: 500_000n,
      aumentoPvpMinor: 500_000n,
    });
    const masBarato = await producto(
      farmacias[2]!,
      1,
      { aumentoPrecioMinor: 450_000n, aumentoPvpMinor: 500_000n },
      450_000n,
    );
    await correr();
    expect((await estado(caja.id)).venta).toBe(584_628n);
    expect((await estado(unidad.id)).venta).toBe(550_000n);
    expect((await estado(masBarato.id)).venta).toBe(495_000n);
    // Vuelve el PVP de antes: vuelve el precio de antes, exacto.
    referencias = [referencia(1, { priceMinor: 500_000 })];
    await correr();
    expect((await estado(caja.id)).venta).toBe(531_480n);
    // El aumento no convive con un precio fijo ni con uno fraccionado.
    for (const data of [{ priceManual: true }, { priceDivisor: 2 }])
      await expect(
        db.product.update({ where: { id: caja.id }, data }),
      ).rejects.toThrow();
  });

  it("audita y registra cada cambio para poder deshacerlo", async () => {
    referencias = [referencia(1, { priceMinor: 1_100_000 })];
    const p = await producto(farmacias[0]!, 1);
    const { runId } = await correr();
    const auditoria = await db.auditLog.findMany({
      where: { entityId: p.id },
      orderBy: { action: "desc" },
    });
    expect(auditoria).toEqual([
      expect.objectContaining({
        action: "PRODUCT_PRICE_SYNCED",
        before: { amountMinor: "500000" },
        after: {
          amountMinor: "1100000",
          divisor: null,
          markupBps: 0,
          aumentoPrecioMinor: null,
          aumentoPvpMinor: null,
          referencePriceMinor: "1100000",
          priceListId: listas.get(farmacias[0]!),
          source: "official",
          presentation: "comp. x 30",
          runId,
        },
      }),
      expect.objectContaining({
        action: "EXTERNAL_REFERENCE_PRICE_UPDATED",
        before: { externalReferencePriceMinor: "500000" },
        after: {
          externalReferencePriceMinor: 1_100_000,
          source: "official",
          checkedAt: expect.stringMatching(/^\d{4}-.*Z$/),
          runId,
        },
      }),
    ]);
    expect(await servicio().revertRun(null, runId!)).toMatchObject({
      changes: 1,
      reverted: 1,
      kept: [],
    });
    expect(await estado(p.id)).toMatchObject({
      venta: 500_000n,
      referencia: 500_000n,
    });
  });

  it("lo que no cambió no se marca como modificado: las PC no lo vuelven a bajar", async () => {
    referencias = [referencia(1), referencia(2)];
    const monto = BigInt(referencias[0]!.priceMinor!);
    const igual = await producto(
      farmacias[0]!,
      1,
      { externalReferencePriceMinor: monto },
      monto,
    );
    // Fecha vieja y fija: comparar contra la hora de creación depende del reloj.
    const vieja = new Date("2026-01-01T00:00:00Z");
    const cambia = await producto(farmacias[0]!, 2, { updatedAt: vieja });
    const antes = await estado(igual.id);
    expect(await correr()).toMatchObject({ checked: 2, updated: 1 });
    const despues = await estado(igual.id);
    expect(despues.modificado).toEqual(antes.modificado);
    expect(despues.revisado).not.toBeNull();
    expect((await estado(cambia.id)).modificado).not.toEqual(vieja);
    expect(await db.auditLog.count({ where: { entityId: igual.id } })).toBe(0);
    // Una segunda corrida igual no cambia nada, ni siquiera la fecha.
    expect(await correr()).toMatchObject({ checked: 2, updated: 0 });
    expect(await estado(igual.id)).toEqual(despues);
  });

  it("de Precios de Remedios: lo que ya está en el padrón pasa al padrón y el resto conserva su precio (SISTEMA-165)", async () => {
    referencias = [
      referencia(1),
      referencia(2, { source: "preciosderemedios" }),
    ];
    const deRemedios = { externalReferenceSource: "preciosderemedios" };
    const pasa = await producto(farmacias[0]!, 1, deRemedios);
    // El que la farmacia ya corrigió no vuelve al precio viejo de la base.
    const queda = await producto(farmacias[0]!, 2, deRemedios, 700_000n);
    expect(await correr()).toMatchObject({ checked: 2, updated: 1 });
    expect((await estado(pasa.id)).venta).toBe(1_000_100n);
    expect((await estado(queda.id)).venta).toBe(700_000n);
    const fuente = async (id: string) =>
      (await db.product.findUniqueOrThrow({ where: { id } }))
        .externalReferenceSource;
    expect(await fuente(pasa.id)).toBe("official");
    expect(await fuente(queda.id)).toBe("preciosderemedios");
    expect(
      await db.auditLog.count({
        where: { action: "EXTERNAL_REFERENCE_SOURCE_UPDATED" },
      }),
    ).toBe(1);
  });

  it("lo que trae AlfaBeta pasa a esa fuente y queda auditado (SISTEMA-165)", async () => {
    referencias = [referencia(1, { source: "alfabeta" })];
    const p = await producto(farmacias[0]!, 1, {
      externalReferenceSource: "preciosderemedios",
    });
    expect(await correr()).toMatchObject({ updated: 1 });
    expect((await estado(p.id)).venta).toBe(1_000_100n);
    expect(
      (await db.product.findUniqueOrThrow({ where: { id: p.id } }))
        .externalReferenceSource,
    ).toBe("alfabeta");
    expect(
      await db.auditLog.findFirst({
        where: {
          entityId: p.id,
          action: "EXTERNAL_REFERENCE_SOURCE_UPDATED",
        },
      }),
    ).toMatchObject({ after: { externalReferenceSource: "alfabeta" } });
  });

  it("crea el precio general si el producto o la farmacia no lo tenían", async () => {
    referencias = [referencia(1)];
    const sinPrecio = await producto(farmacias[0]!, 1, {}, null);
    const nueva = await db.organization.create({ data: { name: "Nueva" } });
    const sinLista = await producto(nueva.id, 1, {}, null);
    expect(await correr()).toMatchObject({ updated: 2 });
    for (const p of [sinPrecio, sinLista])
      expect((await estado(p.id)).venta).toBe(1_000_100n);
  });

  it("no aplica precios ambiguos, ausentes ni de otra presentación", async () => {
    referencias = [
      referencia(1, { laboratory: "A" }),
      referencia(1, { laboratory: "B", priceMinor: 2_000_000 }),
      referencia(2, { priceMinor: null }),
      referencia(3, { presentation: "comp. x 60" }),
    ];
    const productos = [];
    for (const n of [1, 2, 3, 4])
      productos.push(await producto(farmacias[0]!, n));
    expect(await correr()).toMatchObject({ checked: 4, updated: 0 });
    for (const p of productos)
      expect(await estado(p.id)).toMatchObject({
        venta: 500_000n,
        referencia: 500_000n,
      });
  });

  it("un producto que no se puede actualizar no frena a los demás", async () => {
    referencias = [referencia(1)];
    const bien = [];
    for (const org of farmacias)
      for (let i = 0; i < 4; i++) bien.push(await producto(org, 1));
    const trabado = await producto(farmacias[1]!, 1);
    await db.$executeRawUnsafe(`
      CREATE FUNCTION "${schema}".trabar() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.id = '${trabado.id}' THEN RAISE EXCEPTION 'trabado'; END IF; RETURN NEW; END $$`);
    await db.$executeRawUnsafe(
      `CREATE TRIGGER trabar BEFORE UPDATE OF "externalReferencePriceMinor" ON "${schema}"."Product"
       FOR EACH ROW EXECUTE FUNCTION "${schema}".trabar()`,
    );
    try {
      const { runId, updated } = await correr();
      expect(updated).toBe(bien.length);
      expect(
        await db.priceRefreshRun.findUnique({ where: { id: runId! } }),
      ).toMatchObject({ status: "PARTIAL", failed: 1 });
    } finally {
      await db.$executeRawUnsafe(
        `DROP TRIGGER trabar ON "${schema}"."Product"`,
      );
    }
    for (const p of bien) expect((await estado(p.id)).venta).toBe(1_000_100n);
    expect((await estado(trabado.id)).venta).toBe(500_000n);
  }, 30000);

  it("calcula igual que la regla de precios del sistema", async () => {
    const casos = [];
    for (let n = 1; n <= 400; n++) {
      const conAumento = n % 4 === 0 && n % 8 === 0;
      casos.push({
        aumentoPrecioMinor: conAumento
          ? BigInt(1 + Math.floor(Math.random() * 90_000_000))
          : null,
        aumentoPvpMinor: conAumento
          ? BigInt(100_000 + Math.floor(Math.random() * 900_000))
          : null,
        n,
        monto: 1 + Math.floor(Math.random() * 90_000_000),
        saleUnit: ["BOX", "BLISTER", "UNIT"][n % 3]! as "BOX",
        priceDivisor: n % 4 ? 1 + Math.floor(Math.random() * 120) : null,
        priceMarkupBps: n % 5 ? Math.floor(Math.random() * 9000) : 0,
      });
    }
    referencias = casos.map((c) => referencia(c.n, { priceMinor: c.monto }));
    await db.product.createMany({
      data: casos.map((c) => ({
        organizationId: farmacias[c.n % 3]!,
        name: `P ${c.n}`,
        externalReferenceSource: "official",
        externalReferenceName: `REMEDIO ${c.n}`,
        externalReferencePresentation: "comp. x 30",
        saleUnit: c.saleUnit,
        priceDivisor: c.priceDivisor,
        priceMarkupBps: c.priceMarkupBps,
        aumentoPrecioMinor: c.aumentoPrecioMinor,
        aumentoPvpMinor: c.aumentoPvpMinor,
      })),
    });
    await correr();
    const guardados = new Map(
      (await db.product.findMany({ include: { prices: true } })).map((p) => [
        p.externalReferenceName,
        p.prices[0]?.amountMinor ?? null,
      ]),
    );
    for (const c of casos)
      expect([c.n, guardados.get(`REMEDIO ${c.n}`)]).toEqual([
        c.n,
        expectedSalePrice(BigInt(c.monto), c),
      ]);
  }, 60000);

  it("actualiza más de 32.767 productos vinculados", async () => {
    // Antes se pedían todos juntos: Prisma admite 32.767 valores por consulta y
    // la corrida fallaba entera, sin cambiar el precio de ninguna farmacia.
    const remedios = 12_000;
    referencias = Array.from({ length: remedios }, (_, n) => referencia(n));
    for (const org of farmacias) {
      await db.$executeRawUnsafe(`
        INSERT INTO "Product" (id, "organizationId", name, "externalReferenceSource", "externalReferenceName",
          "externalReferencePresentation", "externalReferencePriceMinor", "updatedAt")
        SELECT gen_random_uuid(), '${org}', 'P', 'official', 'REMEDIO ' || g, 'comp. x 30', 1, now()
        FROM generate_series(0, ${remedios - 1}) g`);
    }
    expect(await correr()).toMatchObject({ checked: 36_000, updated: 36_000 });
    const [fila] = await db.$queryRaw<{ bien: number }[]>`
      SELECT count(*)::int AS bien FROM "Product" p JOIN "ProductPrice" pp ON pp."productId" = p.id
      WHERE pp."amountMinor" = p."externalReferencePriceMinor"
        AND p."externalReferencePriceMinor" = 1000000 + 100 * substr(p."externalReferenceName", 9)::bigint`;
    expect(fila!.bien).toBe(36_000);
  }, 180000);
});
