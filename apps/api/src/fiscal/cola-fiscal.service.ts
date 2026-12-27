import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PROCESO_AUTOMATICO } from "./actor-fiscal";
import {
  esperaTrasIntento,
  planificarCola,
  seguirConLaSerie,
  trabaLaSerie,
  type EstadoPendiente,
  type Pendiente,
} from "./cola-fiscal-plan";
import { EmisionFiscalService } from "./emision-fiscal.service";
import { productionIssuanceAvailable } from "./production-issuance";
import { SIN_CONFIRMAR, type Serie } from "./turno-de-numeracion";

const CADA_MS = 60_000;
/** Deja terminar el arranque de la API antes de la primera vuelta. */
const PRIMERA_VUELTA_MS = 20_000;
/** Una empresa con ARCA lenta no demora a las demás. */
const EMPRESAS_A_LA_VEZ = 4;
/** Tope por vuelta de cada empresa: la que tiene muchas no se lleva todo. */
const ENVIOS_POR_EMPRESA = 25;

export type ResumenCola = {
  intentados: number;
  autorizados: number;
  rechazados: number;
  sinConfirmar: number;
  fallidos: number;
};

const datosDeLaCola = {
  id: true,
  branchId: true,
  sourceSaleId: true,
  environment: true,
  issuerCuit: true,
  point: true,
  voucherType: true,
  status: true,
  retryCount: true,
  nextAttemptAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.FiscalDocumentSelect;
type Fila = Prisma.FiscalDocumentGetPayload<{ select: typeof datosDeLaCola }>;

const serieDe = ({
  environment,
  issuerCuit,
  point,
  voucherType,
}: Fila): Serie => ({ environment, issuerCuit, point, voucherType });

const pendiente = (fila: Fila): Pendiente => ({
  id: fila.id,
  serie: Object.values(serieDe(fila)).join(":"),
  estado: fila.status as EstadoPendiente,
  creado: fila.createdAt,
  actualizado: fila.updatedAt,
  proximoIntento: fila.nextAttemptAt,
});

/**
 * Cola fiscal (SISTEMA-61): envía sola a ARCA las facturas y notas de crédito
 * que quedaron en cola y concilia las que esperan confirmación. Así una venta
 * no depende de que alguien toque "Enviar factura pendiente", y las ventas
 * hechas sin internet se facturan al volver la conexión.
 *
 * Producción sólo corre con la emisión productiva habilitada. Las facturas de
 * ventas ya hechas se emiten aunque la farmacia esté bloqueada por falta de
 * pago. Se apaga con FISCAL_QUEUE_WORKER=off.
 */
@Injectable()
export class ColaFiscalService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("ColaFiscal");
  private timer: NodeJS.Timeout | undefined;
  private corriendo = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly emision: EmisionFiscalService,
  ) {}

  onModuleInit() {
    if (process.env.FISCAL_QUEUE_WORKER === "off") return;
    this.timer = setTimeout(() => void this.vuelta(), PRIMERA_VUELTA_MS);
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }

  private async vuelta() {
    try {
      const resumen = await this.procesarPendientes();
      if (resumen.intentados)
        this.logger.log(
          `Intentados ${resumen.intentados}: autorizados ${resumen.autorizados}, rechazados ${resumen.rechazados}, sin confirmar ${resumen.sinConfirmar}, con error ${resumen.fallidos}.`,
        );
    } catch (cause) {
      this.logger.error(
        "No se pudo revisar la cola fiscal.",
        cause instanceof Error ? cause.stack : undefined,
      );
    }
    this.timer = setTimeout(() => void this.vuelta(), CADA_MS);
  }

  /**
   * Una vuelta de la cola. `organizationId` la acota a una farmacia (tests);
   * `ahora` permite simular el reloj.
   */
  async procesarPendientes(
    opciones: { organizationId?: string; ahora?: () => number } = {},
  ): Promise<ResumenCola> {
    const resumen: ResumenCola = {
      intentados: 0,
      autorizados: 0,
      rechazados: 0,
      sinConfirmar: 0,
      fallidos: 0,
    };
    if (this.corriendo) return resumen;
    this.corriendo = true;
    try {
      const ahora = opciones.ahora ?? Date.now;
      const environment = {
        in: productionIssuanceAvailable()
          ? ["PRODUCTION", "HOMOLOGATION"]
          : ["HOMOLOGATION"],
      };
      const empresas = opciones.organizationId
        ? [opciones.organizationId]
        : await this.empresasConPendientes(environment, ahora());
      const atender = async () => {
        for (
          let organizationId = empresas.shift();
          organizationId;
          organizationId = empresas.shift()
        )
          try {
            await this.procesarEmpresa(
              { organizationId, environment },
              ahora,
              resumen,
            );
          } catch (cause) {
            this.logger.error(
              `No se pudo revisar la cola fiscal de ${organizationId}.`,
              cause instanceof Error ? cause.stack : undefined,
            );
          }
      };
      await Promise.all(Array.from({ length: EMPRESAS_A_LA_VEZ }, atender));
      return resumen;
    } finally {
      this.corriendo = false;
    }
  }

  /** Primero la que espera hace más tiempo. */
  private async empresasConPendientes(
    environment: { in: string[] },
    ahora: number,
  ) {
    const empresas = await this.prisma.fiscalDocument.groupBy({
      by: ["organizationId"],
      where: {
        environment,
        status: { in: ["QUEUED", "PENDING", "UNCERTAIN"] },
        ...this.leToca(ahora),
      },
      orderBy: { _min: { createdAt: "asc" } },
    });
    return empresas.map(({ organizationId }) => organizationId);
  }

  private leToca(ahora: number) {
    return {
      OR: [
        { nextAttemptAt: null },
        { nextAttemptAt: { lte: new Date(ahora) } },
      ],
    };
  }

  private async procesarEmpresa(
    {
      organizationId,
      environment,
    }: { organizationId: string; environment: { in: string[] } },
    ahora: () => number,
    resumen: ResumenCola,
  ) {
    const sinConfirmar = await this.prisma.fiscalDocument.findMany({
      where: {
        organizationId,
        environment,
        status: { in: SIN_CONFIRMAR },
      },
      select: datosDeLaCola,
      orderBy: { createdAt: "asc" },
    });
    // Lo que espera detrás de uno sin confirmar no ocupa lugar: así una serie
    // trabada no deja sin atender a las otras de la misma empresa.
    const trabadas = sinConfirmar.filter((fila) =>
      trabaLaSerie(pendiente(fila), ahora()),
    );
    const enCola = await this.prisma.fiscalDocument.findMany({
      where: {
        organizationId,
        environment,
        status: "QUEUED",
        sourceSale: { status: "COMPLETED" },
        ...this.leToca(ahora()),
        NOT: trabadas.map(serieDe),
      },
      select: datosDeLaCola,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: ENVIOS_POR_EMPRESA,
    });
    const filas = new Map(
      [...sinConfirmar, ...enCola].map((fila) => [fila.id, fila]),
    );
    let quedan = ENVIOS_POR_EMPRESA;
    for (const serie of planificarCola(
      [...filas.values()].map(pendiente),
      ahora(),
    )) {
      let fallosSeguidos = 0;
      for (const { id, estado: anterior } of serie) {
        if (!quedan--) return;
        resumen.intentados++;
        const fila = filas.get(id)!;
        const estado = await this.intentar(organizationId, fila, anterior);
        if (estado === "AUTHORIZED" || estado === "REJECTED") {
          if (estado === "AUTHORIZED") resumen.autorizados++;
          else resumen.rechazados++;
          fallosSeguidos = 0;
        } else {
          await this.esperar(fila, ahora());
          if (estado === "QUEUED") {
            resumen.fallidos++;
            fallosSeguidos++;
          } else resumen.sinConfirmar++;
        }
        if (!seguirConLaSerie(estado, fallosSeguidos)) break;
      }
    }
  }

  private async intentar(
    organizationId: string,
    fila: Fila,
    anterior: EstadoPendiente,
  ): Promise<string> {
    try {
      const { status } = await this.emision.process(
        PROCESO_AUTOMATICO,
        organizationId,
        fila.branchId,
        fila.sourceSaleId,
        fila.id,
      );
      return status;
    } catch (cause) {
      // El motivo queda en el comprobante; acá sólo se registra para
      // diagnóstico, sin datos de ARCA.
      this.logger.warn(
        `No se pudo procesar ${fila.id}: ${cause instanceof Error ? cause.message : "error"}`,
      );
      return anterior;
    }
  }

  /**
   * Anota cuándo volver a intentar. Va por SQL para no tocar `updatedAt`: de
   * esa fecha sale la espera de los comprobantes sin envío anotado.
   */
  private async esperar(fila: Fila, ahora: number) {
    const proximo = new Date(ahora + esperaTrasIntento(fila.retryCount));
    await this.prisma
      .$executeRaw`UPDATE "FiscalDocument" SET "retryCount" = "retryCount" + 1, "nextAttemptAt" = ${proximo} WHERE id = ${fila.id}::uuid AND status IN ('QUEUED','PENDING','UNCERTAIN')`;
  }
}
