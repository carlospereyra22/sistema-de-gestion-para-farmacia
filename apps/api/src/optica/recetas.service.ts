import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { PaginaDeRecetas } from "@gestion/contracts";
import { Prisma } from "@prisma/client";

import { comoFecha, esDia } from "../mascotas/reglas";
import { fechaArgentina } from "../parties/ficha-cliente";
import { PrismaService } from "../prisma/prisma.service";
import {
  auditar,
  CLIENTE,
  comoReceta,
  POR_PAGINA,
  queDiga,
  quienEs,
  sinCambios,
  texto,
  unaSolaVez,
} from "./comun";
import type {
  CambioDeRecetaDto,
  ListaDeRecetasQuery,
  NuevaRecetaDto,
  RecetaDto,
} from "./optica.dto";
import { problemaDeGraduacion } from "./reglas";

/**
 * Recetas de anteojos y de lentes de contacto de los clientes de una óptica
 * (SISTEMA-206). No se borran: se anulan. Con un trabajo entregado, la receta
 * queda como está, porque es la que figura en el libro recetario.
 */
@Injectable()
export class RecetasService {
  constructor(private readonly prisma: PrismaService) {}

  async lista(
    actorId: string,
    organizationId: string,
    { buscar = "", cliente, pagina = 1 }: ListaDeRecetasQuery,
  ): Promise<PaginaDeRecetas> {
    const { puedeCambiar } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_READ",
    );
    const ids = buscar.trim()
      ? (
          await this.prisma.$queryRaw<{ id: string }[]>`
            SELECT r.id FROM "OpticaReceta" r
            JOIN "Customer" c ON c.id = r."customerId"
            WHERE r."organizationId" = ${organizationId}::uuid
              AND ${queDiga(Prisma.sql`concat_ws(' ', c.name, c.document, c."billingPhone", r.medico)`, buscar)}
            ORDER BY r.fecha DESC LIMIT 1000`
        ).map(({ id }) => id)
      : undefined;
    const where: Prisma.OpticaRecetaWhereInput = {
      organizationId,
      ...(cliente ? { customerId: cliente } : {}),
      ...(ids ? { id: { in: ids } } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.opticaReceta.count({ where }),
      this.prisma.opticaReceta.findMany({
        where,
        include: { customer: CLIENTE },
        orderBy: [{ fecha: "desc" }, { createdAt: "desc" }, { id: "asc" }],
        skip: (pagina - 1) * POR_PAGINA,
        take: POR_PAGINA,
      }),
    ]);
    return {
      items: items.map(comoReceta),
      total,
      pagina,
      porPagina: POR_PAGINA,
      puedeCambiar,
    };
  }

  private datos(datos: RecetaDto) {
    const { fecha, renovarEl, graduacion } = datos;
    if (!esDia(fecha) || fecha > fechaArgentina(new Date()))
      throw new BadRequestException(
        "La fecha de la receta no es válida: no puede ser posterior a hoy.",
      );
    if (renovarEl && (!esDia(renovarEl) || renovarEl <= fecha))
      throw new BadRequestException(
        "El próximo control tiene que ser posterior a la receta.",
      );
    const problema = problemaDeGraduacion(graduacion);
    if (problema) throw new BadRequestException(problema);
    return {
      fecha: comoFecha(fecha),
      uso: datos.uso,
      medico: texto(datos.medico),
      matricula: texto(datos.matricula),
      graduacion: {
        od: { ...graduacion.od },
        oi: { ...graduacion.oi },
        distanciaTotal: graduacion.distanciaTotal,
        colorDeContacto: texto(graduacion.colorDeContacto),
      },
      notas: texto(datos.notas),
      renovarEl: renovarEl ? comoFecha(renovarEl) : null,
    };
  }

  async crear(actorId: string, organizationId: string, datos: NuevaRecetaDto) {
    const { nombre } = await quienEs(
      this.prisma,
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    const campos = this.datos(datos);
    const { id, customerId } = datos;
    return unaSolaVez(
      () =>
        this.prisma.$transaction(async (tx) => {
          if (
            !(await tx.customer.count({
              where: { id: customerId, organizationId, active: true },
            }))
          )
            throw new NotFoundException("Cliente no disponible.");
          await tx.opticaReceta.create({
            data: {
              ...campos,
              id,
              organizationId,
              customerId,
              createdById: actorId,
              createdByName: nombre,
            },
          });
          await auditar(tx, { actorId, organizationId }, "OpticaReceta", id, {
            action: "RECETA_CREATED",
            after: { ...campos, customerId },
          });
          return { id };
        }),
      () =>
        this.prisma.opticaReceta.findFirst({
          where: { id, organizationId, customerId },
          select: { id: true },
        }),
    );
  }

  async cambiar(
    actorId: string,
    organizationId: string,
    id: string,
    datos: CambioDeRecetaDto,
  ) {
    await quienEs(this.prisma, actorId, organizationId, "PARTY_MANAGE");
    const campos = this.datos(datos);
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.vigente(tx, organizationId, id);
      sinCambios(antes.updatedAt, datos.expectedUpdatedAt);
      const entregado = await tx.opticaTrabajo.findFirst({
        where: { recetaId: id, organizationId, estado: "ENTREGADO" },
        select: { numero: true },
      });
      if (entregado)
        throw new ConflictException(
          `Con esta receta ya se entregó el trabajo N° ${entregado.numero}. Cargá una nueva.`,
        );
      const otraFecha =
        antes.renovarEl?.getTime() !== campos.renovarEl?.getTime();
      await tx.opticaReceta.update({
        where: { id },
        data: {
          ...campos,
          // Es otra fecha: vuelve a estar pendiente y sin avisar.
          ...(otraFecha
            ? { renovarAvisadaEn: null, renovarDescartadaEn: null }
            : {}),
        },
      });
      await auditar(tx, { actorId, organizationId }, "OpticaReceta", id, {
        action: "RECETA_UPDATED",
        before: antes,
        after: campos,
      });
      return { id };
    });
  }

  async anular(
    actorId: string,
    organizationId: string,
    id: string,
    motivo: string,
  ) {
    await quienEs(this.prisma, actorId, organizationId, "PARTY_MANAGE");
    return this.prisma.$transaction(async (tx) => {
      await this.vigente(tx, organizationId, id);
      const enUso = await tx.opticaTrabajo.findFirst({
        where: { recetaId: id, organizationId, estado: { not: "ANULADO" } },
        select: { numero: true },
      });
      if (enUso)
        throw new ConflictException(
          `La usa el trabajo N° ${enUso.numero}. Cambiale la receta o anulalo primero.`,
        );
      await tx.opticaReceta.update({
        where: { id },
        data: {
          anuladaEn: new Date(),
          anuladaById: actorId,
          anuladaMotivo: motivo.trim(),
        },
      });
      await auditar(tx, { actorId, organizationId }, "OpticaReceta", id, {
        action: "RECETA_VOIDED",
        after: { motivo: motivo.trim() },
      });
      return { id };
    });
  }

  private async vigente(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    await tx.$queryRaw`SELECT id FROM "OpticaReceta" WHERE id=${id}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
    const receta = await tx.opticaReceta.findFirst({
      where: { id, organizationId },
    });
    if (!receta) throw new NotFoundException("Esa receta no está.");
    if (receta.anuladaEn)
      throw new ConflictException("Esa receta ya está anulada.");
    return receta;
  }
}
