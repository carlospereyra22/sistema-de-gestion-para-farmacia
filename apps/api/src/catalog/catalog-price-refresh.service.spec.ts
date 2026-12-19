import type { ListasPreciosService } from "./listas-precios.service";
import { Prisma } from "@prisma/client";
import {
  CatalogPriceRefreshService,
  lastArgentinaPriceRefresh,
  nextArgentinaPriceRefresh,
  runLimited,
} from "./catalog-price-refresh.service";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AlfaBetaService } from "./alfabeta.service";
import { MedicineCatalogService } from "./medicine-catalog.service";
import { MedicineReferenceService } from "./medicine-reference.service";
import { snapshotRow } from "./medicine-reference-snapshot";
import * as propagar from "./propagar-precios";

// El SQL que aplica los precios se prueba contra PostgreSQL en
// test/actualizacion-pvp.integration.spec.ts; acá, qué precio se decide aplicar.
jest.mock("./propagar-precios", () => ({
  ...jest.requireActual<typeof import("./propagar-precios")>(
    "./propagar-precios",
  ),
  vinculosEnUso: jest.fn(),
  productosPorCambiar: jest.fn(),
  aplicarTanda: jest.fn(),
  marcarRevisados: jest.fn(),
  pasarDeFuente: jest.fn(),
}));
const simulado = jest.mocked(propagar);
/** PVP que la corrida mandó a aplicar, en centavos. */
const aplicados = () =>
  simulado.productosPorCambiar.mock.calls.flatMap(([, precios]) =>
    precios.map((precio) => precio.montoMinor),
  );

function official(overrides: Record<string, unknown> = {}) {
  return {
    source: "official" as const,
    name: "ACTRON 400",
    presentation: "cáps. x 10",
    laboratory: "Bayer",
    activeIngredient: "ibuprofeno",
    barcode: "7793640215479",
    troquel: "",
    priceMinor: 900000,
    pamiPriceMinor: null,
    updatedAt: null,
    saleType: "",
    ...overrides,
  };
}

function setup() {
  const product = {
    priceDivisor: null as number | null,
    priceMarkupBps: 0,
    id: "product",
    organizationId: "org",
    active: true,
    saleUnit: "BOX",
    externalReferenceSource: "alfabeta",
    externalReferenceName: "ACTRON 400",
    externalReferencePresentation: "cáps. x 10",
    externalReferenceBarcode: null as string | null,
    externalReferencePriceMinor: 800000n as bigint | null,
    prices: [{ amountMinor: 800000n }],
  };
  simulado.vinculosEnUso.mockReset().mockImplementation(async () => [
    {
      fuente: product.externalReferenceSource,
      nombre: product.externalReferenceName,
      presentacion: product.externalReferencePresentation,
      codigo: product.externalReferenceBarcode ?? "",
      productos: 1,
    },
  ]);
  simulado.productosPorCambiar
    .mockReset()
    .mockImplementation(async (_db, precios) =>
      precios.map((_, precio) => ({
        id: `product-${precio}`,
        organizationId: "org",
        precio,
        invalido: false,
      })),
    );
  simulado.aplicarTanda
    .mockReset()
    .mockImplementation(async (_db, _run, _org, productos) => productos.length);
  simulado.marcarRevisados.mockReset().mockResolvedValue(undefined);
  simulado.pasarDeFuente.mockReset().mockResolvedValue(0);
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    product: {
      findUnique: jest.fn().mockImplementation(async () => product),
      update: jest.fn().mockResolvedValue({}),
    },
    priceList: { upsert: jest.fn().mockResolvedValue({ id: "general" }) },
    productPrice: {
      findUnique: jest
        .fn()
        .mockImplementation(async () => product.prices[0] ?? null),
      upsert: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    },
    priceRefreshChange: { create: jest.fn().mockResolvedValue({}) },
    medicineReferenceSnapshot: {
      deleteMany: jest.fn().mockResolvedValue({}),
      createMany: jest.fn().mockResolvedValue({}),
    },
  };
  const snapshot: ReturnType<typeof snapshotRow>[] = [];
  const prisma = {
    product: {
      findMany: jest.fn().mockImplementation(async () => [product]),
      updateMany: jest.fn().mockResolvedValue({}),
    },
    priceRefreshRun: {
      create: jest.fn().mockResolvedValue({ id: "run" }),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    medicineReferenceSnapshot: {
      findMany: jest.fn().mockImplementation(async () => snapshot),
      count: jest.fn().mockResolvedValue(0),
    },
    platformSetting: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue({}),
    },
    $transaction: jest.fn(
      async (operation: (transaction: typeof tx) => Promise<unknown>) =>
        operation(tx),
    ),
  };
  const alfabeta = {
    search: jest
      .fn()
      .mockResolvedValue([
        { id: "actron.html", name: "ACTRON 400", laboratory: "Bayer" },
      ]),
    detail: jest.fn().mockResolvedValue({
      name: "ACTRON 400",
      presentations: [
        {
          presentation: "cáps. x 10",
          priceMinor: 880000,
          updatedAt: "12/09/26",
        },
        {
          presentation: "cáps. x 20",
          priceMinor: 1500000,
          updatedAt: "12/09/26",
        },
      ],
    }),
  };
  const downloadOfficial = jest.fn().mockResolvedValue([official()]);
  const references = {
    search: jest.fn(),
    downloadOfficial,
    downloadOfficialData: jest.fn(async () => ({
      references: (await downloadOfficial()) as unknown[],
      payload: [{ CLAVE: 1 }],
    })),
  };
  const emptySource = {
    links: 0,
    failedLinks: 0,
    updated: 0,
    unchanged: 0,
    missing: 0,
    review: 0,
    stopped: false,
    sospechosa: false,
  };
  const listas = { leer: jest.fn().mockResolvedValue([]) };
  const catalog = {
    refreshLista: jest.fn().mockResolvedValue({
      filas: 13858,
      confirmadas: 0,
      cambiadas: 0,
      enlazadas: 0,
      sospechosa: false,
    }),
    refreshOfficial: jest.fn().mockResolvedValue({ updated: 0, delisted: 0 }),
    refreshLinkedSources: jest
      .fn()
      .mockResolvedValue({ alfabeta: emptySource, alDia: {}, probadas: 0 }),
    references: jest.fn().mockResolvedValue([]),
  };
  const audit = { recordInTransaction: jest.fn().mockResolvedValue(undefined) };
  const service = new CatalogPriceRefreshService(
    prisma as unknown as PrismaService,
    references as unknown as MedicineReferenceService,
    audit as unknown as AuditService,
    alfabeta as unknown as AlfaBetaService,
    catalog as unknown as MedicineCatalogService,
    listas as unknown as ListasPreciosService,
  );
  // La copia local devuelve lo que la descarga acaba de guardar.
  tx.medicineReferenceSnapshot.createMany.mockImplementation(
    async ({ data }: { data: ReturnType<typeof snapshotRow>[] }) => {
      snapshot.push(...data.map((row) => ({ ...row, id: "row" })));
      return {};
    },
  );
  tx.medicineReferenceSnapshot.deleteMany.mockImplementation(
    async ({ where }: { where: { source: string } }) => {
      for (let index = snapshot.length - 1; index >= 0; index -= 1)
        if (snapshot[index]!.source === where.source) snapshot.splice(index, 1);
      return {};
    },
  );
  return {
    service,
    product,
    tx,
    prisma,
    alfabeta,
    references,
    catalog,
    listas,
    audit,
    snapshot,
  };
}

describe("corrida con la base de medicamentos", () => {
  const fromCatalog = (overrides: Record<string, unknown> = {}) =>
    official({
      source: "alfabeta",
      priceMinor: 880000,
      ...overrides,
    });

  it("toma el precio de la base sin salir a buscar por nombre", async () => {
    const { service, catalog, alfabeta, references } = setup();
    catalog.references.mockResolvedValue([fromCatalog()]);
    const result = await service.refreshAll();
    expect(result.updated).toBe(1);
    expect(alfabeta.search).not.toHaveBeenCalled();
    expect(references.search).not.toHaveBeenCalled();
    expect(aplicados()).toEqual([880000n]);
  });

  it("una ficha con varios códigos de barras es un solo medicamento (SISTEMA-167)", async () => {
    const { service, catalog, alfabeta } = setup();
    catalog.references.mockResolvedValue([
      fromCatalog(),
      fromCatalog({ barcode: "7793640215486" }),
    ]);
    await service.refreshAll();
    expect(alfabeta.search).not.toHaveBeenCalled();
    expect(aplicados()).toEqual([880000n]);
  });

  it("dos laboratorios con el mismo nombre siguen siendo ambiguos (SISTEMA-167)", async () => {
    const { service, catalog, alfabeta } = setup();
    catalog.references.mockResolvedValue([
      fromCatalog(),
      fromCatalog({ barcode: "7793640215486", laboratory: "Otro" }),
    ]);
    alfabeta.search.mockResolvedValue([]);
    await service.refreshAll();
    expect(aplicados()).toEqual([]);
  });

  it("reconoce la presentación aunque AlfaBeta le agregue (VL) (SISTEMA-167)", async () => {
    const { service, product, catalog, alfabeta } = setup();
    product.externalReferencePresentation = "cáps. x 10 (VL)";
    catalog.references.mockResolvedValue([
      fromCatalog(),
      fromCatalog({ barcode: "", presentation: "cáps. x 20", priceMinor: 1 }),
    ]);
    await service.refreshAll();
    expect(alfabeta.search).not.toHaveBeenCalled();
    expect(aplicados()).toEqual([880000n]);
  });

  it("un vinculado al padrón dado de baja sigue con su otra fuente", async () => {
    const { service, product, catalog } = setup();
    product.externalReferenceSource = "official";
    product.externalReferenceBarcode = "7793640215479";
    catalog.references.mockResolvedValue([fromCatalog()]);
    await service.refreshAll();
    expect(aplicados()).toEqual([880000n]);
  });

  it("lo que no está en la base sigue con su fuente de siempre", async () => {
    const { service, alfabeta } = setup();
    await service.refreshAll();
    expect(alfabeta.search).toHaveBeenCalledWith("ACTRON 400");
  });

  it("actualiza la base con el padrón completo y registra el resultado", async () => {
    const { service, catalog, prisma } = setup();
    await service.refreshAll();
    expect(catalog.refreshOfficial).toHaveBeenCalledWith([{ CLAVE: 1 }]);
    expect(catalog.refreshLinkedSources).toHaveBeenCalledTimes(1);
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          message: expect.stringContaining("Base de medicamentos"),
        }),
      }),
    );
  });

  it("si el padrón cae, AlfaBeta se lee igual", async () => {
    const { service, catalog, references } = setup();
    references.downloadOfficial.mockRejectedValue(new Error("caído"));
    await service.refreshAll();
    expect(catalog.refreshOfficial).not.toHaveBeenCalled();
    expect(catalog.refreshLinkedSources).toHaveBeenCalledTimes(1);
  });

  it("una respuesta parcial del padrón no toca la base", async () => {
    const { service, catalog, prisma, references } = setup();
    prisma.medicineReferenceSnapshot.count.mockResolvedValue(1000);
    references.downloadOfficial.mockResolvedValue([official()]);
    await service.refreshAll();
    expect(catalog.refreshOfficial).not.toHaveBeenCalled();
    expect(catalog.refreshLinkedSources).toHaveBeenCalledTimes(1);
  });

  it("un error de la base no frena la actualización de productos", async () => {
    const { service, catalog, alfabeta, prisma } = setup();
    catalog.refreshLinkedSources.mockRejectedValue(new Error("sin base"));
    const result = await service.refreshAll();
    expect(result.skipped).toBe(false);
    expect(alfabeta.search).toHaveBeenCalled();
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "PARTIAL" }),
      }),
    );
  });

  it("aplica los precios del padrón antes de salir a otra fuente (SISTEMA-165)", async () => {
    const { service, product, catalog } = setup();
    product.externalReferenceSource = "official";
    catalog.references.mockResolvedValue([fromCatalog({ source: "official" })]);
    const orden: string[] = [];
    simulado.aplicarTanda.mockImplementation(async () => {
      orden.push("precios");
      return 1;
    });
    catalog.refreshLinkedSources.mockImplementation(async () => {
      orden.push("alfabeta");
      throw new Error("caída");
    });
    expect((await service.refreshAll()).updated).toBe(1);
    expect(orden).toEqual(["precios", "alfabeta"]);
  });

  it("un vinculado a Precios de Remedios conserva su precio sin salir a internet (SISTEMA-165)", async () => {
    const { service, product, catalog, alfabeta, references, prisma } = setup();
    product.externalReferenceSource = "preciosderemedios";
    for (const base of [[], [fromCatalog({ source: "preciosderemedios" })]]) {
      catalog.references.mockResolvedValue(base);
      await service.refreshAll();
    }
    expect(aplicados()).toEqual([]);
    expect(alfabeta.search).not.toHaveBeenCalled();
    expect(references.search).not.toHaveBeenCalled();
    expect(prisma.priceRefreshRun.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "SUCCEEDED",
          message: expect.stringContaining("conservan su último precio"),
        }),
      }),
    );
  });

  it("un vinculado a Precios de Remedios pasa a AlfaBeta en la misma corrida (SISTEMA-165)", async () => {
    const { service, product, catalog } = setup();
    product.externalReferenceSource = "preciosderemedios";
    let base = fromCatalog({ source: "preciosderemedios" });
    catalog.references.mockImplementation(async () => [base]);
    catalog.refreshLinkedSources.mockImplementation(async () => {
      base = fromCatalog({ source: "alfabeta", priceMinor: 990000 });
      return {
        alfabeta: { links: 1, failedLinks: 0, updated: 0, vinculadas: 1 },
        alDia: {},
        probadas: 0,
      };
    });
    await service.refreshAll();
    expect(aplicados()).toEqual([990000n]);
    expect(simulado.pasarDeFuente.mock.lastCall![1]).toMatchObject([
      { fuente: "alfabeta", vinculo: { fuente: "preciosderemedios" } },
    ]);
  });

  it("si AlfaBeta cambió un precio de la base lo aplica en la misma corrida", async () => {
    const { service, product, catalog } = setup();
    product.externalReferenceSource = "official";
    let precio = 880000;
    catalog.references.mockImplementation(async () => [
      fromCatalog({ priceMinor: precio }),
    ]);
    catalog.refreshLinkedSources.mockImplementation(async () => {
      precio = 900000;
      const vacio = { links: 1, failedLinks: 0, updated: 1, unchanged: 0 };
      return {
        alfabeta: {
          ...vacio,
          missing: 0,
          review: 0,
          stopped: false,
          sospechosa: false,
        },
        alDia: {},
        probadas: 0,
      };
    });
    await service.refreshAll();
    expect(aplicados()).toEqual([880000n, 900000n]);
  });

  it("deja de buscar en AlfaBeta después de cinco fallos seguidos", async () => {
    const { service, alfabeta } = setup();
    alfabeta.search.mockRejectedValue(new Error("caída"));
    simulado.vinculosEnUso.mockResolvedValue(
      Array.from({ length: 30 }, (_, n) => ({
        fuente: "alfabeta",
        nombre: `REMEDIO ${n}`,
        presentacion: "x 1",
        codigo: "",
        productos: 1,
      })),
    );
    await service.refreshAll();
    expect(alfabeta.search.mock.calls.length).toBeLessThanOrEqual(6);
  });

  it("un reinicio a mitad de la corrida la cierra para repetirla al arrancar", async () => {
    const { service, prisma, references } = setup();
    let soltar = () => {};
    references.downloadOfficial.mockImplementation(
      () => new Promise((r) => (soltar = () => r([official()]))),
    );
    const corrida = service.refreshAll();
    await new Promise((r) => setImmediate(r));
    await service.onModuleDestroy();
    expect(prisma.priceRefreshRun.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: "run", status: "RUNNING" },
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
    soltar();
    await corrida;
  });

  it("no informa éxito si una fuente dejó enlaces sin consultar", async () => {
    const { service, catalog, prisma } = setup();
    catalog.refreshLinkedSources.mockResolvedValue({
      alfabeta: {
        links: 5,
        failedLinks: 1,
        updated: 0,
        unchanged: 4,
        missing: 0,
        review: 0,
        stopped: false,
        sospechosa: false,
      },
      alDia: {},
      probadas: 0,
    });
    await service.refreshAll();
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "PARTIAL" }),
      }),
    );
  });

  it("si una lista falla, sigue con las otras y AlfaBeta y la corrida queda parcial (SISTEMA-166)", async () => {
    const { service, catalog, listas, prisma } = setup();
    listas.leer.mockRejectedValueOnce(new Error("caída"));
    await service.refreshAll();
    expect(catalog.refreshLista.mock.calls).toEqual([
      ["feb", []],
      ["ioma", []],
    ]);
    expect(catalog.refreshLinkedSources).toHaveBeenCalledTimes(1);
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "PARTIAL" }),
      }),
    );
  });

  it("la corrida de una farmacia no descarga ni lee fuentes", async () => {
    const { service, catalog } = setup();
    await service.refreshAll("org");
    expect(catalog.refreshOfficial).not.toHaveBeenCalled();
    expect(catalog.refreshLinkedSources).not.toHaveBeenCalled();
    expect(catalog.references).toHaveBeenCalledTimes(1);
  });
});

describe("precio que se aplica a los vinculados", () => {
  it("manda el precio, la fecha y la fuente de la presentación vinculada", async () => {
    const { service } = setup();
    expect(await service.refreshAll("org")).toEqual({
      checked: 1,
      updated: 1,
      skipped: false,
      runId: "run",
    });
    expect(simulado.vinculosEnUso).toHaveBeenCalledWith(
      expect.anything(),
      "org",
    );
    const precios = [
      {
        vinculo: expect.objectContaining({
          nombre: "ACTRON 400",
          presentacion: "cáps. x 10",
        }),
        montoMinor: 880000n,
        fecha: new Date("2026-09-12T00:00:00Z"),
        fuente: "alfabeta",
        presentacion: "cáps. x 10",
      },
    ];
    expect(simulado.productosPorCambiar).toHaveBeenCalledWith(
      expect.anything(),
      precios,
      "org",
    );
    expect(simulado.aplicarTanda).toHaveBeenCalledWith(
      expect.anything(),
      "run",
      "org",
      [expect.objectContaining({ precio: 0 })],
      precios,
    );
    expect(simulado.marcarRevisados).toHaveBeenCalledWith(
      expect.anything(),
      precios,
      expect.any(Date),
      "org",
    );
  });
  it("si nada cambió no aplica ninguna tanda y sólo marca la revisión", async () => {
    const { service } = setup();
    simulado.productosPorCambiar.mockResolvedValue([]);
    expect((await service.refreshAll()).updated).toBe(0);
    expect(simulado.aplicarTanda).not.toHaveBeenCalled();
    expect(simulado.marcarRevisados).toHaveBeenCalledTimes(1);
  });
  it("no usa otra presentación del mismo medicamento", async () => {
    const { service, product } = setup();
    product.externalReferencePresentation = "cáps. x 30";
    await service.refreshAll("org");
    expect(aplicados()).toEqual([]);
  });
  it("rechaza nombres ambiguos", async () => {
    const { service, alfabeta } = setup();
    alfabeta.search.mockResolvedValue([
      { id: "a.html", name: "ACTRON 400" },
      { id: "b.html", name: "ACTRON 400" },
    ]);
    await service.refreshAll("org");
    expect(alfabeta.detail).not.toHaveBeenCalled();
    expect(aplicados()).toEqual([]);
  });
  it.each([null, 0, -1, NaN])(
    "conserva el precio si la fuente informa %s",
    async (priceMinor) => {
      const { service, alfabeta } = setup();
      alfabeta.detail.mockResolvedValue({
        name: "ACTRON 400",
        presentations: [
          { presentation: "cáps. x 10", priceMinor, updatedAt: null },
        ],
      });
      await service.refreshAll("org");
      expect(aplicados()).toEqual([]);
    },
  );
  it("conserva el precio si la fuente no responde y cuenta los productos", async () => {
    const { service, alfabeta, prisma } = setup();
    alfabeta.search.mockRejectedValue(new Error("no disponible"));
    await service.refreshAll("org");
    expect(aplicados()).toEqual([]);
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "PARTIAL", failed: 1 }),
      }),
    );
  });
  it("una tanda que falla una vez se repite entera", async () => {
    const { service } = setup();
    simulado.aplicarTanda.mockRejectedValueOnce(new Error("bloqueo"));
    expect((await service.refreshAll()).updated).toBe(1);
    expect(simulado.aplicarTanda).toHaveBeenCalledTimes(2);
  });
  it("sin base de datos la corrida falla, no sigue producto por producto", async () => {
    const { service, prisma } = setup();
    simulado.productosPorCambiar.mockResolvedValue(
      Array.from({ length: 400 }, (_, i) => ({
        id: `p${i}`,
        organizationId: "org",
        precio: 0,
        invalido: false,
      })),
    );
    simulado.aplicarTanda.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("sin conexiones", {
        code: "P2024",
        clientVersion: "6",
      }),
    );
    await expect(service.refreshAll()).rejects.toThrow("sin conexiones");
    expect(simulado.aplicarTanda).toHaveBeenCalledTimes(2);
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "FAILED" }),
      }),
    );
  });
});

describe("tandas por farmacia", () => {
  it("nunca mezcla farmacias y respeta el tamaño", () => {
    const productos = ["a", "a", "a", "b", "c"].map((organizationId, i) => ({
      id: String(i),
      organizationId,
      precio: 0,
      invalido: false,
    }));
    expect(
      propagar
        .tandasPorFarmacia(productos, 2)
        .map((tanda) => tanda.map((p) => p.id)),
    ).toEqual([["0", "1"], ["2"], ["3"], ["4"]]);
  });
});

describe("corrida perdida y reintentos (SISTEMA-138)", () => {
  beforeEach(() =>
    jest.useFakeTimers({ now: new Date("2026-12-11T12:20:00Z") }),
  );
  afterEach(() => jest.useRealTimers());

  it("si faltó la corrida de las 09:00 la hace al arrancar", async () => {
    const { service, prisma, references } = setup();
    await service.recuperarCorridaPerdida();
    expect(prisma.priceRefreshRun.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: null,
          startedAt: { gte: new Date("2026-12-11T12:00:00Z") },
        }),
      }),
    );
    expect(references.downloadOfficial).toHaveBeenCalledTimes(1);
  });
  it("si ya se hizo no la repite", async () => {
    const { service, prisma, references } = setup();
    prisma.priceRefreshRun.findFirst.mockResolvedValue({
      status: "SUCCEEDED",
      startedAt: new Date("2026-12-11T12:00:00Z"),
    });
    await service.recuperarCorridaPerdida();
    expect(references.downloadOfficial).not.toHaveBeenCalled();
  });
  it("si quedó a medias espera a poder darla por interrumpida", async () => {
    const { service, prisma, references } = setup();
    prisma.priceRefreshRun.findFirst.mockResolvedValueOnce({
      status: "RUNNING",
      startedAt: new Date("2026-12-11T12:00:00Z"),
    });
    await service.recuperarCorridaPerdida();
    expect(references.downloadOfficial).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);
    expect(references.downloadOfficial).toHaveBeenCalledTimes(1);
    service.onModuleDestroy();
  });
  it("si el padrón no responde insiste a los 15 minutos, dos veces, y después cada hora", async () => {
    const { service, references } = setup();
    references.downloadOfficial.mockRejectedValue(new Error("caído"));
    await service.recuperarCorridaPerdida();
    for (const [veces, minutos] of [
      [1, 15],
      [2, 15],
      [3, 60],
      [4, 60],
    ] as const) {
      expect(references.downloadOfficial).toHaveBeenCalledTimes(veces);
      await jest.advanceTimersByTimeAsync(minutos * 60 * 1000);
    }
    // Al acercarse el próximo horario ya no reintenta: corre el programado.
    await jest.advanceTimersByTimeAsync(24 * 60 * 60 * 1000);
    expect(references.downloadOfficial.mock.calls.length).toBeLessThan(12);
    service.onModuleDestroy();
  });
  it("deja de reintentar cuando el padrón vuelve", async () => {
    const { service, references } = setup();
    references.downloadOfficial.mockRejectedValueOnce(new Error("caído"));
    await service.recuperarCorridaPerdida();
    await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(references.downloadOfficial).toHaveBeenCalledTimes(2);
    service.onModuleDestroy();
  });
});

describe("copia local del padrón (SISTEMA-21)", () => {
  it("descarga el padrón una sola vez y actualiza desde la copia local", async () => {
    const { service, product, references, snapshot } = setup();
    product.externalReferenceSource = "official";
    product.externalReferenceBarcode = "07793640215479";
    await service.refreshAll(undefined, "SCHEDULED");
    expect(references.downloadOfficial).toHaveBeenCalledTimes(1);
    expect(references.search).not.toHaveBeenCalled();
    expect(snapshot).toHaveLength(1);
    expect(aplicados()).toEqual([900000n]);
  });
  it("la corrida de una farmacia no descarga el padrón", async () => {
    const { service, product, references, prisma } = setup();
    product.externalReferenceSource = "official";
    await service.refreshAll("org");
    expect(references.downloadOfficial).not.toHaveBeenCalled();
    expect(prisma.priceRefreshRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          organizationId: "org",
          trigger: "ORGANIZATION",
          status: "RUNNING",
        },
      }),
    );
  });
  it("aborta sin tocar precios ni la copia si el padrón responde parcial", async () => {
    const { service, product, references, prisma, tx } = setup();
    product.externalReferenceSource = "official";
    prisma.medicineReferenceSnapshot.count.mockResolvedValue(16000);
    references.downloadOfficial.mockResolvedValue([official()]);
    await service.refreshAll(undefined, "SCHEDULED");
    expect(tx.medicineReferenceSnapshot.deleteMany).not.toHaveBeenCalled();
    expect(aplicados()).toEqual([]);
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "ABORTED", snapshotRows: 1 }),
      }),
    );
  });
  it("si el padrón no responde conserva la copia anterior", async () => {
    const { service, references, tx } = setup();
    references.downloadOfficial.mockRejectedValue(new Error("caído"));
    await service.refreshAll(undefined, "SCHEDULED");
    expect(tx.medicineReferenceSnapshot.deleteMany).not.toHaveBeenCalledWith({
      where: { source: "official" },
    });
  });
  it("en pausa descarga el padrón pero no cambia precios", async () => {
    const { service, prisma, references } = setup();
    prisma.platformSetting.findUnique.mockResolvedValue({ value: true });
    await service.refreshAll(undefined, "SCHEDULED");
    expect(references.downloadOfficial).toHaveBeenCalled();
    expect(aplicados()).toEqual([]);
    expect(prisma.priceRefreshRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "PAUSED" }),
      }),
    );
  });
  it("busca una sola vez un medicamento vinculado con varias presentaciones", async () => {
    const { service, alfabeta } = setup();
    simulado.vinculosEnUso.mockResolvedValue(
      ["cáps. x 10", "cáps. x 20"].map((presentacion) => ({
        fuente: "alfabeta",
        nombre: "ACTRON 400",
        presentacion,
        codigo: "",
        productos: 30,
      })),
    );
    expect((await service.refreshAll(undefined, "SCHEDULED")).checked).toBe(60);
    expect(alfabeta.search).toHaveBeenCalledTimes(1);
    expect(aplicados().sort()).toEqual([1500000n, 880000n].sort());
  });
  it("omite la corrida si otra instancia ya tiene una global en curso", async () => {
    const { service, prisma, references } = setup();
    prisma.priceRefreshRun.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicate", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    expect(await service.refreshAll(undefined, "SCHEDULED")).toEqual(
      expect.objectContaining({ skipped: true }),
    );
    expect(references.downloadOfficial).not.toHaveBeenCalled();
  });
});

describe("deshacer una corrida", () => {
  function change(overrides: Record<string, unknown> = {}) {
    return {
      productId: "product",
      organizationId: "org",
      priceListId: "general",
      beforeAmountMinor: 800000n,
      afterAmountMinor: 880000n,
      beforeReferenceMinor: 800000n,
      afterReferenceMinor: 880000n,
      ...overrides,
    };
  }
  it("restaura los precios anteriores y lo audita", async () => {
    const { service, prisma, product, tx, audit } = setup();
    product.externalReferencePriceMinor = 880000n;
    product.prices = [{ amountMinor: 880000n }];
    prisma.priceRefreshRun.findUnique.mockResolvedValue({
      id: "run",
      changes: [change()],
    });
    expect(await service.revertRun(null, "run")).toEqual({
      runId: "run",
      changes: 1,
      reverted: 1,
      kept: [],
    });
    expect(tx.productPrice.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { amountMinor: 800000n } }),
    );
    expect(tx.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { externalReferencePriceMinor: 800000n },
      }),
    );
    expect(audit.recordInTransaction).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ action: "PRODUCT_PRICE_SYNC_REVERTED" }),
    );
  });
  it("no pisa un precio cambiado a mano después de la corrida", async () => {
    const { service, prisma, product, tx } = setup();
    product.externalReferencePriceMinor = 880000n;
    product.prices = [{ amountMinor: 950000n }];
    prisma.priceRefreshRun.findUnique.mockResolvedValue({
      id: "run",
      changes: [change()],
    });
    expect((await service.revertRun(null, "run")).kept).toEqual(["product"]);
    expect(tx.productPrice.update).not.toHaveBeenCalled();
  });
});

describe("runLimited", () => {
  it("no supera la cantidad de tareas simultáneas", async () => {
    let active = 0;
    let peak = 0;
    const tasks = Array.from({ length: 6 }, () => async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
    });
    await runLimited(tasks, 2);
    expect(peak).toBe(2);
  });
});

describe("catalog price refresh schedule", () => {
  it("schedules the morning run at 09:00 in Argentina", () => {
    expect(
      nextArgentinaPriceRefresh(new Date("2026-09-08T11:59:00.000Z")),
    ).toEqual(new Date("2026-09-08T12:00:00.000Z"));
  });

  it("schedules the afternoon run at 17:00 in Argentina", () => {
    expect(
      nextArgentinaPriceRefresh(new Date("2026-09-08T12:01:00.000Z")),
    ).toEqual(new Date("2026-09-08T20:00:00.000Z"));
  });

  it.each([
    ["2026-12-11T11:59:00Z", "2026-12-10T20:00:00Z"],
    ["2026-12-11T12:00:00Z", "2026-12-11T12:00:00Z"],
    ["2026-12-11T19:59:00Z", "2026-12-11T12:00:00Z"],
    ["2026-12-11T23:00:00Z", "2026-12-11T20:00:00Z"],
  ])("a las %s el último horario fue %s", (ahora, ultimo) => {
    expect(lastArgentinaPriceRefresh(new Date(ahora))).toEqual(
      new Date(ultimo),
    );
  });
  it("moves to the following morning after the afternoon run", () => {
    expect(
      nextArgentinaPriceRefresh(new Date("2026-09-08T20:01:00.000Z")),
    ).toEqual(new Date("2026-09-09T12:00:00.000Z"));
  });
});
