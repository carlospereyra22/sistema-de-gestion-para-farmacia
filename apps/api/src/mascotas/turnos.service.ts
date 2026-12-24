import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  AgendaDeTurnos,
  Especie,
  EstadoDeTurno,
  TipoDeAtencion,
} from "@gestion/contracts";
import { Prisma } from "@prisma/client";

import { fechaArgentina } from "../parties/ficha-cliente";
import { PrismaService } from "../prisma/prisma.service";
import { alcanceDe, exigir, nombreDeLaFarmacia } from "../seguimientos/acceso";
import {
  comoDia,
  comoFecha,
  diasHasta,
  esDia,
  mensajeDeTurno,
  sePisan,
  sumarDias,
} from "./reglas";
import type {
  AgendaQuery,
  CambioDeTurnoDto,
  NuevoTurnoDto,
  TurnoDto,
} from "./turnos.dto";

const LEER =
  "No tenés permiso para ver los turnos. Pedíselo al dueño de la empresa.";
const CAMBIAR =
  "No tenés permiso para cambiar los turnos. Pedíselo al dueño de la empresa.";
/** Los que todavía ocupan su lugar en la agenda. */
const OCUPAN: EstadoDeTurno[] = ["PENDIENTE", "CONFIRMADO", "ESPERA"];

const texto = (valor: string | null | undefined) => valor?.trim() || null;

/**
 * Agenda de una veterinaria (SISTEMA-202), por sucursal. Verla pide PARTY_READ y
 * cambiarla PARTY_MANAGE, como las mascotas. Un turno no se borra: se cancela.
 */
@Injectable()
export class TurnosService {
  constructor(private readonly prisma: PrismaService) {}

  private async quien(
    actorId: string,
    organizationId: string,
    permiso: "PARTY_READ" | "PARTY_MANAGE",
  ) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, permiso, permiso === "PARTY_READ" ? LEER : CAMBIAR);
    return {
      nombre: alcance.nombre.slice(0, 160),
      puedeCambiar: alcance.codigos.has("PARTY_MANAGE"),
      enSucursal: (branchId: string) => {
        if (!alcance.sucursales.includes(branchId))
          throw new ForbiddenException("No tenés acceso a esa sucursal.");
      },
    };
  }

  async agenda(
    actorId: string,
    organizationId: string,
    { branchId, desde, hasta }: AgendaQuery,
  ): Promise<AgendaDeTurnos> {
    const { puedeCambiar, enSucursal } = await this.quien(
      actorId,
      organizationId,
      "PARTY_READ",
    );
    enSucursal(branchId);
    if (!esDia(desde) || !esDia(hasta) || hasta < desde)
      throw new BadRequestException("Esas fechas no son válidas.");
    if (diasHasta(hasta, desde) > 42)
      throw new BadRequestException("La agenda se ve de a seis semanas.");
    const hoy = fechaArgentina(new Date());
    const [turnos, usados, empresa] = await Promise.all([
      this.prisma.mascotaTurno.findMany({
        where: {
          organizationId,
          branchId,
          fecha: { gte: comoFecha(desde), lte: comoFecha(hasta) },
        },
        include: {
          mascota: {
            include: {
              customer: {
                select: { id: true, name: true, billingPhone: true },
              },
            },
          },
        },
        orderBy: [{ fecha: "asc" }, { hora: "asc" }, { createdAt: "asc" }],
      }),
      this.prisma.mascotaTurno.findMany({
        where: {
          organizationId,
          branchId,
          profesional: { not: null },
          fecha: { gte: comoFecha(sumarDias(hoy, -180)) },
        },
        distinct: ["profesional"],
        select: { profesional: true },
        orderBy: { profesional: "asc" },
        take: 30,
      }),
      nombreDeLaFarmacia(this.prisma, organizationId),
    ]);
    return {
      items: turnos.map(({ mascota, ...t }) => {
        const fecha = comoDia(t.fecha);
        return {
          id: t.id,
          fecha,
          hora: t.hora,
          minutos: t.minutos,
          tipo: t.tipo as TipoDeAtencion,
          motivo: t.motivo,
          profesional: t.profesional,
          notas: t.notas,
          estado: t.estado as EstadoDeTurno,
          avisadoEn: t.avisadoEn?.toISOString() ?? null,
          atencionId: t.atencionId,
          updatedAt: t.updatedAt.toISOString(),
          mascota: {
            id: mascota.id,
            name: mascota.name,
            especie: mascota.especie as Especie,
            alergias: mascota.alergias,
            dueno: {
              id: mascota.customer.id,
              name: mascota.customer.name,
              phone: mascota.customer.billingPhone,
            },
          },
          mensaje: mensajeDeTurno({
            cliente: mascota.customer.name,
            mascota: mascota.name,
            empresa,
            fecha,
            hora: t.hora,
            hoy,
          }),
        };
      }),
      profesionales: usados.map(({ profesional }) => profesional!),
      puedeCambiar,
    };
  }

  private datos(datos: TurnoDto) {
    if (!esDia(datos.fecha))
      throw new BadRequestException("La fecha del turno no es válida.");
    return {
      mascotaId: datos.mascotaId,
      fecha: comoFecha(datos.fecha),
      hora: datos.hora,
      minutos: datos.minutos,
      tipo: datos.tipo,
      motivo: datos.motivo.trim(),
      profesional: texto(datos.profesional),
      notas: texto(datos.notas),
    };
  }

  private async mascotaViva(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    const mascota = await tx.mascota.findFirst({
      where: { id, organizationId, active: true, fallecidaOn: null },
      select: { id: true },
    });
    if (!mascota)
      throw new NotFoundException(
        "Esa mascota no está disponible para darle un turno.",
      );
  }

  /** Que el lugar esté libre; el candado evita que dos lo den a la vez. */
  private async lugarLibre(
    tx: Prisma.TransactionClient,
    branchId: string,
    campos: ReturnType<TurnosService["datos"]>,
    igual: boolean | undefined,
    salvo?: string,
  ) {
    const llave = `turnos:${branchId}:${comoDia(campos.fecha)}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${llave}, 202))`;
    if (igual) return;
    const delDia = await tx.mascotaTurno.findMany({
      where: {
        branchId,
        fecha: campos.fecha,
        estado: { in: OCUPAN },
        ...(salvo ? { id: { not: salvo } } : {}),
      },
      include: { mascota: { select: { name: true } } },
    });
    const otro = delDia.find((turno) => sePisan(turno, campos));
    if (otro)
      throw new ConflictException({
        statusCode: 409,
        error: "TURNO_SUPERPUESTO",
        message: `A esa hora ya está ${otro.mascota.name} (${otro.hora}, ${otro.minutos} minutos)${otro.profesional ? ` con ${otro.profesional}` : ""}.`,
      });
  }

  async dar(actorId: string, organizationId: string, datos: NuevoTurnoDto) {
    const { nombre, enSucursal } = await this.quien(
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    enSucursal(datos.branchId);
    const campos = this.datos(datos);
    // Uno que ya pasó no es un turno: se carga en la historia.
    if (datos.fecha < fechaArgentina(new Date()))
      throw new BadRequestException(
        "El turno no puede ser de un día que ya pasó.",
      );
    return this.prisma.$transaction(async (tx) => {
      await this.mascotaViva(tx, organizationId, datos.mascotaId);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${datos.id}, 202))`;
      // Un reintento devuelve el que ya se había dado.
      const ya = await tx.mascotaTurno.findUnique({ where: { id: datos.id } });
      if (ya) {
        if (ya.organizationId !== organizationId)
          throw new ConflictException("No se pudo guardar el turno.");
        return { id: ya.id };
      }
      await this.lugarLibre(tx, datos.branchId, campos, datos.igual);
      await tx.mascotaTurno.create({
        data: {
          ...campos,
          id: datos.id,
          organizationId,
          branchId: datos.branchId,
          createdById: actorId,
          createdByName: nombre,
        },
      });
      await this.auditar(
        tx,
        actorId,
        organizationId,
        datos.branchId,
        datos.id,
        {
          action: "TURNO_CREATED",
          after: campos,
        },
      );
      return { id: datos.id };
    });
  }

  async cambiar(
    actorId: string,
    organizationId: string,
    id: string,
    datos: CambioDeTurnoDto,
  ) {
    const { enSucursal } = await this.quien(
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    const campos = this.datos(datos);
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.bloquear(tx, organizationId, id);
      enSucursal(antes.branchId);
      if (antes.updatedAt.getTime() !== Date.parse(datos.expectedUpdatedAt))
        throw new ConflictException(
          "Otra persona lo cambió mientras tanto. Actualizá y volvé a intentarlo.",
        );
      if (antes.estado === "ATENDIDO")
        throw new ConflictException(
          "Ese turno ya se atendió. Los cambios van en la historia clínica.",
        );
      if (campos.mascotaId !== antes.mascotaId)
        await this.mascotaViva(tx, organizationId, campos.mascotaId);
      const otroMomento =
        antes.fecha.getTime() !== campos.fecha.getTime() ||
        antes.hora !== campos.hora;
      if (otroMomento && datos.fecha < fechaArgentina(new Date()))
        throw new BadRequestException(
          "El turno no puede pasar a un día que ya pasó.",
        );
      await this.lugarLibre(tx, antes.branchId, campos, datos.igual, id);
      await tx.mascotaTurno.update({
        where: { id },
        data: {
          ...campos,
          // Lo que confirmó el dueño era para la otra hora.
          ...(otroMomento ? { estado: "PENDIENTE", avisadoEn: null } : {}),
        },
      });
      await this.auditar(tx, actorId, organizationId, antes.branchId, id, {
        action: "TURNO_UPDATED",
        before: antes,
        after: campos,
      });
      return { id };
    });
  }

  async cambiarEstado(
    actorId: string,
    organizationId: string,
    id: string,
    estado: EstadoDeTurno,
  ) {
    const { enSucursal } = await this.quien(
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.bloquear(tx, organizationId, id);
      enSucursal(antes.branchId);
      if (antes.estado === estado) return { id };
      if (antes.atencionId)
        throw new ConflictException(
          "Ese turno ya se atendió y está en la historia clínica.",
        );
      await tx.mascotaTurno.update({ where: { id }, data: { estado } });
      await this.auditar(tx, actorId, organizationId, antes.branchId, id, {
        action: "TURNO_STATUS_CHANGED",
        before: { estado: antes.estado },
        after: { estado },
      });
      return { id };
    });
  }

  async avisado(actorId: string, organizationId: string, id: string) {
    const { enSucursal } = await this.quien(
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.bloquear(tx, organizationId, id);
      enSucursal(antes.branchId);
      await tx.mascotaTurno.update({
        where: { id },
        data: { avisadoEn: new Date() },
      });
      await this.auditar(tx, actorId, organizationId, antes.branchId, id, {
        action: "TURNO_NOTIFIED",
      });
      return { id };
    });
  }

  private async bloquear(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    await tx.$queryRaw`SELECT id FROM "MascotaTurno" WHERE id=${id}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
    const turno = await tx.mascotaTurno.findFirst({
      where: { id, organizationId },
    });
    if (!turno) throw new NotFoundException("Ese turno no está.");
    return turno;
  }

  private auditar(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    branchId: string,
    entityId: string,
    cambio: { action: string; before?: object; after?: object },
  ) {
    const json = (valor: object) =>
      JSON.parse(JSON.stringify(valor)) as Prisma.InputJsonValue;
    return tx.auditLog.create({
      data: {
        organizationId,
        branchId,
        actorId,
        entityType: "MascotaTurno",
        entityId,
        action: cambio.action,
        ...(cambio.before ? { before: json(cambio.before) } : {}),
        ...(cambio.after ? { after: json(cambio.after) } : {}),
      },
    });
  }
}
