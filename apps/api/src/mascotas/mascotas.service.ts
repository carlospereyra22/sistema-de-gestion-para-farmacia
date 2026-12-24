import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  AtencionDeMascota,
  Especie,
  FichaDeMascota,
  FiltroDeProximos,
  Mascota as MascotaDeLaWeb,
  PaginaDeMascotas,
  PaginaDeProximos,
  SexoDeMascota,
  TipoDeAtencion,
} from "@gestion/contracts";
import { Prisma } from "@prisma/client";

import { fechaArgentina } from "../parties/ficha-cliente";
import { PrismaService } from "../prisma/prisma.service";
import { alcanceDe, exigir, nombreDeLaFarmacia } from "../seguimientos/acceso";
import type {
  AtencionDto,
  CambioDeAtencionDto,
  CambioDeMascotaDto,
  ListaDeMascotasQuery,
  MascotaDto,
  NuevaAtencionDto,
  NuevaMascotaDto,
} from "./mascotas.dto";
import {
  comoDia,
  comoFecha,
  cumplidas,
  diasHasta,
  esDia,
  hastaDe,
  JUNTAR,
  mensajeDeProximo,
  mensajeDeVarios,
  sumarDias,
} from "./reglas";

const POR_PAGINA = 20;
/** Más que esto no tiene ninguna mascota; corta una ficha desmedida. */
const MAXIMO_DE_ATENCIONES = 500;

const LEER =
  "No tenés permiso para ver las mascotas. Pedíselo al dueño de la empresa.";
const CAMBIAR =
  "No tenés permiso para cambiar las mascotas ni su historia. Pedíselo al dueño de la empresa.";

const DUENO = {
  select: { id: true, name: true, billingPhone: true, active: true },
} as const;

/** Las próximas fechas que siguen sin hacerse. */
const PENDIENTE = {
  proximaFecha: { not: null },
  proximaCumplidaPorId: null,
  proximaDescartadaEn: null,
  anuladaEn: null,
} as const satisfies Prisma.MascotaAtencionWhereInput;

const CON_LO_PROXIMO = {
  customer: DUENO,
  atenciones: {
    where: PENDIENTE,
    orderBy: { proximaFecha: "asc" },
    take: 1,
  },
} as const satisfies Prisma.MascotaInclude;

type MascotaLeida = Prisma.MascotaGetPayload<{
  include: typeof CON_LO_PROXIMO;
}>;
type AtencionLeida = Prisma.MascotaAtencionGetPayload<object>;

const texto = (valor: string | null | undefined) => valor?.trim() || null;
const dia = (fecha: Date | null) => (fecha ? comoDia(fecha) : null);

function comoDueno(cliente: MascotaLeida["customer"]) {
  return { id: cliente.id, name: cliente.name, phone: cliente.billingPhone };
}

function comoProximo(atencion: AtencionLeida, hoy: string) {
  const fecha = comoDia(atencion.proximaFecha!);
  return {
    atencionId: atencion.id,
    tipo: atencion.tipo as TipoDeAtencion,
    titulo: atencion.titulo,
    fecha,
    dias: diasHasta(fecha, hoy),
    avisadaEn: atencion.avisadaEn?.toISOString() ?? null,
  };
}

const comoTurno = (t: {
  id: string;
  fecha: Date;
  hora: string;
  motivo: string;
}) => ({ id: t.id, fecha: comoDia(t.fecha), hora: t.hora, motivo: t.motivo });

function comoMascota(m: MascotaLeida, hoy: string): MascotaDeLaWeb {
  const proxima = m.atenciones[0];
  return {
    id: m.id,
    name: m.name,
    especie: m.especie as Especie,
    raza: m.raza,
    sexo: m.sexo as SexoDeMascota | null,
    castrada: m.castrada,
    nacimiento: dia(m.nacimiento),
    color: m.color,
    microchip: m.microchip,
    alergias: m.alergias,
    notas: m.notas,
    fallecidaOn: dia(m.fallecidaOn),
    active: m.active,
    updatedAt: m.updatedAt.toISOString(),
    dueno: comoDueno(m.customer),
    // De una mascota que ya no está no hay nada para recordar.
    proximo:
      proxima && m.active && !m.fallecidaOn ? comoProximo(proxima, hoy) : null,
  };
}

function comoAtencion(a: AtencionLeida): AtencionDeMascota {
  return {
    id: a.id,
    tipo: a.tipo as TipoDeAtencion,
    fecha: comoDia(a.fecha),
    titulo: a.titulo,
    detalle: a.detalle,
    indicaciones: a.indicaciones,
    pesoGramos: a.pesoGramos,
    temperaturaDecimas: a.temperaturaDecimas,
    lote: a.lote,
    profesional: a.profesional,
    proximaFecha: dia(a.proximaFecha),
    proximaPendiente: Boolean(
      a.proximaFecha &&
      !a.proximaCumplidaPorId &&
      !a.proximaDescartadaEn &&
      !a.anuladaEn,
    ),
    avisadaEn: a.avisadaEn?.toISOString() ?? null,
    anulada: a.anuladaEn
      ? { fecha: a.anuladaEn.toISOString(), motivo: a.anuladaMotivo ?? "" }
      : null,
    cargadaPor: a.createdByName,
    updatedAt: a.updatedAt.toISOString(),
  };
}

/**
 * Mascotas de una veterinaria (SISTEMA-202): sus datos, la historia clínica y lo
 * que les toca. Verlas pide PARTY_READ y cambiarlas PARTY_MANAGE, como los
 * clientes. Nada se borra: una mascota se archiva y una atención se anula.
 */
@Injectable()
export class MascotasService {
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
    };
  }

  async lista(
    actorId: string,
    organizationId: string,
    filtros: ListaDeMascotasQuery,
  ): Promise<PaginaDeMascotas> {
    const { puedeCambiar } = await this.quien(
      actorId,
      organizationId,
      "PARTY_READ",
    );
    const pagina = filtros.pagina ?? 1;
    const palabras = (filtros.buscar ?? "").split(/\s+/).filter(Boolean);
    const ids = palabras.length
      ? await this.buscar(organizationId, palabras)
      : undefined;
    const where: Prisma.MascotaWhereInput = {
      organizationId,
      active: filtros.archivadas !== "true",
      ...(filtros.especie ? { especie: filtros.especie } : {}),
      ...(filtros.cliente ? { customerId: filtros.cliente } : {}),
      ...(ids ? { id: { in: ids } } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.mascota.count({ where }),
      this.prisma.mascota.findMany({
        where,
        include: CON_LO_PROXIMO,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (pagina - 1) * POR_PAGINA,
        take: POR_PAGINA,
      }),
    ]);
    const hoy = fechaArgentina(new Date());
    return {
      items: items.map((m) => comoMascota(m, hoy)),
      total,
      pagina,
      porPagina: POR_PAGINA,
      puedeCambiar,
    };
  }

  /** Por mascota, dueño, raza, chip o teléfono, sin importar los acentos. */
  private async buscar(organizationId: string, palabras: string[]) {
    const condiciones = palabras.map((palabra) => {
      const literal = `%${palabra.replace(/[\\%_]/g, "\\$&")}%`;
      return Prisma.sql`texto_busqueda(concat_ws(' ', m.name, m.raza, m.microchip, c.name, c."billingPhone")) LIKE texto_busqueda(${literal})`;
    });
    const filas = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT m.id FROM "Mascota" m
      JOIN "Customer" c ON c.id = m."customerId"
      WHERE m."organizationId" = ${organizationId}::uuid
        AND ${Prisma.join(condiciones, " AND ")}
      LIMIT 1000`;
    return filas.map(({ id }) => id);
  }

  async ficha(
    actorId: string,
    organizationId: string,
    id: string,
  ): Promise<FichaDeMascota> {
    const { puedeCambiar } = await this.quien(
      actorId,
      organizationId,
      "PARTY_READ",
    );
    const mascota = await this.prisma.mascota.findFirst({
      where: { id, organizationId },
      include: CON_LO_PROXIMO,
    });
    if (!mascota) throw new NotFoundException("Esa mascota no está.");
    const atenciones = await this.prisma.mascotaAtencion.findMany({
      where: { mascotaId: id, organizationId },
      orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
      take: MAXIMO_DE_ATENCIONES,
    });
    const otras = await this.prisma.mascota.findMany({
      where: {
        organizationId,
        customerId: mascota.customerId,
        id: { not: id },
        active: true,
        fallecidaOn: null,
      },
      include: CON_LO_PROXIMO,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 50,
    });
    const hoy = fechaArgentina(new Date());
    return {
      mascota: comoMascota(mascota, hoy),
      otras: otras.map((otra) => {
        const { id, name, especie, proximo } = comoMascota(otra, hoy);
        return { id, name, especie, proximo };
      }),
      atenciones: atenciones.map(comoAtencion),
      turnos: (await this.turnosDesdeHoy(organizationId, [id], hoy)).map(
        comoTurno,
      ),
      puedeCambiar,
    };
  }

  private turnosDesdeHoy(organizationId: string, ids: string[], hoy: string) {
    return this.prisma.mascotaTurno.findMany({
      where: {
        organizationId,
        mascotaId: { in: ids },
        fecha: { gte: comoFecha(hoy) },
        estado: { in: ["PENDIENTE", "CONFIRMADO", "ESPERA"] },
      },
      select: {
        id: true,
        mascotaId: true,
        fecha: true,
        hora: true,
        motivo: true,
      },
      orderBy: [{ fecha: "asc" }, { hora: "asc" }],
    });
  }

  /** A quién hay que avisarle: lo que se pasó y lo que viene. */
  async proximos(
    actorId: string,
    organizationId: string,
    filtro: FiltroDeProximos = "SEMANA",
    pagina = 1,
  ): Promise<PaginaDeProximos> {
    const { puedeCambiar } = await this.quien(
      actorId,
      organizationId,
      "PARTY_READ",
    );
    const hoy = fechaArgentina(new Date());
    const entre = (
      cual: FiltroDeProximos,
    ): Prisma.MascotaAtencionWhereInput => ({
      organizationId,
      ...PENDIENTE,
      proximaFecha: {
        lte: comoFecha(hastaDe(cual, hoy)),
        // «Se les pasó» va aparte: la semana y el mes miran para adelante.
        ...(cual === "ATRASADOS" ? {} : { gte: comoFecha(hoy) }),
      },
      mascota: {
        active: true,
        fallecidaOn: null,
        customer: { active: true },
      },
    });
    const [atrasados, semana, mes, items, empresa] = await Promise.all([
      this.prisma.mascotaAtencion.count({ where: entre("ATRASADOS") }),
      this.prisma.mascotaAtencion.count({ where: entre("SEMANA") }),
      this.prisma.mascotaAtencion.count({ where: entre("MES") }),
      this.prisma.mascotaAtencion.findMany({
        where: entre(filtro),
        include: { mascota: { include: { customer: DUENO } } },
        // De lo que se pasó, primero lo más reciente: todavía se recupera.
        orderBy: [
          { proximaFecha: filtro === "ATRASADOS" ? "desc" : "asc" },
          { id: "asc" },
        ],
        skip: (pagina - 1) * POR_PAGINA,
        take: POR_PAGINA,
      }),
      nombreDeLaFarmacia(this.prisma, organizationId),
    ]);
    // Lo demás de esos dueños, para escribirles una sola vez.
    const deEsosDuenos = items.length
      ? await this.prisma.mascotaAtencion.findMany({
          where: {
            organizationId,
            ...PENDIENTE,
            avisadaEn: null,
            proximaFecha: {
              gte: comoFecha(sumarDias(hoy, JUNTAR.desde)),
              lte: comoFecha(sumarDias(hoy, JUNTAR.hasta)),
            },
            mascota: {
              active: true,
              fallecidaOn: null,
              customerId: {
                in: [...new Set(items.map((i) => i.mascota.customerId))],
              },
            },
          },
          include: {
            mascota: { select: { id: true, name: true, customerId: true } },
          },
          orderBy: [{ proximaFecha: "asc" }, { id: "asc" }],
        })
      : [];
    const turnos = items.length
      ? await this.turnosDesdeHoy(
          organizationId,
          items.map((i) => i.mascotaId),
          hoy,
        )
      : [];
    const cuenta = { ATRASADOS: atrasados, SEMANA: semana, MES: mes };
    return {
      items: items.map((atencion) => {
        const { mascota } = atencion;
        const proximo = comoProximo(atencion, hoy);
        const turno = turnos.find((t) => t.mascotaId === mascota.id);
        const tambien = deEsosDuenos
          .filter(
            (otra) =>
              otra.id !== atencion.id &&
              otra.mascota.customerId === mascota.customerId,
          )
          // Más que esto no entra en un mensaje que alguien lea.
          .slice(0, 9)
          .map((otra) => ({
            mascota: { id: otra.mascota.id, name: otra.mascota.name },
            proximo: comoProximo(otra, hoy),
          }));
        return {
          mascota: {
            id: mascota.id,
            name: mascota.name,
            especie: mascota.especie as Especie,
            dueno: comoDueno(mascota.customer),
          },
          proximo,
          turno: turno ? comoTurno(turno) : null,
          mensaje: mensajeDeProximo({
            cliente: mascota.customer.name,
            mascota: mascota.name,
            empresa,
            ...proximo,
          }),
          tambien,
          mensajeDeTodo: tambien.length
            ? mensajeDeVarios({
                cliente: mascota.customer.name,
                empresa,
                items: [{ mascota, proximo }, ...tambien].map((i) => ({
                  ...i.proximo,
                  mascota: i.mascota.name,
                })),
              })
            : null,
        };
      }),
      total: cuenta[filtro],
      pagina,
      porPagina: POR_PAGINA,
      cuenta,
      puedeCambiar,
    };
  }

  private datosDeMascota(datos: MascotaDto) {
    const hoy = fechaArgentina(new Date());
    const { nacimiento, fallecidaOn } = datos;
    for (const [fecha, cual] of [
      [nacimiento, "nacimiento"],
      [fallecidaOn, "fallecimiento"],
    ] as const)
      if (fecha && (!esDia(fecha) || fecha > hoy))
        throw new BadRequestException(
          `La fecha de ${cual} no es válida: no puede ser posterior a hoy.`,
        );
    if (nacimiento && fallecidaOn && fallecidaOn < nacimiento)
      throw new BadRequestException(
        "La fecha de fallecimiento no puede ser anterior al nacimiento.",
      );
    return {
      name: datos.name.trim(),
      especie: datos.especie,
      raza: texto(datos.raza),
      sexo: datos.sexo ?? null,
      castrada: datos.castrada ?? null,
      nacimiento: nacimiento ? comoFecha(nacimiento) : null,
      color: texto(datos.color),
      microchip: texto(datos.microchip),
      alergias: texto(datos.alergias),
      notas: texto(datos.notas),
      fallecidaOn: fallecidaOn ? comoFecha(fallecidaOn) : null,
    };
  }

  private async duenoActivo(
    tx: Prisma.TransactionClient,
    organizationId: string,
    customerId: string,
  ) {
    const cliente = await tx.customer.findFirst({
      where: { id: customerId, organizationId, active: true },
      select: { id: true },
    });
    if (!cliente) throw new NotFoundException("Cliente no disponible.");
  }

  async crear(actorId: string, organizationId: string, datos: NuevaMascotaDto) {
    const { nombre } = await this.quien(
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    const campos = this.datosDeMascota(datos);
    return this.unaSolaVez(
      () =>
        this.prisma.$transaction(async (tx) => {
          await this.duenoActivo(tx, organizationId, datos.customerId);
          await tx.mascota.create({
            data: {
              ...campos,
              id: datos.id,
              organizationId,
              customerId: datos.customerId,
              createdById: actorId,
              createdByName: nombre,
            },
          });
          await this.auditar(tx, actorId, organizationId, "Mascota", datos.id, {
            action: "MASCOTA_CREATED",
            after: { ...campos, customerId: datos.customerId },
          });
          return { id: datos.id };
        }),
      () =>
        this.prisma.mascota.count({
          where: { id: datos.id, organizationId, customerId: datos.customerId },
        }),
      datos.id,
    );
  }

  async cambiar(
    actorId: string,
    organizationId: string,
    id: string,
    datos: CambioDeMascotaDto,
  ) {
    await this.quien(actorId, organizationId, "PARTY_MANAGE");
    const campos = this.datosDeMascota(datos);
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.bloquear(tx, organizationId, id);
      this.sinCambios(antes.updatedAt, datos.expectedUpdatedAt);
      const customerId = datos.customerId ?? antes.customerId;
      if (customerId !== antes.customerId)
        await this.duenoActivo(tx, organizationId, customerId);
      await tx.mascota.update({
        where: { id },
        data: { ...campos, customerId },
      });
      await this.auditar(tx, actorId, organizationId, "Mascota", id, {
        action: "MASCOTA_UPDATED",
        before: antes,
        after: { ...campos, customerId },
      });
      return { id };
    });
  }

  async cambiarEstado(
    actorId: string,
    organizationId: string,
    id: string,
    active: boolean,
  ) {
    await this.quien(actorId, organizationId, "PARTY_MANAGE");
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.bloquear(tx, organizationId, id);
      if (antes.active !== active) {
        await tx.mascota.update({ where: { id }, data: { active } });
        await this.auditar(tx, actorId, organizationId, "Mascota", id, {
          action: active ? "MASCOTA_RESTORED" : "MASCOTA_ARCHIVED",
        });
      }
      return { id };
    });
  }

  private datosDeAtencion(datos: AtencionDto) {
    const { fecha, proximaFecha } = datos;
    if (!esDia(fecha) || fecha > fechaArgentina(new Date()))
      throw new BadRequestException(
        "La fecha de la atención no es válida: no puede ser posterior a hoy.",
      );
    if (proximaFecha && (!esDia(proximaFecha) || proximaFecha <= fecha))
      throw new BadRequestException(
        "La próxima fecha tiene que ser posterior a la de la atención.",
      );
    return {
      tipo: datos.tipo,
      fecha: comoFecha(fecha),
      titulo: datos.titulo.trim(),
      detalle: texto(datos.detalle),
      indicaciones: texto(datos.indicaciones),
      pesoGramos: datos.pesoGramos ?? null,
      temperaturaDecimas: datos.temperaturaDecimas ?? null,
      lote: texto(datos.lote),
      profesional: texto(datos.profesional),
      proximaFecha: proximaFecha ? comoFecha(proximaFecha) : null,
    };
  }

  async atender(
    actorId: string,
    organizationId: string,
    mascotaId: string,
    datos: NuevaAtencionDto,
  ) {
    const { nombre } = await this.quien(
      actorId,
      organizationId,
      "PARTY_MANAGE",
    );
    const campos = this.datosDeAtencion(datos);
    return this.unaSolaVez(
      () =>
        this.prisma.$transaction(async (tx) => {
          await this.bloquear(tx, organizationId, mascotaId);
          await tx.mascotaAtencion.create({
            data: {
              ...campos,
              id: datos.id,
              organizationId,
              mascotaId,
              createdById: actorId,
              createdByName: nombre,
            },
          });
          await this.recalcular(tx, mascotaId);
          if (datos.turnoId) {
            const { count } = await tx.mascotaTurno.updateMany({
              where: {
                id: datos.turnoId,
                organizationId,
                mascotaId,
                atencionId: null,
              },
              data: { estado: "ATENDIDO", atencionId: datos.id },
            });
            if (!count)
              throw new ConflictException(
                "Ese turno ya se atendió o es de otra mascota. Actualizá la agenda.",
              );
          }
          await this.auditar(
            tx,
            actorId,
            organizationId,
            "MascotaAtencion",
            datos.id,
            { action: "ATENCION_CREATED", after: { ...campos, mascotaId } },
          );
          return { id: datos.id };
        }),
      () =>
        this.prisma.mascotaAtencion.count({
          where: { id: datos.id, organizationId, mascotaId },
        }),
      datos.id,
    );
  }

  async corregir(
    actorId: string,
    organizationId: string,
    mascotaId: string,
    id: string,
    datos: CambioDeAtencionDto,
  ) {
    await this.quien(actorId, organizationId, "PARTY_MANAGE");
    const campos = this.datosDeAtencion(datos);
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId, mascotaId);
      const antes = await this.vigente(tx, organizationId, mascotaId, id);
      this.sinCambios(antes.updatedAt, datos.expectedUpdatedAt);
      const otraFecha =
        antes.proximaFecha?.getTime() !== campos.proximaFecha?.getTime();
      await tx.mascotaAtencion.update({
        where: { id },
        data: {
          ...campos,
          // Es otra fecha: vuelve a estar pendiente y sin avisar.
          ...(otraFecha ? { proximaDescartadaEn: null, avisadaEn: null } : {}),
        },
      });
      await this.recalcular(tx, mascotaId);
      await this.auditar(tx, actorId, organizationId, "MascotaAtencion", id, {
        action: "ATENCION_UPDATED",
        before: antes,
        after: campos,
      });
      return { id };
    });
  }

  async anular(
    actorId: string,
    organizationId: string,
    mascotaId: string,
    id: string,
    motivo: string,
  ) {
    await this.quien(actorId, organizationId, "PARTY_MANAGE");
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId, mascotaId);
      await this.vigente(tx, organizationId, mascotaId, id);
      await tx.mascotaAtencion.update({
        where: { id },
        data: {
          anuladaEn: new Date(),
          anuladaById: actorId,
          anuladaMotivo: motivo.trim(),
        },
      });
      await this.recalcular(tx, mascotaId);
      await this.auditar(tx, actorId, organizationId, "MascotaAtencion", id, {
        action: "ATENCION_VOIDED",
        after: { motivo: motivo.trim() },
      });
      return { id };
    });
  }

  /** «Ya está» o «Avisado»: actúan sobre la próxima fecha que se vio. */
  async marcarProxima(
    actorId: string,
    organizationId: string,
    mascotaId: string,
    id: string,
    proximaFecha: string,
    que: "DESCARTADA" | "AVISADA",
  ) {
    await this.quien(actorId, organizationId, "PARTY_MANAGE");
    return this.prisma.$transaction(async (tx) => {
      await this.bloquear(tx, organizationId, mascotaId);
      const antes = await this.vigente(tx, organizationId, mascotaId, id);
      if (dia(antes.proximaFecha) !== proximaFecha)
        throw new ConflictException(
          "Le cambiaron la próxima fecha. Actualizá y volvé a intentarlo.",
        );
      const ahora = new Date();
      await tx.mascotaAtencion.update({
        where: { id },
        data:
          que === "AVISADA"
            ? { avisadaEn: ahora }
            : { proximaDescartadaEn: antes.proximaDescartadaEn ?? ahora },
      });
      await this.auditar(tx, actorId, organizationId, "MascotaAtencion", id, {
        action:
          que === "AVISADA" ? "ATENCION_NEXT_NOTIFIED" : "ATENCION_NEXT_CLOSED",
        after: { proximaFecha },
      });
      return { id };
    });
  }

  /** La mascota, bloqueada: su historia se cambia de a una operación por vez. */
  private async bloquear(
    tx: Prisma.TransactionClient,
    organizationId: string,
    id: string,
  ) {
    await tx.$queryRaw`SELECT id FROM "Mascota" WHERE id=${id}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
    const mascota = await tx.mascota.findFirst({
      where: { id, organizationId },
    });
    if (!mascota) throw new NotFoundException("Esa mascota no está.");
    return mascota;
  }

  private async vigente(
    tx: Prisma.TransactionClient,
    organizationId: string,
    mascotaId: string,
    id: string,
  ) {
    const atencion = await tx.mascotaAtencion.findFirst({
      where: { id, organizationId, mascotaId },
    });
    if (!atencion) throw new NotFoundException("Esa atención no está.");
    if (atencion.anuladaEn)
      throw new ConflictException("Esa atención ya está anulada.");
    return atencion;
  }

  private sinCambios(actual: Date, esperado: string) {
    if (actual.getTime() !== new Date(esperado).getTime())
      throw new ConflictException(
        "Otra persona lo cambió mientras tanto. Actualizá y volvé a intentarlo.",
      );
  }

  /** Qué próximas fechas ya se cumplieron, con la historia como quedó. */
  private async recalcular(tx: Prisma.TransactionClient, mascotaId: string) {
    const atenciones = await tx.mascotaAtencion.findMany({
      where: { mascotaId, anuladaEn: null },
      select: {
        id: true,
        tipo: true,
        titulo: true,
        fecha: true,
        createdAt: true,
        proximaFecha: true,
        proximaCumplidaPorId: true,
      },
    });
    const ahora = cumplidas(atenciones);
    for (const { id, proximaCumplidaPorId } of atenciones) {
      const cumplida = ahora.get(id) ?? null;
      // En SQL para no mover `updatedAt`: nadie editó ese renglón.
      if (cumplida !== proximaCumplidaPorId)
        await tx.$executeRaw`UPDATE "MascotaAtencion" SET "proximaCumplidaPorId"=${cumplida}::uuid WHERE id=${id}::uuid`;
    }
  }

  /** Un reintento con el mismo id devuelve lo que ya se había guardado. */
  private async unaSolaVez(
    crear: () => Promise<{ id: string }>,
    yaEsta: () => Promise<number>,
    id: string,
  ) {
    try {
      return await crear();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        (await yaEsta())
      )
        return { id };
      throw error;
    }
  }

  private auditar(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    entityType: "Mascota" | "MascotaAtencion",
    entityId: string,
    cambio: { action: string; before?: object; after?: object },
  ) {
    const json = (valor: object) =>
      JSON.parse(JSON.stringify(valor)) as Prisma.InputJsonValue;
    return tx.auditLog.create({
      data: {
        organizationId,
        actorId,
        entityType,
        entityId,
        action: cambio.action,
        ...(cambio.before ? { before: json(cambio.before) } : {}),
        ...(cambio.after ? { after: json(cambio.after) } : {}),
      },
    });
  }
}
