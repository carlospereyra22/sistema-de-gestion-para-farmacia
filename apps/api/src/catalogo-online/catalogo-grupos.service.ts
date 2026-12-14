import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { nombreDeGrupo } from "../parties/grupos-clientes";
import { CatalogoOnlineService } from "./catalogo-online.service";

const PERMISO = ["CATALOGO_ONLINE_MANAGE"] as const;

/**
 * Grupos de clientes (SISTEMA-127, de DRO-30 de la droguería): "Clientes del
 * barrio", "Obras sociales". Se arman desde Usuarios del portal; el grupo es
 * del cliente y vale para todos sus usuarios. Los banners de la vitrina se
 * dirigen a uno o varios grupos (vacío = todos).
 */
@Injectable()
export class CatalogoGruposService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoOnlineService,
  ) {}

  /** Los grupos activos, con cuántos clientes tiene cada uno. */
  async listar(actorId: string, organizationId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const grupos = await this.prisma.customerGroup.findMany({
      where: { organizationId, active: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        _count: { select: { customers: { where: { active: true } } } },
      },
    });
    return grupos.map((g) => ({
      id: g.id,
      name: g.name,
      clientes: g._count.customers,
    }));
  }

  /** Crea un grupo; si hubo uno con ese nombre dado de baja, lo recupera. */
  async crear(actorId: string, organizationId: string, nombre: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const name = nombreDeGrupo(nombre);
    const grupo = await this.prisma.$transaction(async (tx) => {
      const igual = await tx.customerGroup.findFirst({
        where: { organizationId, name: { equals: name, mode: "insensitive" } },
      });
      if (igual?.active)
        throw new ConflictException("Ya existe un grupo con ese nombre.");
      const guardado = igual
        ? await tx.customerGroup.update({
            where: { id: igual.id },
            data: { active: true, name },
          })
        : await tx.customerGroup.create({ data: { organizationId, name } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CUSTOMER_GROUP",
          entityId: guardado.id,
          action: igual ? "CUSTOMER_GROUP_RESTORED" : "CUSTOMER_GROUP_CREATED",
          after: { name: guardado.name },
        },
      });
      return guardado;
    });
    return { id: grupo.id, name: grupo.name, clientes: 0 };
  }

  /** Cambia el nombre. */
  async renombrar(
    actorId: string,
    organizationId: string,
    groupId: string,
    nombre: string,
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    const name = nombreDeGrupo(nombre);
    await this.prisma.$transaction(async (tx) => {
      const antes = await this.buscar(tx, organizationId, groupId);
      if (name.toLowerCase() !== antes.name.toLowerCase()) {
        const repetido = await tx.customerGroup.findFirst({
          where: {
            organizationId,
            id: { not: groupId },
            name: { equals: name, mode: "insensitive" },
          },
          select: { active: true },
        });
        if (repetido)
          throw new ConflictException(
            repetido.active
              ? "Ya existe un grupo con ese nombre."
              : "Ya hubo un grupo con ese nombre: crealo de nuevo para recuperarlo.",
          );
      }
      await tx.customerGroup.update({ where: { id: groupId }, data: { name } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CUSTOMER_GROUP",
          entityId: groupId,
          action: "CUSTOMER_GROUP_UPDATED",
          before: { name: antes.name },
          after: { name },
        },
      });
    });
    return this.uno(actorId, organizationId, groupId);
  }

  /**
   * Dar de baja: sus clientes quedan sin grupo. No se puede si un banner
   * todavía lo usa (quedaría sin que nadie lo vea).
   */
  async borrar(actorId: string, organizationId: string, groupId: string) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    await this.prisma.$transaction(async (tx) => {
      const grupo = await this.buscar(tx, organizationId, groupId);
      const banners = await tx.catalogBanner.findMany({
        where: { organizationId, customerGroupIds: { has: groupId } },
        select: { title: true },
        take: 3,
      });
      if (banners.length)
        throw new ConflictException(
          `El grupo lo usa ${banners.map((b) => `el banner "${b.title}"`).join(", ")}. Sacalo de ahí antes de darlo de baja.`,
        );
      const sueltos = await tx.customer.updateMany({
        where: { organizationId, groupId },
        data: { groupId: null },
      });
      await tx.customerGroup.update({
        where: { id: groupId },
        data: { active: false },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CUSTOMER_GROUP",
          entityId: groupId,
          action: "CUSTOMER_GROUP_REMOVED",
          before: { name: grupo.name, clientes: sueltos.count },
        },
      });
    });
    return { ok: true };
  }

  /** El grupo de un cliente (null = sin grupo). Un cliente está en uno solo. */
  async asignar(
    actorId: string,
    organizationId: string,
    customerId: string,
    groupId: string | null,
  ) {
    await this.catalogo.exigir(actorId, organizationId, PERMISO);
    await this.prisma.$transaction(async (tx) => {
      const cliente = await tx.customer.findFirst({
        where: { id: customerId, organizationId },
        select: { id: true, groupId: true },
      });
      if (!cliente)
        throw new NotFoundException(
          "El cliente no está disponible. Actualizá y volvé a intentarlo.",
        );
      if (groupId) await this.buscar(tx, organizationId, groupId);
      if (cliente.groupId === groupId) return;
      await tx.customer.update({
        where: { id: customerId },
        data: { groupId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CUSTOMER",
          entityId: customerId,
          action: "CUSTOMER_GROUP_ASSIGNED",
          before: { groupId: cliente.groupId },
          after: { groupId },
        },
      });
    });
    return { customerId, groupId };
  }

  private async uno(actorId: string, organizationId: string, groupId: string) {
    const grupo = (await this.listar(actorId, organizationId)).find(
      (g) => g.id === groupId,
    );
    if (!grupo) throw new NotFoundException("El grupo ya no está disponible.");
    return grupo;
  }

  private async buscar(
    tx: Prisma.TransactionClient,
    organizationId: string,
    groupId: string,
  ) {
    const grupo = await tx.customerGroup.findFirst({
      where: { id: groupId, organizationId, active: true },
    });
    if (!grupo)
      throw new BadRequestException(
        "El grupo de clientes no está disponible. Actualizá y volvé a intentarlo.",
      );
    await tx.$queryRaw`SELECT id FROM "CustomerGroup" WHERE id = ${groupId}::uuid FOR UPDATE`;
    return grupo;
  }
}
