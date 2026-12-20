import {
  CODIGOS_CONFIRMADOS,
  type CodigoConfirmado,
} from "./codigos-confirmados";
import { DOSIS_PEDIATRICAS } from "./dosis-pediatricas";
import {
  categoriaDeForma,
  dosisParaForma,
  usoParaForma,
  viaSinForma,
  esCombinacionConGuiaSimple,
  viaParaForma,
} from "./dosis-por-forma";
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";

import { PrismaService } from "../prisma/prisma.service";
import {
  AlfaBetaService,
  LimiteAlfaBetaError,
  type FichaDelMapa,
} from "./alfabeta.service";
import {
  CAMBIO_PENDIENTE,
  LECTURAS_KEY,
  PRECIO_DISCUTIDO,
  SIN_PRESENTACION,
  alDiaHasta,
  diaArgentino,
  fichasPorLeer,
  lecturasGuardadas,
  linkDeducido,
  listaProbada,
  mismaFicha,
  igualSignoMas,
  pathDe,
} from "./alfabeta-precios";
import {
  FUENTE_LISTAS,
  LISTAS,
  buscarEnLista,
  compararConPadron,
  fichaDeLaFila,
  medicamentosQueFaltan,
  planLista,
  type ContraPadron,
  type ListaParaBuscar,
  type FilaLista,
  type Lista,
} from "./listas-precios";
import {
  FUENTE_SIN_ACTUALIZACION,
  fueraDelPadron,
} from "./fuente-sin-actualizacion";
import {
  alfaBetaRowKey,
  aliasKey,
  catalogSearchText,
  catalogSearchWords,
  compactKey,
  nameKey,
  decideSourceRow,
  diaPublicado,
  fichaDeAlfaBeta,
  medicamentosNuevos,
  officialCatalogRows,
  planOfficialUpdates,
  referenceFromCatalog,
  type CatalogItemForRefresh,
  type CatalogPriceUpdate,
  type SourceRow,
} from "./medicine-catalog";
import { gtinOf, snapshotKey } from "./medicine-reference-snapshot";
import { DOSIS_ORIENTATIVAS } from "./guias-dosis.data";
import {
  dosisParaPresentacion,
  leerFichaAlfaBeta,
  mismoNombre,
  slugAlfaBeta,
} from "./dosis-marcas";
import { dosisDe } from "./equivalentes";
import { sinEquivalencia } from "./equivalentes.service";
import { ClavesDrogaService } from "./claves-droga.service";
import {
  claveGuia,
  guiasDesdePadron,
  vinculosPadron,
} from "./guias-principio-activo";
import type { MedicineReference } from "./medicine-reference.service";

const REMEDIES_URL = "https://preciosderemedios.com.ar/result/";
// El archivo de carga inicial todavía contiene estos enlaces amplios. La
// migración corrige las bases existentes; este mapa corrige cargas nuevas.
const REMEDIES_LINK_CORRECTIONS = new Map([
  [
    `${REMEDIES_URL}?busqueda=acido&combo=Acidos+grasos+omega+3+al+90%25`,
    `${REMEDIES_URL}?busqueda=Acidos+grasos+omega+3+al+90%25&combo=Acidos+grasos+omega+3+al+90%25`,
  ],
  [
    `${REMEDIES_URL}?busqueda=acido&combo=Alfa+hidroxi%C3%A1cidos`,
    `${REMEDIES_URL}?busqueda=Alfa+hidroxi%C3%A1cidos&combo=Alfa+hidroxi%C3%A1cidos`,
  ],
  [
    `${REMEDIES_URL}?busqueda=vita&combo=Asc%C3%B3rbico+%C3%A1cido`,
    `${REMEDIES_URL}?busqueda=vitamina+c&combo=Asc%C3%B3rbico+%C3%A1cido`,
  ],
]);
const REQUEST_PAUSE_MS = 1500;
// Tope de una fuente secundaria: nunca puede demorar la corrida.
const MAX_SOURCE_MS = 10 * 60 * 1000;
// De a una: al primer aviso de límite no queda ningún pedido en camino.
const SOURCE_CONCURRENCY = 1;
// Tantos links seguidos sin respuesta: la fuente está caída, no se insiste.
const MAX_CONSECUTIVE_FAILURES = 5;
// AlfaBeta admite unas 100 páginas por día y por conexión, que test y producción
// comparten. El del día cuenta reintentos y corridas a mano.
// Lo que tienen cargado las farmacias puede usarlo entero en una corrida; el
// resto, sólo una parte, para que siempre quede lugar.
const CUPO_DIA = 100;
const CUPO_RESTO = 30;
/** Cambios del padrón que sirven para medir el atraso de una lista. */
const CAMBIOS_RECIENTES_MS = 16 * 24 * 3600_000;
const WRITE_CHUNK = 2000;
/** Identificador de lo agregado desde FEB, hasta que lo traiga el padrón. */
const CLAVE_FEB = "feb-";
const SEARCH_CANDIDATES = 300;
const SEARCH_RESULTS = 30;
/** Base de medicamentos para buscar sin conexión en la PC (SISTEMA-69). */ export type BaseLocalMedicamentos =
  {
    version: string;
    /** null: la PC ya tiene esta versión. */ items:
      | {
          n: string;
          p: string;
          l: string;
          d: string;
          f: string;
          s: string;
          t: string;
          o: string;
          pr: string;
          u: string;
          b: string[];
          x?: 1;
        }[]
      | null;
    packs: { barcode: string; baseBarcode: string; factor: number }[] | null;
  };

function transientSourceError(cause: unknown): boolean {
  if (!(cause instanceof Error)) return false;
  return (
    cause.name === "TimeoutError" ||
    /timeout|fetch failed|respondi[oó] (?:429|5\d\d)|no est[aá] disponible/i.test(
      cause.message,
    )
  );
}

export type CatalogImportRecord =
  | {
      kind: "pending";
      externalKey: string;
      name: string;
      presentation: string;
      activeIngredient: string;
      laboratory: string;
      pharmaceuticalForm: string;
      saleCondition: string;
      barcodes: string[];
      reason: string;
    }
  | {
      kind: "laboratory";
      catalogName: string;
      sourceName: string;
      status: string;
    }
  | {
      kind: "product";
      externalKey: string;
      name: string;
      presentation: string;
      activeIngredient: string;
      laboratory: string;
      pharmaceuticalForm: string;
      saleCondition: string;
      troquel: string;
      priceSource: string;
      priceMinor: number;
      referenceUrl: string | null;
      sourceRow: string;
      officialDelisted: boolean;
      laboratoryMismatch: string | null;
      barcodes: string[];
      /** El precio se acaba de leer de su fuente. */
      priceCheckedAt?: Date;
    };

export type LinkedSourceResult = {
  links: number;
  failedLinks: number;
  updated: number;
  unchanged: number;
  missing: number;
  review: number;
  stopped: boolean;
  /** No se aplicó nada: casi ninguna ficha apareció. */
  sospechosa: boolean;
  /** El sitio avisó que no admite más consultas por hoy: no es una falla. */
  limite: boolean;
  /** Pasaron a tomar el precio de AlfaBeta. */
  vinculadas: number;
  /** Cambiaron de precio y quedan para la próxima corrida. */
  pendientes: number;
  /** De ésas, las que alguna farmacia tiene cargadas: se le avisa. */
  enUsoSinLeer: number;
};

/** Con menos fichas no se puede distinguir una fuente rota de un caso suelto. */
const MIN_ITEMS_SOSPECHA = 4;

/**
 * Una fuente que de golpe no encuentra la mitad de sus fichas cambió o está
 * entregando otra cosa: no se le cree tampoco lo que sí coincide (SISTEMA-165).
 */
export function fuenteSospechosa(revisadas: number, sinFila: number) {
  return revisadas >= MIN_ITEMS_SOSPECHA && sinFila * 2 >= revisadas;
}

const emptyResult = (): LinkedSourceResult => ({
  links: 0,
  failedLinks: 0,
  updated: 0,
  unchanged: 0,
  missing: 0,
  review: 0,
  stopped: false,
  sospechosa: false,
  limite: false,
  vinculadas: 0,
  pendientes: 0,
  enUsoSinLeer: 0,
});

const REFRESH_SELECT = {
  id: true,
  externalKey: true,
  name: true,
  presentation: true,
  laboratory: true,
  priceSource: true,
  priceMinor: true,
  referenceUrl: true,
  sourceRowKey: true,
  troquel: true,
  officialDelisted: true,
  barcodes: { select: { barcode: true } },
} as const;

@Injectable()
export class MedicineCatalogService {
  private readonly logger = new Logger(MedicineCatalogService.name);
  // Pausa entre pedidos a una misma fuente. Los tests la reemplazan.
  pause = (ms = REQUEST_PAUSE_MS) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

  private nextSourceRequestAt = 0;

  // Espacia el inicio de las solicitudes, aunque varias páginas se lean en paralelo.
  private async waitForSourceRequest(): Promise<void> {
    const now = Date.now();
    const startAt = Math.max(now, this.nextSourceRequestAt);
    this.nextSourceRequestAt = startAt + REQUEST_PAUSE_MS;
    if (startAt > now) await this.pause(startAt - now);
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly alfabeta: AlfaBetaService,
  ) {}

  // "Ketorolaco" cargado en la farmacia → "ketorolac" del padrón (SISTEMA-128).
  private clavesDroga?: ClavesDrogaService;
  private get claves() {
    return (this.clavesDroga ??= new ClavesDrogaService(this.prisma));
  }

  async byBarcode(code: string): Promise<MedicineReference[]> {
    const value = code.trim();
    const gtin = gtinOf(value);
    const rows = await this.prisma.medicineCatalogBarcode.findMany({
      where: { OR: [{ barcode: value }, ...(gtin ? [{ gtin }] : [])] },
      include: { item: true },
    });
    return rows.map((row) => referenceFromCatalog(row.item, row.barcode));
  }

  packs(codes?: string[]) {
    return this.prisma.medicineCatalogPack.findMany({
      where: codes ? { barcode: { in: codes } } : {},
      select: { barcode: true, baseBarcode: true, factor: true },
    });
  }

  // Guarda un exhibidor. El envase base tiene que estar en la base. Es un dato
  // del envase, igual para todas las farmacias; la auditoría registra quién.
  async savePack(
    actorId: string,
    organizationId: string,
    pack: { barcode: string; baseBarcode: string; factor: number },
  ) {
    if (pack.barcode === pack.baseBarcode)
      throw new BadRequestException(
        "El exhibidor y el envase base no pueden tener el mismo código.",
      );
    if (!(await this.byBarcode(pack.baseBarcode)).length)
      throw new BadRequestException(
        "El envase base no está en la base de medicamentos.",
      );
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.medicineCatalogPack.findUnique({
        where: { barcode: pack.barcode },
        select: { baseBarcode: true, factor: true },
      });
      const saved = await tx.medicineCatalogPack.upsert({
        where: { barcode: pack.barcode },
        create: pack,
        update: { baseBarcode: pack.baseBarcode, factor: pack.factor },
        select: { barcode: true, baseBarcode: true, factor: true },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "MEDICINE_CATALOG_PACK",
          action: "MEDICINE_CATALOG_PACK_SAVED",
          before: before ?? undefined,
          after: saved,
        },
      });
      return saved;
    });
  }

  // Busca por código, nombre, presentación, laboratorio o droga, sin salir a
  // internet. Primero los nombres que empiezan con lo buscado.
  async search(query: string): Promise<MedicineReference[]> {
    if (/^\d{8,14}$/.test(query.trim())) return this.byBarcode(query);
    const words = catalogSearchWords(query);
    if (!words.length) return [];
    const items = await this.prisma.medicineCatalogItem.findMany({
      where: { AND: words.map((word) => ({ searchText: { contains: word } })) },
      include: { barcodes: { take: 1, orderBy: { gtin: "asc" } } },
      orderBy: [{ name: "asc" }, { presentation: "asc" }],
      take: SEARCH_CANDIDATES,
    });
    const start = snapshotKey(query);
    const first = (name: string) =>
      snapshotKey(name).startsWith(start) ? 0 : 1;
    return items
      .map((item, position) => ({ item, position }))
      .sort(
        (a, b) =>
          first(a.item.name) - first(b.item.name) || a.position - b.position,
      )
      .slice(0, SEARCH_RESULTS)
      .map(({ item }) =>
        referenceFromCatalog(item, item.barcodes[0]?.barcode ?? ""),
      );
  }

  /**
   * Une cada presentación leída en AlfaBeta con su ficha de la base, que es la
   * que se vincula al producto (SISTEMA-176). Si AlfaBeta publicó su precio
   * después que el nuestro, vale ése hasta la próxima actualización.
   */
  async conFichaDeLaBase(
    detalle: Awaited<ReturnType<AlfaBetaService["detail"]>>,
  ) {
    const comienzo = /[a-z0-9]+/.exec(snapshotKey(detalle.name))?.[0];
    const fichas = comienzo
      ? await this.prisma.medicineCatalogItem.findMany({
          where: { searchText: { startsWith: comienzo } },
          include: { barcodes: { take: 1, orderBy: { gtin: "asc" } } },
        })
      : [];
    return {
      ...detalle,
      presentations: detalle.presentations.map((fila) => {
        const ficha = fichaDeAlfaBeta(
          { ...detalle, presentation: fila.presentation },
          fichas,
        );
        if (!ficha) return fila;
        const propia = referenceFromCatalog(
          ficha,
          ficha.barcodes[0]?.barcode ?? "",
        );
        const publicado = diaPublicado(fila.updatedAt);
        return {
          ...fila,
          ficha:
            fila.priceMinor !== null &&
            publicado &&
            publicado > ficha.priceUpdatedAt
              ? { ...propia, priceMinor: fila.priceMinor }
              : propia,
        };
      }),
    };
  }

  /**
   * Busca en la lista de FEB (SISTEMA-170) y une cada fila con su ficha de la
   * base, que aporta laboratorio y código de barras y es la que se vincula.
   */
  async buscarEnFeb(
    query: string,
    lista: ListaParaBuscar,
  ): Promise<MedicineReference[]> {
    const filas = buscarEnLista(lista, query, SEARCH_RESULTS);
    const comienzos = new Set(
      filas.flatMap(
        ({ nombre }) => /[a-z0-9]+/.exec(snapshotKey(nombre))?.[0] ?? [],
      ),
    );
    if (!comienzos.size) return [];
    const fichas = await this.prisma.medicineCatalogItem.findMany({
      where: {
        OR: [...comienzos].map((comienzo) => ({
          searchText: { startsWith: comienzo },
        })),
      },
      include: { barcodes: { take: 1, orderBy: { gtin: "asc" } } },
    });
    const usadas = new Set<string>();
    return filas.map((fila) => {
      const ficha = fichaDeLaFila(fila, fichas, lista.precios);
      if (ficha && !usadas.has(ficha.id)) {
        usadas.add(ficha.id);
        return {
          ...referenceFromCatalog(ficha, ficha.barcodes[0]?.barcode ?? ""),
          febPriceMinor: fila.priceMinor,
        };
      }
      return {
        source: FUENTE_LISTAS,
        name: fila.nombre,
        presentation: fila.presentacion,
        laboratory: "",
        activeIngredient: fila.droga ?? "",
        barcode: "",
        troquel: "",
        priceMinor: fila.priceMinor,
        pamiPriceMinor: null,
        updatedAt: null,
        saleType: "",
        referenceUrl: LISTAS.feb.url,
        febPriceMinor: fila.priceMinor,
        sinFicha: true,
      };
    });
  }

  /**
   * Toda la base para la PC (SISTEMA-69): así se busca sin conexión. Se baja
   * sólo si cambió desde la versión que ya tiene la PC (la actualización de
   * precios de las 9 y las 17 la cambia). Claves cortas: son ~18.000 filas.
   */
  /**
   * Códigos de toda la base, por medicamento. Se piden aparte: como relación,
   * Prisma arma un `IN` con un id por medicamento, que PostgreSQL rechaza
   * pasados los 32.767 (SISTEMA-74).
   */
  private async codigosPorMedicamento() {
    const codigos = new Map<
      string,
      { barcode: string; gtin: string | null }[]
    >();
    for (const {
      itemId,
      barcode,
      gtin,
    } of await this.prisma.medicineCatalogBarcode.findMany({
      select: { itemId: true, barcode: true, gtin: true },
      orderBy: { id: "asc" },
    })) {
      const lista = codigos.get(itemId);
      if (lista) lista.push({ barcode, gtin });
      else codigos.set(itemId, [{ barcode, gtin }]);
    }
    return codigos;
  }

  async baseLocal(versionDeLaPc?: string): Promise<BaseLocalMedicamentos> {
    const [resumen, packs] = await Promise.all([
      this.prisma.medicineCatalogItem.aggregate({
        _count: { _all: true },
        _max: { updatedAt: true, priceUpdatedAt: true },
      }),
      this.prisma.medicineCatalogPack.findMany({
        select: { barcode: true, baseBarcode: true, factor: true },
        orderBy: { barcode: "asc" },
      }),
    ]);
    const version = [
      resumen._count._all,
      resumen._max.updatedAt?.getTime() ?? 0,
      resumen._max.priceUpdatedAt?.getTime() ?? 0,
      packs.length,
      packs.reduce((suma, pack) => suma + pack.factor, 0),
    ].join("-");
    if (versionDeLaPc === version) return { version, items: null, packs: null };
    const [items, codigos] = await Promise.all([
      this.prisma.medicineCatalogItem.findMany({
        orderBy: [{ name: "asc" }, { presentation: "asc" }],
      }),
      this.codigosPorMedicamento(),
    ]);
    return {
      version,
      packs,
      items: items.map((item) => ({
        n: item.name,
        p: item.presentation,
        l: item.laboratory,
        d: item.activeIngredient,
        f: item.pharmaceuticalForm,
        s: item.saleCondition,
        t: item.troquel,
        o: item.priceSource,
        pr: String(item.priceMinor),
        u: item.priceUpdatedAt.toISOString(),
        b: [
          ...new Set((codigos.get(item.id) ?? []).map((code) => code.barcode)),
        ],
        ...(item.officialDelisted ? { x: 1 as const } : {}),
      })),
    };
  }

  // Referencias de toda la base, una por código distinto: las usa la corrida
  // para actualizar los productos vinculados.
  async references(): Promise<MedicineReference[]> {
    const [items, codigos] = await Promise.all([
      this.prisma.medicineCatalogItem.findMany(),
      this.codigosPorMedicamento(),
    ]);
    return items.flatMap((item) => {
      const codes = new Map<string, string>();
      for (const { barcode, gtin } of codigos.get(item.id) ?? [])
        if (!codes.has(gtin ?? barcode)) codes.set(gtin ?? barcode, barcode);
      return (codes.size ? [...codes.values()] : [""]).map((barcode) =>
        referenceFromCatalog(item, barcode),
      );
    });
  }

  // Actualiza la base con la descarga del padrón ya validada.
  async refreshOfficial(payload: unknown[]) {
    // Antes de leer la base: con el código ya puede encontrarlo el padrón.
    await this.tomarCodigosDeFarmacias().catch((cause: unknown) =>
      this.logger.warn(
        `No se pudieron tomar los códigos cargados por las farmacias: ${cause instanceof Error ? cause.message : "error desconocido"}`,
      ),
    );
    await this.cargarCodigosConfirmados().catch((cause: unknown) =>
      this.logger.warn(
        `No se pudieron cargar los códigos confirmados: ${cause instanceof Error ? cause.message : "error desconocido"}`,
      ),
    );
    const items = await this.refreshItems();
    const plan = planOfficialUpdates(items, officialCatalogRows(payload));
    await this.savePrices(plan.updates);
    if (plan.delisted.length)
      await this.prisma.medicineCatalogItem.updateMany({
        where: { id: { in: plan.delisted } },
        data: { officialDelisted: true },
      });
    // Antes que las guías, para que los nuevos también queden vinculados.
    const created = await this.agregarNuevos(items, payload).catch(
      (cause: unknown) => {
        this.logger.warn(
          `No se pudieron agregar los medicamentos nuevos: ${cause instanceof Error ? cause.message : "error desconocido"}`,
        );
        return 0;
      },
    );
    // Las guías no deben frenar la actualización de precios.
    await this.actualizarGuias(payload).catch((cause: unknown) =>
      this.logger.warn(
        `No se pudieron actualizar las guías por principio activo: ${cause instanceof Error ? cause.message : "error desconocido"}`,
      ),
    );
    return {
      updated: plan.updates.length,
      delisted: plan.delisted.length,
      created,
    };
  }

  /**
   * Los medicamentos nuevos del padrón entran solos a la base (SISTEMA-165):
   * vigentes, con precio, y que no estén ya por CLAVE ni por código.
   */
  private async agregarNuevos(
    items: CatalogItemForRefresh[],
    payload: unknown[],
  ): Promise<number> {
    // Una base vacía se arma con su carga inicial, no con la corrida.
    if (!items.length) return 0;
    const nuevos = medicamentosNuevos(items, payload);
    const propios = new Map(
      items
        .filter((item) => item.externalKey.startsWith(CLAVE_FEB))
        .map((item) => [nameKey(item.name, item.presentation), item]),
    );
    if (propios.size) await this.codigosDeBajas(items, propios, payload);
    const porAgregar: typeof nuevos = [];
    for (const nuevo of nuevos) {
      const clave = nameKey(nuevo.name, nuevo.presentation);
      const propio = propios.get(clave);
      // Dos con el mismo nombre: el segundo es de otro laboratorio.
      propios.delete(clave);
      if (propio) await this.pasarAlPadron(propio, nuevo);
      else porAgregar.push(nuevo);
    }
    if (!porAgregar.length) return 0;
    return (await this.importRecords(porAgregar)).created;
  }

  /**
   * El padrón incorporó un medicamento que se había agregado desde FEB
   * (SISTEMA-169): la misma ficha recibe su CLAVE, código y datos. Conserva
   * nombre y presentación, que es como la vinculan los productos.
   */
  private async pasarAlPadron(
    item: CatalogItemForRefresh,
    nuevo: ReturnType<typeof medicamentosNuevos>[number],
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.medicineCatalogItem.update({
        where: { id: item.id },
        data: {
          externalKey: nuevo.externalKey,
          activeIngredient: nuevo.activeIngredient,
          laboratory: nuevo.laboratory,
          pharmaceuticalForm: nuevo.pharmaceuticalForm,
          saleCondition: nuevo.saleCondition,
          searchText: catalogSearchText({
            ...nuevo,
            name: item.name,
            presentation: item.presentation,
          }),
        },
      }),
      this.prisma.medicineCatalogBarcode.createMany({
        data: [...new Set(nuevo.barcodes)].map((barcode) => ({
          itemId: item.id,
          barcode,
          gtin: gtinOf(barcode),
        })),
        skipDuplicates: true,
      }),
    ]);
    await this.savePrices([
      {
        id: item.id,
        priceMinor: String(nuevo.priceMinor),
        priceSource: "official",
        referenceUrl: null,
        sourceRowKey: "",
        troquel: nuevo.troquel,
        officialDelisted: false,
      },
    ]);
  }

  /**
   * El padrón conserva el código de lo que dio de baja. De ahí se toma sólo el
   * código: el precio lo sigue dando FEB.
   */
  private async codigosDeBajas(
    items: CatalogItemForRefresh[],
    propios: ReadonlyMap<string, CatalogItemForRefresh>,
    payload: unknown[],
  ): Promise<void> {
    const usados = new Set(
      items.flatMap((item) => item.barcodes.map((b) => gtinOf(b.barcode))),
    );
    const porNombre = new Map<string, Set<string>>();
    for (const fila of officialCatalogRows(payload)) {
      const clave = nameKey(fila.name, fila.presentation);
      if (!fila.delisted || propios.get(clave)?.barcodes.length !== 0) continue;
      const codigos = porNombre.get(clave) ?? new Set<string>();
      for (const codigo of fila.barcodes)
        if (gtinOf(codigo)) codigos.add(codigo);
      porNombre.set(clave, codigos);
    }
    const data = [...porNombre].flatMap(([clave, codigos]) => {
      const [barcode] = codigos;
      const gtin = gtinOf(barcode ?? "");
      if (codigos.size !== 1 || !barcode || usados.has(gtin)) return [];
      usados.add(gtin);
      return [{ itemId: propios.get(clave)!.id, barcode, gtin }];
    });
    if (data.length)
      await this.prisma.medicineCatalogBarcode.createMany({
        data,
        skipDuplicates: true,
      });
  }

  /**
   * Medicamentos sin código de barras (SISTEMA-169): toman el que cargó la
   * farmacia en el producto vinculado, y desde ahí se encuentran al escanear.
   * Sólo el del envase entero, si todas cargaron el mismo y no es de otro.
   */
  private async tomarCodigosDeFarmacias(): Promise<void> {
    const cargados = await this.prisma.$queryRaw<
      { itemId: string; organizationId: string; code: string }[]
    >`
      SELECT i.id AS "itemId", p."organizationId", b.code
      FROM "MedicineCatalogItem" i
      JOIN "Product" p ON p."externalReferenceName" = i.name
        AND COALESCE(p."externalReferencePresentation", '') = i.presentation
        AND COALESCE(p."externalReferenceBarcode", '') = ''
        AND p."externalReferenceSource" IS NOT NULL
        AND p.active AND p."saleUnit"::text = 'BOX' AND p."priceDivisor" IS NULL
      JOIN "ProductBarcode" b ON b."productId" = p.id
        AND b."primary" AND b.kind::text = 'PACKAGE'
      WHERE NOT EXISTS (
          SELECT 1 FROM "MedicineCatalogBarcode" c WHERE c."itemId" = i.id)
        AND NOT EXISTS (
          SELECT 1 FROM "MedicineCatalogItem" otra
          WHERE otra.name = i.name AND otra.presentation = i.presentation
            AND otra.id <> i.id)
      ORDER BY i.id, p."organizationId"`;
    const porFicha = new Map<string, Map<string, (typeof cargados)[number]>>();
    const fichasDe = new Map<string, Set<string>>();
    for (const uno of cargados) {
      const gtin = gtinOf(uno.code);
      // Los que empiezan con 2 son códigos internos de cada comercio.
      if (!gtin || gtin.startsWith("02")) continue;
      const codigos = porFicha.get(uno.itemId) ?? new Map();
      if (!codigos.has(gtin)) codigos.set(gtin, uno);
      porFicha.set(uno.itemId, codigos);
      fichasDe.set(gtin, (fichasDe.get(gtin) ?? new Set()).add(uno.itemId));
    }
    const elegidos = [...porFicha.values()].flatMap((codigos) => {
      const [primero] = [...codigos];
      return codigos.size === 1 &&
        primero &&
        fichasDe.get(primero[0])!.size === 1
        ? [{ gtin: primero[0], ...primero[1] }]
        : [];
    });
    if (!elegidos.length) return;
    const ocupados = await this.codigosOcupados(
      elegidos.map(({ gtin }) => gtin),
    );
    const libres = elegidos.filter(({ gtin }) => !ocupados.has(gtin));
    if (!libres.length) return;
    await this.prisma.$transaction([
      this.prisma.medicineCatalogBarcode.createMany({
        data: libres.map(({ itemId, code, gtin }) => ({
          itemId,
          barcode: code,
          gtin,
        })),
        skipDuplicates: true,
      }),
      // La PC baja de nuevo la base cuando cambia `updatedAt`.
      this.prisma.medicineCatalogItem.updateMany({
        where: { id: { in: libres.map(({ itemId }) => itemId) } },
        data: { updatedAt: new Date() },
      }),
      this.prisma.auditLog.createMany({
        data: libres.map(({ itemId, organizationId, code }) => ({
          organizationId,
          entityType: "MEDICINE_CATALOG_BARCODE",
          entityId: itemId,
          action: "MEDICINE_CATALOG_BARCODE_ADDED",
          after: { barcode: code },
        })),
      }),
    ]);
  }

  /** De esos códigos, los que ya son de un medicamento o de un exhibidor. */
  private async codigosOcupados(gtins: string[]): Promise<Set<string | null>> {
    const [deOtra, exhibidores] = await Promise.all([
      this.prisma.medicineCatalogBarcode.findMany({
        where: { gtin: { in: gtins } },
        select: { gtin: true },
      }),
      this.prisma.medicineCatalogPack.findMany({ select: { barcode: true } }),
    ]);
    return new Set([
      ...deOtra.map(({ gtin }) => gtin),
      ...exhibidores.map(({ barcode }) => gtinOf(barcode)),
    ]);
  }

  /**
   * Códigos encontrados una única vez (SISTEMA-174). Van a la ficha con ese
   * nombre y presentación, sólo si no tiene código: si una farmacia cargó el
   * de la caja, vale ése. Devuelve cuántos cargó; después no hay nada que hacer.
   */
  async cargarCodigosConfirmados(
    confirmados: CodigoConfirmado[] = CODIGOS_CONFIRMADOS,
  ): Promise<number> {
    const porNombre = new Map<
      string,
      { id: string; barcodes: { id: string; barcode: string }[] }[]
    >();
    for (const ficha of await this.prisma.medicineCatalogItem.findMany({
      where: { name: { in: confirmados.map(({ nombre }) => nombre) } },
      select: {
        id: true,
        name: true,
        presentation: true,
        barcodes: { select: { id: true, barcode: true } },
      },
    })) {
      const propia = nameKey(ficha.name, ficha.presentation);
      porNombre.set(propia, [...(porNombre.get(propia) ?? []), ficha]);
    }
    const pendientes = confirmados.flatMap(
      ({ nombre, presentacion, codigo, reemplaza }) => {
        const fichas = porNombre.get(nameKey(nombre, presentacion)) ?? [];
        const [ficha] = fichas;
        const gtin = gtinOf(codigo);
        if (!ficha || fichas.length > 1 || !gtin) return [];
        const mal = ficha.barcodes.filter(
          ({ barcode }) => barcode === reemplaza,
        );
        return ficha.barcodes.length === mal.length &&
          (mal.length > 0 || !reemplaza)
          ? [{ itemId: ficha.id, barcode: codigo, gtin, mal }]
          : [];
      },
    );
    if (!pendientes.length) return 0;
    const ocupados = await this.codigosOcupados(
      pendientes.map(({ gtin }) => gtin),
    );
    const libres = pendientes.filter(({ gtin }) => !ocupados.has(gtin));
    if (!libres.length) return 0;
    await this.prisma.$transaction([
      this.prisma.medicineCatalogBarcode.deleteMany({
        where: {
          id: { in: libres.flatMap(({ mal }) => mal.map(({ id }) => id)) },
        },
      }),
      this.prisma.medicineCatalogBarcode.createMany({
        data: libres.map(({ itemId, barcode, gtin }) => ({
          itemId,
          barcode,
          gtin,
        })),
        skipDuplicates: true,
      }),
      // La PC baja de nuevo la base cuando cambia `updatedAt`.
      this.prisma.medicineCatalogItem.updateMany({
        where: { id: { in: libres.map(({ itemId }) => itemId) } },
        data: { updatedAt: new Date() },
      }),
    ]);
    this.logger.log(`Códigos de barras confirmados cargados: ${libres.length}`);
    return libres.length;
  }

  /** Lo que FEB publica y la base no tiene, con su precio de lista. */
  private async agregarDeFeb(filas: FilaLista[]): Promise<number> {
    const base = await this.prisma.medicineCatalogItem.findMany({
      select: {
        name: true,
        presentation: true,
        priceMinor: true,
        priceSource: true,
        sourceRowKey: true,
      },
    });
    if (!base.length) return 0;
    const faltan = medicamentosQueFaltan(base, filas);
    if (!faltan.length) return 0;
    const ahora = new Date();
    const { created } = await this.importRecords(
      faltan.map((fila) => ({
        kind: "product" as const,
        externalKey: `${CLAVE_FEB}${createHash("sha256").update(nameKey(fila.nombre, fila.presentacion)).digest("hex").slice(0, 24)}`,
        name: fila.nombre,
        presentation: fila.presentacion,
        activeIngredient: fila.droga ?? "",
        laboratory: "",
        pharmaceuticalForm: "",
        saleCondition: "",
        troquel: "",
        priceSource: FUENTE_LISTAS,
        priceMinor: fila.priceMinor,
        referenceUrl: LISTAS.feb.url,
        sourceRow: "",
        officialDelisted: false,
        laboratoryMismatch: null,
        barcodes: [],
        priceCheckedAt: ahora,
      })),
    );
    return created;
  }

  /**
   * Medicamentos vinculados por una farmacia que no tienen ficha propia
   * (SISTEMA-166): sin ella no se leían de AlfaBeta y quedaban con su último
   * precio.
   */
  private async agregarVinculados(): Promise<void> {
    const productos = await this.prisma.product.findMany({
      where: {
        active: true,
        externalReferenceSource: FUENTE_SIN_ACTUALIZACION,
        externalReferenceName: { not: null },
        externalReferencePriceMinor: { gt: 0n },
      },
      distinct: ["externalReferenceName", "externalReferencePresentation"],
      select: {
        externalReferenceName: true,
        externalReferencePresentation: true,
        externalReferencePriceMinor: true,
        externalReferenceBarcode: true,
      },
    });
    if (!productos.length) return;
    const conFicha = new Set(
      (
        await this.prisma.medicineCatalogItem.findMany({
          where: {
            name: { in: productos.map((p) => p.externalReferenceName ?? "") },
          },
          select: { name: true, presentation: true },
        })
      ).map((ficha) => nameKey(ficha.name, ficha.presentation)),
    );
    const faltan = productos.flatMap((p) => {
      const name = p.externalReferenceName ?? "";
      const presentation = p.externalReferencePresentation ?? "";
      const propia = nameKey(name, presentation);
      if (conFicha.has(propia)) return [];
      conFicha.add(propia);
      return [
        {
          kind: "product" as const,
          externalKey: `vinculo-${createHash("sha256").update(propia).digest("hex").slice(0, 24)}`,
          name,
          presentation,
          activeIngredient: "",
          laboratory: "",
          pharmaceuticalForm: "",
          saleCondition: "",
          troquel: "",
          priceSource: FUENTE_SIN_ACTUALIZACION,
          priceMinor: Number(p.externalReferencePriceMinor),
          referenceUrl: linkDeducido(name),
          sourceRow: "",
          officialDelisted: false,
          laboratoryMismatch: null,
          barcodes: p.externalReferenceBarcode
            ? [p.externalReferenceBarcode]
            : [],
        },
      ];
    });
    if (faltan.length) await this.importRecords(faltan);
  }

  /** Fichas cuyo precio no da el padrón: AlfaBeta las tiene que cubrir. */
  private async fichasSinPadron() {
    return this.prisma.medicineCatalogItem.findMany({
      where: {
        OR: [
          {
            priceSource: {
              in: [FUENTE_SIN_ACTUALIZACION, "alfabeta", FUENTE_LISTAS],
            },
          },
          ...(await fueraDelPadron(this.prisma)),
        ],
      },
      select: {
        ...REFRESH_SELECT,
        priceCheckedAt: true,
        priceUpdatedAt: true,
        reviewReason: true,
      },
    });
  }

  /** Comparación de cada lista leída con el padrón, hasta consultar el mapa. */
  private readonly comparadas = new Map<Lista, ContraPadron[]>();

  private porProbar: {
    lista: Lista;
    id: string;
    priceMinor: bigint;
    rowKey: string;
  }[] = [];

  /**
   * Precios de más del doble que informó una lista en esta corrida, por ficha:
   * se toman si AlfaBeta publica el mismo (SISTEMA-176).
   */
  private readonly saltos = new Map<string, bigint>();

  /** Lo que el padrón no trae, desde una lista completa (SISTEMA-166). */
  async refreshLista(lista: Lista, filas: FilaLista[]) {
    await this.agregarVinculados();
    this.comparadas.set(
      lista,
      compararConPadron(
        await this.prisma.medicineCatalogItem.findMany({
          where: {
            priceSource: "official",
            officialDelisted: false,
            priceUpdatedAt: {
              gte: new Date(Date.now() - CAMBIOS_RECIENTES_MS),
            },
          },
          select: {
            name: true,
            presentation: true,
            priceMinor: true,
            priceUpdatedAt: true,
          },
        }),
        filas,
      ),
    );
    const propias = await this.fichasSinPadron();
    const deLaLista = new Set(propias.map(({ id }) => id));
    const otras = (
      await this.prisma.medicineCatalogItem.findMany({
        select: { id: true, name: true, presentation: true },
      })
    ).filter(({ id }) => !deLaLista.has(id));
    const plan = planLista(propias, filas, otras);
    if (plan.sospechosa)
      this.logger.error(
        `${LISTAS[lista].nombre} no coincide con ${plan.atrasadas + plan.dudosas} medicamentos: no se aplica ningún precio de esa fuente.`,
      );
    await this.savePrices(
      plan.aplicar.map(({ item, priceMinor, rowKey }) => ({
        id: item.id,
        priceMinor: priceMinor.toString(),
        priceSource: FUENTE_LISTAS,
        referenceUrl: LISTAS[lista].url,
        sourceRowKey: rowKey,
        troquel: item.troquel,
        officialDelisted: item.officialDelisted,
      })),
    );
    this.porProbar = [
      ...this.porProbar.filter((uno) => uno.lista !== lista),
      ...plan.porProbar.map(({ item, priceMinor, rowKey }) => ({
        lista,
        id: item.id,
        priceMinor,
        rowKey,
      })),
    ];
    for (const { item, priceMinor } of plan.saltos)
      this.saltos.set(item.id, priceMinor);
    if (plan.discutidas.length)
      await this.prisma.medicineCatalogItem.updateMany({
        where: {
          id: { in: plan.discutidas.map(({ id }) => id) },
          reviewReason: null,
        },
        data: { reviewReason: PRECIO_DISCUTIDO },
      });
    // Si falla, los precios ya están guardados: se agregan en la siguiente.
    const agregadas =
      lista === "feb" && !plan.sospechosa
        ? await this.agregarDeFeb(filas).catch((cause: unknown) => {
            this.logger.warn(
              `No se pudieron agregar los medicamentos de FEB: ${cause instanceof Error ? cause.message : "error desconocido"}`,
            );
            return 0;
          })
        : 0;
    return {
      filas: filas.length,
      agregadas,
      confirmadas: plan.aplicar.length,
      cambiadas: plan.sospechosa ? 0 : plan.cambiadas,
      enlazadas: plan.sospechosa ? 0 : plan.enlazadas,
      sospechosa: plan.sospechosa,
    };
  }

  /**
   * Lo que el padrón no trae, desde AlfaBeta (SISTEMA-165). El mapa del sitio
   * dice qué fichas cambiaron: se leen sólo ésas, con un tope por corrida para
   * respetar su límite diario. Precios de Remedios ya no se consulta: sus
   * fichas pasan a AlfaBeta cuando coinciden nombre y presentación.
   */
  async refreshLinkedSources() {
    await this.agregarVinculados();
    let items = await this.fichasSinPadron();
    if (!items.length)
      return { alfabeta: emptyResult(), alDia: {}, probadas: 0 };
    const mapa = await this.alfabeta.mapa();
    const alDia: Partial<Record<Lista, string>> = {};
    for (const [lista, comparadas] of this.comparadas) {
      const hasta = alDiaHasta(comparadas, mapa);
      if (hasta) alDia[lista] = hasta;
    }
    // Cada corrida mide de nuevo: si una lista falla, no vale la anterior.
    this.comparadas.clear();
    const probadas = await this.aplicarProbadas(items, mapa, alDia);
    if (probadas) items = await this.fichasSinPadron();
    const porLeer = items.map((item) => {
      const salto = this.saltos.get(item.id);
      return salto === undefined ? item : { ...item, salto };
    });
    this.saltos.clear();
    const guardado = await this.prisma.platformSetting.findUnique({
      where: { key: LECTURAS_KEY },
    });
    const lecturas = lecturasGuardadas(guardado?.value);
    const clave = (nombre: string | null, presentacion: string | null) =>
      JSON.stringify([nombre, presentacion ?? ""]);
    const enUso = new Set(
      (
        await this.prisma.product.findMany({
          where: {
            active: true,
            externalReferenceName: {
              in: [...new Set(items.map((item) => item.name))],
            },
          },
          distinct: ["externalReferenceName", "externalReferencePresentation"],
          select: {
            externalReferenceName: true,
            externalReferencePresentation: true,
          },
        })
      ).map((p) =>
        clave(p.externalReferenceName, p.externalReferencePresentation),
      ),
    );
    const hoy = diaArgentino(new Date());
    const leidasHoy = Object.values(lecturas.fichas).filter(
      (ficha) => ficha.leida === hoy,
    ).length;
    const elegidas = fichasPorLeer(
      porLeer,
      mapa,
      lecturas,
      (item) => enUso.has(clave(item.name, item.presentation)),
      { enUso: Math.max(0, CUPO_DIA - leidasHoy), resto: CUPO_RESTO },
      new Date(),
      new Map(
        (Object.entries(alDia) as [Lista, string][]).map(([lista, hasta]) => [
          LISTAS[lista].url,
          hasta,
        ]),
      ),
    );
    const aliases = new Map(
      (await this.prisma.medicineLaboratoryAlias.findMany()).map((alias) => [
        aliasKey(alias.catalogName, alias.sourceName),
        alias.status,
      ]),
    );
    const leidas = new Set<string>();
    const alfabeta = await this.refreshSource(
      elegidas.items,
      aliases,
      async (url) => {
        const filas = await this.alfaBetaRows(url);
        leidas.add(url);
        return filas;
      },
    );
    alfabeta.pendientes = elegidas.pendientes;
    // Se avisa a la farmacia el mismo día; al leerla se quita solo.
    const sinLeer = elegidas.cambiaronEnUso.filter(
      ({ link }) => !leidas.has(link),
    );
    alfabeta.enUsoSinLeer = sinLeer.length;
    if (sinLeer.length)
      await this.prisma.medicineCatalogItem.updateMany({
        where: { id: { in: sinLeer.map(({ id }) => id) } },
        data: { reviewReason: CAMBIO_PENDIENTE },
      });
    // Se anota recién con los precios ya guardados: si algo falló antes, la
    // próxima corrida las vuelve a leer.
    if (!alfabeta.sospechosa) {
      const fechas = new Map(mapa.map((ficha) => [ficha.path, ficha.fecha]));
      for (const path of [...leidas].map(pathDe))
        lecturas.fichas[path] = {
          fecha: fechas.get(path.replace(/\?.*$/, "")) ?? "",
          leida: hoy,
        };
      // Sin ninguna lectura por el límite no cuenta: si se repite, se avisa.
      if (!alfabeta.stopped && (leidas.size || !alfabeta.limite))
        lecturas.ultima = new Date().toISOString();
      await this.prisma.platformSetting.upsert({
        where: { key: LECTURAS_KEY },
        create: { key: LECTURAS_KEY, value: lecturas },
        update: { value: lecturas },
      });
    }
    return { alfabeta, alDia, probadas };
  }

  /**
   * Precios de las listas que corrigen al guardado, sin abrir AlfaBeta: sólo
   * los que ya incluyen el último cambio. Entre dos listas vale el mayor,
   * porque las que se equivocan es por atraso.
   */
  private async aplicarProbadas(
    items: Awaited<ReturnType<MedicineCatalogService["fichasSinPadron"]>>,
    mapa: FichaDelMapa[],
    alDia: Partial<Record<Lista, string>>,
  ): Promise<number> {
    const fechas = new Map(mapa.map((ficha) => [ficha.path, ficha.fecha]));
    const porId = new Map(items.map((item) => [item.id, item]));
    const elegidas = new Map<string, (typeof this.porProbar)[number]>();
    for (const uno of this.porProbar) {
      const item = porId.get(uno.id);
      // Otra lista ya le confirmó el precio en esta corrida.
      if (!item || item.priceSource === FUENTE_LISTAS) continue;
      if (!listaProbada(item, fechas, alDia[uno.lista])) continue;
      const previa = elegidas.get(uno.id);
      if (!previa || previa.priceMinor < uno.priceMinor)
        elegidas.set(uno.id, uno);
    }
    this.porProbar = [];
    await this.savePrices(
      [...elegidas.values()].map(({ id, lista, priceMinor, rowKey }) => ({
        id,
        priceMinor: priceMinor.toString(),
        priceSource: FUENTE_LISTAS,
        referenceUrl: LISTAS[lista].url,
        sourceRowKey: rowKey,
        troquel: porId.get(id)!.troquel,
        officialDelisted: porId.get(id)!.officialDelisted,
      })),
    );
    return elegidas.size;
  }

  private refreshItems(): Promise<CatalogItemForRefresh[]> {
    return this.prisma.medicineCatalogItem.findMany({ select: REFRESH_SELECT });
  }

  private async refreshSource(
    items: CatalogItemForRefresh[],
    aliases: Map<string, string>,
    read: (url: string) => Promise<SourceRow[]>,
  ) {
    const vence = Date.now() + MAX_SOURCE_MS;
    const leidas: { group: CatalogItemForRefresh[]; rows: SourceRow[] }[] = [];
    const result = emptyResult();
    const links = new Map<string, CatalogItemForRefresh[]>();
    for (const item of items)
      if (item.referenceUrl)
        links.set(item.referenceUrl, [
          ...(links.get(item.referenceUrl) ?? []),
          item,
        ]);
    let failures = 0;
    const entries = [...links];
    let next = 0;
    const worker = async () => {
      while (next < entries.length && !result.stopped && !result.limite) {
        if (Date.now() > vence) {
          result.stopped = true;
          return;
        }
        const entry = entries[next++];
        if (!entry) break;
        const [url, group] = entry;
        let rows: SourceRow[] | null = null;
        let error: unknown = null;
        try {
          try {
            rows = await read(url);
          } catch (cause) {
            if (!transientSourceError(cause)) throw cause;
            this.logger.warn(`Reintentando enlace de medicamentos: ${url}`);
            rows = await read(url);
          }
        } catch (cause) {
          error = cause;
        }
        if (error instanceof LimiteAlfaBetaError) {
          result.limite = true;
          return;
        }
        result.links += 1;
        if (error !== null || rows === null) {
          result.failedLinks += 1;
          failures += 1;
          this.logger.warn(
            `No se pudo leer ${url}: ${error instanceof Error ? error.message : "error desconocido"}`,
          );
          if (failures >= MAX_CONSECUTIVE_FAILURES) {
            result.stopped = true;
            return;
          }
        } else {
          failures = 0;
          leidas.push({ group, rows });
        }
        if (result.links % 50 === 0)
          this.logger.log(
            `Base de medicamentos: ${result.links}/${entries.length} enlaces revisados, ${result.failedLinks} fallidos.`,
          );
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(SOURCE_CONCURRENCY, entries.length) }, () =>
        worker(),
      ),
    );
    await this.aplicarLeidas(leidas, aliases, result);
    return result;
  }

  // Primero se decide todo y recién después se escribe: si la fuente parece
  // rota no cambia ningún precio.
  private async aplicarLeidas(
    leidas: { group: CatalogItemForRefresh[]; rows: SourceRow[] }[],
    aliases: Map<string, string>,
    result: LinkedSourceResult,
  ) {
    const updates: CatalogPriceUpdate[] = [];
    const decisiones = leidas.flatMap(({ group, rows }) =>
      group.map((item) => ({
        item,
        decision: decideSourceRow(
          item,
          rows.filter(
            (row) => !row.nombre || igualSignoMas(row.nombre, item.name),
          ),
          aliases,
        ),
      })),
    );
    const faltan = decisiones.filter(
      ({ decision }) => decision.kind === "missing",
    );
    result.missing = faltan.length;
    // Sólo cuentan las que ya se leían de ahí: una ficha nueva puede no tener
    // la presentación.
    const conocidas = (lista: typeof decisiones) =>
      lista.filter(({ item }) => item.priceSource === "alfabeta").length;
    if (fuenteSospechosa(conocidas(decisiones), conocidas(faltan))) {
      result.sospechosa = true;
      this.logger.error(
        `AlfaBeta no devolvió ${conocidas(faltan)} de ${conocidas(decisiones)} medicamentos: no se aplica ningún precio de esa fuente.`,
      );
      return;
    }
    for (const { item, decision } of decisiones) {
      if (decision.kind !== "price") {
        if (decision.kind === "review") result.review += 1;
        // SIAFAR o IOMA ya le dan precio.
        if (item.priceSource === FUENTE_LISTAS && item.salto === undefined)
          continue;
        // Queda anotado para no volver a leerla hasta que cambie.
        await this.prisma.medicineCatalogItem.update({
          where: { id: item.id },
          data: {
            reviewReason:
              decision.kind === "review" ? decision.reason : SIN_PRESENTACION,
          },
        });
      } else {
        if (item.priceSource !== "alfabeta") result.vinculadas += 1;
        if (decision.priceMinor === item.priceMinor) result.unchanged += 1;
        else result.updated += 1;
        // AlfaBeta confirma el precio de las listas: sigue con esa fuente.
        if (
          item.priceSource === FUENTE_LISTAS &&
          decision.priceMinor === item.priceMinor
        )
          continue;
        updates.push({
          id: item.id,
          priceMinor: decision.priceMinor.toString(),
          priceSource: "alfabeta",
          referenceUrl: item.referenceUrl,
          sourceRowKey: item.sourceRowKey,
          troquel: item.troquel,
          officialDelisted: item.officialDelisted,
        });
      }
    }
    await this.savePrices(updates);
  }

  private async alfaBetaRows(url: string): Promise<SourceRow[]> {
    await this.waitForSourceRequest();
    const page = await this.alfabeta.page(url).catch((cause: unknown) => {
      if (cause instanceof NotFoundException) return null;
      throw cause;
    });
    if (!page) return [];
    if (!mismaFicha(page.name, url)) return [];
    return page.presentations.map((row) => ({
      nombre: page.name,
      rowKey: alfaBetaRowKey(row.presentation),
      laboratory: "",
      priceMinor: row.priceMinor,
      publicado: diaPublicado(row.updatedAt),
    }));
  }

  // Una sola escritura por tanda. La fecha de precio cambia solo si el precio
  // cambió; la de revisión, siempre.
  private async savePrices(updates: CatalogPriceUpdate[]) {
    for (let start = 0; start < updates.length; start += WRITE_CHUNK) {
      const chunk = JSON.stringify(updates.slice(start, start + WRITE_CHUNK));
      await this.prisma.$executeRaw`
        UPDATE "MedicineCatalogItem" AS item SET
          "priceUpdatedAt" = CASE WHEN item."priceMinor" <> row."priceMinor"::bigint
            THEN now() ELSE item."priceUpdatedAt" END,
          "priceMinor" = row."priceMinor"::bigint,
          "priceSource" = row."priceSource",
          "referenceUrl" = row."referenceUrl",
          "sourceRowKey" = row."sourceRowKey",
          "troquel" = row."troquel",
          "officialDelisted" = row."officialDelisted",
          "laboratoryMismatch" = CASE WHEN row."priceSource" = 'official'
            THEN NULL ELSE item."laboratoryMismatch" END,
          "reviewReason" = NULL,
          "priceCheckedAt" = now(),
          "updatedAt" = now()
        FROM jsonb_to_recordset(${chunk}::jsonb) AS row(
          "id" uuid, "priceMinor" text, "priceSource" text, "referenceUrl" text,
          "sourceRowKey" text, "troquel" text, "officialDelisted" boolean)
        WHERE item."id" = row."id"`;
    }
  }

  // Guías por principio activo (SISTEMA-108): acción y vía del padrón ya
  // descargado, más uso y dosis orientativos del archivo versionado.
  async actualizarGuias(payload: unknown[]) {
    const guias = guiasDesdePadron(payload, DOSIS_ORIENTATIVAS);
    for (let start = 0; start < guias.length; start += WRITE_CHUNK) {
      const chunk = JSON.stringify(
        guias
          .slice(start, start + WRITE_CHUNK)
          .map((guia) => ({ id: randomUUID(), ...guia })),
      );
      await this.prisma.$executeRaw`
        INSERT INTO "MedicineActiveGuide" ("id", "activeKey", "activeIngredient",
          "therapeuticAction", "route", "usage", "dosage", "dosageSource",
          "updatedAt")
        SELECT row."id", row."activeKey", row."activeIngredient",
          row."therapeuticAction", row."route", row."usage", row."dosage",
          row."dosageSource", now()
        FROM jsonb_to_recordset(${chunk}::jsonb) AS row(
          "id" uuid, "activeKey" text, "activeIngredient" text,
          "therapeuticAction" text, "route" text, "usage" text, "dosage" text,
          "dosageSource" text)
        ON CONFLICT ("activeKey") DO UPDATE SET
          "activeIngredient" = EXCLUDED."activeIngredient",
          "therapeuticAction" = EXCLUDED."therapeuticAction",
          "route" = EXCLUDED."route",
          "usage" = EXCLUDED."usage",
          "dosage" = EXCLUDED."dosage",
          "dosageSource" = EXCLUDED."dosageSource",
          "updatedAt" = now()`;
    }
    // Cada medicamento de la base queda vinculado al principio activo del
    // padrón: por CLAVE y, lo que no la tenga, por código.
    const vinculos = vinculosPadron(payload);
    for (
      let start = 0;
      start < vinculos.porClave.length;
      start += WRITE_CHUNK
    ) {
      const chunk = JSON.stringify(
        vinculos.porClave.slice(start, start + WRITE_CHUNK),
      );
      await this.prisma.$executeRaw`
        UPDATE "MedicineCatalogItem" AS item SET "guideKey" = row."activeKey",
          "therapeuticAction" = row."therapeuticAction"
        FROM jsonb_to_recordset(${chunk}::jsonb) AS row(
          "externalKey" text, "activeKey" text, "therapeuticAction" text)
        WHERE item."externalKey" = row."externalKey"
          AND (item."guideKey" IS DISTINCT FROM row."activeKey"
            OR item."therapeuticAction" IS DISTINCT FROM row."therapeuticAction")`;
    }
    for (
      let start = 0;
      start < vinculos.porCodigo.length;
      start += WRITE_CHUNK
    ) {
      const chunk = JSON.stringify(
        vinculos.porCodigo.slice(start, start + WRITE_CHUNK),
      );
      await this.prisma.$executeRaw`
        UPDATE "MedicineCatalogItem" AS item SET "guideKey" = row."activeKey"
        FROM jsonb_to_recordset(${chunk}::jsonb) AS row(
          "codigo" text, "activeKey" text),
          "MedicineCatalogBarcode" AS code
        WHERE code."itemId" = item."id"
          AND ltrim(code."barcode", '0') = row."codigo"
          AND item."guideKey" = ''`;
    }
    const [vinculados] = await this.prisma.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM "MedicineCatalogItem"
      WHERE "guideKey" <> ''`;
    return {
      guias: guias.length,
      conDosis: guias.filter((guia) => guia.dosage).length,
      medicamentosVinculados: vinculados?.total ?? 0,
    };
  }

  // Dosis de las marcas que el padrón no escribe (SISTEMA-108), solo para las
  // que alguna farmacia tiene cargadas como producto: se lee la composición de
  // la ficha pública de AlfaBeta, una consulta cada 2 segundos, y se guarda
  // solo cuando el nombre de la ficha es exactamente el de la marca y la
  // composición no es ambigua. Decisión en docs/DECISIONS.md.
  async completarDosisDeMarcas(registro: (mensaje: string) => void = () => {}) {
    const filas = await this.prisma.$queryRaw<
      { id: string; name: string; presentation: string; guideKey: string }[]
    >`
      SELECT DISTINCT i."id", i."name", i."presentation", i."guideKey"
      FROM "MedicineCatalogItem" i
      JOIN "MedicineCatalogBarcode" b ON b."itemId" = i."id"
      JOIN "ProductBarcode" pb ON ltrim(pb."code", '0') = ltrim(b."barcode", '0')
      JOIN "Product" p ON p."id" = pb."productId" AND p."active"
      WHERE i."guideKey" <> '' AND i."doseText" = '' AND NOT i."officialDelisted"`;
    const grupos = new Map<
      string,
      {
        nombre: string;
        componentes: number;
        items: { id: string; presentation: string }[];
      }
    >();
    for (const fila of filas) {
      if (sinEquivalencia(fila.guideKey)) continue;
      if (/asoc\.|^vit\.\+|minerales|^vitaminas/.test(fila.guideKey)) continue;
      if (dosisDe(fila.name, fila.presentation)) continue;
      const clave = slugAlfaBeta(fila.name);
      const grupo = grupos.get(clave) ?? {
        nombre: fila.name,
        componentes: fila.guideKey.split("+").length,
        items: [],
      };
      grupo.items.push({ id: fila.id, presentation: fila.presentation });
      grupos.set(clave, grupo);
    }
    const resumen = {
      marcas: grupos.size,
      sinFicha: 0,
      dudosas: 0,
      completadas: 0,
    };
    if (!grupos.size) return resumen;
    const mapa = await fetch("https://www.alfabeta.net/sitemap.xml", {
      signal: AbortSignal.timeout(60_000),
    }).then((respuesta) => (respuesta.ok ? respuesta.text() : ""));
    const fichas = new Set(
      [...mapa.matchAll(/\/medicamento\/([^/<]+)\.vademecum/g)].map(
        (m) => m[1],
      ),
    );
    for (const [slug, grupo] of grupos) {
      if (!fichas.has(slug)) {
        resumen.sinFicha++;
        continue;
      }
      await new Promise((listo) => setTimeout(listo, 2_000));
      const html = await fetch(
        `https://www.alfabeta.net/medicamento/${slug}.vademecum`,
        { signal: AbortSignal.timeout(20_000), redirect: "manual" },
      )
        .then((respuesta) => (respuesta.ok ? respuesta.text() : ""))
        .catch(() => "");
      const ficha = leerFichaAlfaBeta(html);
      if (!mismoNombre(ficha.titulo, grupo.nombre)) {
        resumen.dudosas++;
        registro(
          `otra ficha: ${grupo.nombre} → ${ficha.titulo || "sin ficha"}`,
        );
        continue;
      }
      // Una por presentación: la dosis va solo a la de la misma forma.
      for (const item of grupo.items) {
        const dosis = dosisParaPresentacion(
          ficha.composicion,
          grupo.componentes,
          item.presentation,
        );
        if (!dosis) {
          resumen.dudosas++;
          registro(`sin dosis segura: ${grupo.nombre} ${item.presentation}`);
          continue;
        }
        await this.prisma.medicineCatalogItem.update({
          where: { id: item.id },
          data: { doseText: dosis, doseSource: "alfabeta" },
        });
        resumen.completadas++;
        registro(`${grupo.nombre} ${item.presentation}: ${dosis}`);
      }
    }
    return resumen;
  }

  // Guía de un producto. Primero por el principio activo del padrón vinculado a
  // sus códigos (el texto de otras fuentes puede estar mal); después por el
  // principio activo cargado en el producto; después por el de la base y, si
  // nada coincide, por el nombre exacto en la base cuando no es ambiguo.
  async guiaDe(
    principioActivo: string | undefined,
    codigos: string[],
    nombre?: string,
    // Forma del producto: la dosis que se muestra es la de esa forma.
    producto: { forma?: string; presentacion?: string } = {},
  ) {
    const encontrada = await this.guiaPorCodigoOPrincipio(
      principioActivo,
      codigos,
      { ...producto, nombre },
    );
    // "BUSCAPINA COMPOSITUM" con la guía de una sola droga (otra fuente le
    // pone solo "dipirona"): esa dosis no es la de la combinación.
    const guia =
      encontrada && esCombinacionConGuiaSimple(nombre ?? "", encontrada)
        ? {
            ...encontrada,
            dosage: "",
            dosageOtherForm: true,
            pediatric: null,
          }
        : encontrada;
    if (guia || !nombre?.trim()) return guia;
    const mismos = await this.prisma.medicineCatalogItem.findMany({
      where: {
        name: { equals: nombre.trim(), mode: "insensitive" },
        guideKey: { not: "" },
      },
      select: { guideKey: true },
      take: 20,
    });
    const claves = new Set(mismos.map((item) => item.guideKey));
    const [clave] = claves;
    return claves.size === 1 && clave
      ? this.guiaPorCodigoOPrincipio(clave, [], producto)
      : null;
  }

  private async guiaPorCodigoOPrincipio(
    principioActivo: string | undefined,
    codigos: string[],
    producto: { forma?: string; presentacion?: string; nombre?: string },
  ) {
    const gtins = codigos
      .map((code) => gtinOf(code))
      .filter((gtin): gtin is string => !!gtin);
    const filas = codigos.length
      ? await this.prisma.medicineCatalogBarcode.findMany({
          where: {
            OR: [{ barcode: { in: codigos } }, { gtin: { in: gtins } }],
          },
          select: {
            item: {
              select: {
                guideKey: true,
                activeIngredient: true,
                therapeuticAction: true,
                doseText: true,
                pharmaceuticalForm: true,
                presentation: true,
                name: true,
              },
            },
          },
          take: 20,
        })
      : [];
    // Dosis o concentración de esta presentación ("500 mg", "50 mg/ml"),
    // solo si todos sus códigos dicen lo mismo.
    const dosisPropias = new Set(
      filas.map((fila) => fila.item.doseText).filter(Boolean),
    );
    const presentationDose =
      dosisPropias.size === 1 ? ([...dosisPropias][0] ?? "") : "";
    // Forma de la presentación: la de la base por código si no hay dudas; si
    // no, la cargada en el producto.
    const categoriasBase = new Set(
      filas.map((fila) =>
        categoriaDeForma(
          fila.item.pharmaceuticalForm,
          fila.item.presentation,
          fila.item.name,
        ),
      ),
    );
    const [categoriaBase] = categoriasBase;
    const categoria =
      categoriasBase.size === 1 && categoriaBase
        ? categoriaBase
        : categoriaDeForma(
            producto.forma,
            producto.presentacion,
            producto.nombre,
          );
    const candidatas = [
      ...filas.map((fila) => fila.item.guideKey),
      claveGuia(principioActivo ?? ""),
      // "Ketorolaco" cargado a mano también encuentra la guía "ketorolac".
      ...(await this.claves.clavesDe(principioActivo)),
      ...filas.map((fila) => claveGuia(fila.item.activeIngredient)),
    ].filter((clave, index, todas) => clave && todas.indexOf(clave) === index);
    for (const clave of candidatas) {
      const guia = await this.prisma.medicineActiveGuide.findUnique({
        where: { activeKey: clave },
        select: {
          activeIngredient: true,
          therapeuticAction: true,
          route: true,
          usage: true,
          dosage: true,
          dosageSource: true,
        },
      });
      if (!guia) continue;
      // La acción de esta presentación, si se conoce, manda sobre la más
      // frecuente del principio activo (Aspirinetas: antiagregante).
      const propia = filas.find(
        (fila) => fila.item.guideKey === clave && fila.item.therapeuticAction,
      )?.item.therapeuticAction;
      const deLaForma = dosisParaForma(guia.dosage, guia.route, categoria);
      return {
        ...guia,
        usage: usoParaForma(guia.usage, guia.route, categoria),
        dosage: deLaForma.dosis,
        // La dosis guardada es de otra forma (ampolla, gel…): se remite al
        // prospecto en vez de mostrar la de los comprimidos.
        dosageOtherForm: deLaForma.otraForma,
        route: categoria
          ? viaParaForma(guia.route, categoria)
          : viaSinForma(guia.dosage, guia.route),
        // Jarabes, gotas y suspensiones: dosis infantil por kilo, si hay.
        pediatric:
          categoria === "liquido" ? (DOSIS_PEDIATRICAS[clave] ?? null) : null,
        therapeuticAction: propia || guia.therapeuticAction,
        presentationDose,
      };
    }
    return null;
  }

  // Carga inicial. Solo agrega lo que falta: repetirla no pisa los precios que
  // la corrida ya actualizó.
  async importRecords(records: CatalogImportRecord[]) {
    const products = records.flatMap((record) =>
      record.kind === "product" ? [record] : [],
    );
    const laboratories = records.flatMap((record) =>
      record.kind === "laboratory" ? [record] : [],
    );
    const pending = records.flatMap((record) =>
      record.kind === "pending" ? [record] : [],
    );
    return this.prisma.$transaction(
      async (tx) => {
        const existing = new Set(
          (
            await tx.medicineCatalogItem.findMany({
              select: { externalKey: true },
            })
          ).map((item) => item.externalKey),
        );
        const fresh = products
          .filter((record) => !existing.has(record.externalKey))
          .map((record) => ({ record, id: randomUUID() }));
        for (let start = 0; start < fresh.length; start += WRITE_CHUNK) {
          const chunk = fresh.slice(start, start + WRITE_CHUNK);
          await tx.medicineCatalogItem.createMany({
            data: chunk.map(({ record, id }) => ({
              id,
              externalKey: record.externalKey,
              name: record.name,
              presentation: record.presentation,
              activeIngredient: record.activeIngredient,
              laboratory: record.laboratory,
              pharmaceuticalForm: record.pharmaceuticalForm,
              saleCondition: record.saleCondition,
              troquel: record.troquel,
              priceSource: record.priceSource,
              priceMinor: BigInt(record.priceMinor),
              referenceUrl:
                record.priceSource === "preciosderemedios"
                  ? (REMEDIES_LINK_CORRECTIONS.get(record.referenceUrl ?? "") ??
                    record.referenceUrl)
                  : record.referenceUrl,
              sourceRowKey: compactKey(record.sourceRow),
              officialDelisted: record.officialDelisted,
              laboratoryMismatch: record.laboratoryMismatch,
              searchText: catalogSearchText(record),
              priceCheckedAt: record.priceCheckedAt,
            })),
          });
          await tx.medicineCatalogBarcode.createMany({
            data: chunk.flatMap(({ record, id }) =>
              [...new Set(record.barcodes)].map((barcode) => ({
                itemId: id,
                barcode,
                gtin: gtinOf(barcode),
              })),
            ),
          });
          // Consiguió precio y link: deja de estar pendiente.
          await tx.medicineCatalogPending.deleteMany({
            where: {
              externalKey: {
                in: chunk.map(({ record }) => record.externalKey),
              },
            },
          });
        }
        const catalogKeys = new Set([
          ...existing,
          ...fresh.map(({ record }) => record.externalKey),
        ]);
        const waiting = pending.filter(
          (record) => !catalogKeys.has(record.externalKey),
        );
        let pendingCreated = 0;
        for (let start = 0; start < waiting.length; start += WRITE_CHUNK) {
          const { count } = await tx.medicineCatalogPending.createMany({
            data: waiting.slice(start, start + WRITE_CHUNK).map((record) => ({
              externalKey: record.externalKey,
              name: record.name,
              presentation: record.presentation,
              activeIngredient: record.activeIngredient,
              laboratory: record.laboratory,
              pharmaceuticalForm: record.pharmaceuticalForm,
              saleCondition: record.saleCondition,
              barcodes: [...new Set(record.barcodes)],
              reason: record.reason,
            })),
            skipDuplicates: true,
          });
          pendingCreated += count;
        }
        await tx.medicineLaboratoryAlias.createMany({
          data: laboratories.map(({ catalogName, sourceName, status }) => ({
            catalogName,
            sourceName,
            status,
          })),
          skipDuplicates: true,
        });
        return {
          created: fresh.length,
          skipped: products.length - fresh.length,
          laboratories: laboratories.length,
          pending: pendingCreated,
        };
      },
      { timeout: 120_000 },
    );
  }

  // Cada ambiente tiene su base: la fecha es la de la última lectura de precios
  // en esta base, haya cambiado o no algún precio.
  async status() {
    const result = await this.prisma.medicineCatalogItem.aggregate({
      _count: { _all: true },
      _max: { priceCheckedAt: true },
    });
    return {
      items: result._count._all,
      lastCheckedAt: result._max.priceCheckedAt?.toISOString() ?? null,
    };
  }

  async summary() {
    const groups = await this.prisma.medicineCatalogItem.groupBy({
      by: ["priceSource"],
      _count: { _all: true },
    });
    return {
      sources: Object.fromEntries(
        groups.map((group) => [group.priceSource, group._count._all]),
      ),
      delisted: await this.prisma.medicineCatalogItem.count({
        where: { officialDelisted: true },
      }),
      review: await this.prisma.medicineCatalogItem.count({
        where: { reviewReason: { not: null } },
      }),
      pending: await this.prisma.medicineCatalogPending.count(),
    };
  }
}
