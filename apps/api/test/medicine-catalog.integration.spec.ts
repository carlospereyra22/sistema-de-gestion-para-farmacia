import {
  CAMBIO_PENDIENTE,
  LECTURAS_KEY,
  diaArgentino,
} from "../src/catalog/alfabeta-precios";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { AlfaBetaService } from "../src/catalog/alfabeta.service";
import {
  MedicineCatalogService,
  type CatalogImportRecord,
} from "../src/catalog/medicine-catalog.service";
import { prepararBusqueda } from "../src/catalog/listas-precios";
import type { EnvironmentService } from "../src/config/environment.service";
import { PrismaService } from "../src/prisma/prisma.service";

const product = (
  overrides: Partial<CatalogImportRecord> = {},
): CatalogImportRecord =>
  ({
    kind: "product",
    externalKey: "ab-1",
    name: "ACTRON 400",
    presentation: "cáps.x 10",
    activeIngredient: "ibuprofeno",
    laboratory: "Bayer",
    pharmaceuticalForm: "Cápsulas/Softgels",
    saleCondition: "Venta Libre",
    troquel: "",
    priceSource: "official",
    priceMinor: 900000,
    referenceUrl: null,
    sourceRow: "",
    officialDelisted: false,
    laboratoryMismatch: null,
    barcodes: ["7793640215479"],
    ...overrides,
  }) as CatalogImportRecord;

const remedies = "https://preciosderemedios.com.ar/result/?busqueda=a&combo=b";
describe("base de medicamentos en esquema aislado", () => {
  let db: PrismaService, service: MedicineCatalogService;
  const alfabeta = { page: jest.fn(), mapa: jest.fn() };
  const schema = `medicine_catalog_${randomUUID().replaceAll("-", "")}`;
  const realFetch = global.fetch;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (
      !["localhost", "127.0.0.1"].includes(url.hostname) ||
      url.pathname !== "/gestion_dev"
    )
      throw new Error("Local test DB only");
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
      throw new Error(
        "Could not prepare isolated schema: " +
          String(result.stderr).replaceAll(url.toString(), "[database]"),
      );
    db = new PrismaService({
      databaseUrl: url.toString(),
    } as EnvironmentService);
    await db.$connect();
    service = new MedicineCatalogService(
      db,
      alfabeta as unknown as AlfaBetaService,
    );
    service.pause = () => Promise.resolve();
  }, 120000);

  afterEach(async () => {
    global.fetch = realFetch;
    alfabeta.page.mockReset();
    alfabeta.mapa.mockReset().mockResolvedValue([]);
    await db.platformSetting.deleteMany();
    await db.medicineCatalogItem.deleteMany();
    await db.medicineLaboratoryAlias.deleteMany();
  });

  afterAll(async () => {
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db.$disconnect();
  });

  it("admite una corrida parcial y rechaza estados desconocidos", async () => {
    const run = await db.priceRefreshRun.create({
      data: { trigger: "COMMAND", status: "PARTIAL" },
    });
    expect(run.status).toBe("PARTIAL");
    await expect(
      db.priceRefreshRun.create({
        data: { trigger: "COMMAND", status: "DESCONOCIDO" },
      }),
    ).rejects.toThrow();
  });

  it("importa, y repetir la carga no pisa un precio actualizado", async () => {
    const records: CatalogImportRecord[] = [
      product(),
      {
        kind: "laboratory",
        catalogName: "Beta",
        sourceName: "MEGALABS",
        status: "distinto",
      },
    ];
    expect(await service.importRecords(records)).toEqual({
      created: 1,
      skipped: 0,
      laboratories: 1,
      pending: 0,
    });
    await db.medicineCatalogItem.updateMany({ data: { priceMinor: 111n } });
    expect(await service.importRecords(records)).toEqual({
      created: 0,
      skipped: 1,
      laboratories: 1,
      pending: 0,
    });
    expect((await db.medicineCatalogItem.findFirstOrThrow()).priceMinor).toBe(
      111n,
    );
  });

  it("la base rechaza un precio en cero y Remedios sin link", async () => {
    await expect(
      service.importRecords([product({ priceMinor: 0 } as never)]),
    ).rejects.toThrow();
    await expect(
      service.importRecords([
        product({ priceSource: "preciosderemedios" } as never),
      ]),
    ).rejects.toThrow();
  });

  it("busca por código, nombre, laboratorio y droga", async () => {
    await service.importRecords([
      product(),
      product({
        externalKey: "ab-2",
        name: "IBU 400",
        laboratory: "Bagó",
        barcodes: ["7790000000001"],
      } as never),
    ]);
    const names = async (query: string) =>
      (await service.search(query)).map((item) => item.name);
    expect(await names("actron")).toEqual(["ACTRON 400"]);
    expect(await names("bago")).toEqual(["IBU 400"]);
    expect(await names("ibuprofeno")).toEqual(["ACTRON 400", "IBU 400"]);
    expect(await names("7793640215479")).toEqual(["ACTRON 400"]);
    // Un código con dígito de control inválido también se encuentra
    expect(await names("7790000000001")).toEqual(["IBU 400"]);
    expect(await names("inexistente")).toEqual([]);
  });

  it("actualiza desde el padrón, marca bajas y guarda la fecha", async () => {
    await service.importRecords([
      product(),
      product({
        externalKey: "ab-2",
        priceSource: "preciosderemedios",
        referenceUrl: remedies,
        sourceRow: "ZOLOM 10mg Comp. x 30",
        barcodes: ["7790000000001"],
      } as never),
    ]);
    const result = await service.refreshOfficial([
      { CLAVE: 1, PRECIO: 9500, TROQUEL: "55", BAJA: 0 },
      { CLAVE: 2, PRECIO: "", BAJA: 1 },
    ]);
    expect(result).toEqual({ updated: 1, delisted: 1, created: 0 });
    const official = await db.medicineCatalogItem.findUniqueOrThrow({
      where: { externalKey: "ab-1" },
    });
    expect(official.priceMinor).toBe(950000n);
    expect(official.troquel).toBe("55");
    expect(official.priceCheckedAt).not.toBeNull();
    const delisted = await db.medicineCatalogItem.findUniqueOrThrow({
      where: { externalKey: "ab-2" },
    });
    expect(delisted.officialDelisted).toBe(true);
    expect(delisted.priceSource).toBe("preciosderemedios");
    expect(delisted.priceMinor).toBe(900000n);
  });

  it("un dado de baja con precio pasa al padrón y conserva la marca", async () => {
    await service.importRecords([
      product({
        priceSource: "preciosderemedios",
        referenceUrl: remedies,
        sourceRow: "ZOLOM 10mg Comp. x 30",
      } as never),
    ]);
    await service.refreshOfficial([{ CLAVE: 1, PRECIO: 6632, BAJA: 1 }]);
    const item = await db.medicineCatalogItem.findFirstOrThrow();
    expect(item.priceSource).toBe("official");
    expect(item.priceMinor).toBe(663200n);
    expect(item.referenceUrl).toBeNull();
    expect(item.officialDelisted).toBe(true);
  });

  it("guarda un exhibidor sobre un envase de la base y lo corrige", async () => {
    await service.importRecords([product()]);
    const organization = await db.organization.create({
      data: { name: "Exhibidores" },
    });
    const actor = await db.user.create({
      data: {
        email: `${randomUUID()}@example.invalid`,
        passwordHash: "fixture",
      },
    });
    const pack = {
      barcode: "7795345124247",
      baseBarcode: "7793640215479",
      factor: 20,
    };
    await service.savePack(actor.id, organization.id, pack);
    await service.savePack(actor.id, organization.id, { ...pack, factor: 10 });
    expect(await service.packs([pack.barcode])).toEqual([
      { ...pack, factor: 10 },
    ]);
    expect(
      await db.auditLog.count({
        where: { action: "MEDICINE_CATALOG_PACK_SAVED" },
      }),
    ).toBe(2);
    await expect(
      service.savePack(actor.id, organization.id, {
        ...pack,
        baseBarcode: "7790000000002",
      }),
    ).rejects.toThrow("no está en la base");
    await expect(
      service.savePack(actor.id, organization.id, {
        ...pack,
        baseBarcode: pack.barcode,
      }),
    ).rejects.toThrow("mismo código");
    await expect(
      db.medicineCatalogPack.create({
        data: { barcode: "1", baseBarcode: "2", factor: 1 },
      }),
    ).rejects.toThrow();
  });

  const deAlfaBeta = (n: number, priceMinor = 1000000) =>
    product({
      externalKey: `ab-${n}`,
      priceSource: "alfabeta",
      priceMinor,
      referenceUrl: `https://www.alfabeta.net/precio/zolom-${n}.html`,
      sourceRow: "10 mg comp. x 30",
      barcodes: [],
    } as never);
  const enElMapa = (...paths: string[]) =>
    alfabeta.mapa.mockResolvedValue(
      paths.map((path) => ({ path: `${path}.html`, fecha: "2026-12-01" })),
    );
  const pagina = (priceMinor: number, name = "ZOLOM 1") => ({
    name,
    presentations: [
      { presentation: "10 mg comp. x 30 (VL)", priceMinor, updatedAt: null },
    ],
  });

  it("SIAFAR enlaza, sube precios y nunca los baja (SISTEMA-166)", async () => {
    const remedio = (n: number, priceMinor: number) =>
      product({
        externalKey: `r-${n}`,
        name: `ZOLOM ${n}`,
        presentation: "10 mg comp.x 30",
        priceSource: "preciosderemedios",
        priceMinor,
        referenceUrl: remedies,
        sourceRow: "a",
        barcodes: [],
      } as never);
    await service.importRecords([
      remedio(1, 100000),
      remedio(2, 100000),
      product({ externalKey: "padron", name: "ZOLOM 3" }),
    ]);
    const fila = (n: number, priceMinor: number) => ({
      nombre: `ZOLOM ${n}`,
      presentacion: "10 mg comp.x 30",
      laboratorio: "Lab",
      priceMinor,
    });
    expect(
      await service.refreshLista("siafar", [
        fila(1, 110050),
        fila(2, 90000),
        fila(3, 500),
      ]),
    ).toMatchObject({ confirmadas: 1, cambiadas: 1, enlazadas: 1 });
    const fichas = await db.medicineCatalogItem.findMany({
      orderBy: { name: "asc" },
    });
    expect(fichas.map((f) => [f.priceSource, f.priceMinor])).toEqual([
      ["listas", 110050n],
      ["preciosderemedios", 100000n],
      ["official", 900000n],
    ]);
    expect(fichas[0]!.priceCheckedAt).not.toBeNull();
    // La enlazada ya no sale a AlfaBeta; la otra sí.
    alfabeta.page.mockResolvedValue(null);
    await service.refreshLinkedSources();
    expect(alfabeta.page.mock.calls.flat()).toEqual([
      "https://www.alfabeta.net/precio/zolom-2.html",
    ]);
  });

  it("corrige precios cruzados con FEB y no toma el de otro producto por un + (SISTEMA-166)", async () => {
    const heredado = (
      externalKey: string,
      name: string,
      presentation: string,
      priceMinor: number,
    ) =>
      product({
        externalKey,
        name,
        presentation,
        priceSource: "preciosderemedios",
        priceMinor,
        referenceUrl: remedies,
        sourceRow: "a",
        barcodes: [],
      } as never);
    await service.importRecords([
      heredado("a500", "AMPIGEN SIMPLE", "500 mg x 100", 169363500),
      heredado("a1000", "AMPIGEN SIMPLE", "1000 mg x 100", 119255200),
      heredado("gel", "ENARGY GEL", "caja x 6", 1410000),
      heredado("mas", "ENARGY GEL +", "caja x 6", 1710000),
      ...Array.from({ length: 5 }, (_, n) =>
        product({
          externalKey: `padron-${n}`,
          name: `PADRON ${n}`,
          barcodes: [],
        }),
      ),
    ]);
    const hoy = diaArgentino(new Date());
    alfabeta.mapa.mockResolvedValue([
      { path: "ampigen-simple.html", fecha: "2026-01-01" },
      { path: "enargy-gel.html", fecha: hoy },
      ...Array.from({ length: 5 }, (_, n) => ({
        path: `padron-${n}.html`,
        fecha: hoy,
      })),
    ]);
    const fila = (
      nombre: string,
      presentacion: string,
      priceMinor: number,
    ) => ({ nombre, presentacion, laboratorio: "", priceMinor });
    await service.refreshLista("feb", [
      fila("AMPIGEN SIMPLE", "500 mg x 100", 119255200),
      fila("AMPIGEN SIMPLE", "1000 mg x 100", 169363500),
      ...Array.from({ length: 5 }, (_, n) =>
        fila(`PADRON ${n}`, "cáps.x 10", 900000),
      ),
    ]);
    alfabeta.page.mockResolvedValue({
      name: "ENARGY GEL",
      presentations: [
        { presentation: "caja x 6", priceMinor: 1500000, updatedAt: null },
      ],
    });
    expect(await service.refreshLinkedSources()).toMatchObject({
      alDia: { feb: hoy },
      probadas: 1,
    });
    expect(
      (
        await db.medicineCatalogItem.findMany({
          where: { priceSource: { not: "official" } },
          orderBy: { externalKey: "asc" },
        })
      ).map((f) => [f.externalKey, f.priceMinor, f.priceSource]),
    ).toEqual([
      ["a1000", 169363500n, "listas"],
      ["a500", 119255200n, "listas"],
      ["gel", 1500000n, "alfabeta"],
      ["mas", 1710000n, "preciosderemedios"],
    ]);
  });

  it("si FEB da menos que Precios de Remedios, decide AlfaBeta una sola vez (SISTEMA-166)", async () => {
    await service.importRecords([
      product({
        externalKey: "cruzado",
        name: "AMPIGEN SIMPLE",
        presentation: "10 mg comp. x 30",
        priceSource: "preciosderemedios",
        priceMinor: 169363500,
        referenceUrl: remedies,
        sourceRow: "a",
        barcodes: [],
      } as never),
    ]);
    // Revisada hoy y sin cambios en el mapa: antes se daba por vigente.
    await db.medicineCatalogItem.updateMany({
      data: { priceCheckedAt: new Date() },
    });
    alfabeta.mapa.mockResolvedValue([
      { path: "ampigen-simple.html", fecha: "2026-01-01" },
    ]);
    const filas = [
      {
        nombre: "AMPIGEN SIMPLE",
        presentacion: "10 mg comp. x 30",
        laboratorio: "",
        priceMinor: 119255200,
      },
    ];
    expect(await service.refreshLista("feb", filas)).toMatchObject({
      confirmadas: 0,
    });
    alfabeta.page.mockResolvedValue(null);
    await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledTimes(1);
    // AlfaBeta no resolvió: no se vuelve a abrir la misma página cada vez.
    await service.refreshLista("feb", filas);
    await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledTimes(1);
    expect(await db.medicineCatalogItem.findFirstOrThrow()).toMatchObject({
      priceMinor: 169363500n,
      priceSource: "preciosderemedios",
    });
  });

  it("un salto de precio queda para revisar y conserva el precio", async () => {
    await service.importRecords([deAlfaBeta(1, 100000)]);
    enElMapa("zolom-1");
    alfabeta.page.mockResolvedValue(pagina(9000000));
    await service.refreshLinkedSources();
    const item = await db.medicineCatalogItem.findFirstOrThrow();
    expect(item.priceMinor).toBe(100000n);
    expect(item.reviewReason).toContain("muy distinto");
  });

  it("con la fuente caída conserva precios y deja de insistir", async () => {
    await service.importRecords(
      Array.from({ length: 7 }, (_, index) => deAlfaBeta(index)),
    );
    enElMapa(...Array.from({ length: 7 }, (_, n) => `zolom-${n}`));
    alfabeta.page.mockRejectedValue(new Error("caída"));
    const { alfabeta: result } = await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledTimes(5);
    expect(result).toMatchObject({
      failedLinks: 5,
      stopped: true,
      updated: 0,
    });
    expect(
      await db.medicineCatalogItem.count({ where: { priceMinor: 1000000n } }),
    ).toBe(7);
  });

  it("no consulta Precios de Remedios: conserva su precio y AlfaBeta se actualiza (SISTEMA-165)", async () => {
    await service.importRecords([
      product({
        priceSource: "preciosderemedios",
        referenceUrl: remedies,
        sourceRow: "ZOLOM 10mg Comp. x 30",
      } as never),
      product({
        externalKey: "ab-2",
        priceSource: "alfabeta",
        presentation: "sin sabor pote x300 g",
        priceMinor: 3990000,
        referenceUrl: "https://www.alfabeta.net/precio/glutamina.html?idL=911",
        sourceRow: "sin sabor pote x300 g",
        barcodes: [],
      } as never),
    ]);
    enElMapa("glutamina");
    const pedido = jest.fn();
    global.fetch = pedido as unknown as typeof fetch;
    alfabeta.page.mockResolvedValue({
      name: "GLUTAMINA",
      presentations: [
        {
          presentation: "sin sabor pote x300 g (VL)",
          priceMinor: 4200000,
          updatedAt: null,
        },
      ],
    });
    await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledWith(
      "https://www.alfabeta.net/precio/glutamina.html?idL=911",
    );
    const item = await db.medicineCatalogItem.findUniqueOrThrow({
      where: { externalKey: "ab-2" },
    });
    expect(item.priceMinor).toBe(4200000n);
    expect(pedido).not.toHaveBeenCalled();
    const deRemedios = await db.medicineCatalogItem.findUniqueOrThrow({
      where: { externalKey: "ab-1" },
    });
    expect(deRemedios.priceMinor).toBe(900000n);
    // Se sigue encontrando por nombre, como siempre.
    expect((await service.search("actron")).map((r) => r.source)).toContain(
      "preciosderemedios",
    );
  });

  it("pasa de Remedios a AlfaBeta, y sólo vuelve a leer lo que cambió (SISTEMA-165)", async () => {
    await service.importRecords([
      product({
        name: "BUSCAPINA DUO",
        presentation: "comp.rec.x 20",
        priceSource: "preciosderemedios",
        priceMinor: 2000000,
        referenceUrl: remedies,
      } as never),
    ]);
    const precio = (priceMinor: number) =>
      alfabeta.page.mockResolvedValue({
        name: "BUSCAPINA DUO",
        presentations: [
          { presentation: "comp.rec.x 20 (VL)", priceMinor, updatedAt: null },
          {
            presentation: "comp.rec.x 60 (VL)",
            priceMinor: 1,
            updatedAt: null,
          },
        ],
      });
    const item = () => db.medicineCatalogItem.findFirstOrThrow();
    enElMapa("buscapina-duo");
    precio(2240200);
    expect((await service.refreshLinkedSources()).alfabeta).toMatchObject({
      links: 1,
      updated: 1,
      vinculadas: 1,
    });
    expect(await item()).toMatchObject({
      priceSource: "alfabeta",
      priceMinor: 2240200n,
      referenceUrl: "https://www.alfabeta.net/precio/buscapina-duo.html",
    });
    // Sin cambios en el mapa no se abre la ficha.
    precio(2300000);
    await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledTimes(1);
    alfabeta.mapa.mockResolvedValue([
      { path: "buscapina-duo.html", fecha: "2026-12-02" },
    ]);
    await service.refreshLinkedSources();
    expect((await item()).priceMinor).toBe(2300000n);
    // Agotado el tope del día no se abre ninguna más, aunque haya cambios.
    const leida = diaArgentino(new Date());
    await db.platformSetting.update({
      where: { key: LECTURAS_KEY },
      data: {
        value: {
          ultima: null,
          fichas: Object.fromEntries(
            Array.from({ length: 100 }, (_, n) => [
              `otra-${n}.html`,
              { fecha: "2026-12-01", leida },
            ]),
          ),
        },
      },
    });
    const antes = alfabeta.page.mock.calls.length;
    expect((await service.refreshLinkedSources()).alfabeta).toMatchObject({
      links: 0,
      pendientes: 1,
    });
    expect(alfabeta.page).toHaveBeenCalledTimes(antes);
    // Si una farmacia lo tiene, queda avisado hasta que se pueda leer.
    const organization = await db.organization.create({
      data: { name: `Cupo ${randomUUID()}` },
    });
    await db.product.create({
      data: {
        organizationId: organization.id,
        name: "BUSCAPINA DUO",
        isMedication: true,
        externalReferenceSource: "alfabeta",
        externalReferenceName: "BUSCAPINA DUO",
        externalReferencePresentation: "comp.rec.x 20",
        externalReferencePriceMinor: 2300000n,
      },
    });
    expect((await service.refreshLinkedSources()).alfabeta).toMatchObject({
      enUsoSinLeer: 1,
    });
    expect((await item()).reviewReason).toBe(CAMBIO_PENDIENTE);
    await db.platformSetting.deleteMany();
    await service.refreshLinkedSources();
    expect((await item()).reviewReason).toBeNull();
  });

  it("un producto vinculado sin ficha la recibe y toma el precio de AlfaBeta (SISTEMA-166)", async () => {
    const organization = await db.organization.create({
      data: { name: `Sin ficha ${randomUUID()}` },
    });
    const producto = await db.product.create({
      data: {
        organizationId: organization.id,
        name: "SOLUGASTRIL",
        externalReferenceSource: "preciosderemedios",
        externalReferenceName: "SOLUGASTRIL",
        externalReferencePresentation: "20 mg comp.x 28",
        externalReferencePriceMinor: 3500000n,
      },
    });
    enElMapa("solugastril");
    alfabeta.page.mockResolvedValue({
      name: "SOLUGASTRIL",
      presentations: [
        {
          presentation: "20 mg comp.x 28 (VL)",
          priceMinor: 3542868,
          updatedAt: null,
        },
      ],
    });
    await service.refreshLinkedSources();
    await service.refreshLinkedSources();
    expect(await db.medicineCatalogItem.findMany()).toMatchObject([
      {
        name: "SOLUGASTRIL",
        presentation: "20 mg comp.x 28",
        priceSource: "alfabeta",
        priceMinor: 3542868n,
      },
    ]);
    await db.product.delete({ where: { id: producto.id } });
  });

  it("los nuevos del padrón entran solos y los que salen siguen con AlfaBeta (SISTEMA-165)", async () => {
    await service.importRecords([
      product({
        externalKey: "ab-50",
        name: "SALIDO",
        presentation: "comp. x 10",
        priceMinor: 100000,
        barcodes: ["7790001000028"],
      } as never),
      product({ externalKey: "ab-51", name: "SIGUE", barcodes: [] } as never),
    ]);
    await db.medicineCatalogItem.updateMany({
      data: { priceCheckedAt: new Date("2026-11-01T12:00:00.000Z") },
    });
    const fila = {
      LABORATORIO: "Lab",
      DROGA: "",
      FORMA: "",
      TIPO_DE_VENTA: "Venta Libre",
      TROQUEL: "",
      BAJA: "0",
      VIGENCIA: 1,
      PRECIO: 9000,
    };
    const resultado = await service.refreshOfficial([
      { ...fila, CLAVE: 51, NOMBRE: "SIGUE", PRESENTACION: "x 1" },
      {
        ...fila,
        CLAVE: 52,
        NOMBRE: "NUEVO",
        PRESENTACION: "comp. x 30",
        C_BARRA: "7795356999681",
      },
    ]);
    expect(resultado.created).toBe(1);
    expect((await service.byBarcode("7795356999681"))[0]?.name).toBe("NUEVO");
    alfabeta.page.mockResolvedValue({
      name: "SALIDO",
      presentations: [
        { presentation: "comp. x 10", priceMinor: 120000, updatedAt: null },
      ],
    });
    enElMapa("salido", "sigue", "nuevo");
    await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledTimes(1);
    expect(
      await db.medicineCatalogItem.findUniqueOrThrow({
        where: { externalKey: "ab-50" },
      }),
    ).toMatchObject({ priceSource: "alfabeta", priceMinor: 120000n });
  });

  it("una ficha oficial que el padrón nunca trajo también se actualiza (SISTEMA-166)", async () => {
    await service.importRecords([
      product({
        externalKey: "ab-60",
        name: "NUNCA VISTA",
        presentation: "comp. x 10",
        priceMinor: 100000,
        barcodes: [],
      } as never),
      product({
        externalKey: "ab-61",
        name: "EN PADRON",
        barcodes: [],
      } as never),
      product({ externalKey: "ab-62", name: "RECIEN", barcodes: [] } as never),
    ]);
    await db.medicineCatalogItem.update({
      where: { externalKey: "ab-60" },
      data: { createdAt: new Date("2026-11-01T12:00:00.000Z") },
    });
    await db.medicineCatalogItem.update({
      where: { externalKey: "ab-61" },
      data: { priceCheckedAt: new Date() },
    });
    const fila = (nombre: string, presentacion: string) => ({
      nombre,
      presentacion,
      laboratorio: "",
      priceMinor: 120000,
    });
    await service.refreshLista("feb", [
      fila("NUNCA VISTA", "comp. x 10"),
      fila("RECIEN", "cáps.x 10"),
    ]);
    const ficha = (externalKey: string) =>
      db.medicineCatalogItem.findUniqueOrThrow({ where: { externalKey } });
    expect(await ficha("ab-60")).toMatchObject({
      priceSource: "listas",
      priceMinor: 120000n,
    });
    // Recién cargada: todavía puede traerla el padrón.
    expect((await ficha("ab-62")).priceSource).toBe("official");
  });

  // Con una base chica, uno que falta ya sería una lista desconocida.
  const conocidos = Array.from({ length: 20 }, (_, n) =>
    product({
      externalKey: `ab-9${n}`,
      name: `CONOCIDO ${"ABCDEFGHIJKLMNOPQRST"[n]}`,
      barcodes: [],
    } as never),
  );
  const feb = (nombre: string, presentacion: string, priceMinor: number) => ({
    nombre,
    presentacion,
    laboratorio: "",
    droga: "interferon",
    priceMinor,
  });
  const listaFeb = (...filas: ReturnType<typeof feb>[]) => [
    ...conocidos.map((uno) =>
      feb((uno as { name: string }).name, "cáps.x 10", 900000),
    ),
    ...filas,
  ];

  it("agrega lo que sólo publica FEB y después lo completa el padrón (SISTEMA-169)", async () => {
    await service.importRecords(conocidos);
    const filas = listaFeb(
      feb("BIOFERON", "f.a. x 1", 6383300),
      feb("DEBAJA", "comp. x 10", 500000),
    );
    expect(await service.refreshLista("feb", filas)).toMatchObject({
      agregadas: 2,
    });
    expect(await service.refreshLista("feb", filas)).toMatchObject({
      agregadas: 0,
    });
    const [nuevo] = await service.search("bioferon");
    expect(nuevo).toMatchObject({
      source: "listas",
      presentation: "f.a. x 1",
      activeIngredient: "interferon",
      priceMinor: 6383300,
      barcode: "",
    });
    const antes = await db.medicineCatalogItem.findFirstOrThrow({
      where: { name: "BIOFERON" },
    });
    expect(antes.priceCheckedAt).not.toBeNull();

    const padron = {
      LABORATORIO: "Sidus",
      DROGA: "interferon alfa",
      FORMA: "Inyectables",
      TIPO_DE_VENTA: "Venta Bajo Receta",
      TROQUEL: "123",
      VIGENCIA: 1,
    };
    const resultado = await service.refreshOfficial([
      {
        ...padron,
        CLAVE: 70,
        NOMBRE: "BIOFERON",
        PRESENTACION: "f.a. x 1",
        C_BARRA: "7795356999681",
        PRECIO: 64000,
        BAJA: "0",
      },
      {
        ...padron,
        CLAVE: 71,
        NOMBRE: "DEBAJA",
        PRESENTACION: "comp. x 10",
        C_BARRA: "7790001000026",
        PRECIO: 1000,
        BAJA: "1",
      },
    ]);
    expect(resultado.created).toBe(0);
    expect(
      await db.medicineCatalogItem.findUniqueOrThrow({
        where: { externalKey: "ab-70" },
      }),
    ).toMatchObject({
      id: antes.id,
      laboratory: "Sidus",
      priceSource: "official",
      priceMinor: 6400000n,
    });
    expect((await service.byBarcode("7795356999681"))[0]?.name).toBe(
      "BIOFERON",
    );
    // Del dado de baja se toma sólo el código.
    expect(await service.byBarcode("7790001000026")).toMatchObject([
      { name: "DEBAJA", source: "listas", priceMinor: 500000 },
    ]);
    expect(await service.refreshLista("feb", filas)).toMatchObject({
      agregadas: 0,
    });
  });

  it("busca en FEB y une cada resultado con su ficha (SISTEMA-170)", async () => {
    await service.importRecords([
      ...conocidos,
      product({ externalKey: "ab-75", barcodes: ["7793640215479"] } as never),
    ]);
    const lista = prepararBusqueda([
      feb("ACTRON 400", "cáps.x 10", 880000),
      feb("ACTRON MUJER", "cáps.x 10", 500000),
    ]);
    expect(await service.buscarEnFeb("actron", lista)).toMatchObject([
      {
        // Se muestra el precio de lista; se vincula la ficha con el suyo.
        source: "official",
        name: "ACTRON 400",
        laboratory: "Bayer",
        barcode: "7793640215479",
        priceMinor: 900000,
        febPriceMinor: 880000,
      },
      {
        source: "listas",
        name: "ACTRON MUJER",
        activeIngredient: "interferon",
        febPriceMinor: 500000,
        sinFicha: true,
      },
    ]);
    expect(await service.buscarEnFeb("nada", lista)).toEqual([]);
  });

  it("lo elegido en AlfaBeta se vincula a su ficha de la base (SISTEMA-176)", async () => {
    await service.importRecords([
      ...conocidos,
      product({ externalKey: "ab-75", barcodes: ["7793640215479"] } as never),
    ]);
    const fila = (presentation: string, updatedAt: string) => ({
      presentation,
      priceMinor: 950000,
      updatedAt,
    });
    const { presentations } = await service.conFichaDeLaBase({
      name: "ACTRON 400",
      laboratory: "Bayer",
      activeIngredient: "ibuprofeno",
      presentations: [
        fila("cáps.x 10 (VL)", "01/01/20"),
        fila("cáps.x 10 (VL)", "01/01/90"),
        fila("cáps.x 999", "01/01/20"),
      ],
    });
    expect(presentations[0]).toMatchObject({
      priceMinor: 950000,
      ficha: {
        source: "official",
        name: "ACTRON 400",
        presentation: "cáps.x 10",
        barcode: "7793640215479",
        priceMinor: 900000,
      },
    });
    // Publicado después que el nuestro: vale el de AlfaBeta.
    expect(presentations[1]).toMatchObject({
      ficha: { source: "official", priceMinor: 950000 },
    });
    expect(presentations[2]).toEqual(fila("cáps.x 999", "01/01/20"));
  });

  it("toma una suba de varias veces cuando AlfaBeta publica la misma (SISTEMA-176)", async () => {
    await service.importRecords([
      product({
        externalKey: "ibupirac-50",
        name: "IBUPIRAC 800 MG",
        presentation: "comp.x 50",
        priceSource: "listas",
        priceMinor: 546000,
        referenceUrl: "https://feb.org.ar/buscador-de-medicamentos/",
        sourceRow: "a",
        barcodes: [],
      } as never),
    ]);
    const enFeb = (priceMinor: number) =>
      service.refreshLista("feb", [
        {
          nombre: "IBUPIRAC 800 MG",
          presentacion: "comp.x 50",
          laboratorio: "",
          priceMinor,
        },
      ]);
    const enAlfaBeta = (priceMinor: number) =>
      alfabeta.page.mockResolvedValue({
        name: "IBUPIRAC 800 MG",
        presentations: [
          {
            presentation: "comp.x 50",
            priceMinor,
            // Anterior a la carga en la base: sólo lo confirma la lista.
            updatedAt: "01/01/26",
          },
        ],
      });
    const precio = async () =>
      (await db.medicineCatalogItem.findFirstOrThrow()).priceMinor;
    enAlfaBeta(546021);
    await enFeb(546000);
    await service.refreshLinkedSources();
    expect(alfabeta.page).not.toHaveBeenCalled();
    // FEB sola no alcanza.
    await enFeb(5800000);
    await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledTimes(1);
    expect(await precio()).toBe(546021n);
    // Al otro día AlfaBeta ya publica el mismo.
    enAlfaBeta(5800050);
    await db.platformSetting.deleteMany();
    await enFeb(5800000);
    await service.refreshLinkedSources();
    expect(await precio()).toBe(5800050n);
    // Y las listas lo siguen confirmando, sin volver a abrirla.
    await enFeb(5800000);
    await service.refreshLinkedSources();
    expect(alfabeta.page).toHaveBeenCalledTimes(2);
    expect(await precio()).toBe(5800050n);
  });

  it("carga los códigos confirmados sin pisar ni repetir (SISTEMA-174)", async () => {
    const ficha = (name: string, barcodes: string[] = []) =>
      product({ externalKey: `cc-${name}`, name, barcodes } as never);
    await service.importRecords([
      ficha("SIN CODIGO"),
      ficha("CON CODIGO", ["7795356999681"]),
      ficha("MAL CARGADO", ["7793571459818"]),
      ficha("AJENO"),
      ficha("REPETIDO"),
      product({
        externalKey: "cc-REPETIDO-2",
        name: "REPETIDO",
        laboratory: "Otro",
        barcodes: [],
      } as never),
    ]);
    const uno = (nombre: string, codigo: string, reemplaza?: string) => ({
      nombre,
      presentacion: "cáps.x 10",
      codigo,
      ...(reemplaza ? { reemplaza } : {}),
    });
    const confirmados = [
      uno("SIN CODIGO", "7790001000026"),
      uno("CON CODIGO", "7790001000033"),
      uno("MAL CARGADO", "7795371459818", "7793571459818"),
      // Es el código de otro medicamento de la base.
      uno("AJENO", "7795356999681"),
      uno("REPETIDO", "7790001000040"),
      uno("NO ESTA", "7790001000057"),
    ];
    expect(await service.cargarCodigosConfirmados(confirmados)).toBe(2);
    expect(await service.cargarCodigosConfirmados(confirmados)).toBe(0);
    const fichas = await db.medicineCatalogItem.findMany({
      where: { externalKey: { startsWith: "cc-" } },
      select: {
        name: true,
        priceMinor: true,
        barcodes: { select: { barcode: true, gtin: true } },
      },
      orderBy: { externalKey: "asc" },
    });
    expect(
      Object.fromEntries(
        fichas.map(({ name, barcodes }) => [
          name,
          barcodes.map(({ barcode }) => barcode).join(),
        ]),
      ),
    ).toEqual({
      "SIN CODIGO": "7790001000026",
      "CON CODIGO": "7795356999681",
      "MAL CARGADO": "7795371459818",
      AJENO: "",
      REPETIDO: "",
    });
    expect(fichas.every(({ priceMinor }) => priceMinor === 900000n)).toBe(true);
    expect((await service.byBarcode("7790001000026"))[0]?.name).toBe(
      "SIN CODIGO",
    );
  });

  it("toma el código que cargó la farmacia en el producto vinculado (SISTEMA-169)", async () => {
    await service.importRecords([
      ...conocidos,
      product({ externalKey: "ab-80", name: "CON CODIGO" } as never),
    ]);
    const nombres = ["LIBRE", "DISCUTIDO", "AJENO", "INTERNO", "BLISTER"];
    await service.importRecords(
      nombres.map((name) =>
        product({ externalKey: `feb-${name}`, name, barcodes: [] } as never),
      ),
    );
    const cargar = async (
      name: string,
      code: string,
      extra: { saleUnit?: "BOX" | "BLISTER" } = {},
    ) => {
      const { id: organizationId } = await db.organization.create({
        data: { name: `${name} ${randomUUID()}` },
      });
      await db.product.create({
        data: {
          organizationId,
          name,
          isMedication: true,
          externalReferenceSource: "listas",
          externalReferenceName: name,
          externalReferencePresentation: "cáps.x 10",
          externalReferencePriceMinor: 900000n,
          ...extra,
          barcodes: { create: { code, primary: true } },
        },
      });
      return organizationId;
    };
    const organizationId = await cargar("LIBRE", "7795356999681");
    await cargar("LIBRE", "7795356999681");
    await cargar("DISCUTIDO", "7790001000026");
    await cargar("DISCUTIDO", "7790001000033");
    // Es el de otro medicamento de la base.
    await cargar("AJENO", "7793640215479");
    await cargar("INTERNO", "2000000000015");
    await cargar("BLISTER", "7790001000040", { saleUnit: "BLISTER" });
    await service.refreshOfficial([]);
    await service.refreshOfficial([]);
    const conCodigo = await db.medicineCatalogItem.findMany({
      where: { name: { in: nombres }, barcodes: { some: {} } },
      include: { barcodes: true },
    });
    expect(conCodigo).toMatchObject([
      { name: "LIBRE", barcodes: [{ barcode: "7795356999681" }] },
    ]);
    expect(
      await db.auditLog.findMany({
        where: { action: "MEDICINE_CATALOG_BARCODE_ADDED" },
      }),
    ).toHaveLength(1);
    expect(organizationId).toBeTruthy();
    await db.productBarcode.deleteMany();
    await db.product.deleteMany();
  });
});
