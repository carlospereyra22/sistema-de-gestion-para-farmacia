import { BadRequestException, Injectable, Optional } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

import { CobrosOnlineService } from "../cobros-online/cobros-online.service";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogoOnlineService } from "./catalogo-online.service";
import {
  cuentasNuevas,
  FORMAS_CONFIGURABLES,
  formasDisponibles,
  motivoNoDisponible,
  PRENDIDA,
  problemaDelEfectivo,
  type DatosDeTransferencia,
  type FormaConfigurable,
} from "./catalogo-formas-pago";
import {
  COLUMNAS_DE_PAGO,
  cuentasDeCobro,
  cuentasDeTransferencia,
} from "./formas-pago-estado";

type Db = Prisma.TransactionClient | PrismaService;

/** Lo que guarda Configuración → Formas de pago (SISTEMA-179). */
export type FormasDePagoNuevas = {
  cashEnabled: boolean;
  /**
   * En qué entregas vale el efectivo (SISTEMA-182). Sin mandar, quedan como
   * estaban.
   */
  cashDeliveryEnabled?: boolean;
  cashPickupEnabled?: boolean;
  transferEnabled: boolean;
  cardEnabled: boolean;
  mercadoPagoEnabled: boolean;
  /** MODO (SISTEMA-225). Sin mandar, queda como estaba. */
  modoEnabled?: boolean;
  /**
   * Cuotas y financiación (SISTEMA-179): tope de cuotas (null = las que
   * cotice el proveedor) y qué tarjetas se aceptan. Sin mandar, quedan igual.
   */
  cardMaxInstallments?: number | null;
  cardCreditEnabled?: boolean;
  cardDebitEnabled?: boolean;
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
    /** Cobros online (SISTEMA-179): estado del proveedor y cuotas. */
    @Optional() private readonly cobros?: CobrosOnlineService,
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
    if (datos.cardCreditEnabled === false && datos.cardDebitEnabled === false)
      throw new BadRequestException(
        "Aceptá al menos tarjetas de crédito o de débito.",
      );
    const interruptores = {
      cashEnabled: datos.cashEnabled,
      ...(datos.cashDeliveryEnabled !== undefined
        ? { cashDeliveryEnabled: datos.cashDeliveryEnabled }
        : {}),
      ...(datos.cashPickupEnabled !== undefined
        ? { cashPickupEnabled: datos.cashPickupEnabled }
        : {}),
      transferEnabled: datos.transferEnabled,
      cardEnabled: datos.cardEnabled,
      mercadoPagoEnabled: datos.mercadoPagoEnabled,
      ...(datos.modoEnabled !== undefined
        ? { modoEnabled: datos.modoEnabled }
        : {}),
      ...(datos.cardMaxInstallments !== undefined
        ? { cardMaxInstallments: datos.cardMaxInstallments }
        : {}),
      ...(datos.cardCreditEnabled !== undefined
        ? { cardCreditEnabled: datos.cardCreditEnabled }
        : {}),
      ...(datos.cardDebitEnabled !== undefined
        ? { cardDebitEnabled: datos.cardDebitEnabled }
        : {}),
    };
    return this.prisma.$transaction(async (tx) => {
      // Una sola edición a la vez: dos personas guardando no se pisan a medias.
      const bloqueada = await tx.$queryRaw<
        { organizationId: string }[]
      >`SELECT "organizationId" FROM "CatalogSettings" WHERE "organizationId" = ${organizationId}::uuid FOR UPDATE`;
      if (!bloqueada.length)
        throw new BadRequestException(
          "Guardá primero la configuración de la tienda.",
        );
      const antes = {
        ...(await tx.catalogSettings.findUniqueOrThrow({
          where: { organizationId },
          select: {
            ...COLUMNAS_DE_PAGO,
            cardMaxInstallments: true,
            cardCreditEnabled: true,
            cardDebitEnabled: true,
          },
        })),
        cuentas: await cuentasDeTransferencia(tx, organizationId),
      };
      // El efectivo tiene que valer en alguna entrega (SISTEMA-182), con lo
      // que se manda o lo que ya estaba guardado.
      const efectivo = problemaDelEfectivo(datos.cashEnabled, {
        cashDeliveryEnabled:
          datos.cashDeliveryEnabled ?? antes.cashDeliveryEnabled,
        cashPickupEnabled: datos.cashPickupEnabled ?? antes.cashPickupEnabled,
      });
      if (efectivo) throw new BadRequestException(efectivo);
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

  /**
   * «Verificar configuración» de cuotas (SISTEMA-179): pregunta al proveedor
   * qué planes tiene activos hoy la cuenta y lo guarda con la fecha. No
   * cambia nada en el proveedor ni cobra nada.
   */
  async verificarCuotas(actorId: string, organizationId: string) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    const ajustes = await this.prisma.catalogSettings.findUnique({
      where: { organizationId },
      select: { cardProvider: true },
    });
    if (!ajustes || !this.cobros)
      throw new BadRequestException(
        "Guardá primero la configuración de la tienda.",
      );
    const marcas = await this.cobros.verificarCuotas(
      organizationId,
      ajustes.cardProvider,
    );
    const verificacion = {
      at: new Date().toISOString(),
      proveedor: ajustes.cardProvider,
      marcas,
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.catalogSettings.update({
        where: { organizationId },
        data: { installmentsCheck: verificacion },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogSettings",
          entityId: organizationId,
          action: "CATALOG_INSTALLMENTS_CHECKED",
          after: {
            proveedor: ajustes.cardProvider,
            sinInteres: marcas.flatMap((m) =>
              m.planes
                .filter((p) => p.sinInteres && p.cuotas > 1)
                .map((p) => `${m.marca} ${p.cuotas}`),
            ),
          },
        },
      });
    });
    return this.detalle(this.prisma, organizationId);
  }

  /** Cada forma: si está prendida, si se ofrece y, si no, por qué. */
  private async detalle(db: Db, organizationId: string) {
    const [ajustes, cuentas, deCobro, proveedores] = await Promise.all([
      db.catalogSettings.findUnique({
        where: { organizationId },
        select: {
          ...COLUMNAS_DE_PAGO,
          published: true,
          cardProvider: true,
          cardMaxInstallments: true,
          cardCreditEnabled: true,
          cardDebitEnabled: true,
          installmentsCheck: true,
        },
      }),
      cuentasDeTransferencia(db, organizationId),
      cuentasDeCobro(db, organizationId),
      this.cobros?.estados(organizationId) ?? Promise.resolve([]),
    ]);
    const { mercadoPago } = deCobro;
    // MODO aparece sólo si la plataforma la habilitó (o quedó prendida de
    // antes): a las demás empresas no les suma una opción que no pueden usar.
    const visibles = FORMAS_CONFIGURABLES.filter(
      (forma) =>
        forma !== "MODO" || deCobro.modo.habilitado || ajustes?.modoEnabled,
    );
    const vacio: DatosDeTransferencia[] = [];
    if (!ajustes)
      return {
        configurado: false,
        publicado: false,
        formas: visibles.map((forma) => ({
          forma,
          prendida: false,
          disponible: false,
          motivo: null,
        })),
        disponibles: [] as FormaConfigurable[],
        cuentas: vacio,
        proveedorTarjeta: "MERCADO_PAGO",
        mercadoPago,
        proveedores,
        cuotas: {
          maximo: null,
          credito: true,
          debito: true,
          verificacion: null,
        },
        efectivo: { envio: true, retiro: true },
      };
    const reglas = { ...ajustes, cuentasDeTransferencia: cuentas.length };
    const disponibles = formasDisponibles(reglas, deCobro);
    return {
      configurado: true,
      publicado: ajustes.published,
      formas: visibles.map((forma) => ({
        forma,
        prendida: ajustes[PRENDIDA[forma]],
        disponible: disponibles.includes(forma),
        motivo: ajustes[PRENDIDA[forma]]
          ? motivoNoDisponible(forma, reglas, deCobro)
          : null,
      })),
      disponibles,
      cuentas,
      proveedorTarjeta: ajustes.cardProvider,
      mercadoPago,
      // Conexiones de cobro online con su estado y lo que falta (SISTEMA-179).
      proveedores,
      cuotas: {
        maximo: ajustes.cardMaxInstallments,
        credito: ajustes.cardCreditEnabled,
        debito: ajustes.cardDebitEnabled,
        // Lo que el proveedor tenía activo la última vez que se verificó.
        verificacion: ajustes.installmentsCheck,
      },
      // En qué entregas vale el efectivo (SISTEMA-182).
      efectivo: {
        envio: ajustes.cashDeliveryEnabled,
        retiro: ajustes.cashPickupEnabled,
      },
    };
  }
}
