import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomInt, randomUUID } from "node:crypto";

import { JuegosTicketsService } from "../accounts/juegos-tickets.service";
import {
  codigoDeCanje,
  estadoDelPremio,
  JuegoInvalido,
  normalizarCodigo,
  probabilidades,
  sortear,
  sorteable,
  textoDelPremio,
  validarJuego,
  type JuegoEntrada,
} from "../accounts/juegos-reglas";
import { PuntosService } from "../accounts/puntos.service";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogoOnlineService } from "./catalogo-online.service";
import { CatalogoPublicoService } from "./catalogo-publico.service";

/** Configurar juegos y tickets: quien configura el catálogo. */
const CONFIGURAR = ["CATALOGO_ONLINE_MANAGE"] as const;
/** Ver jugadas y canjear premios en el mostrador: también quien vende. */
const CANJEAR = ["CATALOGO_ONLINE_MANAGE", "SALE_MANAGE"] as const;

const DIA_MS = 24 * 60 * 60 * 1000;
/** Argentina (UTC-3, sin horario de verano): el límite diario corta a las 00:00. */
const ARGENTINA_MS = -3 * 60 * 60 * 1000;
const inicioDelDia = (ahora = Date.now()) =>
  new Date(Math.floor((ahora + ARGENTINA_MS) / DIA_MS) * DIA_MS - ARGENTINA_MS);

const conPremios = {
  premios: { orderBy: [{ orden: "asc" }, { id: "asc" }] },
} as const satisfies Prisma.JuegoInclude;
type JuegoConPremios = Prisma.JuegoGetPayload<{ include: typeof conPremios }>;

type Jugada = Prisma.JuegoJugadaGetPayload<object>;

const vencida = (j: Pick<Jugada, "estado" | "venceEn">) =>
  j.estado === "PENDIENTE" && j.venceEn !== null && j.venceEn <= new Date();

/** Una jugada como la ve el cliente o el mostrador. */
function presentarJugada(j: Jugada, juegoNombre: string) {
  return {
    id: j.id,
    juego: juegoNombre,
    pago: j.pago,
    costo: j.costo,
    premio: j.premioNombre,
    premioTipo: j.premioTipo,
    premioDescripcion: j.premioDescripcion,
    premioDetalle:
      j.premioDescripcion || textoDelPremio(j.premioTipo, j.premioValor),
    estado: vencida(j) ? ("VENCIDO" as const) : j.estado,
    codigo: j.codigo,
    venceEn: j.venceEn?.toISOString() ?? null,
    canjeadoEn: j.canjeadoEn?.toISOString() ?? null,
    createdAt: j.createdAt.toISOString(),
  };
}

/**
 * Juegos del catálogo online (SISTEMA-132): la farmacia arma juegos (ruleta,
 * raspadita, cajas) con premios y probabilidades; el cliente juega con tickets
 * o puntos y el sorteo es en el servidor. Ver docs/JUEGOS.md.
 */
@Injectable()
export class JuegosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalogo: CatalogoOnlineService,
    private readonly publico: CatalogoPublicoService,
    private readonly tickets: JuegosTicketsService,
    @Optional() private readonly puntos?: PuntosService,
  ) {}

  /** Permiso del usuario y módulo habilitado por la plataforma (SISTEMA-133). */
  private async exigir(actor: string, org: string, permiso: readonly string[]) {
    await this.catalogo.exigir(actor, org, permiso);
    await this.tickets.exigirHabilitado(this.prisma, org);
  }

  private async puntosEnCatalogo(org: string) {
    return Boolean(
      await this.puntos?.reglasDelCanal(this.prisma, org, "CATALOG"),
    );
  }

  private presentarJuego(juego: JuegoConPremios) {
    const pesos = probabilidades(juego.premios);
    return {
      id: juego.id,
      tipo: juego.tipo,
      nombre: juego.nombre,
      descripcion: juego.descripcion,
      activo: juego.activo,
      costoTickets: juego.costoTickets,
      costoPuntos: juego.costoPuntos,
      limiteDiario: juego.limiteDiario,
      venceDias: juego.venceDias,
      updatedAt: juego.updatedAt.toISOString(),
      premios: juego.premios.map((p, i) => ({
        id: p.id,
        nombre: p.nombre,
        descripcion: p.descripcion,
        tipo: p.tipo,
        valor: p.valor?.toString() ?? null,
        peso: p.peso,
        cupo: p.cupo,
        entregados: p.entregados,
        color: p.color,
        activo: p.activo,
        probabilidadBps: pesos[i]!,
      })),
    };
  }

  // --- Gestión -------------------------------------------------------------

  async panel(actor: string, org: string) {
    await this.exigir(actor, org, CANJEAR);
    const [configuracion, juegos, jugadas] = await Promise.all([
      this.tickets.configuracion(this.prisma, org),
      this.prisma.juego.findMany({
        where: { organizationId: org },
        include: conPremios,
        orderBy: { createdAt: "asc" },
      }),
      this.ultimasJugadas(org),
    ]);
    return {
      configuracion: {
        ...configuracion,
        ticketCadaMinor: configuracion.ticketCadaMinor?.toString() ?? null,
      },
      puntosEnCatalogo: await this.puntosEnCatalogo(org),
      juegos: juegos.map((j) => this.presentarJuego(j)),
      jugadas,
    };
  }

  private async ultimasJugadas(org: string) {
    const filas = await this.prisma.juegoJugada.findMany({
      where: { organizationId: org },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        juego: { select: { nombre: true } },
        customer: { select: { name: true } },
      },
    });
    return filas.map((f) => ({
      ...presentarJugada(f, f.juego.nombre),
      cliente: f.customer.name,
    }));
  }

  async guardarConfiguracion(
    actor: string,
    org: string,
    entrada: {
      ticketsActivos: boolean;
      ticketCadaMinor: string | null;
      ticketsEnFarmacia: boolean;
      ticketsEnCatalogo: boolean;
    },
  ) {
    await this.exigir(actor, org, CONFIGURAR);
    const cada =
      entrada.ticketCadaMinor && /^\d{1,15}$/.test(entrada.ticketCadaMinor)
        ? BigInt(entrada.ticketCadaMinor)
        : null;
    if (entrada.ticketsActivos && (!cada || cada <= 0n))
      throw new BadRequestException(
        "Escribí cada cuánto de compra se gana un ticket.",
      );
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.tickets.configuracion(tx, org);
      const datos = {
        ticketsActivos: entrada.ticketsActivos,
        ticketCadaMinor: cada,
        ticketsEnFarmacia: entrada.ticketsEnFarmacia,
        ticketsEnCatalogo: entrada.ticketsEnCatalogo,
      };
      await tx.juegosConfiguracion.upsert({
        where: { organizationId: org },
        update: datos,
        create: { organizationId: org, ...datos },
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          actorId: actor,
          entityType: "JuegosConfiguracion",
          entityId: org,
          action: "JUEGOS_TICKETS_UPDATED",
          before: {
            ...antes,
            ticketCadaMinor: antes.ticketCadaMinor?.toString() ?? null,
          },
          after: { ...datos, ticketCadaMinor: cada?.toString() ?? null },
        },
      });
      return { ok: true };
    });
  }

  private validar(entrada: JuegoEntrada) {
    try {
      return validarJuego(entrada);
    } catch (causa) {
      if (causa instanceof JuegoInvalido)
        throw new BadRequestException(causa.message);
      throw causa;
    }
  }

  /** Mostrar u ocultar todo el apartado Juegos en el catálogo. */
  async cambiarVisible(actor: string, org: string, visible: boolean) {
    await this.exigir(actor, org, CONFIGURAR);
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.tickets.configuracion(tx, org);
      await tx.juegosConfiguracion.upsert({
        where: { organizationId: org },
        update: { juegosVisibles: visible },
        create: { organizationId: org, juegosVisibles: visible },
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          actorId: actor,
          entityType: "JuegosConfiguracion",
          entityId: org,
          action: visible ? "JUEGOS_MOSTRADOS" : "JUEGOS_OCULTOS",
          before: { juegosVisibles: antes.juegosVisibles },
          after: { juegosVisibles: visible },
        },
      });
      return { juegosVisibles: visible };
    });
  }

  async crearJuego(actor: string, org: string, entrada: JuegoEntrada) {
    await this.exigir(actor, org, CONFIGURAR);
    const juego = this.validar(entrada);
    return this.prisma.$transaction(async (tx) => {
      const creado = await tx.juego.create({
        data: {
          organizationId: org,
          tipo: juego.tipo,
          nombre: juego.nombre,
          descripcion: juego.descripcion,
          activo: juego.activo,
          costoTickets: juego.costoTickets,
          costoPuntos: juego.costoPuntos,
          limiteDiario: juego.limiteDiario,
          venceDias: juego.venceDias,
          premios: {
            // Un alta no trae ids de premios: se crean todos.
            create: juego.premios.map((p) => ({
              nombre: p.nombre,
              tipo: p.tipo,
              valor: p.valor,
              peso: p.peso,
              cupo: p.cupo,
              color: p.color,
              orden: p.orden,
              descripcion: p.descripcion,
            })),
          },
        },
        include: conPremios,
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          actorId: actor,
          entityType: "Juego",
          entityId: creado.id,
          action: "JUEGO_CREATED",
          after: JSON.parse(JSON.stringify(this.presentarJuego(creado))),
        },
      });
      return this.presentarJuego(creado);
    });
  }

  /**
   * Edita un juego y sus premios. Un premio que se saca y ya salió en alguna
   * jugada queda apagado (no se borra); si nunca salió, se borra.
   */
  async editarJuego(
    actor: string,
    org: string,
    id: string,
    entrada: JuegoEntrada & { expectedUpdatedAt: string },
  ) {
    await this.exigir(actor, org, CONFIGURAR);
    const juego = this.validar(entrada);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Juego" WHERE id = ${id}::uuid FOR UPDATE`;
      const antes = await tx.juego.findFirst({
        where: { id, organizationId: org },
        include: conPremios,
      });
      if (!antes) throw new NotFoundException("El juego no existe.");
      if (antes.updatedAt.toISOString() !== entrada.expectedUpdatedAt)
        throw new ConflictException(
          "Alguien cambió este juego mientras lo editabas. Actualizá y volvé a intentarlo.",
        );
      const existentes = new Set(antes.premios.map((p) => p.id));
      const quedan = new Set<string>();
      for (const { id: premioId, ...p } of juego.premios) {
        if (premioId && existentes.has(premioId)) {
          quedan.add(premioId);
          await tx.juegoPremio.update({
            where: { id: premioId },
            data: { ...p, activo: true },
          });
        } else await tx.juegoPremio.create({ data: { ...p, juegoId: id } });
      }
      for (const premio of antes.premios) {
        if (quedan.has(premio.id)) continue;
        const usado = await tx.juegoJugada.count({
          where: { premioId: premio.id },
        });
        if (usado)
          await tx.juegoPremio.update({
            where: { id: premio.id },
            data: { activo: false },
          });
        else await tx.juegoPremio.delete({ where: { id: premio.id } });
      }
      const despues = await tx.juego.update({
        where: { id },
        data: {
          tipo: juego.tipo,
          nombre: juego.nombre,
          descripcion: juego.descripcion,
          activo: juego.activo,
          costoTickets: juego.costoTickets,
          costoPuntos: juego.costoPuntos,
          limiteDiario: juego.limiteDiario,
          venceDias: juego.venceDias,
        },
        include: conPremios,
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          actorId: actor,
          entityType: "Juego",
          entityId: id,
          action: "JUEGO_UPDATED",
          before: JSON.parse(JSON.stringify(this.presentarJuego(antes))),
          after: JSON.parse(JSON.stringify(this.presentarJuego(despues))),
        },
      });
      return this.presentarJuego(despues);
    });
  }

  /** Prender o apagar un juego desde la lista, sin abrir el editor. */
  async cambiarActivo(actor: string, org: string, id: string, activo: boolean) {
    await this.exigir(actor, org, CONFIGURAR);
    return this.prisma.$transaction(async (tx) => {
      const juego = await tx.juego.findFirst({
        where: { id, organizationId: org },
        include: conPremios,
      });
      if (!juego) throw new NotFoundException("El juego no existe.");
      if (juego.activo === activo) return this.presentarJuego(juego);
      const despues = await tx.juego.update({
        where: { id },
        data: { activo },
        include: conPremios,
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          actorId: actor,
          entityType: "Juego",
          entityId: id,
          action: activo ? "JUEGO_ACTIVADO" : "JUEGO_DESACTIVADO",
          before: { activo: juego.activo },
          after: { activo },
        },
      });
      return this.presentarJuego(despues);
    });
  }

  /** Sólo un juego que nunca se jugó; si no, se apaga. */
  async eliminarJuego(actor: string, org: string, id: string) {
    await this.exigir(actor, org, CONFIGURAR);
    return this.prisma.$transaction(async (tx) => {
      const juego = await tx.juego.findFirst({
        where: { id, organizationId: org },
        include: conPremios,
      });
      if (!juego) throw new NotFoundException("El juego no existe.");
      if (await tx.juegoJugada.count({ where: { juegoId: id } }))
        throw new ConflictException(
          "Este juego ya tiene jugadas: no se borra. Desactivalo para que deje de verse.",
        );
      await tx.juegoPremio.deleteMany({ where: { juegoId: id } });
      await tx.juego.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          actorId: actor,
          entityType: "Juego",
          entityId: id,
          action: "JUEGO_DELETED",
          before: JSON.parse(JSON.stringify(this.presentarJuego(juego))),
        },
      });
      return { ok: true };
    });
  }

  /** El mostrador busca un premio por su código. */
  async buscarPremio(actor: string, org: string, texto: string) {
    await this.exigir(actor, org, CANJEAR);
    const codigo = normalizarCodigo(texto);
    if (!codigo)
      throw new BadRequestException("El código tiene 8 letras y números.");
    const jugada = await this.prisma.juegoJugada.findFirst({
      where: { organizationId: org, codigo },
      include: {
        juego: { select: { nombre: true } },
        customer: { select: { name: true, document: true } },
      },
    });
    if (!jugada)
      throw new NotFoundException("No hay ningún premio con ese código.");
    return {
      ...presentarJugada(jugada, jugada.juego.nombre),
      cliente: jugada.customer.name,
      documento: jugada.customer.document,
      // Para canjearlo en Ventas (SISTEMA-132): el cliente y el valor.
      customerId: jugada.customerId,
      premioValor: jugada.premioValor?.toString() ?? null,
      saleId: jugada.saleId,
    };
  }

  /** Marca el premio como entregado. Una sola vez, y sólo si no venció. */
  async canjear(actor: string, org: string, texto: string, branchId?: string) {
    await this.exigir(actor, org, CANJEAR);
    const codigo = normalizarCodigo(texto);
    if (!codigo)
      throw new BadRequestException("El código tiene 8 letras y números.");
    return this.prisma.$transaction(async (tx) => {
      const fila = await tx.juegoJugada.findFirst({
        where: { organizationId: org, codigo },
        select: { id: true },
      });
      if (!fila)
        throw new NotFoundException("No hay ningún premio con ese código.");
      await tx.$queryRaw`SELECT id FROM "JuegoJugada" WHERE id = ${fila.id}::uuid FOR UPDATE`;
      const jugada = await tx.juegoJugada.findUniqueOrThrow({
        where: { id: fila.id },
        include: {
          juego: { select: { nombre: true } },
          customer: { select: { name: true, document: true } },
        },
      });
      if (jugada.estado === "CANJEADO")
        throw new ConflictException(
          `Este premio ya se entregó el ${jugada.canjeadoEn?.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}.`,
        );
      if (jugada.estado !== "PENDIENTE")
        throw new BadRequestException(
          "Este código no tiene un premio para entregar.",
        );
      if (vencida(jugada))
        throw new BadRequestException("Este premio ya venció.");
      if (branchId) {
        const sucursal = await tx.branch.findFirst({
          where: { id: branchId, organizationId: org },
          select: { id: true },
        });
        if (!sucursal)
          throw new ForbiddenException("La sucursal no está disponible.");
      }
      const canjeada = await tx.juegoJugada.update({
        where: { id: jugada.id },
        data: {
          estado: "CANJEADO",
          canjeadoEn: new Date(),
          canjeadoPor: actor,
          canjeadoSucursal: branchId ?? null,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: org,
          branchId: branchId ?? null,
          actorId: actor,
          entityType: "JuegoJugada",
          entityId: jugada.id,
          action: "JUEGO_PREMIO_CANJEADO",
          before: { estado: jugada.estado },
          after: { estado: "CANJEADO", codigo, premio: jugada.premioNombre },
        },
      });
      return {
        ...presentarJugada(canjeada, jugada.juego.nombre),
        cliente: jugada.customer.name,
        documento: jugada.customer.document,
      };
    });
  }

  // --- Catálogo (cliente) ----------------------------------------------------

  private async catalogoYSesion(slug: string, cookie: unknown) {
    const catalogo = await this.publico.catalogo(slug);
    const sesion = await this.publico.sesion(catalogo, cookie);
    return { catalogo, sesion };
  }

  /** Juegos activos, con probabilidades y lo que tiene el cliente para jugar. */
  async juegosPublicos(slug: string, cookie: unknown) {
    const { catalogo, sesion } = await this.catalogoYSesion(slug, cookie);
    if (catalogo.requireLogin && !sesion)
      throw new UnauthorizedException("Ingresá para ver los juegos.");
    const org = catalogo.organizationId;
    // Con el módulo oculto no se muestra ningún juego; "Mis premios" sigue.
    const visibles = (await this.tickets.configuracion(this.prisma, org))
      .juegosVisibles;
    const juegos = await this.prisma.juego.findMany({
      where: {
        organizationId: org,
        activo: true,
        ...(visibles ? {} : { id: { in: [] } }),
      },
      include: conPremios,
      orderBy: { createdAt: "asc" },
    });
    const puntosActivos = await this.puntosEnCatalogo(org);
    const hoy = sesion
      ? await this.prisma.juegoJugada.groupBy({
          by: ["juegoId"],
          where: {
            organizationId: org,
            customerId: sesion.customerId,
            createdAt: { gte: inicioDelDia() },
          },
          _count: { _all: true },
        })
      : [];
    const jugadasHoy = new Map(hoy.map((h) => [h.juegoId, h._count._all]));
    const config = await this.tickets.configuracion(this.prisma, org);
    return {
      ticketsActivos: config.ticketsActivos,
      ticketCadaMinor: config.ticketsActivos
        ? (config.ticketCadaMinor?.toString() ?? null)
        : null,
      tickets: sesion
        ? await this.tickets.saldo(this.prisma, org, sesion.customerId)
        : null,
      puntos:
        sesion && puntosActivos && this.puntos
          ? (await this.puntos.saldoDe(this.prisma, org, sesion.customerId))
              .disponible
          : null,
      juegos: juegos.map((juego) => {
        const visibles = juego.premios.filter(sorteable);
        const pesos = probabilidades(visibles);
        return {
          id: juego.id,
          tipo: juego.tipo,
          nombre: juego.nombre,
          descripcion: juego.descripcion,
          costoTickets: juego.costoTickets,
          costoPuntos: puntosActivos ? juego.costoPuntos : null,
          limiteDiario: juego.limiteDiario,
          jugadasHoy: jugadasHoy.get(juego.id) ?? 0,
          premios: visibles.map((p, i) => ({
            id: p.id,
            nombre: p.nombre,
            descripcion: p.descripcion,
            tipo: p.tipo,
            color: p.color,
            probabilidadBps: pesos[i]!,
          })),
        };
      }),
    };
  }

  /**
   * Una jugada: cobra (tickets o puntos), sortea en el servidor, guarda la
   * foto del premio y acredita lo que se acredita solo. Todo en una
   * transacción; reintentar con el mismo `requestId` devuelve la misma jugada.
   */
  async jugar(
    slug: string,
    cookie: unknown,
    juegoId: string,
    entrada: { requestId: string; pago: "TICKETS" | "PUNTOS" },
  ) {
    const { catalogo, sesion } = await this.catalogoYSesion(slug, cookie);
    if (!sesion) throw new UnauthorizedException("Ingresá para jugar.");
    const org = catalogo.organizationId;
    if (!(await this.tickets.configuracion(this.prisma, org)).juegosVisibles)
      throw new BadRequestException(
        "Los juegos no están disponibles por ahora.",
      );
    const previa = await this.prisma.juegoJugada.findUnique({
      where: {
        organizationId_requestId: {
          organizationId: org,
          requestId: entrada.requestId,
        },
      },
    });
    if (previa) {
      if (previa.customerId !== sesion.customerId || previa.juegoId !== juegoId)
        throw new ConflictException("Esa jugada no es tuya.");
      return this.resultado(org, sesion.customerId, previa);
    }
    try {
      const jugada = await this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM "Juego" WHERE id = ${juegoId}::uuid FOR UPDATE`;
          const juego = await tx.juego.findFirst({
            where: { id: juegoId, organizationId: org, activo: true },
            include: conPremios,
          });
          if (!juego)
            throw new NotFoundException("Este juego no está disponible.");
          const costo =
            entrada.pago === "TICKETS" ? juego.costoTickets : juego.costoPuntos;
          if (!costo)
            throw new BadRequestException(
              entrada.pago === "TICKETS"
                ? "Este juego no se juega con tickets."
                : "Este juego no se juega con puntos.",
            );
          if (juego.limiteDiario) {
            const hoy = await tx.juegoJugada.count({
              where: {
                organizationId: org,
                juegoId,
                customerId: sesion.customerId,
                createdAt: { gte: inicioDelDia() },
              },
            });
            if (hoy >= juego.limiteDiario)
              throw new BadRequestException(
                "Ya jugaste las veces de hoy. Volvé mañana.",
              );
          }
          const indice = sortear(juego.premios, (n) => randomInt(n));
          if (indice === null)
            throw new BadRequestException(
              "Este juego se quedó sin premios por ahora.",
            );
          const premio = juego.premios[indice]!;
          const id = randomUUID();
          const nota = `Juego: ${juego.nombre}`;
          if (entrada.pago === "TICKETS")
            await this.tickets.usar(tx, {
              org,
              customerId: sesion.customerId,
              tickets: costo,
              jugadaId: id,
              nota,
            });
          else {
            if (!this.puntos)
              throw new BadRequestException("Los puntos no están disponibles.");
            await this.puntos.gastarEnJuego(tx, {
              org,
              customerId: sesion.customerId,
              puntos: costo,
              nota,
            });
          }
          const estado = estadoDelPremio(premio.tipo);
          let codigo: string | null = null;
          if (estado === "PENDIENTE")
            for (let intento = 0; intento < 5 && !codigo; intento++) {
              const candidato = codigoDeCanje((n) => randomInt(n));
              if (
                !(await tx.juegoJugada.findUnique({
                  where: { codigo: candidato },
                }))
              )
                codigo = candidato;
            }
          const creada = await tx.juegoJugada.create({
            data: {
              id,
              organizationId: org,
              juegoId,
              premioId: premio.id,
              customerId: sesion.customerId,
              portalUserId: sesion.portalUserId,
              requestId: entrada.requestId,
              pago: entrada.pago,
              costo,
              premioNombre: premio.nombre,
              premioDescripcion: premio.descripcion,
              premioTipo: premio.tipo,
              premioValor: premio.valor,
              estado,
              codigo,
              venceEn:
                estado === "PENDIENTE"
                  ? new Date(Date.now() + juego.venceDias * DIA_MS)
                  : null,
            },
          });
          await tx.juegoPremio.update({
            where: { id: premio.id },
            data: { entregados: { increment: 1 } },
          });
          const cantidad = Number(premio.valor ?? 0n);
          if (premio.tipo === "PUNTOS" && this.puntos && cantidad > 0)
            await this.puntos.acreditarPremioDeJuego(tx, {
              org,
              customerId: sesion.customerId,
              puntos: cantidad,
              nota: `Premio: ${nota}`,
            });
          if (premio.tipo === "TICKETS" && cantidad > 0)
            await this.tickets.acreditarPremio(tx, {
              org,
              customerId: sesion.customerId,
              tickets: cantidad,
              jugadaId: id,
              nota: `Premio: ${nota}`,
            });
          return creada;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return this.resultado(org, sesion.customerId, jugada);
    } catch (causa) {
      // Dos pestañas con el mismo intento: gana una y la otra ve su jugada.
      if (
        causa instanceof Prisma.PrismaClientKnownRequestError &&
        causa.code === "P2002"
      ) {
        const ganadora = await this.prisma.juegoJugada.findUnique({
          where: {
            organizationId_requestId: {
              organizationId: org,
              requestId: entrada.requestId,
            },
          },
        });
        if (ganadora?.customerId === sesion.customerId)
          return this.resultado(org, sesion.customerId, ganadora);
      }
      throw causa;
    }
  }

  private async resultado(org: string, customerId: string, jugada: Jugada) {
    const juego = await this.prisma.juego.findUniqueOrThrow({
      where: { id: jugada.juegoId },
      select: { nombre: true },
    });
    return {
      jugada: presentarJugada(jugada, juego.nombre),
      premioId: jugada.premioId,
      tickets: await this.tickets.saldo(this.prisma, org, customerId),
      puntos:
        this.puntos && (await this.puntosEnCatalogo(org))
          ? (await this.puntos.saldoDe(this.prisma, org, customerId)).disponible
          : null,
    };
  }

  /** Los premios del cliente, con sus códigos. */
  async misPremios(slug: string, cookie: unknown) {
    const { catalogo, sesion } = await this.catalogoYSesion(slug, cookie);
    if (!sesion)
      throw new UnauthorizedException("Ingresá para ver tus premios.");
    if (!(await this.tickets.habilitado(this.prisma, catalogo.organizationId)))
      return [];
    const filas = await this.prisma.juegoJugada.findMany({
      where: {
        organizationId: catalogo.organizationId,
        customerId: sesion.customerId,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { juego: { select: { nombre: true } } },
    });
    return filas.map((f) => presentarJugada(f, f.juego.nombre));
  }
}
