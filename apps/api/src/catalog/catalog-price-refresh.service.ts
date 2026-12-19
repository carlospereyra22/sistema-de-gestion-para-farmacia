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
import { FUENTE_LISTAS, LISTAS, type Lista } from "./listas-precios";
import { ListasPreciosService } from "./listas-precios.service";
import { FUENTE_SIN_ACTUALIZACION } from "./fuente-sin-actualizacion";
import { sinCondicionDeVenta } from "./medicine-catalog";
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
  pasarDeFuente,
  productosPorCambiar,
  tandasPorFarmacia,
  vinculosEnUso,
  type PrecioDeVinculo,
  type ProductoPorCambiar,
  type Vinculo,
  type VinculoConProductos,
} from "./propagar-precios";

const SCHEDULED_UTC_HOURS = [12, 20] as const;
// Una corrida global que quedó RUNNING más de esto (proceso caído) se cierra.
const STALE_RUN_MS = 45 * 60 * 1000;
// Búsquedas por nombre simultáneas en fuentes que no se descargan completas.
const LOOKUP_CONCURRENCY = 2;
// Corrida programada que falló o no pudo leer el padrón: se repite (SISTEMA-138).
const REINTENTO_MS = 15 * 60 * 1000;
const REINTENTOS = 2;
// Después de los primeros reintentos se insiste cada hora hasta el próximo
// horario: los precios no esperan medio día por una caída larga (SISTEMA-165).
const REINTENTO_LARGO_MS = 60 * 60 * 1000;
// Búsquedas seguidas sin respuesta para dejar de consultar AlfaBeta.
const MAX_FALLOS_SEGUIDOS = 5;
// Al arrancar, cuánto se espera para recuperar la corrida que se perdió.
const ESPERA_RECUPERACION_MS = 60 * 1000;
// Cada cuántos remedios se deja atender otros pedidos del mismo proceso.
const REMEDIOS_POR_PAUSA = 100;
export const PRICE_REFRESH_PAUSED_KEY = "priceRefresh.paused";

type ReferenceSource = "official" | "preciosderemedios" | "alfabeta" | "listas";
/** Lo que ya se buscó por nombre en la corrida y si la fuente responde. */
type Busquedas = {
  hechas: Map<string, Promise<MedicineReference[]>>;
  fallosSeguidos: number;
};
type Indices = { padron: OfficialIndex; base: OfficialIndex };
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
  /** AlfaBeta no se pudo leer completa: se repite sólo las primeras veces. */
  private alfabetaFallo = false;
  private listasFallo = false;
  /** Corrida global en curso en este proceso. */
  private corridaEnCurso?: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly references: MedicineReferenceService,
    private readonly audit: AuditService,
    private readonly alfabeta: AlfaBetaService,
    private readonly catalog: MedicineCatalogService,
    private readonly listas: ListasPreciosService,
  ) {}

  onModuleInit() {
    // El comando de servidor arranca la app sin el temporizador.
    if (process.env.PRICE_REFRESH_SCHEDULER === "off") return;
    this.scheduleNextRun();
    this.programarRecuperacion(ESPERA_RECUPERACION_MS);
  }

  async onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
    if (this.timerExtra) clearTimeout(this.timerExtra);
    // Reinicio a mitad de una corrida: se cierra para que se repita apenas
    // arranque, sin esperar a darla por caída.
    if (this.corridaEnCurso)
      await this.prisma.priceRefreshRun
        .updateMany({
          where: { id: this.corridaEnCurso, status: "RUNNING" },
          data: {
            status: "FAILED",
            finishedAt: new Date(),
            message: "Se reinició el sistema durante la corrida.",
          },
        })
        .catch(() => undefined);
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

  /**
   * Corrida de las 09:00 y 17:00. Si falla el padrón o la base se repite a los
   * 15 minutos dos veces y después cada hora, hasta el próximo horario.
   */
  private async correrProgramada(intento = 0): Promise<void> {
    let fallo = false;
    this.padronFallo = false;
    this.alfabetaFallo = false;
    this.listasFallo = false;
    try {
      if ((await this.refreshAll(undefined, "SCHEDULED")).skipped) return;
    } catch (cause) {
      fallo = true;
      this.logger.error(
        "No se pudo completar la actualización programada de referencias.",
        cause instanceof Error ? cause.stack : undefined,
      );
    }
    if (
      !fallo &&
      !this.padronFallo &&
      !((this.alfabetaFallo || this.listasFallo) && intento < REINTENTOS)
    )
      return;
    const espera = intento < REINTENTOS ? REINTENTO_MS : REINTENTO_LARGO_MS;
    if (Date.now() + espera < nextArgentinaPriceRefresh().getTime()) {
      this.logger.warn(
        `La actualización de precios se repite en ${espera / 60_000} minutos (reintento ${intento + 1}).`,
      );
      if (this.timerExtra) clearTimeout(this.timerExtra);
      this.timerExtra = setTimeout(
        () => void this.correrProgramada(intento + 1),
        espera,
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
      if (global) this.corridaEnCurso = run.id;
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
      if (global) {
        this.running = false;
        this.corridaEnCurso = undefined;
      }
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

  /**
   * Primero el padrón oficial, que da el precio de casi todos los productos, y
   * se aplica enseguida. Recién después las fuentes secundarias: si una tarda,
   * se cae o devuelve cualquier cosa, los precios oficiales ya están puestos
   * (SISTEMA-165).
   */
  private async execute(runId: string, organizationId?: string) {
    const mensajes: string[] = [];
    let completa = true;
    let snapshotRows: number | undefined;
    if (!organizationId) {
      const download = await this.downloadOfficial(runId);
      if (download.message) mensajes.push(download.message);
      // Una fuente que falla no frena a las demás: la base conserva sus precios.
      const padron = download.payload
        ? await this.refreshPadron(download.payload)
        : { complete: false };
      if (padron.message) mensajes.push(padron.message);
      this.padronFallo = !padron.complete;
      completa = padron.complete;
      if (download.status === "ABORTED") {
        mensajes.push((await this.refreshSecundarias()).message);
        return {
          checked: 0,
          updated: 0,
          run: {
            status: "ABORTED",
            snapshotRows: download.rows,
            message: mensajes.join(" "),
          },
        };
      }
      // Sin filas, la corrida no cuenta como "padrón al día".
      if (padron.complete) snapshotRows = download.rows;
    }
    if (await this.isPaused()) {
      if (!organizationId) await this.refreshSecundarias();
      return {
        checked: 0,
        updated: 0,
        run: {
          status: "PAUSED",
          snapshotRows,
          message: "Aplicación automática de precios en pausa.",
        },
      };
    }
    // Un mismo remedio lo tienen muchas farmacias: se busca una sola vez por
    // vínculo distinto y la base lo aplica a todos sus productos (SISTEMA-138).
    const vinculos = await vinculosEnUso(this.prisma, organizationId);
    const checked = vinculos.reduce((suma, v) => suma + v.productos, 0);
    let indices = await this.indices();
    // Los que no toman el precio del padrón: se repasan sólo si una fuente
    // secundaria cambió la base.
    let repasar: VinculoConProductos[] = [];
    const primera = await this.actualizarVinculos(
      runId,
      vinculos.filter((vinculo) => vinculo.fuente !== "alfabeta"),
      indices,
      organizationId,
    );
    if (!organizationId) {
      const secundarias = await this.refreshSecundarias();
      mensajes.push(secundarias.message);
      completa &&= secundarias.complete;
      if (secundarias.cambio) {
        indices = await this.indices();
        repasar = primera.deSecundarias;
      }
    }
    const segunda = await this.actualizarVinculos(
      runId,
      [
        ...vinculos.filter((vinculo) => vinculo.fuente === "alfabeta"),
        ...repasar,
      ],
      indices,
      organizationId,
    );
    const updated = primera.updated + segunda.updated;
    const failed = primera.failed + segunda.failed;
    const sinFuente =
      (repasar.length ? 0 : primera.sinFuente) + segunda.sinFuente;
    if (sinFuente)
      mensajes.push(
        `${sinFuente} productos sin una fuente que los actualice conservan su último precio.`,
      );
    return {
      checked,
      updated,
      run: {
        status: completa && failed === 0 ? "SUCCEEDED" : "PARTIAL",
        snapshotRows,
        checked,
        updated,
        failed,
        message: mensajes.join(" ") || undefined,
      },
    };
  }

  private async indices(): Promise<Indices> {
    const padron = await this.prisma.medicineReferenceSnapshot.findMany({
      where: { source: "official" },
    });
    return {
      padron: officialIndex(padron.map(referenceFromSnapshot)),
      base: officialIndex(await this.catalog.references()),
    };
  }

  /** Busca el PVP de cada vínculo y lo aplica a todos sus productos. */
  private async actualizarVinculos(
    runId: string,
    vinculos: VinculoConProductos[],
    indices: Indices,
    organizationId?: string,
  ) {
    const deSecundarias: VinculoConProductos[] = [];
    let failed = 0;
    let sinFuente = 0;
    if (!vinculos.length)
      return { updated: 0, failed, sinFuente, deSecundarias };
    const revisado = new Date();
    const busquedas: Busquedas = { hechas: new Map(), fallosSeguidos: 0 };
    const precios: PrecioDeVinculo[] = [];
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
            indices,
            busquedas,
            runId,
            Boolean(organizationId),
          ),
        );
        // Sin precio nuevo desde esa fuente: el guardado no se vuelve a
        // aplicar, así no pisa el que haya cargado la farmacia.
        if (
          precio?.fuente === FUENTE_SIN_ACTUALIZACION ||
          (!precio && vinculo.fuente === FUENTE_SIN_ACTUALIZACION)
        ) {
          sinFuente += vinculo.productos;
          deSecundarias.push(vinculo);
        } else if (precio) {
          precios.push(precio);
          if (precio.fuente !== "official" && vinculo.fuente !== "alfabeta")
            deSecundarias.push(vinculo);
        } else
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
    // El padrón está en memoria; sólo AlfaBeta sale a internet, de a pocas
    // búsquedas simultáneas.
    await runLimited(tareas, LOOKUP_CONCURRENCY);
    const aplicado = await this.aplicar(runId, precios, organizationId);
    failed += aplicado.failed;
    const detalle = (cause: unknown) =>
      cause instanceof Error ? cause.message : "error desconocido";
    await marcarRevisados(this.prisma, precios, revisado, organizationId).catch(
      (cause: unknown) =>
        this.logger.warn(
          `No se pudo guardar la fecha de revisión: ${detalle(cause)}`,
        ),
    );
    await pasarDeFuente(this.prisma, precios, organizationId).catch(
      (cause: unknown) =>
        this.logger.warn(
          `No se pudo cambiar la fuente de los productos: ${detalle(cause)}`,
        ),
    );
    return { updated: aplicado.updated, failed, sinFuente, deSecundarias };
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

  // Pone al día la base de medicamentos con el padrón recién descargado.
  private async refreshPadron(
    payload: unknown[],
  ): Promise<{ message?: string; complete: boolean }> {
    try {
      const official = await this.catalog.refreshOfficial(payload);
      return {
        message: `Base de medicamentos: padrón ${official.updated}, nuevos ${official.created}, bajas ${official.delisted}.`,
        complete: true,
      };
    } catch (cause) {
      const detail =
        cause instanceof Error ? cause.message : "error desconocido";
      this.logger.warn(`No se pudo actualizar el padrón de la base: ${detail}`);
      return {
        message: `Base de medicamentos: padrón: error ${detail}.`,
        complete: false,
      };
    }
  }

  // Lo que el padrón no trae, desde AlfaBeta.
  private async refreshSecundarias(): Promise<{
    message: string;
    complete: boolean;
    /** Cambió la base: se repasan los productos que dependen de ella. */
    cambio: boolean;
  }> {
    const partes = [
      // La más al día va última: queda como fuente de lo que varias traen.
      await this.refreshLista("siafar"),
      await this.refreshLista("feb"),
      await this.refreshLista("ioma"),
      await this.refreshAlfaBeta(),
    ];
    return {
      message: partes.map((parte) => parte.message).join(" "),
      complete: partes.every((parte) => parte.complete),
      cambio: partes.some((parte) => parte.cambio),
    };
  }

  // Un pedido cada una, con todos los precios. Van antes que
  // AlfaBeta para gastar su cupo sólo en lo que falta.
  private async refreshLista(lista: Lista) {
    const { nombre } = LISTAS[lista];
    try {
      const result = await this.catalog.refreshLista(
        lista,
        await this.listas.leer(lista),
      );
      return {
        message: `${nombre}: ${result.filas} precios, ${result.confirmadas} medicamentos al día, ${result.cambiadas} cambiados, ${result.enlazadas} enlazados${result.agregadas ? `, ${result.agregadas} nuevos` : ""}${result.sospechosa ? " (respuesta sospechosa, no se aplicó nada)" : ""}.`,
        complete: !result.sospechosa,
        cambio: result.cambiadas > 0 || result.enlazadas > 0,
      };
    } catch (cause) {
      const detail =
        cause instanceof Error ? cause.message : "error desconocido";
      this.logger.warn(`No se pudo leer ${nombre}: ${detail}`);
      this.listasFallo = true;
      return {
        message: `${nombre}: error ${detail}`,
        complete: false,
        cambio: false,
      };
    }
  }

  private async refreshAlfaBeta() {
    try {
      const {
        alfabeta: result,
        alDia,
        probadas,
      } = await this.catalog.refreshLinkedSources();
      const listas = (Object.keys(LISTAS) as Lista[]).flatMap((lista) =>
        alDia[lista] ? [`${LISTAS[lista].nombre} ${alDia[lista]}`] : [],
      );
      this.alfabetaFallo =
        result.failedLinks > 0 || result.stopped || result.sospechosa;
      return {
        message: `AlfaBeta: ${result.links} fichas leídas, ${result.updated} precios cambiados, ${result.missing} sin la presentación, ${result.review} a revisar, ${result.failedLinks} fichas caídas, ${result.pendientes} con cambios para la próxima corrida (${result.enUsoSinLeer} en uso)${result.stopped ? " (fuente caída, se dejó de consultar)" : ""}${result.limite ? " (el sitio no admite más consultas por hoy; sigue mañana)" : ""}${result.sospechosa ? " (respuesta sospechosa, no se aplicó nada)" : ""}.${listas.length ? ` Listas al día hasta: ${listas.join(", ")}; ${probadas} precios corregidos con ellas.` : ""}`,
        complete: !this.alfabetaFallo,
        cambio: result.updated > 0 || result.vinculadas > 0 || probadas > 0,
      };
    } catch (cause) {
      const detail =
        cause instanceof Error ? cause.message : "error desconocido";
      this.logger.warn(`No se pudo actualizar la base: ${detail}`);
      this.alfabetaFallo = true;
      return {
        message: `AlfaBeta: error ${detail}.`,
        complete: false,
        cambio: false,
      };
    }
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
    indices: Indices,
    busquedas: Busquedas,
    runId: string,
    preferSnapshot: boolean,
  ): Promise<MedicineReference[]> {
    const { fuente: source, nombre: name } = vinculo;
    if (!name || !isReferenceSource(source)) return [];
    // La base propia manda. Lo que no está ahí sigue con su fuente de siempre.
    const fromCatalog = officialCandidates(indices.base, name, vinculo.codigo);
    if (this.findReference(vinculo, fromCatalog)) return fromCatalog;
    if (source === "official")
      return officialCandidates(indices.padron, name, vinculo.codigo);
    if (source === FUENTE_SIN_ACTUALIZACION || source === FUENTE_LISTAS)
      return [];
    // Un mismo medicamento se busca una sola vez en toda la corrida, aunque lo
    // tengan muchas farmacias.
    const key = normalized(name);
    let lookup = busquedas.hechas.get(key);
    if (!lookup) {
      lookup = this.lookup(name, runId, preferSnapshot, busquedas);
      busquedas.hechas.set(key, lookup);
    }
    return lookup;
  }

  // AlfaBeta sólo permite buscar por nombre. La corrida global la consulta y
  // guarda el resultado; la de una farmacia usa lo guardado y sólo sale a
  // internet si ese medicamento nunca se consultó.
  private async lookup(
    name: string,
    runId: string,
    preferSnapshot: boolean,
    busquedas: Busquedas,
  ): Promise<MedicineReference[]> {
    const source = "alfabeta";
    if (preferSnapshot) {
      const saved = await this.prisma.medicineReferenceSnapshot.findMany({
        where: { source, lookupKey: normalized(name) },
      });
      if (saved.length) return saved.map(referenceFromSnapshot);
    }
    if (busquedas.fallosSeguidos >= MAX_FALLOS_SEGUIDOS)
      throw new Error("AlfaBeta no responde; se dejó de consultar.");
    let references: MedicineReference[];
    try {
      references = await this.alfaBetaReferences(name);
      busquedas.fallosSeguidos = 0;
    } catch (cause) {
      busquedas.fallosSeguidos += 1;
      throw cause;
    }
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
    const delNombre = references.filter(
      (reference) => normalized(reference.name) === normalized(vinculo.nombre),
    );
    // AlfaBeta agrega "(VL)" a la presentación y la base no (SISTEMA-167).
    const conPresentacion = (texto: (presentacion: string) => string) =>
      delNombre.filter(
        (reference) =>
          normalized(texto(reference.presentation)) ===
          normalized(texto(vinculo.presentacion)),
      );
    const exactas = conPresentacion((presentacion) => presentacion);
    const iguales = exactas.length
      ? exactas
      : conPresentacion(sinCondicionDeVenta);
    // Un medicamento con varios códigos llega una vez por código: es el mismo.
    const distintos = new Set(
      iguales.map((reference) =>
        JSON.stringify([
          reference.source,
          normalized(reference.laboratory),
          normalized(reference.presentation),
          reference.priceMinor,
        ]),
      ),
    );
    return distintos.size === 1 ? iguales[0] : undefined;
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
    value === "alfabeta" ||
    value === FUENTE_LISTAS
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
