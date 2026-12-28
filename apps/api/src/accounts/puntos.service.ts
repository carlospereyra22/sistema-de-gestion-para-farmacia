import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import {
  Prisma,
  type PointsChannel,
  type PointsMovementType,
  type PointsSettings,
} from "@prisma/client";

import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  canjear,
  consumirLotes,
  proporcional,
  puntosPorMonto,
  restanteDeLoteNuevo,
  vencimientoDeLote,
  type ErrorCanje,
  type ReglasPuntos,
} from "./puntos-reglas";

/**
 * Puntos de clientes (SISTEMA-129). Ver docs/PUNTOS.md.
 *
 * - La plataforma habilita el módulo (`Organization.pointsEnabled`) y la
 *   farmacia lo configura (`PointsSettings`, una fila por organización: el
 *   saldo vale en todas las sucursales).
 * - El saldo de un cliente es la suma de su libro (`CustomerPointsMovement`).
 *   Los movimientos que suman son lotes con lo que queda sin usar; canjear,
 *   revertir y vencer consumen los lotes que vencen antes.
 * - Ventas, cobros, anulaciones y notas de crédito llaman a estos métodos
 *   dentro de su propia transacción (`tx`), con el cliente bloqueado.
 */

export type CanalPuntos = PointsChannel;

type Db = Prisma.TransactionClient | PrismaService;

/** Lo que se configura desde Organización › Datos generales. */
export type ConfiguracionPuntosInput = {
  paused: boolean;
  posActive: boolean;
  catalogActive: boolean;
  earnMode: "PERCENT" | "PER_AMOUNT";
  earnPercentBps?: number | null;
  earnStepMinor?: string | null;
  pointValueMinor: string;
  /** Cuántos puntos valen `pointValueMinor` ("5 puntos = $1"). */
  pointsPerValue?: number;
  minRedeemPoints: number;
  maxRedeemPercentBps: number;
  expiryMonths: number | null;
};

/** Configuración inicial: 10 % de lo cobrado vuelve en puntos de $1. */
const INICIAL = {
  paused: false,
  posActive: true,
  catalogActive: false,
  earnMode: "PERCENT" as const,
  earnPercentBps: 1000,
  earnStepMinor: null,
  pointValueMinor: 100n,
  pointsPerValue: 1,
  minRedeemPoints: 0,
  maxRedeemPercentBps: 10000,
  expiryMonths: null,
};

type Configuracion = Pick<
  PointsSettings,
  | "paused"
  | "posActive"
  | "catalogActive"
  | "earnMode"
  | "earnPercentBps"
  | "earnStepMinor"
  | "pointValueMinor"
  | "pointsPerValue"
  | "minRedeemPoints"
  | "maxRedeemPercentBps"
  | "expiryMonths"
>;

/** Reglas vigentes de un canal (habilitado, sin pausa y con el canal activo). */
export type ReglasDelCanal = ReglasPuntos & { expiryMonths: number | null };

const MENSAJE_CANJE: Record<ErrorCanje, string> = {
  PUNTOS_INVALIDOS: "Ingresá una cantidad de puntos válida.",
  MINIMO: "No llega al mínimo de puntos para canjear.",
  SALDO: "El cliente no tiene esos puntos disponibles.",
  TOPE: "Los puntos superan la parte de la compra que se puede pagar con puntos.",
};

/** Cada cuánto corre el vencimiento de puntos en el worker. */
const VENCER_CADA_MS = 6 * 60 * 60 * 1000;

/** Pedidos del catálogo cuyos puntos siguen apartados. */
const PEDIDO_ABIERTO = ["RECEIVED", "CONFIRMED"] as const;

function reglasDe(configuracion: Configuracion): ReglasDelCanal {
  return {
    earnMode: configuracion.earnMode,
    earnPercentBps: configuracion.earnPercentBps,
    earnStepMinor: configuracion.earnStepMinor,
    pointValueMinor: configuracion.pointValueMinor,
    pointsPerValue: configuracion.pointsPerValue,
    minRedeemPoints: configuracion.minRedeemPoints,
    maxRedeemPercentBps: configuracion.maxRedeemPercentBps,
    expiryMonths: configuracion.expiryMonths,
  };
}

function presentarConfiguracion(configuracion: Configuracion) {
  return {
    paused: configuracion.paused,
    posActive: configuracion.posActive,
    catalogActive: configuracion.catalogActive,
    earnMode: configuracion.earnMode,
    earnPercentBps: configuracion.earnPercentBps,
    earnStepMinor: configuracion.earnStepMinor?.toString() ?? null,
    pointValueMinor: configuracion.pointValueMinor.toString(),
    pointsPerValue: configuracion.pointsPerValue,
    minRedeemPoints: configuracion.minRedeemPoints,
    maxRedeemPercentBps: configuracion.maxRedeemPercentBps,
    expiryMonths: configuracion.expiryMonths,
  };
}

/** Valida y normaliza lo que manda la pantalla de configuración. */
export function validarConfiguracion(
  input: ConfiguracionPuntosInput,
): Configuracion {
  const entero = (valor: unknown) =>
    typeof valor === "number" && Number.isSafeInteger(valor);
  const importe = (valor: string | null | undefined) =>
    typeof valor === "string" && /^\d{1,15}$/.test(valor)
      ? BigInt(valor)
      : null;
  if (input.earnMode !== "PERCENT" && input.earnMode !== "PER_AMOUNT")
    throw new BadRequestException("Elegí cómo se suman los puntos.");
  let earnPercentBps: number | null = null;
  let earnStepMinor: bigint | null = null;
  if (input.earnMode === "PERCENT") {
    if (
      !entero(input.earnPercentBps) ||
      input.earnPercentBps! < 1 ||
      input.earnPercentBps! > 10000
    )
      throw new BadRequestException(
        "El porcentaje que vuelve en puntos tiene que ser entre 0,01 % y 100 %.",
      );
    earnPercentBps = input.earnPercentBps!;
  } else {
    earnStepMinor = importe(input.earnStepMinor);
    if (!earnStepMinor || earnStepMinor <= 0n)
      throw new BadRequestException(
        "Indicá cada cuántos pesos se suma un punto.",
      );
  }
  const pointValueMinor = importe(input.pointValueMinor);
  if (!pointValueMinor || pointValueMinor <= 0n)
    throw new BadRequestException("Indicá cuánto descuentan los puntos.");
  const pointsPerValue = input.pointsPerValue ?? 1;
  if (
    !entero(pointsPerValue) ||
    pointsPerValue < 1 ||
    pointsPerValue > 1_000_000
  )
    throw new BadRequestException(
      "Indicá cuántos puntos hacen falta para ese descuento.",
    );
  if (
    !entero(input.minRedeemPoints) ||
    input.minRedeemPoints < 0 ||
    input.minRedeemPoints > 100_000_000
  )
    throw new BadRequestException("El mínimo para canjear no es válido.");
  if (
    !entero(input.maxRedeemPercentBps) ||
    input.maxRedeemPercentBps < 1 ||
    input.maxRedeemPercentBps > 10000
  )
    throw new BadRequestException(
      "La parte de la compra que se paga con puntos tiene que ser entre 0,01 % y 100 %.",
    );
  if (
    input.expiryMonths !== null &&
    (!entero(input.expiryMonths) ||
      input.expiryMonths < 1 ||
      input.expiryMonths > 120)
  )
    throw new BadRequestException(
      "El vencimiento tiene que ser entre 1 y 120 meses, o sin vencimiento.",
    );
  return {
    paused: Boolean(input.paused),
    posActive: Boolean(input.posActive),
    catalogActive: Boolean(input.catalogActive),
    earnMode: input.earnMode,
    earnPercentBps,
    earnStepMinor,
    pointValueMinor,
    pointsPerValue,
    minRedeemPoints: input.minRedeemPoints,
    maxRedeemPercentBps: input.maxRedeemPercentBps,
    expiryMonths: input.expiryMonths,
  };
}

export function mensajeDeCanje(error: ErrorCanje): string {
  return MENSAJE_CANJE[error];
}

@Injectable()
export class PuntosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PuntosService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    // Sólo el worker vence puntos: las copias de la API y los comandos de
    // servidor arrancan con POINTS_EXPIRY_SCHEDULER=off.
    if (process.env.POINTS_EXPIRY_SCHEDULER === "off") return;
    void this.correrVencimiento();
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }

  private async correrVencimiento() {
    try {
      const vencidos = await this.vencer(new Date());
      if (vencidos) this.logger.log(`Lotes de puntos vencidos: ${vencidos}.`);
    } catch (cause) {
      this.logger.error(
        "No se pudieron vencer los puntos.",
        cause instanceof Error ? cause.stack : undefined,
      );
    }
    this.timer = setTimeout(
      () => void this.correrVencimiento(),
      VENCER_CADA_MS,
    );
  }

  // ---------------------------------------------------------------- lectura

  /** Si el módulo está habilitado y la configuración guardada (o la inicial). */
  private async leer(db: Db, org: string) {
    const organizacion = await db.organization.findUnique({
      where: { id: org },
      select: { pointsEnabled: true, pointsSettings: true },
    });
    if (!organizacion) throw new NotFoundException("Empresa no encontrada.");
    return {
      habilitado: organizacion.pointsEnabled,
      guardada: Boolean(organizacion.pointsSettings),
      configuracion: (organizacion.pointsSettings ?? INICIAL) as Configuracion,
    };
  }

  /**
   * Reglas con las que un canal suma y canjea ahora, o null si el módulo no
   * está habilitado, no se configuró, está en pausa o el canal está apagado.
   */
  async reglasDelCanal(
    db: Db,
    org: string,
    canal: CanalPuntos,
  ): Promise<ReglasDelCanal | null> {
    const { habilitado, guardada, configuracion } = await this.leer(db, org);
    if (!habilitado || !guardada || configuracion.paused) return null;
    if (
      canal === "POS" ? !configuracion.posActive : !configuracion.catalogActive
    )
      return null;
    return reglasDe(configuracion);
  }

  /** Estado para las pantallas que muestran puntos (POS, clientes, catálogo). */
  async estado(actor: string, org: string) {
    await this.miembro(actor, org);
    return this.estadoPublico(this.prisma, org);
  }

  async estadoPublico(db: Db, org: string) {
    const { habilitado, guardada, configuracion } = await this.leer(db, org);
    const activo = habilitado && guardada && !configuracion.paused;
    return {
      habilitado,
      configurado: guardada,
      pausado: configuracion.paused,
      pos: activo && configuracion.posActive,
      catalogo: activo && configuracion.catalogActive,
      reglas:
        habilitado && guardada ? presentarConfiguracion(configuracion) : null,
    };
  }

  async configuracion(actor: string, org: string) {
    await this.permiso(actor, org, ["ORGANIZATION_READ", "POINTS_MANAGE"]);
    const { habilitado, guardada, configuracion } = await this.leer(
      this.prisma,
      org,
    );
    return {
      habilitado,
      guardada,
      ...presentarConfiguracion(configuracion),
    };
  }

  async guardarConfiguracion(
    actor: string,
    org: string,
    input: ConfiguracionPuntosInput,
  ) {
    await this.permiso(actor, org, ["POINTS_MANAGE"]);
    const datos = validarConfiguracion(input);
    return this.prisma.$transaction(async (tx) => {
      const organizacion = await tx.organization.findUnique({
        where: { id: org },
        select: { pointsEnabled: true, pointsSettings: true },
      });
      if (!organizacion) throw new NotFoundException("Empresa no encontrada.");
      if (!organizacion.pointsEnabled)
        throw new ForbiddenException(
          "El módulo de puntos no está habilitado para esta empresa.",
        );
      const antes = organizacion.pointsSettings;
      const guardada = await tx.pointsSettings.upsert({
        where: { organizationId: org },
        create: { organizationId: org, ...datos, updatedById: actor },
        update: { ...datos, updatedById: actor },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId: org,
        actorId: actor,
        entityType: "POINTS_SETTINGS",
        entityId: org,
        action: antes ? "POINTS_SETTINGS_UPDATED" : "POINTS_SETTINGS_CREATED",
        ...(antes ? { before: presentarConfiguracion(antes) } : {}),
        after: presentarConfiguracion(guardada),
      });
      return {
        habilitado: true,
        guardada: true,
        ...presentarConfiguracion(guardada),
      };
    });
  }

  /** Saldo, lo apartado en pedidos del catálogo y lo próximo a vencer. */
  async saldoDe(db: Db, org: string, customerId: string, ahora = new Date()) {
    // En orden (no Promise.all): también corre dentro de transacciones.
    const suma = await db.customerPointsMovement.aggregate({
      where: { organizationId: org, customerId },
      _sum: { points: true },
    });
    const abiertos = await db.catalogOrder.findMany({
      where: {
        organizationId: org,
        customerId,
        status: { in: [...PEDIDO_ABIERTO] },
        pointsReserved: { gt: 0 },
      },
      select: { id: true, pointsReserved: true },
    });
    const proximo = await db.customerPointsMovement.findFirst({
      where: {
        organizationId: org,
        customerId,
        remaining: { gt: 0 },
        expiresAt: { gt: ahora },
      },
      orderBy: { expiresAt: "asc" },
      select: { expiresAt: true },
    });
    const vendidos = abiertos.length
      ? new Set(
          (
            await db.sale.findMany({
              where: {
                organizationId: org,
                catalogOrderId: { in: abiertos.map((pedido) => pedido.id) },
              },
              select: { catalogOrderId: true },
            })
          ).map((venta) => venta.catalogOrderId),
        )
      : new Set<string | null>();
    const reservado = abiertos
      .filter((pedido) => !vendidos.has(pedido.id))
      .reduce((total, pedido) => total + pedido.pointsReserved, 0);
    const saldo = suma._sum.points ?? 0;
    let porVencer: { puntos: number; fecha: string } | null = null;
    if (proximo?.expiresAt) {
      const mismoDia = await db.customerPointsMovement.aggregate({
        where: {
          organizationId: org,
          customerId,
          remaining: { gt: 0 },
          expiresAt: proximo.expiresAt,
        },
        _sum: { remaining: true },
      });
      porVencer = {
        puntos: mismoDia._sum.remaining ?? 0,
        fecha: proximo.expiresAt.toISOString(),
      };
    }
    return {
      saldo,
      reservado,
      disponible: Math.max(0, saldo - reservado),
      porVencer,
    };
  }

  /** Ficha del cliente: saldo, historial y pedidos del catálogo para vender. */
  async cliente(actor: string, org: string, customerId: string, pagina = 1) {
    await this.permiso(actor, org, [
      "PARTY_READ",
      "PARTY_MANAGE",
      "SALE_MANAGE",
      "ACCOUNT_READ",
    ]);
    const cliente = await this.prisma.customer.findFirst({
      where: { id: customerId, organizationId: org },
      select: { id: true, name: true },
    });
    if (!cliente) throw new NotFoundException("El cliente no está disponible.");
    const porPagina = 10;
    const actual = Math.max(1, Math.floor(pagina) || 1);
    const [saldo, total, movimientos, pedidos] = await Promise.all([
      this.saldoDe(this.prisma, org, customerId),
      this.prisma.customerPointsMovement.count({
        where: { organizationId: org, customerId },
      }),
      this.prisma.customerPointsMovement.findMany({
        where: { organizationId: org, customerId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (actual - 1) * porPagina,
        take: porPagina,
      }),
      this.pedidosParaVender(this.prisma, org, customerId),
    ]);
    const sucursales = await this.prisma.branch.findMany({
      where: {
        organizationId: org,
        id: {
          in: movimientos.flatMap((m) => (m.branchId ? [m.branchId] : [])),
        },
      },
      select: { id: true, name: true },
    });
    const nombre = new Map(sucursales.map((s) => [s.id, s.name]));
    return {
      ...saldo,
      movimientos: movimientos.map((m) => ({
        id: m.id,
        type: m.type,
        channel: m.channel,
        points: m.points,
        remaining: m.remaining,
        expiresAt: m.expiresAt?.toISOString() ?? null,
        saleId: m.saleId,
        accountMovementId: m.accountMovementId,
        catalogOrderId: m.catalogOrderId,
        note: m.note,
        branchName: m.branchId ? (nombre.get(m.branchId) ?? null) : null,
        createdAt: m.createdAt.toISOString(),
      })),
      total,
      pagina: actual,
      paginas: Math.max(1, Math.ceil(total / porPagina)),
      pedidosCatalogo: pedidos,
    };
  }

  /**
   * Pedidos del catálogo del cliente que se pueden vender en el POS: abiertos
   * o entregados hace poco, sin una venta que ya los use.
   */
  async pedidosParaVender(db: Db, org: string, customerId: string) {
    const desde = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
    const pedidos = await db.catalogOrder.findMany({
      where: {
        organizationId: org,
        customerId,
        paymentMethod: null,
        OR: [
          { status: { in: [...PEDIDO_ABIERTO] } },
          { status: "DELIVERED", deliveredAt: { gte: desde } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        number: true,
        status: true,
        pointsReserved: true,
        totalMinor: true,
        createdAt: true,
      },
    });
    if (!pedidos.length) return [];
    const vendidos = new Set(
      (
        await db.sale.findMany({
          where: {
            organizationId: org,
            catalogOrderId: { in: pedidos.map((p) => p.id) },
          },
          select: { catalogOrderId: true },
        })
      ).map((venta) => venta.catalogOrderId),
    );
    return pedidos
      .filter((pedido) => !vendidos.has(pedido.id))
      .map((pedido) => ({
        id: pedido.id,
        number: pedido.number,
        status: pedido.status,
        pointsReserved: pedido.pointsReserved,
        totalMinor: pedido.totalMinor.toString(),
        createdAt: pedido.createdAt.toISOString(),
      }));
  }

  /** Ajuste manual desde la ficha del cliente (con motivo y auditoría). */
  async ajustar(
    actor: string,
    org: string,
    customerId: string,
    input: {
      points: number;
      note: string;
      branchId?: string;
      /** Clave del ajuste (SISTEMA-216): es el id del movimiento. */
      requestId?: string;
    },
  ) {
    await this.permiso(actor, org, ["POINTS_MANAGE"]);
    const nota = input.note?.trim() ?? "";
    if (nota.length < 3)
      throw new BadRequestException("Indicá el motivo del ajuste.");
    if (
      !Number.isSafeInteger(input.points) ||
      input.points === 0 ||
      Math.abs(input.points) > 100_000_000
    )
      throw new BadRequestException("Ingresá una cantidad de puntos válida.");
    return this.prisma.$transaction(
      async (tx) => {
        const { habilitado, configuracion } = await this.leer(tx, org);
        if (!habilitado)
          throw new ForbiddenException(
            "El módulo de puntos no está habilitado para esta empresa.",
          );
        const cliente = await tx.customer.findFirst({
          where: { id: customerId, organizationId: org },
          select: { id: true },
        });
        if (!cliente)
          throw new NotFoundException("El cliente no está disponible.");
        await this.bloquearCliente(tx, customerId);
        const antes = await this.saldoTx(tx, org, customerId);
        // Ya se había guardado y la respuesta se perdió: no se repite.
        const previo = input.requestId
          ? await tx.customerPointsMovement.findUnique({
              where: { id: input.requestId },
            })
          : null;
        if (previo) {
          if (
            previo.organizationId !== org ||
            previo.customerId !== customerId ||
            previo.points !== input.points
          )
            throw new ConflictException(
              "Este ajuste ya se registró con otros datos.",
            );
          return { id: previo.id, saldo: antes };
        }
        const comun = {
          id: input.requestId,
          org,
          customerId,
          branchId: input.branchId ?? null,
          type: "ADJUSTMENT" as const,
          channel: null,
          note: nota.slice(0, 300),
          actorId: actor,
        };
        const movimiento =
          input.points > 0
            ? await this.agregar(tx, {
                ...comun,
                points: input.points,
                expiryMonths: configuracion.expiryMonths,
              })
            : await this.restar(tx, { ...comun, points: -input.points });
        await this.audit.recordInTransaction(tx, {
          organizationId: org,
          actorId: actor,
          entityType: "CUSTOMER_POINTS",
          entityId: movimiento.id,
          action: "POINTS_ADJUSTED",
          before: { customerId, saldo: antes },
          after: {
            customerId,
            points: input.points,
            saldo: antes + input.points,
            note: nota,
          },
        });
        return { id: movimiento.id, saldo: antes + input.points };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  // ------------------------------------------------- dentro de transacciones

  /** Bloquea al cliente: dos operaciones de puntos a la vez se ordenan. */
  async bloquearCliente(tx: Prisma.TransactionClient, customerId: string) {
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${customerId}::uuid FOR UPDATE`;
  }

  private async saldoTx(
    tx: Prisma.TransactionClient,
    org: string,
    customerId: string,
  ) {
    const suma = await tx.customerPointsMovement.aggregate({
      where: { organizationId: org, customerId },
      _sum: { points: true },
    });
    return suma._sum.points ?? 0;
  }

  /** Movimiento que suma: un lote nuevo (primero cubre un saldo negativo). */
  private async agregar(
    tx: Prisma.TransactionClient,
    datos: {
      id?: string;
      org: string;
      customerId: string;
      branchId: string | null;
      type: PointsMovementType;
      channel: PointsChannel | null;
      points: number;
      expiryMonths: number | null;
      saleId?: string;
      accountMovementId?: string;
      customerReturnId?: string;
      catalogOrderId?: string;
      note?: string;
      actorId: string | null;
      at?: Date;
    },
  ) {
    const saldo = await this.saldoTx(tx, datos.org, datos.customerId);
    const at = datos.at ?? new Date();
    return tx.customerPointsMovement.create({
      data: {
        id: datos.id,
        organizationId: datos.org,
        customerId: datos.customerId,
        branchId: datos.branchId,
        type: datos.type,
        channel: datos.channel,
        points: datos.points,
        remaining: restanteDeLoteNuevo(datos.points, saldo),
        expiresAt: vencimientoDeLote(at, datos.expiryMonths),
        saleId: datos.saleId,
        accountMovementId: datos.accountMovementId,
        customerReturnId: datos.customerReturnId,
        catalogOrderId: datos.catalogOrderId,
        note: datos.note,
        actorId: datos.actorId,
        createdAt: at,
      },
    });
  }

  /** Movimiento que resta: consume los lotes que vencen antes. */
  private async restar(
    tx: Prisma.TransactionClient,
    datos: {
      id?: string;
      org: string;
      customerId: string;
      branchId: string | null;
      type: PointsMovementType;
      channel: PointsChannel | null;
      points: number;
      saleId?: string;
      customerReturnId?: string;
      catalogOrderId?: string;
      note?: string;
      actorId: string | null;
      at?: Date;
    },
  ) {
    const lotes = await tx.customerPointsMovement.findMany({
      where: {
        organizationId: datos.org,
        customerId: datos.customerId,
        remaining: { gt: 0 },
      },
      select: { id: true, remaining: true, expiresAt: true, createdAt: true },
    });
    for (const { id, usados } of consumirLotes(
      lotes.map((lote) => ({ ...lote, remaining: lote.remaining ?? 0 })),
      datos.points,
    ))
      await tx.customerPointsMovement.update({
        where: { id },
        data: { remaining: { decrement: usados } },
      });
    return tx.customerPointsMovement.create({
      data: {
        id: datos.id,
        organizationId: datos.org,
        customerId: datos.customerId,
        branchId: datos.branchId,
        type: datos.type,
        channel: datos.channel,
        points: -datos.points,
        saleId: datos.saleId,
        customerReturnId: datos.customerReturnId,
        catalogOrderId: datos.catalogOrderId,
        note: datos.note,
        actorId: datos.actorId,
        ...(datos.at ? { createdAt: datos.at } : {}),
      },
    });
  }

  /**
   * Valida un canje antes de registrar la venta. `pedidoId`: los puntos que
   * el cliente apartó en ese pedido del catálogo cuentan como disponibles.
   */
  async validarCanje(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      customerId: string;
      canal: CanalPuntos;
      puntos: number;
      totalMinor: bigint;
      pedidoId?: string;
    },
  ): Promise<{
    puntos: number;
    descuentoMinor: bigint;
    reglas: ReglasDelCanal;
  }> {
    const reglas = await this.reglasDelCanal(tx, datos.org, datos.canal);
    if (!reglas)
      throw new BadRequestException(
        "Los puntos no se pueden usar ahora: el programa está en pausa o apagado en este canal.",
      );
    await this.bloquearCliente(tx, datos.customerId);
    const saldo = await this.saldoDe(tx, datos.org, datos.customerId);
    let propios = 0;
    if (datos.pedidoId) {
      const pedido = await tx.catalogOrder.findFirst({
        where: {
          id: datos.pedidoId,
          organizationId: datos.org,
          status: { in: [...PEDIDO_ABIERTO] },
        },
        select: { pointsReserved: true },
      });
      propios = pedido?.pointsReserved ?? 0;
    }
    const disponible = Math.min(saldo.saldo, saldo.disponible + propios);
    const resultado = canjear(
      reglas,
      datos.puntos,
      disponible,
      datos.totalMinor,
    );
    if ("error" in resultado)
      throw new BadRequestException(mensajeDeCanje(resultado.error));
    return {
      puntos: datos.puntos,
      descuentoMinor: resultado.descuentoMinor,
      reglas,
    };
  }

  /**
   * Gasta puntos en una jugada del catálogo (SISTEMA-132): como un canje, con
   * el canal Catálogo activo y sin tocar lo apartado en pedidos abiertos.
   */
  async gastarEnJuego(
    tx: Prisma.TransactionClient,
    datos: { org: string; customerId: string; puntos: number; nota: string },
  ) {
    const reglas = await this.reglasDelCanal(tx, datos.org, "CATALOG");
    if (!reglas)
      throw new BadRequestException(
        "Los puntos no se pueden usar ahora: el programa está en pausa o apagado en el catálogo.",
      );
    await this.bloquearCliente(tx, datos.customerId);
    const saldo = await this.saldoDe(tx, datos.org, datos.customerId);
    if (Math.min(saldo.saldo, saldo.disponible) < datos.puntos)
      throw new BadRequestException(
        `Necesitás ${datos.puntos} puntos y tenés ${Math.max(0, saldo.disponible)} disponibles.`,
      );
    await this.restar(tx, {
      org: datos.org,
      customerId: datos.customerId,
      branchId: null,
      type: "REDEEM",
      channel: "CATALOG",
      points: datos.puntos,
      note: datos.nota,
      actorId: null,
    });
  }

  /** Premio de puntos de un juego (SISTEMA-132): suma un lote, con su vencimiento. */
  async acreditarPremioDeJuego(
    tx: Prisma.TransactionClient,
    datos: { org: string; customerId: string; puntos: number; nota: string },
  ) {
    const { configuracion } = await this.leer(tx, datos.org);
    await this.agregar(tx, {
      org: datos.org,
      customerId: datos.customerId,
      branchId: null,
      type: "ADJUSTMENT",
      channel: "CATALOG",
      points: datos.puntos,
      expiryMonths: configuracion.expiryMonths,
      note: datos.nota,
      actorId: null,
    });
  }

  /** Registra el canje de una venta ya creada. */
  async registrarCanje(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      branchId: string;
      customerId: string;
      saleId: string;
      canal: CanalPuntos;
      puntos: number;
      descuentoMinor: bigint;
      actorId: string;
      catalogOrderId?: string;
    },
  ) {
    await this.restar(tx, {
      org: datos.org,
      customerId: datos.customerId,
      branchId: datos.branchId,
      type: "REDEEM",
      channel: datos.canal,
      points: datos.puntos,
      saleId: datos.saleId,
      catalogOrderId: datos.catalogOrderId,
      note: `Canje por ${datos.descuentoMinor.toString()} centavos`,
      actorId: datos.actorId,
    });
  }

  /**
   * Suma los puntos de una venta por lo cobrado en el momento (lo de cuenta
   * corriente suma al cobrarse). Devuelve los puntos sumados (0 si el canal
   * no está activo).
   */
  async sumarPorVenta(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      branchId: string;
      customerId: string;
      saleId: string;
      baseMinor: bigint;
      canal: CanalPuntos;
      actorId: string;
      at?: Date;
      catalogOrderId?: string;
    },
  ): Promise<number> {
    const reglas = await this.reglasDelCanal(tx, datos.org, datos.canal);
    if (!reglas) return 0;
    const puntos = puntosPorMonto(reglas, datos.baseMinor);
    if (puntos <= 0) return 0;
    await this.bloquearCliente(tx, datos.customerId);
    await this.agregar(tx, {
      org: datos.org,
      customerId: datos.customerId,
      branchId: datos.branchId,
      type: "EARN",
      channel: datos.canal,
      points: puntos,
      expiryMonths: reglas.expiryMonths,
      saleId: datos.saleId,
      catalogOrderId: datos.catalogOrderId,
      actorId: datos.actorId,
      at: datos.at,
    });
    await tx.sale.update({
      where: { id: datos.saleId },
      data: { pointsEarned: puntos },
    });
    return puntos;
  }

  /** Suma los puntos de un cobro de cuenta corriente (canal Farmacia). */
  async sumarPorCobro(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      branchId: string;
      customerId: string;
      accountMovementId: string;
      amountMinor: bigint;
      actorId: string;
      at?: Date;
    },
  ): Promise<number> {
    const reglas = await this.reglasDelCanal(tx, datos.org, "POS");
    if (!reglas) return 0;
    const puntos = puntosPorMonto(reglas, datos.amountMinor);
    if (puntos <= 0) return 0;
    await this.bloquearCliente(tx, datos.customerId);
    await this.agregar(tx, {
      org: datos.org,
      customerId: datos.customerId,
      branchId: datos.branchId,
      type: "EARN",
      channel: "POS",
      points: puntos,
      expiryMonths: reglas.expiryMonths,
      accountMovementId: datos.accountMovementId,
      note: "Cobro de cuenta corriente",
      actorId: datos.actorId,
      at: datos.at,
    });
    return puntos;
  }

  /** Saldo actual de un cliente (para mostrarlo después de una operación). */
  async saldoActual(
    tx: Prisma.TransactionClient,
    org: string,
    customerId: string,
  ) {
    return this.saldoTx(tx, org, customerId);
  }

  /**
   * Revierte los puntos de una venta: toda (anulación) o la parte devuelta
   * hasta ahora (nota de crédito, `customerReturnId`). Las cuentas son
   * acumuladas, así varias notas sobre la misma venta no pierden redondeos.
   * Vale aunque el programa esté en pausa: corrige lo que ya pasó.
   */
  async revertirVenta(
    tx: Prisma.TransactionClient,
    datos: {
      org: string;
      branchId: string;
      saleId: string;
      actorId: string;
      motivo: string;
      customerReturnId?: string;
    },
  ): Promise<{ revertidos: number; devueltos: number }> {
    const venta = await tx.sale.findFirst({
      where: { id: datos.saleId, organizationId: datos.org },
      select: {
        customerId: true,
        totalMinor: true,
        pointsEarned: true,
        pointsRedeemed: true,
        pointsDiscountMinor: true,
        catalogOrderId: true,
        items: {
          select: { id: true, quantity: true, pointsDiscountMinor: true },
        },
      },
    });
    if (!venta?.customerId || (!venta.pointsEarned && !venta.pointsRedeemed))
      return { revertidos: 0, devueltos: 0 };
    let objetivoRevertir = venta.pointsEarned;
    let objetivoDevolver = venta.pointsRedeemed;
    if (datos.customerReturnId) {
      const notas = await tx.customerReturn.findMany({
        where: { organizationId: datos.org, saleId: datos.saleId },
        select: {
          totalMinor: true,
          items: { select: { saleItemId: true, quantity: true } },
        },
      });
      const devueltoMinor = notas.reduce(
        (suma, nota) => suma + (nota.totalMinor ?? 0n),
        0n,
      );
      objetivoRevertir = proporcional(
        venta.pointsEarned,
        devueltoMinor,
        venta.totalMinor,
      );
      // Los canjeados vuelven según el descuento por puntos de los renglones
      // devueltos (vale aunque la venta haya quedado en $0).
      const porRenglon = new Map(venta.items.map((item) => [item.id, item]));
      const descuentoDevuelto = notas
        .flatMap((nota) => nota.items)
        .reduce((suma, linea) => {
          const item = porRenglon.get(linea.saleItemId);
          if (!item || item.quantity <= 0) return suma;
          return (
            suma +
            (item.pointsDiscountMinor * BigInt(linea.quantity)) /
              BigInt(item.quantity)
          );
        }, 0n);
      objetivoDevolver = proporcional(
        venta.pointsRedeemed,
        descuentoDevuelto,
        venta.pointsDiscountMinor,
      );
    }
    const previas = await tx.customerPointsMovement.findMany({
      where: {
        organizationId: datos.org,
        saleId: datos.saleId,
        type: "REVERSAL",
      },
      select: { points: true },
    });
    const yaRevertidos = previas
      .filter((m) => m.points < 0)
      .reduce((suma, m) => suma - m.points, 0);
    const yaDevueltos = previas
      .filter((m) => m.points > 0)
      .reduce((suma, m) => suma + m.points, 0);
    const revertir = Math.max(0, objetivoRevertir - yaRevertidos);
    const devolver = Math.max(0, objetivoDevolver - yaDevueltos);
    if (!revertir && !devolver) return { revertidos: 0, devueltos: 0 };
    await this.bloquearCliente(tx, venta.customerId);
    const nota = datos.motivo.trim().slice(0, 250);
    if (revertir)
      await this.restar(tx, {
        org: datos.org,
        customerId: venta.customerId,
        branchId: datos.branchId,
        type: "REVERSAL",
        channel: null,
        points: revertir,
        saleId: datos.saleId,
        customerReturnId: datos.customerReturnId,
        note: `Puntos sumados que se revierten: ${nota}`,
        actorId: datos.actorId,
      });
    if (devolver) {
      const { configuracion } = await this.leer(tx, datos.org);
      await this.agregar(tx, {
        org: datos.org,
        customerId: venta.customerId,
        branchId: datos.branchId,
        type: "REVERSAL",
        channel: null,
        points: devolver,
        expiryMonths: configuracion.expiryMonths,
        saleId: datos.saleId,
        customerReturnId: datos.customerReturnId,
        note: `Puntos canjeados que vuelven: ${nota}`,
        actorId: datos.actorId,
      });
    }
    return { revertidos: revertir, devueltos: devolver };
  }

  /**
   * Vence los lotes cumplidos (tarea programada del worker). Idempotente:
   * cada lote se relee bloqueado antes de vencerlo.
   */
  async vencer(ahora: Date): Promise<number> {
    let vencidos = 0;
    for (;;) {
      const lotes = await this.prisma.customerPointsMovement.findMany({
        where: { remaining: { gt: 0 }, expiresAt: { lte: ahora } },
        orderBy: { expiresAt: "asc" },
        take: 200,
        select: { id: true, organizationId: true, customerId: true },
      });
      if (!lotes.length) break;
      for (const lote of lotes) {
        try {
          vencidos += await this.prisma.$transaction(
            async (tx) => {
              await this.bloquearCliente(tx, lote.customerId);
              const actual = await tx.customerPointsMovement.findUnique({
                where: { id: lote.id },
                select: { remaining: true, expiresAt: true },
              });
              if (
                !actual?.remaining ||
                !actual.expiresAt ||
                actual.expiresAt > ahora
              )
                return 0;
              await tx.customerPointsMovement.update({
                where: { id: lote.id },
                data: { remaining: 0 },
              });
              await tx.customerPointsMovement.create({
                data: {
                  organizationId: lote.organizationId,
                  customerId: lote.customerId,
                  type: "EXPIRE",
                  points: -actual.remaining,
                  note: `Puntos vencidos el ${actual.expiresAt.toISOString().slice(0, 10)}`,
                },
              });
              return 1;
            },
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
          );
        } catch (cause) {
          // Un lote que falla no frena a los demás; se reintenta en la
          // próxima pasada.
          this.logger.error(
            `No se pudo vencer el lote de puntos ${lote.id}.`,
            cause instanceof Error ? cause.stack : undefined,
          );
          return vencidos;
        }
      }
      if (lotes.length < 200) break;
    }
    return vencidos;
  }

  // --------------------------------------------------------------- permisos

  private async codigos(actor: string, org: string) {
    const membresia = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actor, organizationId: org } },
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
    if (!membresia?.active) return null;
    return new Set(
      membresia.roles.flatMap(({ role }) =>
        role.permissions.map(({ permission }) => permission.code),
      ),
    );
  }

  private async miembro(actor: string, org: string) {
    if (!(await this.codigos(actor, org)))
      throw new ForbiddenException("No pertenecés a esta empresa.");
  }

  private async permiso(actor: string, org: string, alguno: string[]) {
    const codigos = await this.codigos(actor, org);
    if (!codigos || !alguno.some((codigo) => codigos.has(codigo)))
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }

  /** Para mensajes 409 coherentes con el resto de la venta. */
  static puntosCambiaron(descuentoMinor: bigint) {
    return new ConflictException({
      error: "PUNTOS_CAMBIARON",
      message:
        "El valor de los puntos cambió. Revisá el descuento actualizado y volvé a confirmar.",
      details: { pointsDiscountMinor: descuentoMinor.toString() },
    });
  }
}
