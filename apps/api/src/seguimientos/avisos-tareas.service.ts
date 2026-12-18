import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { estadoDelSeguimiento, fechaArgentina } from "../parties/ficha-cliente";
import { PrismaService } from "../prisma/prisma.service";
import { nombreDeLaFarmacia } from "./acceso";
import { ultimasCompras } from "./panel.service";
import {
  armarMensaje,
  DIAS_MAXIMOS_DE_ATRASO,
  horaArgentina,
  numeroDeWhatsapp,
  tocaAvisar,
} from "./reglas";
import { WhatsappError } from "./whatsapp-cliente";
import { WhatsappService } from "./whatsapp.service";

const CADA_MS = 10 * 60_000;
const PRIMERA_VUELTA_MS = 40_000;
/** Un envío que quedó "enviando" más que esto se da por incierto. */
const COLGADO_MS = 15 * 60_000;
/** Avisos por farmacia en cada vuelta: Meta limita los envíos por segundo. */
const POR_VUELTA = 40;
const INTENTOS = 3;
/** Después de esta hora no sale nada: no se escribe de noche. */
const ULTIMA_HORA = 21;

const comoDia = (fecha: Date) => fecha.toISOString().slice(0, 10);

/**
 * Avisos automáticos de los seguimientos (SISTEMA-163). Cada 10 minutos,
 * desde la hora que eligió cada farmacia, manda por WhatsApp Business el
 * mensaje a los clientes que aceptaron y a los que les toca. Corre sólo en
 * el worker (SEGUIMIENTOS_WORKER=off la apaga). Con dos procesos, el índice
 * único (seguimiento, fecha) hace que cada aviso salga una sola vez; si no
 * sabemos si salió, no se repite.
 */
@Injectable()
export class AvisosTareasService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("SeguimientosAvisos");
  private timer: NodeJS.Timeout | undefined;
  private apagada = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
  ) {}

  onModuleInit() {
    if (process.env.SEGUIMIENTOS_WORKER === "off") return;
    this.timer = setTimeout(() => void this.vuelta(), PRIMERA_VUELTA_MS);
  }

  onModuleDestroy() {
    this.apagada = true;
    if (this.timer) clearTimeout(this.timer);
  }

  private async vuelta() {
    try {
      await this.procesar(new Date());
    } catch (causa) {
      this.logger.error(
        "No se pudieron revisar los avisos de seguimientos.",
        causa instanceof Error ? causa.stack : undefined,
      );
    }
    if (!this.apagada)
      this.timer = setTimeout(() => void this.vuelta(), CADA_MS);
  }

  /** Una vuelta completa. Devuelve cuántos avisos intentó mandar. */
  async procesar(ahora: Date) {
    await this.prisma.customerFollowUpNotice.updateMany({
      where: {
        status: "ENVIANDO",
        updatedAt: { lt: new Date(ahora.getTime() - COLGADO_MS) },
      },
      data: {
        status: "INCIERTO",
        error: "Se cortó mientras se enviaba: puede que haya salido.",
      },
    });
    const hora = horaArgentina(ahora);
    if (hora >= ULTIMA_HORA) return 0;
    const farmacias = await this.prisma.whatsappConfig.findMany({
      where: { autoEnabled: true, sendHour: { lte: hora } },
      select: { organizationId: true, daysBefore: true, defaultMessage: true },
    });
    let intentos = 0;
    for (const farmacia of farmacias)
      try {
        intentos += await this.reintentar(farmacia.organizationId, ahora);
        intentos += await this.nuevos(farmacia, ahora);
      } catch (causa) {
        this.logger.error(
          `No se pudieron mandar los avisos de la farmacia ${farmacia.organizationId}.`,
          causa instanceof Error ? causa.stack : undefined,
        );
      }
    return intentos;
  }

  private async nuevos(
    farmacia: {
      organizationId: string;
      daysBefore: number;
      defaultMessage: string;
    },
    ahora: Date,
  ) {
    const { organizationId } = farmacia;
    const lista = await this.prisma.customerFollowUp.findMany({
      where: {
        organizationId,
        active: true,
        autoNotify: true,
        customer: { active: true, billingPhone: { not: null } },
      },
      include: {
        customer: { select: { name: true, billingPhone: true } },
        product: { select: { name: true } },
      },
      take: 5000,
    });
    if (!lista.length) return 0;
    const desde = new Date(
      Date.parse(`${fechaArgentina(ahora)}T00:00:00Z`) -
        (DIAS_MAXIMOS_DE_ATRASO + 1) * 86_400_000,
    );
    const [ultimas, avisos, nombre] = await Promise.all([
      ultimasCompras(this.prisma, organizationId, lista),
      this.prisma.customerFollowUpNotice.findMany({
        where: {
          followUpId: { in: lista.map((s) => s.id) },
          dueOn: { gte: desde },
          status: { not: "FALLIDO" },
        },
        select: { followUpId: true, dueOn: true },
      }),
      nombreDeLaFarmacia(this.prisma, organizationId),
    ]);
    const yaAvisados = new Set(
      avisos.map((a) => `${a.followUpId}:${comoDia(a.dueOn)}`),
    );
    let intentos = 0;
    for (const s of lista) {
      if (intentos >= POR_VUELTA || this.apagada) break;
      const para = numeroDeWhatsapp(s.customer.billingPhone);
      if (!para) continue;
      const estado = estadoDelSeguimiento(
        {
          startsOn: comoDia(s.startsOn),
          endsOn: s.endsOn ? comoDia(s.endsOn) : null,
          everyDays: s.everyDays,
          ultimaCompra: ultimas.get(`${s.customerId}:${s.productId}`) ?? null,
        },
        ahora,
      );
      if (!estado.proxima || !tocaAvisar(estado, farmacia.daysBefore)) continue;
      if (yaAvisados.has(`${s.id}:${estado.proxima}`)) continue;
      const mensaje = armarMensaje(s.message ?? farmacia.defaultMessage, {
        cliente: s.customer.name,
        producto: s.product.name,
        farmacia: nombre,
        fecha: estado.proxima,
      });
      let aviso: { id: string };
      try {
        aviso = await this.prisma.customerFollowUpNotice.create({
          data: {
            organizationId,
            followUpId: s.id,
            customerId: s.customerId,
            dueOn: new Date(`${estado.proxima}T00:00:00Z`),
            channel: "AUTOMATICO",
            status: "ENVIANDO",
            phone: (s.customer.billingPhone ?? "").slice(0, 40),
            message: mensaje.slice(0, 1000),
            attempts: 1,
          },
          select: { id: true },
        });
      } catch (causa) {
        // Otra copia ya lo tomó.
        if (
          causa instanceof Prisma.PrismaClientKnownRequestError &&
          causa.code === "P2002"
        )
          continue;
        throw causa;
      }
      intentos += 1;
      await this.mandar(organizationId, aviso.id, para, mensaje, 1);
    }
    return intentos;
  }

  /** Los automáticos que fallaron por una demora de Meta, hasta 3 veces. */
  private async reintentar(organizationId: string, ahora: Date) {
    const fallidos = await this.prisma.customerFollowUpNotice.findMany({
      where: {
        organizationId,
        channel: "AUTOMATICO",
        status: "FALLIDO",
        attempts: { lt: INTENTOS },
        updatedAt: { lt: new Date(ahora.getTime() - COLGADO_MS) },
        followUp: { active: true },
      },
      take: POR_VUELTA,
    });
    let intentos = 0;
    for (const aviso of fallidos) {
      const para = numeroDeWhatsapp(aviso.phone);
      if (!para) continue;
      // Sólo una copia lo toma.
      const tomado = await this.prisma.customerFollowUpNotice.updateMany({
        where: { id: aviso.id, status: "FALLIDO", attempts: aviso.attempts },
        data: { status: "ENVIANDO", attempts: { increment: 1 } },
      });
      if (!tomado.count) continue;
      intentos += 1;
      await this.mandar(
        organizationId,
        aviso.id,
        para,
        aviso.message,
        aviso.attempts + 1,
      );
    }
    return intentos;
  }

  private async mandar(
    organizationId: string,
    avisoId: string,
    para: string,
    mensaje: string,
    intento: number,
  ) {
    try {
      const externalId = await this.whatsapp.enviar(
        organizationId,
        para,
        mensaje,
      );
      await this.prisma.customerFollowUpNotice.update({
        where: { id: avisoId },
        data: {
          status: "ENVIADO",
          externalId,
          sentAt: new Date(),
          error: null,
        },
      });
    } catch (causa) {
      const error = causa instanceof WhatsappError ? causa : undefined;
      await this.prisma.customerFollowUpNotice.update({
        where: { id: avisoId },
        data: {
          status: error?.incierto ? "INCIERTO" : "FALLIDO",
          error: (causa instanceof Error ? causa.message : "Error").slice(
            0,
            300,
          ),
          // Lo que Meta rechaza por el contenido o la cuenta no se reintenta.
          ...(error?.reintentable
            ? {}
            : { attempts: Math.max(intento, INTENTOS) }),
        },
      });
    }
  }
}
