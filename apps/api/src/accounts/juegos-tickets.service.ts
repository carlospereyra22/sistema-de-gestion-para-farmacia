import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { JuegoTicketTipo, Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import {
  PREMIOS_DE_DESCUENTO,
  descuentoDelPremio,
  normalizarCodigo,
  ticketsPorMonto,
} from "./juegos-reglas";
import { proporcional } from "./puntos-reglas";

type Db = PrismaService | Prisma.TransactionClient;

/** Canal de la compra que suma tickets, como los puntos. */
export type CanalTickets = "POS" | "CATALOG";

/**
 * Tickets de los juegos del catálogo (SISTEMA-132): el cliente gana uno cada
 * $X cobrados en una compra (en la farmacia o en un pedido del catálogo) y los
 * gasta para jugar. Libro en `JuegoTicketMovimiento`: el saldo es la suma.
 * Vive junto a los puntos para que Ventas lo use sin depender del catálogo.
 */
@Injectable()
export class JuegosTicketsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Módulo Juegos habilitado por la plataforma (SISTEMA-133). */
  async habilitado(db: Db, org: string) {
    const organizacion = await db.organization.findUnique({
      where: { id: org },
      select: { juegosEnabled: true },
    });
    return Boolean(organizacion?.juegosEnabled);
  }

  /** Rechaza si la plataforma no habilitó Juegos para la farmacia. */
  async exigirHabilitado(db: Db, org: string) {
    if (!(await this.habilitado(db, org)))
      throw new ForbiddenException(
        "Juegos no está habilitado para esta empresa.",
      );
  }

  /**
   * Configuración de la farmacia; sin guardar, los tickets están apagados.
   * Con el módulo deshabilitado (SISTEMA-133) no se suman tickets ni se
   * muestran juegos, aunque lo guardado diga otra cosa: no se borra nada.
   */
  async configuracion(db: Db, org: string) {
    const [fila, habilitado] = await Promise.all([
      db.juegosConfiguracion.findUnique({ where: { organizationId: org } }),
      this.habilitado(db, org),
    ]);
    return {
      ticketsActivos: habilitado && (fila?.ticketsActivos ?? false),
      ticketCadaMinor: fila?.ticketCadaMinor ?? null,
      ticketsEnFarmacia: fila?.ticketsEnFarmacia ?? true,
      ticketsEnCatalogo: fila?.ticketsEnCatalogo ?? true,
      juegosVisibles: habilitado && (fila?.juegosVisibles ?? true),
    };
  }

  async saldo(db: Db, org: string, customerId: string) {
    const suma = await db.juegoTicketMovimiento.aggregate({
      where: { organizationId: org, customerId },
      _sum: { tickets: true },
    });
    return suma._sum.tickets ?? 0;
  }

  private mover(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      customerId: string;
      branchId?: string | null;
      tipo: JuegoTicketTipo;
      tickets: number;
      saleId?: string;
      jugadaId?: string;
      nota?: string;
      actorId?: string | null;
      at?: Date;
    },
  ) {
    return tx.juegoTicketMovimiento.create({
      data: {
        organizationId: datos.org,
        customerId: datos.customerId,
        branchId: datos.branchId ?? null,
        tipo: datos.tipo,
        tickets: datos.tickets,
        saleId: datos.saleId,
        jugadaId: datos.jugadaId,
        nota: datos.nota,
        actorId: datos.actorId ?? null,
        ...(datos.at ? { createdAt: datos.at } : {}),
      },
    });
  }

  /**
   * Suma los tickets de una venta por lo cobrado en el momento (la misma base
   * que los puntos). Devuelve cuántos sumó; 0 si están apagados en el canal.
   */
  async sumarPorVenta(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      branchId: string;
      customerId: string;
      saleId: string;
      baseMinor: bigint;
      canal: CanalTickets;
      actorId: string;
      at?: Date;
    },
  ) {
    const conf = await this.configuracion(tx, datos.org);
    const canal =
      datos.canal === "POS" ? conf.ticketsEnFarmacia : conf.ticketsEnCatalogo;
    if (!conf.ticketsActivos || !canal) return 0;
    const tickets = ticketsPorMonto(datos.baseMinor, conf.ticketCadaMinor);
    if (tickets <= 0) return 0;
    await this.mover(tx, {
      org: datos.org,
      customerId: datos.customerId,
      branchId: datos.branchId,
      tipo: "EARN",
      tickets,
      saleId: datos.saleId,
      actorId: datos.actorId,
      at: datos.at,
    });
    return tickets;
  }

  /**
   * Anular una venta saca los tickets que sumó (aunque estén apagados). Si ya
   * se usaron, el saldo queda negativo y no deja jugar hasta volver a sumar.
   * Una nota de crédito (`porDevolucion`) saca la parte de lo devuelto hasta
   * ahora, igual que los puntos (SISTEMA-216).
   */
  async revertirVenta(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      branchId: string;
      saleId: string;
      actorId: string;
      porDevolucion?: boolean;
    },
  ) {
    const sumados = await tx.juegoTicketMovimiento.findMany({
      where: { organizationId: datos.org, saleId: datos.saleId },
      select: { customerId: true, tickets: true },
    });
    let neto = sumados.reduce((s, m) => s + m.tickets, 0);
    if (neto > 0 && datos.porDevolucion) {
      const venta = await tx.sale.findFirstOrThrow({
        where: { id: datos.saleId, organizationId: datos.org },
        select: {
          totalMinor: true,
          customerReturns: { select: { totalMinor: true } },
        },
      });
      const ganados = sumados.reduce((s, m) => s + Math.max(0, m.tickets), 0);
      const devuelto = venta.customerReturns.reduce(
        (s, nota) => s + (nota.totalMinor ?? 0n),
        0n,
      );
      neto -= ganados - proporcional(ganados, devuelto, venta.totalMinor);
    }
    if (neto <= 0) return 0;
    await this.mover(tx, {
      org: datos.org,
      customerId: sumados[0]!.customerId,
      branchId: datos.branchId,
      tipo: "REVERSAL",
      tickets: -neto,
      saleId: datos.saleId,
      nota: datos.porDevolucion
        ? "Devolución de la compra"
        : "Anulación de la venta",
      actorId: datos.actorId,
    });
    return neto;
  }

  /** Gasta tickets en una jugada. Bloquea al cliente antes de mirar el saldo. */
  async usar(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      customerId: string;
      tickets: number;
      jugadaId: string;
      nota: string;
    },
  ) {
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${datos.customerId}::uuid FOR UPDATE`;
    const saldo = await this.saldo(tx, datos.org, datos.customerId);
    if (saldo < datos.tickets)
      throw new BadRequestException(
        datos.tickets === 1
          ? "No tenés tickets. Los ganás con tus compras."
          : `Necesitás ${datos.tickets} tickets y tenés ${Math.max(0, saldo)}.`,
      );
    await this.mover(tx, {
      org: datos.org,
      customerId: datos.customerId,
      tipo: "USE",
      tickets: -datos.tickets,
      jugadaId: datos.jugadaId,
      nota: datos.nota,
    });
  }

  /** Premio de tickets: se suman solos. */
  async acreditarPremio(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      customerId: string;
      tickets: number;
      jugadaId: string;
      nota: string;
    },
  ) {
    await this.mover(tx, {
      org: datos.org,
      customerId: datos.customerId,
      tipo: "PRIZE",
      tickets: datos.tickets,
      jugadaId: datos.jugadaId,
      nota: datos.nota,
    });
  }

  /**
   * Premio de descuento que se canjea en una venta (SISTEMA-132): bloquea la
   * jugada, revisa que sea del cliente, que esté para canjear y sin vencer, y
   * calcula el descuento sobre el total. No la marca: eso lo hace
   * `enlazarPremio` cuando la venta ya existe, en la misma transacción.
   */
  async premioParaVenta(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      codigo: string;
      customerId: string | undefined;
      totalMinor: bigint;
    },
  ) {
    await this.exigirHabilitado(tx, datos.org);
    const codigo = normalizarCodigo(datos.codigo);
    if (!codigo)
      throw new BadRequestException("El código tiene 8 letras y números.");
    const filas = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "JuegoJugada"
      WHERE "organizationId" = ${datos.org}::uuid AND codigo = ${codigo}
      FOR UPDATE`;
    const id = filas[0]?.id;
    if (!id)
      throw new NotFoundException("No hay ningún premio con ese código.");
    const jugada = await tx.juegoJugada.findUniqueOrThrow({ where: { id } });
    if (jugada.estado === "CANJEADO")
      throw new ConflictException("Este premio ya se usó.");
    if (jugada.estado !== "PENDIENTE")
      throw new BadRequestException(
        "Este código no tiene un premio para canjear.",
      );
    if (jugada.venceEn && jugada.venceEn <= new Date())
      throw new BadRequestException("Este premio ya venció.");
    if (!PREMIOS_DE_DESCUENTO.includes(jugada.premioTipo))
      throw new BadRequestException(
        "Este premio no es un descuento: entregalo desde Catálogo online → Juegos.",
      );
    if (jugada.customerId !== datos.customerId)
      throw new BadRequestException(
        "El premio es de otro cliente: elegí en la venta al cliente que lo ganó.",
      );
    const descuentoMinor = descuentoDelPremio(
      jugada.premioTipo,
      jugada.premioValor,
      datos.totalMinor,
    );
    // Una venta necesita algún cobro: el premio no puede cubrirla entera.
    if (descuentoMinor >= datos.totalMinor)
      throw new BadRequestException(
        "El premio cubre toda la compra: agregá productos para poder usarlo.",
      );
    return {
      jugadaId: jugada.id,
      codigo,
      nombre: jugada.premioNombre,
      descuentoMinor,
    };
  }

  /** La venta ya existe: el premio queda usado en ella (con auditoría). */
  async enlazarPremio(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      branchId: string;
      actorId: string;
      saleId: string;
      jugadaId: string;
      codigo: string;
      nombre: string;
      descuentoMinor: bigint;
    },
  ) {
    await tx.juegoJugada.update({
      where: { id: datos.jugadaId },
      data: {
        estado: "CANJEADO",
        canjeadoEn: new Date(),
        canjeadoPor: datos.actorId,
        canjeadoSucursal: datos.branchId,
        saleId: datos.saleId,
        descuentoMinor: datos.descuentoMinor,
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: datos.org,
        branchId: datos.branchId,
        actorId: datos.actorId,
        entityType: "JuegoJugada",
        entityId: datos.jugadaId,
        action: "JUEGO_PREMIO_CANJEADO",
        before: { estado: "PENDIENTE" },
        after: {
          estado: "CANJEADO",
          codigo: datos.codigo,
          premio: datos.nombre,
          saleId: datos.saleId,
          descuentoMinor: datos.descuentoMinor.toString(),
        },
      },
    });
  }

  /**
   * Anular la venta devuelve el premio: vuelve a estar para canjear (con su
   * vencimiento de siempre). Sin premio en la venta no hace nada.
   */
  async devolverPremio(
    tx: Prisma.TransactionClient,
    datos: { org: string; branchId: string; actorId: string; saleId: string },
  ) {
    const jugada = await tx.juegoJugada.findFirst({
      where: { organizationId: datos.org, saleId: datos.saleId },
      select: { id: true, codigo: true, descuentoMinor: true },
    });
    if (!jugada) return false;
    await tx.juegoJugada.update({
      where: { id: jugada.id },
      data: {
        estado: "PENDIENTE",
        canjeadoEn: null,
        canjeadoPor: null,
        canjeadoSucursal: null,
        saleId: null,
        descuentoMinor: null,
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: datos.org,
        branchId: datos.branchId,
        actorId: datos.actorId,
        entityType: "JuegoJugada",
        entityId: jugada.id,
        action: "JUEGO_PREMIO_DEVUELTO",
        before: {
          estado: "CANJEADO",
          saleId: datos.saleId,
          descuentoMinor: jugada.descuentoMinor?.toString() ?? null,
        },
        after: { estado: "PENDIENTE", codigo: jugada.codigo },
      },
    });
    return true;
  }
}
