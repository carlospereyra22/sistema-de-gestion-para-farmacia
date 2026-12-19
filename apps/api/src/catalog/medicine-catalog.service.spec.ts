import type { PrismaService } from "../prisma/prisma.service";
import { LimiteAlfaBetaError, type AlfaBetaService } from "./alfabeta.service";
import type { CatalogItemForRefresh, SourceRow } from "./medicine-catalog";
import { MedicineCatalogService } from "./medicine-catalog.service";

describe("actualización de fuentes de medicamentos", () => {
  const enlaces = (cantidad: number) =>
    Array.from({ length: cantidad }, (_, index) => ({
      id: String(index),
      referenceUrl: `https://www.alfabeta.net/precio/${index}.html`,
      sourceRowKey: String(index),
      laboratory: "",
      priceMinor: 1000n,
      priceSource: "alfabeta",
    })) as CatalogItemForRefresh[];
  const fila = (url: string): SourceRow[] => [
    {
      rowKey: /(\d+)\.html/.exec(url)![1]!,
      laboratory: "",
      priceMinor: 1100,
    },
  ];
  const conEscritura = () => {
    const escribir = jest.fn().mockResolvedValue(1);
    const service = new MedicineCatalogService(
      {
        $executeRaw: escribir,
        medicineCatalogItem: { update: jest.fn() },
      } as unknown as PrismaService,
      {} as AlfaBetaService,
    );
    return { escribir, service };
  };

  it("si la fuente no encuentra la mitad de sus fichas no aplica ningún precio (SISTEMA-165)", async () => {
    const { service, escribir } = conEscritura();
    const result = await service["refreshSource"](
      enlaces(8),
      new Map(),
      async (url) => (Number(/(\d+)\.html/.exec(url)![1]) < 4 ? fila(url) : []),
    );
    expect(result).toMatchObject({ missing: 4, updated: 0, sospechosa: true });
    expect(escribir).not.toHaveBeenCalled();
  });

  it("con pocas fichas sin fila aplica las demás", async () => {
    const { service, escribir } = conEscritura();
    const result = await service["refreshSource"](
      enlaces(8),
      new Map(),
      async (url) => (url.endsWith("/0.html") ? [] : fila(url)),
    );
    expect(result).toMatchObject({ missing: 1, updated: 7, sospechosa: false });
    expect(escribir).toHaveBeenCalledTimes(1);
  });

  it("al llegar al límite diario guarda lo leído y no lo cuenta como falla (SISTEMA-165)", async () => {
    const { service } = conEscritura();
    const read = jest.fn(async (url: string) => {
      if (Number(/(\d+)\.html/.exec(url)![1]) >= 3)
        throw new LimiteAlfaBetaError();
      return fila(url);
    });
    expect(
      await service["refreshSource"](enlaces(30), new Map(), read),
    ).toMatchObject({
      limite: true,
      updated: 3,
      failedLinks: 0,
      stopped: false,
    });
    expect(read).toHaveBeenCalledTimes(4);
  });

  it("corta una fuente que tarda más de 10 minutos", async () => {
    const { service } = conEscritura();
    let ahora = 0;
    const reloj = jest.spyOn(Date, "now").mockImplementation(() => ahora);
    try {
      const read = jest.fn(async (url: string) => {
        ahora += 5 * 60_000;
        return fila(url);
      });
      const result = await service["refreshSource"](
        enlaces(30),
        new Map(),
        read,
      );
      expect(result.stopped).toBe(true);
      expect(read.mock.calls.length).toBeLessThan(30);
    } finally {
      reloj.mockRestore();
    }
  });

  it("reintenta una vez cuando una solicitud agota el tiempo de espera", async () => {
    const service = new MedicineCatalogService(
      {
        medicineCatalogItem: { update: jest.fn() },
      } as unknown as PrismaService,
      {} as AlfaBetaService,
    );
    const item = {
      id: "producto",
      referenceUrl: "https://www.alfabeta.net/precio/prueba.html",
      sourceRowKey: "prueba",
    } as CatalogItemForRefresh;
    const read = jest
      .fn<Promise<[]>, []>()
      .mockRejectedValueOnce(
        new Error("The operation was aborted due to timeout"),
      )
      .mockResolvedValue([]);

    const result = await service["refreshSource"]([item], new Map(), read);
    expect(read).toHaveBeenCalledTimes(2);
    expect(result).toEqual(
      expect.objectContaining({ links: 1, failedLinks: 0, stopped: false }),
    );
  });

  it("no reintenta un enlace inválido", async () => {
    const service = new MedicineCatalogService(
      {} as PrismaService,
      {} as AlfaBetaService,
    );
    const item = {
      id: "producto",
      referenceUrl: "https://www.alfabeta.net/precio/prueba.html",
      sourceRowKey: "prueba",
    } as CatalogItemForRefresh;
    const read = jest.fn().mockRejectedValue(new Error("Link inválido"));

    const result = await service["refreshSource"]([item], new Map(), read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(result.failedLinks).toBe(1);
  });

  it("espacia las solicitudes aunque se inicien simultáneamente", async () => {
    const service = new MedicineCatalogService(
      {} as PrismaService,
      {} as AlfaBetaService,
    );
    const now = jest.spyOn(Date, "now").mockReturnValue(1000);
    const pause = jest.fn().mockResolvedValue(undefined);
    service.pause = pause;
    try {
      await Promise.all(
        Array.from({ length: 3 }, () => service["waitForSourceRequest"]()),
      );
      expect(pause.mock.calls).toEqual([[1500], [3000]]);
    } finally {
      now.mockRestore();
    }
  });

  it("consulta de a un enlace por vez y completa todos (SISTEMA-165)", async () => {
    const { service } = conEscritura();
    let activos = 0;
    let maximo = 0;
    const result = await service["refreshSource"](
      enlaces(9),
      new Map(),
      async (url) => {
        maximo = Math.max(maximo, (activos += 1));
        await new Promise((resolve) => setImmediate(resolve));
        activos -= 1;
        return fila(url);
      },
    );
    expect(maximo).toBe(1);
    expect(result).toMatchObject({ links: 9, updated: 9, failedLinks: 0 });
  });
});

describe("carga de productos pendientes", () => {
  const pendiente = (externalKey: string) => ({
    kind: "pending" as const,
    externalKey,
    name: "CREMA",
    presentation: "x 30 g",
    activeIngredient: "",
    laboratory: "Elea",
    pharmaceuticalForm: "Crema",
    saleCondition: "Venta Libre",
    barcodes: ["7790001000011", "7790001000011"],
    reason: "no está en Remedios",
  });
  const producto = {
    kind: "product" as const,
    externalKey: "ab-2",
    name: "CREMA",
    presentation: "x 30 g",
    activeIngredient: "",
    laboratory: "Elea",
    pharmaceuticalForm: "Crema",
    saleCondition: "Venta Libre",
    troquel: "",
    priceSource: "official",
    priceMinor: 1000,
    referenceUrl: null,
    sourceRow: "",
    officialDelisted: false,
    laboratoryMismatch: null,
    barcodes: [],
  };
  const armar = (existentes: string[]) => {
    const tx = {
      medicineCatalogItem: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            existentes.map((externalKey) => ({ externalKey })),
          ),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      medicineCatalogBarcode: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      medicineLaboratoryAlias: {
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      medicineCatalogPending: {
        createMany: jest
          .fn()
          .mockImplementation(({ data }: { data: unknown[] }) =>
            Promise.resolve({ count: data.length }),
          ),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const prisma = {
      $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
    } as unknown as PrismaService;
    return {
      tx,
      service: new MedicineCatalogService(prisma, {} as AlfaBetaService),
    };
  };

  it("guarda el pendiente sin crearlo como referencia", async () => {
    const { tx, service } = armar([]);
    const result = await service.importRecords([pendiente("ab-1")]);
    expect(tx.medicineCatalogItem.createMany).not.toHaveBeenCalled();
    expect(tx.medicineCatalogPending.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          externalKey: "ab-1",
          barcodes: ["7790001000011"],
          reason: "no está en Remedios",
        }),
      ],
      skipDuplicates: true,
    });
    expect(result.pending).toBe(1);
  });

  it("no guarda como pendiente lo que ya está en la base", async () => {
    const { tx, service } = armar(["ab-1"]);
    await service.importRecords([pendiente("ab-1")]);
    expect(tx.medicineCatalogPending.createMany).not.toHaveBeenCalled();
  });

  it("saca de pendientes lo que consiguió precio y link", async () => {
    const { tx, service } = armar([]);
    await service.importRecords([producto]);
    expect(tx.medicineCatalogPending.deleteMany).toHaveBeenCalledWith({
      where: { externalKey: { in: ["ab-2"] } },
    });
  });

  it("corrige los enlaces amplios al cargar una base nueva", async () => {
    const { tx, service } = armar([]);
    await service.importRecords([
      {
        ...producto,
        priceSource: "preciosderemedios",
        referenceUrl:
          "https://preciosderemedios.com.ar/result/?busqueda=vita&combo=Asc%C3%B3rbico+%C3%A1cido",
      },
    ]);

    expect(tx.medicineCatalogItem.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          referenceUrl:
            "https://preciosderemedios.com.ar/result/?busqueda=vitamina+c&combo=Asc%C3%B3rbico+%C3%A1cido",
        }),
      ],
    });
  });
});

describe("base de medicamentos para la PC (SISTEMA-69)", () => {
  const actualizado = new Date("2026-11-08T12:00:00.000Z");
  const prisma = () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        id: "sertal",
        name: "Sertal Compuesto",
        presentation: "comp. x 10",
        laboratory: "Roemmers",
        activeIngredient: "Propinox",
        pharmaceuticalForm: "comprimido",
        saleCondition: "Venta libre",
        troquel: "123",
        priceSource: "official",
        priceMinor: 150000n,
        priceUpdatedAt: actualizado,
        officialDelisted: false,
      },
    ]);
    return {
      findMany,
      service: new MedicineCatalogService(
        {
          medicineCatalogItem: {
            aggregate: jest.fn().mockResolvedValue({
              _count: { _all: 1 },
              _max: { updatedAt: actualizado, priceUpdatedAt: actualizado },
            }),
            findMany,
          },
          // Los códigos llegan aparte, por medicamento (SISTEMA-74).
          medicineCatalogBarcode: {
            findMany: jest.fn().mockResolvedValue([
              { itemId: "sertal", barcode: "7795345124001", gtin: null },
              { itemId: "sertal", barcode: "7795345124001", gtin: null },
            ]),
          },
          medicineCatalogPack: {
            findMany: jest.fn().mockResolvedValue([
              {
                barcode: "7795345124247",
                baseBarcode: "7795345124001",
                factor: 20,
              },
            ]),
          },
        } as unknown as PrismaService,
        {} as AlfaBetaService,
      ),
    };
  };

  it("manda toda la base con claves cortas y los exhibidores", async () => {
    const { service } = prisma();
    const base = await service.baseLocal();
    expect(base.items).toEqual([
      {
        n: "Sertal Compuesto",
        p: "comp. x 10",
        l: "Roemmers",
        d: "Propinox",
        f: "comprimido",
        s: "Venta libre",
        t: "123",
        o: "official",
        pr: "150000",
        u: actualizado.toISOString(),
        b: ["7795345124001"],
      },
    ]);
    expect(base.packs).toHaveLength(1);
  });

  it("si la PC ya tiene esa versión no vuelve a mandar la base", async () => {
    const { service, findMany } = prisma();
    const { version } = await service.baseLocal();
    findMany.mockClear();
    expect(await service.baseLocal(version)).toEqual({
      version,
      items: null,
      packs: null,
    });
    expect(findMany).not.toHaveBeenCalled();
  });
});
