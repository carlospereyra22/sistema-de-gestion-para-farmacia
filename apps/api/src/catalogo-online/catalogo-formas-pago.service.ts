import { BadRequestException, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { CatalogoOnlineService } from "./catalogo-online.service";
import {
  cuentasNuevas,
  FORMAS_CONFIGURABLES,
  formasDisponibles,
  motivoNoDisponible,
  type DatosDeTransferencia,
  type FormaConfigurable,
} from "./catalogo-formas-pago";
import {
  COLUMNAS_DE_PAGO,
  cuentasDeTransferencia,
  estadoMercadoPago,
} from "./formas-pago-estado";

type Db = Prisma.TransactionClient | PrismaService;

/** Lo que guarda Configuración → Formas de pago (SISTEMA-179). */
export type FormasDePagoNuevas = {
  cashEnabled: boolean;
  transferEnabled: boolean;
  cardEnabled: boolean;
  mercadoPagoEnabled: boolean;
  /** Las cuentas para transferir, en orden; reemplazan a las guardadas. */
  cuentas: {
    cbu?: string | null;
    alias?: string | null;
    titular?: string | null;
    cuit?: string | null;
    banco?: string | null;
    nota?: string | null;
  }[];
};

/**
 * Formas de pago del catálogo desde la gestión (SISTEMA-179): qué acepta la
 * farmacia y a qué cuentas le pueden transferir. Pide CATALOGO_ONLINE_MANAGE,
 * como el resto de la configuración.
 */
@Injectable()
export class CatalogoFormasPagoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gestion: CatalogoOnlineService,
  ) {}

  async leer(actorId: string, organizationId: string) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    return this.detalle(this.prisma, organizationId);
  }

  async guardar(
    actorId: string,
    organizationId: string,
    datos: FormasDePagoNuevas,
  ) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    const { cuentas, problema } = cuentasNuevas(
      datos.cuentas,
      datos.transferEnabled,
    );
    if (problema) throw new BadRequestException(problema);
    const interruptores = {
      cashEnabled: datos.cashEnabled,
      transferEnabled: datos.transferEnabled,
      cardEnabled: datos.cardEnabled,
      mercadoPagoEnabled: datos.mercadoPagoEnabled,
    };
    return this.prisma.$transaction(async (tx) => {
      // Una sola edición a la vez: dos personas guardando no se pisan a medias.
      const bloqueada = await tx.$queryRaw<
        { organizationId: string }[]
      >`SELECT "organizationId" FROM "CatalogSettings" WHERE "organizationId" = ${organizationId}::uuid FOR UPDATE`;
      if (!bloqueada.length)
        throw new BadRequestException(
          "Guardá primero la configuración del catálogo.",
        );
      const antes = {
        ...(await tx.catalogSettings.findUniqueOrThrow({
          where: { organizationId },
          select: COLUMNAS_DE_PAGO,
        })),
        cuentas: await cuentasDeTransferencia(tx, organizationId),
      };
      await tx.catalogSettings.update({
        where: { organizationId },
        data: interruptores,
      });
      // Las cuentas son configuración: se reemplazan (lo de antes queda en
      // la auditoría).
      await tx.catalogTransferAccount.deleteMany({ where: { organizationId } });
      if (cuentas.length)
        await tx.catalogTransferAccount.createMany({
          data: cuentas.map((cuenta, position) => ({
            organizationId,
            position,
            cbu: cuenta.cbu,
            alias: cuenta.alias,
            holder: cuenta.titular!,
            cuit: cuenta.cuit!,
            bank: cuenta.banco,
            note: cuenta.nota,
          })),
        });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogSettings",
          entityId: organizationId,
          action: "CATALOG_PAYMENT_METHODS_UPDATED",
          before: antes,
          after: { ...interruptores, cuentas },
        },
      });
      return this.detalle(tx, organizationId);
    });
  }

  /** Cada forma: si está prendida, si se ofrece y, si no, por qué. */
  private async detalle(db: Db, organizationId: string) {
    const [ajustes, cuentas, mercadoPago] = await Promise.all([
      db.catalogSettings.findUnique({
        where: { organizationId },
        select: { ...COLUMNAS_DE_PAGO, published: true, cardProvider: true },
      }),
      cuentasDeTransferencia(db, organizationId),
      estadoMercadoPago(db, organizationId),
    ]);
    const vacio: DatosDeTransferencia[] = [];
    if (!ajustes)
      return {
        configurado: false,
        publicado: false,
        formas: FORMAS_CONFIGURABLES.map((forma) => ({
          forma,
          prendida: false,
          disponible: false,
          motivo: null,
        })),
        disponibles: [] as FormaConfigurable[],
        cuentas: vacio,
        proveedorTarjeta: "MERCADO_PAGO",
        mercadoPago,
      };
    const reglas = { ...ajustes, cuentasDeTransferencia: cuentas.length };
    const disponibles = formasDisponibles(reglas, mercadoPago);
    const prendida: Record<FormaConfigurable, boolean> = {
      CASH: ajustes.cashEnabled,
      TRANSFER: ajustes.transferEnabled,
      CARD: ajustes.cardEnabled,
      MERCADO_PAGO: ajustes.mercadoPagoEnabled,
    };
    return {
      configurado: true,
      publicado: ajustes.published,
      formas: FORMAS_CONFIGURABLES.map((forma) => ({
        forma,
        prendida: prendida[forma],
        disponible: disponibles.includes(forma),
        motivo: prendida[forma]
          ? motivoNoDisponible(forma, reglas, mercadoPago)
          : null,
      })),
      disponibles,
      cuentas,
      proveedorTarjeta: ajustes.cardProvider,
      mercadoPago,
    };
  }
}
