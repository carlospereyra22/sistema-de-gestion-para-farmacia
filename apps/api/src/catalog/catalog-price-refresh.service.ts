import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { AlfaBetaService } from "./alfabeta.service";
import { MedicineCatalogService } from "./medicine-catalog.service";
import {
  isPartialSnapshot,
  officialCandidates,
  officialIndex,
  referenceFromSnapshot,
  replaceLookupSnapshot,
  replaceOfficialSnapshot,
  sameGtin,
  snapshotKey,
  type OfficialIndex,
} from "./medicine-reference-snapshot";
import {
  type MedicineReference,
  MedicineReferenceService,
} from "./medicine-reference.service";
import {
  aplicarTanda,
  marcarRevisados,
  productosPorCambiar,
  tandasPorFarmacia,
  vinculosEnUso,
  type PrecioDeVinculo,
  type ProductoPorCambiar,
  type Vinculo,
} from "./propagar-precios";

const SCHEDULED_UTC_HOURS = [12, 20] as const;
// Una corrida global que quedó RUNNING más de esto (proceso caído) se cierra.
const STALE_RUN_MS = 2 * 60 * 60 * 1000;
// Búsquedas por nombre simultáneas en fuentes que no se descargan completas.
const LOOKUP_CONCURRENCY = 2;
// Corrida programada que falló o no pudo leer el padrón: se repite (SISTEMA-138).
const REINTENTO_MS = 15 * 60 * 1000;
const REINTENTOS = 2;
// Al arrancar, cuánto se espera para recuperar la corrida que se perdió.
const ESPERA_RECUPERACION_MS = 60 * 1000;
// Cada cuántos remedios se deja atender otros pedidos del mismo proceso.
const REMEDIOS_POR_PAUSA = 100;
export const PRICE_REFRESH_PAUSED_KEY = "priceRefresh.paused";

type ReferenceSource = "official" | "preciosderemedios" | "alfabeta";
export type PriceRefreshTrigger = "SCHEDULED" | "COMMAND" | "ORGANIZATION";

function normalized(value: string): string {
  return snapshotKey(value);
}

/** Último horario de actualización que ya pasó (09:00 o 17:00 de Argentina). */
export function lastArgentinaPriceRefresh(now = new Date()): Date {
  const next = nextArgentinaPriceRefresh(now).getTime();
  const horarios = SCHEDULED_UTC_HOURS.flatMap((hour) =>
    [0, 1].map((dias) => {
      const dia = new Date(now.getTime() - dias * 24 * 3600000);
      return Date.UTC(
        dia.getUTCFullYear(),
        dia.getUTCMonth(),
        dia.getUTCDate(),
        hour,
      );
    }),
  ).filter((horario) => horario < next && horario <= now.getTime());
  return new Date(Math.max(...horarios));
}

export function nextArgentinaPriceRefresh(now = new Date()): Date {
  const current = now.getTime();
  const utcDay = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  for (const hour of SCHEDULED_UTC_HOURS) {
    const candidate = new Date(utcDay + hour * 3600000);
    if (candidate.getTime() > current) return candidate;
  }
  return new Date(utcDay + 24 * 3600000 + SCHEDULED_UTC_HOURS[0] * 3600000);
}

@Injectable()
export class CatalogPriceRefreshService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(CatalogPriceRefreshService.name);
  private timer?: NodeJS.Timeout;
  private timerExtra?: NodeJS.Timeout;
  private running = false;
  /** La última corrida global no pudo leer el padrón: conviene repetirla. */
  private padronFallo = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly references: MedicineReferenceService,
    private readonly audit: AuditService,
    private readonly alfabeta: AlfaBetaService,
    private readonly catalog: MedicineCatalogService,
  ) {}

  onModuleInit() {
    // El comando de servidor arranca la app sin el temporizador.
    if (process.env.PRICE_REFRESH_SCHEDULER === "off") return;
    this.scheduleNextRun();
    this.programarRecuperacion(ESPERA_RECUPERACION_MS);
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
    if (this.timerExtra) clearTimeout(this.timerExtra);
  }

  private scheduleNextRun() {
    const next = nextArgentinaPriceRefresh();
    const delay = Math.max(next.getTime() - Date.now(), 1000);
    this.timer = setTimeout(() => {
      void this.correrProgramada().finally(() => this.scheduleNextRun());
    }, delay);
    this.logger.log(
      `Próxima actualización de referencias: ${next.toISOString()} (09:00 o 17:00 de Argentina).`,
    );
  }

  private programarRecuperacion(espera: number) {
    if (this.timerExtra) clearTimeout(this.timerExtra);
    this.timerExtra = setTimeout(() => {
      void this.recuperarCorridaPerdida().catch((cause: unknown) =>
        this.logger.error(
          "No se pudo comprobar si faltó una actualización de precios.",
          cause instanceof Error ? cause.stack : undefined,
        ),
      );
    }, espera);
  }

  /**
   * Si el servidor estaba apagado o se reinició a las 09:00 o 17:00, la corrida
   * de ese horario se hace al arrancar en vez de esperar a la siguiente.
   */
  async recuperarCorridaPerdida() {
    const horario = lastArgentinaPriceRefresh();
    const corrida = await this.prisma.priceRefreshRun.findFirst({
      where: {
        organizationId: null,
        startedAt: { gte: horario },
        status: { not: "FAILED" },
      },
      orderBy: { startedAt: "desc" },
      select: { status: true, startedAt: true },
    });
    if (!corrida) {
      this.logger.warn(
        `Faltó la actualización de precios de ${horario.toISOString()}: se hace ahora.`,
      );
      await this.correrProgramada();
      return;
    }
    // Puede ser de otro proceso que sigue o de uno que se cayó: se vuelve a
    // mirar cuando ya se la puede dar por interrumpida.
    if (corrida.status === "RUNNING") {
      const vence = corrida.startedAt.getTime() + STALE_RUN_MS + 60_000;
      const espera = vence - Date.now();
      if (espera > 0) this.programarRecuperacion(espera);
      else await this.correrProgramada();
    }
  }

  /** Corrida de las 09:00 y 17:00, con reintentos si falla la fuente o la base. */
  private async correrProgramada(intento = 0): Promise<void> {
    let fallo = false;
    this.padronFallo = false;
    try {
      if ((await this.refreshAll(undefined, "SCHEDULED")).skipped) return;
    } catch (cause) {
      fallo = true;
      this.logger.error(
        "No se pudo completar la actualización programada de referencias.",
        cause instanceof Error ? cause.stack : undefined,
      );
    }
    if (!fallo && !this.padronFallo) return;
    if (intento < REINTENTOS) {
      this.logger.warn(
        `La actualización de precios se repite en ${REINTENTO_MS / 60_000} minutos (reintento ${intento + 1} de ${REINTENTOS}).`,
      );
      if (this.timerExtra) clearTimeout(this.timerExtra);
      this.timerExtra = setTimeout(
        () => void this.correrProgramada(intento + 1),
        REINTENTO_MS,
      );
    } else
      this.logger.error(
        "La actualización de precios no se pudo completar después de los reintentos: quedan los precios anteriores hasta el próximo horario.",
      );
  }

  // Global (sin organización): descarga el padrón una vez, lo guarda en la
  // copia local y actualiza todas las farmacias. De una farmacia: aplica la
  // copia local sin descargar el padrón.
  async refreshAll(
    organizationId?: string,
    trigger: PriceRefreshTrigger = organizationId ? "ORGANIZATION" : "COMMAND",
  ) {
    // Sólo la corrida global es exclusiva; la de una farmacia puede correr a la
    // par porque cada producto se bloquea con FOR UPDATE.
    const global = !organizationId;
    if (global && this.running)
      return { checked: 0, updated: 0, skipped: true, runId: null };
    if (global) this.running = true;
    const started = Date.now();
    try {
      const run = await this.startRun(organizationId, trigger);
      if (!run) return { checked: 0, updated: 0, skipped: true, runId: null };
      try {
        const result = await this.execute(run.id, organizationId);
        await this.prisma.priceRefreshRun.update({
          where: { id: run.id },
          data: { ...result.run, finishedAt: new Date() },
        });
        this.logger.log(
          `Actualización ${run.id} (${trigger}) finalizada en ${Date.now() - started} ms: ${result.checked} referencias revisadas, ${result.updated} precios modificados, estado ${result.run.status}.`,
        );
        return {
          checked: result.checked,
          updated: result.updated,
          skipped: false,
          runId: run.id,
        };
      } catch (cause) {
        await this.prisma.priceRefreshRun.update({
          where: { id: run.id },
          data: {
            status: "FAILED",
            finishedAt: new Date(),
            message:
              cause instanceof Error ? cause.message : "Error desconocido",
          },
        });
        throw cause;
      }
    } finally {
      if (global) this.running = false;
    }
  }

  private async startRun(
    organizationId: string | undefined,
    trigger: PriceRefreshTrigger,
  ) {
    if (!organizationId)
      await this.prisma.priceRefreshRun.updateMany({
        where: {
          status: "RUNNING",
          organizationId: null,
          startedAt: { lt: new Date(Date.now() - STALE_RUN_MS) },
        },
        data: {
          status: "FAILED",
          finishedAt: new Date(),
          message: "La corrida quedó interrumpida.",
        },
      });
    try {
      return await this.prisma.priceRefreshRun.create({
        data: { organizationId, trigger, status: "RUNNING" },
        select: { id: true },
      });
    } catch (cause) {
      // Otra instancia de la API ya tiene una corrida global en curso.
      if (
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2002"
      ) {
        this.logger.warn("Otra corrida global está en curso; se omite.");
        return null;
      }
      throw cause;
    }
  }

  private async execute(runId: string, organizationId?: string) {
    let snapshotRows: number | undefined;
    let message: string | undefined;
    let catalogComplete = true;
    if (!organizationId) {
      const download = await this.downloadOfficial(runId);
      // Una fuente que falla no frena a las demás: la base conserva sus precios.
      this.padronFallo = download.status !== "SUCCEEDED";
      const catalog = await this.refreshCatalog(download.payload);
      catalogComplete = catalog.complete && download.status === "SUCCEEDED";
      if (download.status === "ABORTED")
        return {
          checked: 0,
          updated: 0,
          run: {
            status: "ABORTED",
            snapshotRows: download.rows,
            message: [download.message, catalog.message].join(" "),
          },
        };
      snapshotRows = download.rows;
      message = [download.message, catalog.message].filter(Boolean).join(" ");
    }
    if (await this.isPaused())
      return {
        checked: 0,
        updated: 0,
        run: {
          status: "PAUSED",
          snapshotRows,
          message: "Aplicación automática de precios en pausa.",
        },
      };
    const index = officialIndex(
      (
        await this.prisma.medicineReferenceSnapshot.findMany({
          where: { source: "official" },
        })
      ).map(referenceFromSnapshot),
    );
    const catalogIndex = officialIndex(await this.catalog.references());
    // Un mismo remedio lo tienen muchas farmacias: se busca una sola vez por
    // vínculo distinto y la base lo aplica a todos sus productos (SISTEMA-138).
    const vinculos = await vinculosEnUso(this.prisma, organizationId);
    const checked = vinculos.reduce((suma, v) => suma + v.productos, 0);
    const revisado = new Date();
    const lookups = new Map<string, Promise<MedicineReference[]>>();
    const precios: PrecioDeVinculo[] = [];
    let failed = 0;
    let revisados = 0;
    const tareas = vinculos.map((vinculo) => async () => {
      revisados += 1;
      if (revisados % REMEDIOS_POR_PAUSA === 0)
        await new Promise((resolve) => setImmediate(resolve));
      try {
        const precio = this.precioDe(
          vinculo,
          await this.candidates(
            vinculo,
            index,
            catalogIndex,
            lookups,
            runId,
            Boolean(organizationId),
          ),
        );
        if (precio) precios.push(precio);
        else
          this.logger.warn(
            `Sin precio válido para ${vinculo.nombre} ${vinculo.presentacion} (${vinculo.productos} productos vinculados); conservan su precio.`,
          );
      } catch (cause) {
        failed += vinculo.productos;
        this.logger.warn(
          `No se pudo actualizar la referencia de ${vinculo.nombre} ${vinculo.presentacion} (${vinculo.productos} productos): ${
            cause instanceof Error ? cause.message : "error desconocido"
          }`,
        );
      }
    });
    // El padrón está en memoria; sólo las otras fuentes salen a internet, de a
    // pocas búsquedas simultáneas.
    await runLimited(tareas, LOOKUP_CONCURRENCY);
    const aplicado = await this.aplicar(runId, precios, organizationId);
    failed += aplicado.failed;
    await marcarRevisados(this.prisma, precios, revisado, organizationId).catch(
      (cause: unknown) =>
        this.logger.warn(
          `No se pudo guardar la fecha de revisión: ${cause instanceof Error ? cause.message : "error desconocido"}`,
        ),
    );
    return {
      checked,
      updated: aplicado.updated,
      run: {
        status: catalogComplete && failed === 0 ? "SUCCEEDED" : "PARTIAL",
        snapshotRows,
        checked,
        updated: aplicado.updated,
        failed,
        message,
      },
    };
  }

  private precioDe(
    vinculo: Vinculo,
    references: MedicineReference[],
  ): PrecioDeVinculo | null {
    const reference = this.findReference(vinculo, references);
    if (
      !reference ||
      reference.priceMinor === null ||
      !Number.isSafeInteger(reference.priceMinor) ||
      reference.priceMinor <= 0
    )
      return null;
    return {
      vinculo,
      montoMinor: BigInt(reference.priceMinor),
      fecha: this.externalDate(reference.updatedAt),
      fuente: reference.source,
      presentacion: reference.presentation,
    };
  }

  /** Cambia sólo los productos que hace falta, de a tandas de una farmacia. */
  private async aplicar(
    runId: string,
    precios: PrecioDeVinculo[],
    organizationId?: string,
  ) {
    const productos = await productosPorCambiar(
      this.prisma,
      precios,
      organizationId,
    );
    const validos = productos.filter((producto) => !producto.invalido);
    const invalidos = productos.length - validos.length;
    if (invalidos)
      this.logger.warn(
        `${invalidos} productos con un fraccionado que no permite calcular el precio; conservan su precio.`,
      );
    let updated = 0;
    let failed = invalidos;
    for (const tanda of tandasPorFarmacia(validos)) {
      const resultado = await this.aplicarConReintento(runId, tanda, precios);
      updated += resultado.updated;
      failed += resultado.failed;
    }
    return { updated, failed };
  }

  /**
   * Una tanda que falla se repite una vez; si vuelve a fallar se parte en dos
   * hasta dar con el producto que la traba, para que los demás se actualicen.
   */
  private async aplicarConReintento(
    runId: string,
    tanda: ProductoPorCambiar[],
    precios: PrecioDeVinculo[],
    repetir = true,
  ): Promise<{ updated: number; failed: number }> {
    const farmacia = tanda[0]!.organizationId;
    try {
      const updated = await aplicarTanda(
        this.prisma,
        runId,
        farmacia,
        tanda,
        precios,
      );
      return { updated, failed: 0 };
    } catch (cause) {
      if (repetir) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        return this.aplicarConReintento(runId, tanda, precios, false);
      }
      // Sin base no tiene sentido seguir producto por producto: la corrida
      // falla entera y se reintenta más tarde.
      if (sinBaseDeDatos(cause)) throw cause;
      if (tanda.length === 1) {
        this.logger.warn(
          `No se pudo actualizar el precio del producto ${tanda[0]!.id}: ${cause instanceof Error ? cause.message : "error desconocido"}`,
        );
        return { updated: 0, failed: 1 };
      }
      const mitad = Math.ceil(tanda.length / 2);
      const partes = [tanda.slice(0, mitad), tanda.slice(mitad)];
      const total = { updated: 0, failed: 0 };
      for (const parte of partes) {
        const resultado = await this.aplicarConReintento(
          runId,
          parte,
          precios,
          false,
        );
        total.updated += resultado.updated;
        total.failed += resultado.failed;
      }
      return total;
    }
  }

  // Descarga el padrón completo y reemplaza la copia local. Si la fuente falla
  // se conserva la copia anterior; si responde parcial, la corrida se aborta.
  private async downloadOfficial(runId: string): Promise<{
    status: "SUCCEEDED" | "ABORTED" | "KEPT";
    rows?: number;
    message?: string;
    payload?: unknown[];
  }> {
    let references: MedicineReference[];
    let payload: unknown[];
    try {
      ({ references, payload } = await this.references.downloadOfficialData());
    } catch (cause) {
      const message =
        `No se pudo descargar el padrón; se usa la copia anterior. ${
          cause instanceof Error ? cause.message : ""
        }`.trim();
      this.logger.warn(message);
      return { status: "KEPT", message };
    }
    const previous = await this.prisma.medicineReferenceSnapshot.count({
      where: { source: "official" },
    });
    if (isPartialSnapshot(references.length, previous)) {
      const message = `El padrón devolvió ${references.length} filas (antes ${previous}); se aborta para no aplicar una respuesta parcial.`;
      this.logger.warn(message);
      return { status: "ABORTED", rows: references.length, message };
    }
    await this.prisma.$transaction(
      (tx) => replaceOfficialSnapshot(tx, runId, references),
      { timeout: 120000 },
    );
    return { status: "SUCCEEDED", rows: references.length, payload };
  }

  // Actualiza la base de medicamentos. `payload` solo llega si el padrón se
  // descargó completo; Precios de Remedios y AlfaBeta se leen siempre.
  private async refreshCatalog(
    payload?: unknown[],
  ): Promise<{ message: string; complete: boolean }> {
    const parts: string[] = [];
    let complete = true;
    if (payload) {
      try {
        const official = await this.catalog.refreshOfficial(payload);
        parts.push(`padrón ${official.updated}, bajas ${official.delisted}`);
      } catch (cause) {
        complete = false;
        const detail =
          cause instanceof Error ? cause.message : "error desconocido";
        this.logger.warn(
          `No se pudo actualizar el padrón de la base: ${detail}`,
        );
        parts.push(`padrón: error ${detail}`);
      }
    }
    try {
      const { remedies, alfabeta } = await this.catalog.refreshLinkedSources();
      for (const [label, result] of [
        ["Remedios", remedies],
        ["AlfaBeta", alfabeta],
      ] as const) {
        if (result.failedLinks > 0 || result.stopped) complete = false;
        parts.push(
          `${label} ${result.updated} cambiados, ${result.missing} sin fila, ${result.review} a revisar, ${result.failedLinks} links caídos${result.stopped ? " (fuente caída, se dejó de consultar)" : ""}`,
        );
      }
    } catch (cause) {
      complete = false;
      const detail =
        cause instanceof Error ? cause.message : "error desconocido";
      this.logger.warn(`No se pudo actualizar la base: ${detail}`);
      parts.push(`error: ${detail}`);
    }
    return { message: `Base de medicamentos: ${parts.join("; ")}.`, complete };
  }

  medicineCatalogStatus() {
    return this.catalog.status();
  }

  async isPaused() {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: PRICE_REFRESH_PAUSED_KEY },
    });
    return setting?.value === true;
  }

  async setPaused(paused: boolean) {
    await this.prisma.platformSetting.upsert({
      where: { key: PRICE_REFRESH_PAUSED_KEY },
      update: { value: paused },
      create: { key: PRICE_REFRESH_PAUSED_KEY, value: paused },
    });
  }

  private async candidates(
    vinculo: Vinculo,
    index: OfficialIndex,
    catalogIndex: OfficialIndex,
    lookups: Map<string, Promise<MedicineReference[]>>,
    runId: string,
    preferSnapshot: boolean,
  ): Promise<MedicineReference[]> {
    const { fuente: source, nombre: name } = vinculo;
    if (!name || !isReferenceSource(source)) return [];
    // La base propia manda. Lo que no está ahí sigue con su fuente de siempre.
    const fromCatalog = officialCandidates(catalogIndex, name, vinculo.codigo);
    if (this.findReference(vinculo, fromCatalog)) return fromCatalog;
    if (source === "official")
      return officialCandidates(index, name, vinculo.codigo);
    // Un mismo medicamento se busca una sola vez en toda la corrida, aunque lo
    // tengan muchas farmacias.
    const key = `${source}|${normalized(name)}`;
    let lookup = lookups.get(key);
    if (!lookup) {
      lookup = this.lookup(source, name, runId, preferSnapshot);
      lookups.set(key, lookup);
    }
    return lookup;
  }

  // Precios de Remedios y AlfaBeta sólo permiten buscar por nombre. La corrida
  // global consulta la fuente y guarda el resultado; la de una farmacia usa lo
  // guardado y sólo sale a internet si ese medicamento nunca se consultó.
  private async lookup(
    source: "preciosderemedios" | "alfabeta",
    name: string,
    runId: string,
    preferSnapshot: boolean,
  ): Promise<MedicineReference[]> {
    if (preferSnapshot) {
      const saved = await this.prisma.medicineReferenceSnapshot.findMany({
        where: { source, lookupKey: normalized(name) },
      });
      if (saved.length) return saved.map(referenceFromSnapshot);
    }
    const references =
      source === "alfabeta"
        ? await this.alfaBetaReferences(name)
        : await this.references.search(name, source);
    await this.prisma.$transaction((tx) =>
      replaceLookupSnapshot(tx, runId, source, name, references),
    );
    return references;
  }

  // Deshace los precios que cambió una corrida, salvo los que se modificaron
  // después (a mano u otra corrida): esos se informan y no se tocan.
  async revertRun(actorId: string | null, runId: string) {
    const run = await this.prisma.priceRefreshRun.findUnique({
      where: { id: runId },
      include: { changes: true },
    });
    if (!run) throw new NotFoundException("La corrida no existe.");
    let reverted = 0;
    const kept: string[] = [];
    for (const change of run.changes) {
      const done = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${change.productId}::uuid FOR UPDATE`;
        const product = await tx.product.findUnique({
          where: { id: change.productId },
          select: { externalReferencePriceMinor: true },
        });
        const price = change.priceListId
          ? await tx.productPrice.findUnique({
              where: {
                productId_priceListId: {
                  productId: change.productId,
                  priceListId: change.priceListId,
                },
              },
            })
          : null;
        const saleIntact =
          !change.priceListId ||
          change.beforeAmountMinor === null ||
          price?.amountMinor === change.afterAmountMinor;
        const referenceIntact =
          product?.externalReferencePriceMinor === change.afterReferenceMinor;
        if (!product || !saleIntact || !referenceIntact) return false;
        await tx.product.update({
          where: { id: change.productId },
          data: { externalReferencePriceMinor: change.beforeReferenceMinor },
        });
        if (change.priceListId && change.beforeAmountMinor !== null)
          await tx.productPrice.update({
            where: {
              productId_priceListId: {
                productId: change.productId,
                priceListId: change.priceListId,
              },
            },
            data: { amountMinor: change.beforeAmountMinor },
          });
        await this.audit.recordInTransaction(tx, {
          organizationId: change.organizationId,
          actorId: actorId ?? undefined,
          entityType: "PRODUCT",
          entityId: change.productId,
          action: "PRODUCT_PRICE_SYNC_REVERTED",
          before: {
            amountMinor: change.afterAmountMinor?.toString() ?? null,
            referencePriceMinor: change.afterReferenceMinor.toString(),
          },
          after: {
            amountMinor: change.beforeAmountMinor?.toString() ?? null,
            referencePriceMinor:
              change.beforeReferenceMinor?.toString() ?? null,
            runId,
          },
        });
        return true;
      });
      if (done) reverted += 1;
      else kept.push(change.productId);
    }
    await this.prisma.priceRefreshRun.update({
      where: { id: runId },
      data: { revertedAt: new Date() },
    });
    return { runId, changes: run.changes.length, reverted, kept };
  }

  async recentRuns(limit = 10) {
    return this.prisma.priceRefreshRun.findMany({
      orderBy: { startedAt: "desc" },
      take: limit,
    });
  }

  private findReference(vinculo: Vinculo, references: MedicineReference[]) {
    const sameBarcode = vinculo.codigo
      ? references.filter((reference) =>
          sameGtin(reference.barcode, vinculo.codigo),
        )
      : [];
    if (sameBarcode.length === 1) return sameBarcode[0];
    if (sameBarcode.length > 1 || !vinculo.presentacion.trim())
      return undefined;
    const sameNameAndPresentation = references.filter(
      (reference) =>
        normalized(reference.name) === normalized(vinculo.nombre) &&
        normalized(reference.presentation) === normalized(vinculo.presentacion),
    );
    return sameNameAndPresentation.length === 1
      ? sameNameAndPresentation[0]
      : undefined;
  }

  private async alfaBetaReferences(name: string): Promise<MedicineReference[]> {
    const matches = (await this.alfabeta.search(name)).filter(
      (item) => normalized(item.name) === normalized(name),
    );
    if (matches.length !== 1) return [];
    const match = matches[0]!;
    const detail = await this.alfabeta.detail(match.id);
    if (normalized(detail.name) !== normalized(name)) return [];
    return detail.presentations.map((presentation) => ({
      ...presentation,
      source: "alfabeta" as const,
      name: detail.name,
      laboratory: match.laboratory,
      barcode: "",
      activeIngredient: "",
      troquel: "",
      pamiPriceMinor: null,
      saleType: "",
    }));
  }

  private externalDate(value: string | null) {
    if (!value) return null;
    const localDate = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(value);
    if (localDate) {
      const year =
        Number(localDate[3]) + (localDate[3]!.length === 2 ? 2000 : 0);
      const date = new Date(
        Date.UTC(year, Number(localDate[2]) - 1, Number(localDate[1])),
      );
      return date.getUTCFullYear() === year &&
        date.getUTCMonth() === Number(localDate[2]) - 1 &&
        date.getUTCDate() === Number(localDate[1])
        ? date
        : null;
    }
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? null : date;
  }
}

// Prisma: servidor inalcanzable, sin conexiones libres o conexión cortada.
function sinBaseDeDatos(cause: unknown) {
  return (
    cause instanceof Prisma.PrismaClientInitializationError ||
    (cause instanceof Prisma.PrismaClientKnownRequestError &&
      ["P1001", "P1002", "P1008", "P1017", "P2024", "P2028"].includes(
        cause.code,
      ))
  );
}

function isReferenceSource(value: string | null): value is ReferenceSource {
  return (
    value === "official" ||
    value === "preciosderemedios" ||
    value === "alfabeta"
  );
}

// Ejecuta tareas con un máximo de `limit` simultáneas.
export async function runLimited(
  tasks: (() => Promise<void>)[],
  limit: number,
) {
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const task = tasks[next++]!;
      await task();
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, worker),
  );
}
