import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { fechaArgentina } from "../parties/ficha-cliente";
import type {
  CambioDeSeguimientoDto,
  NuevoSeguimientoDto,
} from "./seguimientos.dto";

const comoFecha = (dia: string) => new Date(`${dia}T00:00:00Z`);
const comoDia = (fecha: Date) => fecha.toISOString().slice(0, 10);

/**
 * Seguimientos de clientes (SISTEMA-163): la farmacia marca un producto que
 * el cliente toma cada tantos días, para tenerlo en stock y avisarle (a mano
 * o solo, por WhatsApp) cuando le toca. Con mensaje propio o el general. Cargarlos y cambiarlos pide PARTY_MANAGE, como editar el cliente.
 * Terminar uno no lo borra: queda en la auditoría y deja de mostrarse.
 */
@Injectable()
export class SeguimientosService {
  constructor(private readonly prisma: PrismaService) {}

  private async quien(actorId: string, organizationId: string) {
    const miembro = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    if (!miembro?.active)
      throw new ForbiddenException("No tenés acceso a esta organización.");
    const puede = miembro.roles.some(({ role }) =>
      role.permissions.some(
        ({ permission }) => permission.code === "PARTY_MANAGE",
      ),
    );
    if (!puede)
      throw new ForbiddenException(
        "No tenés permiso para cambiar los seguimientos de clientes. Pedíselo al dueño de la farmacia.",
      );
    return miembro.displayName ?? "Usuario";
  }

  private validarFechas(startsOn: string, endsOn: string | null) {
    if (Number.isNaN(Date.parse(`${startsOn}T00:00:00Z`)))
      throw new BadRequestException("La fecha de inicio no es válida.");
    if (endsOn && Number.isNaN(Date.parse(`${endsOn}T00:00:00Z`)))
      throw new BadRequestException("La fecha de fin no es válida.");
    if (endsOn && endsOn < startsOn)
      throw new BadRequestException(
        "El tratamiento no puede terminar antes de empezar.",
      );
  }

  async crear(
    actorId: string,
    organizationId: string,
    customerId: string,
    datos: NuevoSeguimientoDto,
  ) {
    const nombre = await this.quien(actorId, organizationId);
    const startsOn = datos.startsOn ?? fechaArgentina(new Date());
    const endsOn = datos.endsOn ?? null;
    this.validarFechas(startsOn, endsOn);
    const [cliente, producto] = await Promise.all([
      this.prisma.customer.findFirst({
        where: { id: customerId, organizationId, active: true },
        select: { id: true },
      }),
      this.prisma.product.findFirst({
        where: { id: datos.productId, organizationId },
        select: { id: true, name: true },
      }),
    ]);
    if (!cliente) throw new NotFoundException("Cliente no disponible.");
    if (!producto) throw new NotFoundException("Producto no disponible.");
    try {
      return await this.prisma.$transaction(async (tx) => {
        const creado = await tx.customerFollowUp.create({
          data: {
            organizationId,
            customerId,
            productId: producto.id,
            everyDays: datos.everyDays,
            quantity: datos.quantity ?? 1,
            startsOn: comoFecha(startsOn),
            endsOn: endsOn ? comoFecha(endsOn) : null,
            notes: datos.notes?.trim() || null,
            message: datos.message?.trim() || null,
            autoNotify: datos.autoNotify ?? false,
            createdById: actorId,
            createdByName: nombre.slice(0, 160),
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorId,
            entityType: "CustomerFollowUp",
            entityId: creado.id,
            action: "FOLLOW_UP_CREATED",
            after: {
              customerId,
              productId: producto.id,
              productName: producto.name,
              everyDays: creado.everyDays,
              quantity: creado.quantity,
              startsOn,
              endsOn,
              message: creado.message,
              autoNotify: creado.autoNotify,
            },
          },
        });
        return { id: creado.id };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          "Ya tiene un seguimiento de ese producto: cambiá el que está.",
        );
      throw error;
    }
  }

  private async activo(organizationId: string, customerId: string, id: string) {
    const seguimiento = await this.prisma.customerFollowUp.findFirst({
      where: { id, organizationId, customerId, active: true },
    });
    if (!seguimiento)
      throw new NotFoundException("Ese seguimiento ya no está.");
    return seguimiento;
  }

  async cambiar(
    actorId: string,
    organizationId: string,
    customerId: string,
    id: string,
    datos: CambioDeSeguimientoDto,
  ) {
    await this.quien(actorId, organizationId);
    const antes = await this.activo(organizationId, customerId, id);
    const startsOn = datos.startsOn ?? comoDia(antes.startsOn);
    const endsOn =
      datos.endsOn === undefined
        ? antes.endsOn
          ? comoDia(antes.endsOn)
          : null
        : datos.endsOn;
    this.validarFechas(startsOn, endsOn);
    await this.prisma.$transaction(async (tx) => {
      const despues = await tx.customerFollowUp.update({
        where: { id },
        data: {
          everyDays: datos.everyDays ?? antes.everyDays,
          quantity: datos.quantity ?? antes.quantity,
          startsOn: comoFecha(startsOn),
          endsOn: endsOn ? comoFecha(endsOn) : null,
          notes:
            datos.notes === undefined
              ? antes.notes
              : datos.notes?.trim() || null,
          message:
            datos.message === undefined
              ? antes.message
              : datos.message?.trim() || null,
          autoNotify: datos.autoNotify ?? antes.autoNotify,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CustomerFollowUp",
          entityId: id,
          action: "FOLLOW_UP_UPDATED",
          before: {
            everyDays: antes.everyDays,
            quantity: antes.quantity,
            startsOn: comoDia(antes.startsOn),
            endsOn: antes.endsOn ? comoDia(antes.endsOn) : null,
            notes: antes.notes,
            message: antes.message,
            autoNotify: antes.autoNotify,
          },
          after: {
            everyDays: despues.everyDays,
            quantity: despues.quantity,
            startsOn,
            endsOn,
            notes: despues.notes,
            message: despues.message,
            autoNotify: despues.autoNotify,
          },
        },
      });
    });
    return { id };
  }

  async terminar(
    actorId: string,
    organizationId: string,
    customerId: string,
    id: string,
  ) {
    await this.quien(actorId, organizationId);
    await this.activo(organizationId, customerId, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.customerFollowUp.update({
        where: { id },
        data: { active: false, endedAt: new Date(), endedById: actorId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CustomerFollowUp",
          entityId: id,
          action: "FOLLOW_UP_ENDED",
        },
      });
    });
    return { id };
  }
}
