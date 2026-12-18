import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { estadoDelSeguimiento, fechaArgentina } from "../parties/ficha-cliente";
import { PrismaService } from "../prisma/prisma.service";
import { alcanceDe, exigir, nombreDeLaFarmacia } from "./acceso";
import { armarMensaje, numeroDeWhatsapp, sugerencia } from "./reglas";
import { errorDeWhatsapp, WhatsappService } from "./whatsapp.service";

const comoDia = (fecha: Date) => fecha.toISOString().slice(0, 10);
const uuids = (ids: readonly string[]) =>
  Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));

/** Cuántos sugeridos muestra la sección como mucho. */
export const SUGERIDOS_MAXIMOS = 150;

/**
 * Última compra de cada cliente y producto, en las ventas completadas. Con
 * `sucursales`, sólo en esas (lo que el usuario ve); sin ellas, en toda la
 * farmacia (el envío automático).
 */
export async function ultimasCompras(
  prisma: PrismaService,
  organizationId: string,
  pares: readonly { customerId: string; productId: string }[],
  sucursales?: readonly string[],
) {
  const resultado = new Map<string, string>();
  if (!pares.length || (sucursales && !sucursales.length)) return resultado;
  const clientes = [...new Set(pares.map((p) => p.customerId))];
  const productos = [...new Set(pares.map((p) => p.productId))];
  const filas = await prisma.$queryRaw<
    { customerId: string; productId: string; ultima: Date }[]
  >`
    SELECT s."customerId", i."productId", MAX(s."completedAt") AS ultima
    FROM "SaleItem" i JOIN "Sale" s ON s.id = i."saleId"
    WHERE s."organizationId" = ${organizationId}::uuid
      AND s.status = 'COMPLETED' AND s."completedAt" IS NOT NULL
      AND s."customerId" IN (${uuids(clientes)})
      AND i."productId" IN (${uuids(productos)})
      ${sucursales ? Prisma.sql`AND s."branchId" IN (${uuids(sucursales)})` : Prisma.empty}
    GROUP BY s."customerId", i."productId"`;
  for (const fila of filas)
    resultado.set(
      `${fila.customerId}:${fila.productId}`,
      fechaArgentina(fila.ultima),
    );
  return resultado;
}

/**
 * Sección Seguimientos (SISTEMA-163): todos los seguimientos de la farmacia
 * con cuándo le toca a cada cliente, el stock y el último aviso; los
 * sugeridos (lo que compra seguido y nadie sigue) y los avisos por WhatsApp.
 */
@Injectable()
export class SeguimientosPanelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
  ) {}

  /**
   * Los seguimientos activos, armados. La última compra sale de las ventas
   * que el usuario puede ver (SALE_READ) y el stock, de sus sucursales
   * (INVENTORY_READ). Lo usa también la ficha del cliente.
   */
  async items(
    organizationId: string,
    codigos: Set<string>,
    sucursales: string[],
    filtro: { customerId?: string } = {},
  ) {
    const hoy = new Date();
    const lista = await this.prisma.customerFollowUp.findMany({
      where: { organizationId, active: true, customerId: filtro.customerId },
      orderBy: { createdAt: "asc" },
      take: 1000,
      include: {
        customer: { select: { id: true, name: true, billingPhone: true } },
        product: {
          select: {
            name: true,
            presentation: true,
            image: { select: { updatedAt: true } },
          },
        },
      },
    });
    if (!lista.length) return [];
    const productos = [...new Set(lista.map((s) => s.productId))];
    const verStock = codigos.has("INVENTORY_READ") && sucursales.length > 0;
    const [ultimas, stock, avisos, config, farmacia] = await Promise.all([
      codigos.has("SALE_READ")
        ? ultimasCompras(this.prisma, organizationId, lista, sucursales)
        : Promise.resolve(new Map<string, string>()),
      verStock
        ? this.prisma.productLot.groupBy({
            by: ["productId"],
            where: {
              organizationId,
              branchId: { in: sucursales },
              productId: { in: productos },
              quantity: { gt: 0 },
            },
            _sum: { quantity: true },
          })
        : Promise.resolve([]),
      this.prisma.customerFollowUpNotice.findMany({
        where: { followUpId: { in: lista.map((s) => s.id) } },
        orderBy: { createdAt: "desc" },
        distinct: ["followUpId"],
      }),
      this.whatsapp.configuracion(organizationId),
      nombreDeLaFarmacia(this.prisma, organizationId),
    ]);
    const hay = new Map(stock.map((s) => [s.productId, s._sum.quantity ?? 0]));
    const ultimoAviso = new Map(avisos.map((a) => [a.followUpId, a]));
    return lista.map((s) => {
      const startsOn = comoDia(s.startsOn);
      const endsOn = s.endsOn ? comoDia(s.endsOn) : null;
      const ultimaCompra =
        ultimas.get(`${s.customerId}:${s.productId}`) ?? null;
      const estado = estadoDelSeguimiento(
        { startsOn, endsOn, everyDays: s.everyDays, ultimaCompra },
        hoy,
      );
      const aviso = ultimoAviso.get(s.id);
      return {
        id: s.id,
        customer: {
          id: s.customer.id,
          name: s.customer.name,
          phone: s.customer.billingPhone,
          whatsapp: Boolean(numeroDeWhatsapp(s.customer.billingPhone)),
        },
        productId: s.productId,
        name: s.product.name,
        presentation: s.product.presentation,
        imageUpdatedAt: s.product.image?.updatedAt.toISOString() ?? null,
        everyDays: s.everyDays,
        quantity: s.quantity,
        startsOn,
        endsOn,
        notes: s.notes,
        message: s.message,
        autoNotify: s.autoNotify,
        mensaje: armarMensaje(s.message ?? config.mensaje, {
          cliente: s.customer.name,
          producto: s.product.name,
          farmacia,
          fecha: estado.proxima,
        }),
        ultimaCompra,
        stock: verStock ? (hay.get(s.productId) ?? 0) : null,
        ...estado,
        ultimoAviso: aviso
          ? {
              canal: aviso.channel,
              estado: aviso.status,
              fecha: (aviso.sentAt ?? aviso.createdAt).toISOString(),
              error: aviso.error,
            }
          : null,
        // Ya se le avisó por la fecha que le toca ahora.
        avisado: Boolean(
          aviso &&
          estado.proxima &&
          comoDia(aviso.dueOn) === estado.proxima &&
          aviso.status !== "FALLIDO",
        ),
      };
    });
  }

  async lista(actorId: string, organizationId: string, customerId?: string) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "PARTY_READ");
    const [seguimientos, whatsapp, farmacia] = await Promise.all([
      this.items(organizationId, alcance.codigos, alcance.sucursales, {
        customerId,
      }),
      this.whatsapp.configuracion(organizationId),
      nombreDeLaFarmacia(this.prisma, organizationId),
    ]);
    return {
      puedeCambiar: alcance.codigos.has("PARTY_MANAGE"),
      puedeConfigurar: alcance.codigos.has("ORGANIZATION_MANAGE"),
      puedeVerVentas: alcance.codigos.has("SALE_READ"),
      whatsapp: {
        farmacia,
        mensaje: whatsapp.mensaje,
        diasAntes: whatsapp.diasAntes,
        automatico: whatsapp.automatico,
        hora: whatsapp.hora,
        cuentaCompleta: whatsapp.cuentaCompleta,
        ultimoError: whatsapp.ultimoError,
      },
      seguimientos,
    };
  }

  /**
   * Lo que cada cliente compra seguido (3 días distintos o más en el último
   * año, en las sucursales del usuario) y todavía no tiene seguimiento ni se
   * descartó. Primero a los que ya les tocaba.
   */
  async sugeridos(actorId: string, organizationId: string) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "PARTY_READ");
    if (!alcance.codigos.has("SALE_READ") || !alcance.sucursales.length)
      return { puedeVerVentas: false, sugeridos: [] };
    const hoy = new Date();
    const filas = await this.prisma.$queryRaw<
      {
        customerId: string;
        productId: string;
        dias: number;
        primera: string;
        ultima: string;
      }[]
    >`
      WITH compras AS (
        SELECT DISTINCT s."customerId", i."productId",
          (s."completedAt" AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS dia
        FROM "SaleItem" i JOIN "Sale" s ON s.id = i."saleId"
        WHERE s."organizationId" = ${organizationId}::uuid
          AND s.status = 'COMPLETED'
          AND s."completedAt" >= NOW() - INTERVAL '400 days'
          AND s."customerId" IS NOT NULL AND i."productId" IS NOT NULL
          AND s."branchId" IN (${uuids(alcance.sucursales)})
      )
      SELECT c."customerId", c."productId", COUNT(*)::int AS dias,
        MIN(c.dia)::text AS primera, MAX(c.dia)::text AS ultima
      FROM compras c
      WHERE NOT EXISTS (
          SELECT 1 FROM "CustomerFollowUp" f
          WHERE f."customerId" = c."customerId" AND f."productId" = c."productId" AND f.active)
        AND NOT EXISTS (
          SELECT 1 FROM "CustomerFollowUpDismissal" d
          WHERE d."customerId" = c."customerId" AND d."productId" = c."productId")
      GROUP BY c."customerId", c."productId"
      HAVING COUNT(*) >= 3`;
    const candidatos = filas
      .flatMap((fila) => {
        const calculo = sugerencia(fila, hoy);
        return calculo ? [{ ...fila, compras: fila.dias, ...calculo }] : [];
      })
      // `dias` ahora es cuánto falta (negativo: ya le tocaba).
      .sort((a, b) => a.dias - b.dias)
      .slice(0, SUGERIDOS_MAXIMOS);
    if (!candidatos.length) return { puedeVerVentas: true, sugeridos: [] };
    const [clientes, productos] = await Promise.all([
      this.prisma.customer.findMany({
        where: {
          organizationId,
          active: true,
          id: { in: [...new Set(candidatos.map((c) => c.customerId))] },
        },
        select: { id: true, name: true, billingPhone: true },
      }),
      this.prisma.product.findMany({
        where: {
          organizationId,
          id: { in: [...new Set(candidatos.map((c) => c.productId))] },
        },
        select: {
          id: true,
          name: true,
          presentation: true,
          image: { select: { updatedAt: true } },
        },
      }),
    ]);
    const cliente = new Map(clientes.map((c) => [c.id, c]));
    const producto = new Map(productos.map((p) => [p.id, p]));
    return {
      puedeVerVentas: true,
      sugeridos: candidatos.flatMap((c) => {
        const quien = cliente.get(c.customerId);
        const que = producto.get(c.productId);
        if (!quien || !que) return [];
        return [
          {
            customer: {
              id: quien.id,
              name: quien.name,
              phone: quien.billingPhone,
              whatsapp: Boolean(numeroDeWhatsapp(quien.billingPhone)),
            },
            productId: que.id,
            name: que.name,
            presentation: que.presentation,
            imageUpdatedAt: que.image?.updatedAt.toISOString() ?? null,
            compras: c.compras,
            ultimaCompra: c.ultima,
            cadaDias: c.cadaDias,
            proxima: c.proxima,
            dias: c.dias,
          },
        ];
      }),
    };
  }

  async descartar(
    actorId: string,
    organizationId: string,
    customerId: string,
    productId: string,
  ) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "PARTY_MANAGE");
    const [cliente, producto] = await Promise.all([
      this.prisma.customer.findFirst({
        where: { id: customerId, organizationId },
        select: { id: true },
      }),
      this.prisma.product.findFirst({
        where: { id: productId, organizationId },
        select: { id: true },
      }),
    ]);
    if (!cliente || !producto)
      throw new NotFoundException("Ese sugerido ya no está.");
    await this.prisma.customerFollowUpDismissal.upsert({
      where: { customerId_productId: { customerId, productId } },
      create: { organizationId, customerId, productId, createdById: actorId },
      update: {},
    });
    return { ok: true };
  }

  /** El seguimiento activo con su cliente y la fecha que le toca ahora. */
  private async paraAvisar(organizationId: string, id: string) {
    const seguimiento = await this.prisma.customerFollowUp.findFirst({
      where: { id, organizationId, active: true },
      include: {
        customer: { select: { name: true, billingPhone: true } },
        product: { select: { name: true } },
      },
    });
    if (!seguimiento)
      throw new NotFoundException("Ese seguimiento ya no está.");
    const ultima = await ultimasCompras(this.prisma, organizationId, [
      seguimiento,
    ]);
    const estado = estadoDelSeguimiento(
      {
        startsOn: comoDia(seguimiento.startsOn),
        endsOn: seguimiento.endsOn ? comoDia(seguimiento.endsOn) : null,
        everyDays: seguimiento.everyDays,
        ultimaCompra:
          ultima.get(`${seguimiento.customerId}:${seguimiento.productId}`) ??
          null,
      },
      new Date(),
    );
    return {
      seguimiento,
      dueOn: new Date(
        `${estado.proxima ?? fechaArgentina(new Date())}T00:00:00Z`,
      ),
    };
  }

  /**
   * Aviso a mano: la farmacia abrió WhatsApp con el mensaje. Queda anotado
   * para no avisarle dos veces y para que el automático no repita.
   */
  async avisado(
    actorId: string,
    organizationId: string,
    id: string,
    mensaje: string,
  ) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "PARTY_READ");
    const { seguimiento, dueOn } = await this.paraAvisar(organizationId, id);
    await this.prisma.customerFollowUpNotice.create({
      data: {
        organizationId,
        followUpId: id,
        customerId: seguimiento.customerId,
        dueOn,
        channel: "MANUAL",
        status: "ENVIADO",
        phone: (seguimiento.customer.billingPhone ?? "").slice(0, 40),
        message: mensaje.slice(0, 1000),
        createdById: actorId,
        sentAt: new Date(),
      },
    });
    return { ok: true };
  }

  /**
   * Lo manda ya por WhatsApp Business, sin abrir nada. Con `texto`, ese (lo
   * que la farmacia retocó); sin él, el mensaje del seguimiento.
   */
  async enviarAhora(
    actorId: string,
    organizationId: string,
    id: string,
    texto?: string,
  ) {
    const alcance = await alcanceDe(this.prisma, actorId, organizationId);
    exigir(alcance, "PARTY_MANAGE");
    const { seguimiento, dueOn } = await this.paraAvisar(organizationId, id);
    const para = numeroDeWhatsapp(seguimiento.customer.billingPhone);
    if (!para)
      throw new BadRequestException(
        "El cliente no tiene un teléfono con código de país. Cargalo en su ficha.",
      );
    const config = await this.whatsapp.configuracion(organizationId);
    const mensaje =
      texto?.trim() ||
      armarMensaje(seguimiento.message ?? config.mensaje, {
        cliente: seguimiento.customer.name,
        producto: seguimiento.product.name,
        farmacia: await nombreDeLaFarmacia(this.prisma, organizationId),
        fecha: comoDia(dueOn),
      });
    const aviso = await this.prisma.customerFollowUpNotice.create({
      data: {
        organizationId,
        followUpId: id,
        customerId: seguimiento.customerId,
        dueOn,
        channel: "DIRECTO",
        status: "ENVIANDO",
        phone: (seguimiento.customer.billingPhone ?? "").slice(0, 40),
        message: mensaje.slice(0, 1000),
        createdById: actorId,
        attempts: 1,
      },
    });
    try {
      const externalId = await this.whatsapp.enviar(
        organizationId,
        para,
        mensaje,
      );
      await this.prisma.customerFollowUpNotice.update({
        where: { id: aviso.id },
        data: { status: "ENVIADO", externalId, sentAt: new Date() },
      });
      return { ok: true };
    } catch (causa) {
      const incierto =
        causa instanceof Error &&
        "incierto" in causa &&
        causa.incierto === true;
      await this.prisma.customerFollowUpNotice.update({
        where: { id: aviso.id },
        data: {
          status: incierto ? "INCIERTO" : "FALLIDO",
          error: (causa instanceof Error ? causa.message : "Error").slice(
            0,
            300,
          ),
        },
      });
      throw errorDeWhatsapp(causa);
    }
  }
}
