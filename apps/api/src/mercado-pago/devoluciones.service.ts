import { HttpException, Injectable, Logger } from "@nestjs/common";
import type { MercadoPagoDevolucion } from "@prisma/client";

import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { MercadoPagoConexionService } from "./conexion.service";
import { MercadoPagoCliente, MercadoPagoError } from "./mercado-pago-cliente";
import { MercadoPagoLiquidacionesService } from "./liquidaciones.service";
import { esperaDeDevolucionMs, importeDeMp, type OrdenMp } from "./reglas";

type Resultado =
  | { estado: "HECHA"; refundId?: string; detalle: null }
  | { estado: "PENDIENTE" | "RECHAZADA"; detalle: string };

/**
 * Devuelve la plata por Mercado Pago (SISTEMA-136). La devolución ya está
 * anotada en la base: acá sólo se la pide, se guarda qué pasó y, si Mercado Pago
 * no contesta, queda pendiente para que la reintente el worker.
 */
@Injectable()
export class MercadoPagoDevolucionesService {
  private readonly logger = new Logger("MercadoPagoDevoluciones");

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly conexion: MercadoPagoConexionService,
    private readonly cliente: MercadoPagoCliente,
    private readonly liquidaciones: MercadoPagoLiquidacionesService,
  ) {}

  /**
   * Igual que procesar, pero sin fallar nunca: la anulación o la nota de crédito
   * ya están registradas y no se puede decir que no se hicieron.
   */
  async procesarSinFallar(id: string): Promise<MercadoPagoDevolucion | null> {
    try {
      return await this.procesar(id);
    } catch (causa) {
      this.logger.error(
        `No se pudo procesar la devolución ${id}. La reintenta el worker.`,
        causa instanceof Error ? causa.stack : undefined,
      );
      return null;
    }
  }

  async procesar(id: string): Promise<MercadoPagoDevolucion | null> {
    const ahora = new Date();
    const actual = await this.prisma.mercadoPagoDevolucion.findUnique({
      where: { id },
      include: { cobro: { include: { devoluciones: true } } },
    });
    if (!actual || actual.estado !== "PENDIENTE") return actual;
    // Reserva el intento: con dos copias de la API y el worker, va uno solo.
    const intentos = actual.intentos + 1;
    const { count } = await this.prisma.mercadoPagoDevolucion.updateMany({
      where: {
        id,
        estado: "PENDIENTE",
        intentos: actual.intentos,
        proximoIntentoAt: { lte: ahora },
      },
      data: {
        intentos,
        proximoIntentoAt: new Date(
          ahora.getTime() + esperaDeDevolucionMs(intentos),
        ),
      },
    });
    if (!count) return actual;
    const resultado = await this.pedir(actual);
    // Mercado Pago devuelve también su comisión: la liquidación se vuelve a
    // mirar (SISTEMA-179).
    if (resultado.estado === "HECHA")
      await this.liquidaciones.mirarDeNuevo("QR", actual.cobroId);
    return this.prisma.$transaction(async (tx) => {
      const devolucion = await tx.mercadoPagoDevolucion.update({
        where: { id },
        data: resultado,
      });
      if (resultado.estado !== "PENDIENTE")
        await this.audit.recordInTransaction(tx, {
          organizationId: actual.organizationId,
          branchId: actual.branchId,
          actorId: actual.actorId,
          entityType: "MERCADO_PAGO",
          entityId: actual.cobroId,
          action:
            resultado.estado === "HECHA"
              ? "DEVOLUCION_HECHA"
              : "DEVOLUCION_RECHAZADA",
          after: {
            devolucionId: id,
            saleId: actual.saleId,
            amountMinor: actual.amountMinor.toString(),
            detalle: resultado.detalle,
          },
        });
      return devolucion;
    });
  }

  private async pedir(
    devolucion: MercadoPagoDevolucion & {
      cobro: {
        mpUserId: string;
        orderId: string | null;
        paymentId: string | null;
        devoluciones: MercadoPagoDevolucion[];
      };
    },
  ): Promise<Resultado> {
    const { cobro } = devolucion;
    const { orderId, paymentId } = cobro;
    if (!orderId || !paymentId)
      return {
        estado: "RECHAZADA",
        detalle: "El cobro no tiene un pago para devolver.",
      };
    const conocidas = new Set(
      cobro.devoluciones.map(({ refundId }) => refundId).filter(Boolean),
    );
    const propia = (orden: OrdenMp) =>
      orden.transactions?.refunds?.find(
        (refund) =>
          !conocidas.has(refund.id) &&
          importeDeMp(refund.amount) === devolucion.amountMinor,
      );
    try {
      return await this.conexion.conCuenta(
        devolucion.organizationId,
        async (token, mpUserId): Promise<Resultado> => {
          if (mpUserId !== cobro.mpUserId)
            return {
              estado: "RECHAZADA",
              detalle:
                "El cobro se hizo con otra cuenta de Mercado Pago. Devolvelo desde esa cuenta.",
            };
          // Un intento anterior pudo haberse hecho sin que llegara la respuesta.
          if (devolucion.intentos > 0) {
            const previa = propia(await this.cliente.orden(token, orderId));
            if (previa)
              return { estado: "HECHA", refundId: previa.id, detalle: null };
          }
          const orden = await this.cliente.devolver(token, {
            id: devolucion.id,
            orderId,
            paymentId,
            amountMinor: devolucion.amountMinor,
          });
          return {
            estado: "HECHA",
            refundId: propia(orden)?.id,
            detalle: null,
          };
        },
      );
    } catch (causa) {
      const conocida =
        causa instanceof MercadoPagoError || causa instanceof HttpException;
      if (!conocida)
        this.logger.error(
          `No se pudo procesar la devolución ${devolucion.id}.`,
          causa instanceof Error ? causa.stack : undefined,
        );
      return {
        estado:
          causa instanceof MercadoPagoError && !causa.incierto
            ? "RECHAZADA"
            : "PENDIENTE",
        detalle: conocida
          ? causa.message.slice(0, 300)
          : "Error interno. Se vuelve a intentar.",
      };
    }
  }

  async procesarPendientes(ahora = new Date()): Promise<number> {
    const pendientes = await this.prisma.mercadoPagoDevolucion.findMany({
      where: { estado: "PENDIENTE", proximoIntentoAt: { lte: ahora } },
      select: { id: true },
      orderBy: { proximoIntentoAt: "asc" },
      take: 50,
    });
    for (const { id } of pendientes) await this.procesarSinFallar(id);
    return pendientes.length;
  }
}
