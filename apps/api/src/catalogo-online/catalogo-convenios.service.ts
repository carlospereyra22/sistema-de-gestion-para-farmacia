import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { PaymentBenefit } from "@prisma/client";

import {
  beneficiosDeLaCompra,
  fechaArgentina,
  problemaDelConvenio,
  type Canal,
} from "../cobros-online/beneficios";
import { aConvenio } from "../cobros-online/cobros-online.service";
import { PrismaService } from "../prisma/prisma.service";
import { CatalogoOnlineService } from "./catalogo-online.service";

/** Lo que carga la gestión de un convenio (SISTEMA-179). */
export type ConvenioNuevo = {
  entity: string;
  type: string;
  channel: string;
  provider?: string | null;
  cardBrand?: string | null;
  issuerName?: string | null;
  cardType?: string | null;
  campaignId?: string | null;
  percentBps?: number | null;
  capMinor?: string | null;
  minPurchaseMinor?: string | null;
  installments?: number | null;
  weekdays?: number[];
  validFrom: string;
  validTo?: string | null;
  branchIds?: string[];
  excludedCategoryIds?: string[];
  excludedProductIds?: string[];
  activation?: string | null;
  stackable?: boolean;
  priority?: number;
  terms?: string | null;
  reference?: string | null;
};

const textoONulo = (valor: string | null | undefined, largo: number) => {
  const limpio = (valor ?? "").replace(/\s+/g, " ").trim();
  return limpio ? limpio.slice(0, largo) : null;
};
const centavos = (valor: string | null | undefined) =>
  valor ? BigInt(valor) : null;

/**
 * Convenios y beneficios de pago (SISTEMA-179) desde la gestión: los contrata
 * cada empresa con el banco, la billetera o el procesador y los carga acá.
 * Ningún proveedor permite hoy consultarlos, así que todos quedan como
 * «Declarado por el comercio», con quién lo confirmó y cuándo. No hay
 * convenios de antemano. Pide CATALOGO_ONLINE_MANAGE.
 */
@Injectable()
export class CatalogoConveniosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gestion: CatalogoOnlineService,
  ) {}

  private exigir(actorId: string, organizationId: string) {
    return this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
  }

  async listar(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId);
    const filas = await this.prisma.paymentBenefit.findMany({
      where: { organizationId },
      orderBy: [{ status: "asc" }, { priority: "desc" }, { createdAt: "desc" }],
    });
    const hoy = fechaArgentina(new Date()).fecha;
    return { convenios: filas.map((fila) => presentar(fila, hoy)) };
  }

  private async datosValidos(organizationId: string, datos: ConvenioNuevo) {
    const limpio = {
      entity: textoONulo(datos.entity, 80) ?? "",
      type: datos.type,
      channel: datos.channel,
      provider: textoONulo(datos.provider, 20),
      cardBrand: textoONulo(datos.cardBrand, 40)?.toLowerCase() ?? null,
      issuerName: textoONulo(datos.issuerName, 80),
      cardType: textoONulo(datos.cardType, 30),
      campaignId: textoONulo(datos.campaignId, 80),
      percentBps:
        datos.type === "CUOTAS_SIN_INTERES" ? null : (datos.percentBps ?? null),
      capMinor:
        datos.type === "CUOTAS_SIN_INTERES" ? null : centavos(datos.capMinor),
      minPurchaseMinor: centavos(datos.minPurchaseMinor),
      installments:
        datos.type === "CUOTAS_SIN_INTERES"
          ? (datos.installments ?? null)
          : null,
      weekdays: [...new Set(datos.weekdays ?? [])].sort(),
      validFrom: datos.validFrom,
      validTo: datos.validTo || null,
      branchIds: [...new Set(datos.branchIds ?? [])],
      excludedCategoryIds: [...new Set(datos.excludedCategoryIds ?? [])],
      excludedProductIds: [...new Set(datos.excludedProductIds ?? [])],
      activation: textoONulo(datos.activation, 200),
      stackable: datos.stackable ?? false,
      priority: datos.priority ?? 0,
      terms: textoONulo(datos.terms, 1000),
      reference: textoONulo(datos.reference, 200),
    };
    const problema = problemaDelConvenio(limpio);
    if (problema) throw new BadRequestException(problema);
    // Sucursales, categorías y productos tienen que ser de esta empresa.
    const [sucursales, categorias, productos] = await Promise.all([
      this.prisma.branch.count({
        where: { organizationId, id: { in: limpio.branchIds } },
      }),
      this.prisma.category.count({
        where: { organizationId, id: { in: limpio.excludedCategoryIds } },
      }),
      this.prisma.product.count({
        where: { organizationId, id: { in: limpio.excludedProductIds } },
      }),
    ]);
    if (
      sucursales !== limpio.branchIds.length ||
      categorias !== limpio.excludedCategoryIds.length ||
      productos !== limpio.excludedProductIds.length
    )
      throw new BadRequestException(
        "Revisá las sucursales, categorías y productos elegidos.",
      );
    return {
      ...limpio,
      validFrom: new Date(`${limpio.validFrom}T00:00:00Z`),
      validTo: limpio.validTo ? new Date(`${limpio.validTo}T00:00:00Z`) : null,
    };
  }

  /** Alta: queda en borrador hasta que alguien lo confirme y lo active. */
  async crear(actorId: string, organizationId: string, datos: ConvenioNuevo) {
    await this.exigir(actorId, organizationId);
    const limpio = await this.datosValidos(organizationId, datos);
    const creado = await this.prisma.$transaction(async (tx) => {
      const fila = await tx.paymentBenefit.create({
        data: {
          ...limpio,
          organizationId,
          createdById: actorId,
          status: "BORRADOR",
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "PaymentBenefit",
          entityId: fila.id,
          action: "PAYMENT_BENEFIT_CREATED",
          after: aAuditoria(fila),
        },
      });
      return fila;
    });
    return presentar(creado, fechaArgentina(new Date()).fecha);
  }

  /**
   * Editar vuelve el convenio a borrador: las condiciones cambiaron y alguien
   * tiene que confirmarlas otra vez. Los pedidos ya hechos guardan su foto.
   */
  async editar(
    actorId: string,
    organizationId: string,
    id: string,
    datos: ConvenioNuevo,
  ) {
    await this.exigir(actorId, organizationId);
    const limpio = await this.datosValidos(organizationId, datos);
    const editado = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PaymentBenefit" WHERE id = ${id}::uuid FOR UPDATE`;
      const antes = await tx.paymentBenefit.findFirst({
        where: { id, organizationId },
      });
      if (!antes) throw new NotFoundException("No encontramos ese convenio.");
      const fila = await tx.paymentBenefit.update({
        where: { id },
        data: {
          ...limpio,
          status: "BORRADOR",
          confirmedAt: null,
          confirmedById: null,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "PaymentBenefit",
          entityId: id,
          action: "PAYMENT_BENEFIT_UPDATED",
          before: aAuditoria(antes),
          after: aAuditoria(fila),
        },
      });
      return fila;
    });
    return presentar(editado, fechaArgentina(new Date()).fecha);
  }

  /**
   * Activar (con la confirmación de quien lo hace: queda su nombre y la
   * fecha), pausar o volver a borrador. Vencer es poner la fecha de fin.
   */
  async cambiarEstado(
    actorId: string,
    organizationId: string,
    id: string,
    estado: "ACTIVO" | "PAUSADO" | "BORRADOR",
    confirmo: boolean,
  ) {
    await this.exigir(actorId, organizationId);
    if (estado === "ACTIVO" && !confirmo)
      throw new BadRequestException(
        "Confirmá que el convenio está vigente con la entidad y que las condiciones son las acordadas.",
      );
    const cambiado = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PaymentBenefit" WHERE id = ${id}::uuid FOR UPDATE`;
      const antes = await tx.paymentBenefit.findFirst({
        where: { id, organizationId },
      });
      if (!antes) throw new NotFoundException("No encontramos ese convenio.");
      const hoy = fechaArgentina(new Date()).fecha;
      if (
        estado === "ACTIVO" &&
        antes.validTo &&
        antes.validTo.toISOString().slice(0, 10) < hoy
      )
        throw new ConflictException(
          "El convenio ya venció: cambiá las fechas para activarlo.",
        );
      const fila = await tx.paymentBenefit.update({
        where: { id },
        data: {
          status: estado,
          ...(estado === "ACTIVO"
            ? { confirmedAt: new Date(), confirmedById: actorId }
            : estado === "BORRADOR"
              ? { confirmedAt: null, confirmedById: null }
              : {}),
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "PaymentBenefit",
          entityId: id,
          action: `PAYMENT_BENEFIT_${estado}`,
          before: { status: antes.status },
          after: {
            status: estado,
            ...(estado === "ACTIVO" ? { confirmado: true } : {}),
          },
        },
      });
      return fila;
    });
    return presentar(cambiado, fechaArgentina(new Date()).fecha);
  }

  /**
   * Vista previa con un carrito ficticio: qué vería el cliente con esa
   * tarjeta y ese importe. Evalúa los activos y, si se pide, también uno en
   * borrador (para probarlo antes de activarlo).
   */
  async vistaPrevia(
    actorId: string,
    organizationId: string,
    datos: {
      canal: Canal;
      marca?: string;
      tipo?: string;
      emisor?: string;
      cuotas?: number;
      totalMinor: string;
      branchId?: string;
      incluirId?: string;
    },
  ) {
    await this.exigir(actorId, organizationId);
    const filas = await this.prisma.paymentBenefit.findMany({
      where: {
        organizationId,
        OR: [
          { status: "ACTIVO" },
          ...(datos.incluirId ? [{ id: datos.incluirId }] : []),
        ],
      },
    });
    const convenios = filas.map((fila) =>
      aConvenio(
        fila.id === datos.incluirId && fila.status !== "ACTIVO"
          ? {
              ...fila,
              status: "ACTIVO",
              confirmedAt: fila.confirmedAt ?? new Date(),
            }
          : fila,
      ),
    );
    const ajustes = await this.prisma.catalogSettings.findUnique({
      where: { organizationId },
      select: { branchId: true, cardProvider: true },
    });
    const { aplican, otros } = beneficiosDeLaCompra(convenios, {
      ahora: new Date(),
      branchId: datos.branchId ?? ajustes?.branchId ?? "",
      canal: datos.canal,
      proveedor:
        datos.canal === "TARJETA"
          ? (ajustes?.cardProvider ?? null)
          : datos.canal === "BILLETERA_MP"
            ? "MERCADO_PAGO"
            : null,
      marca: datos.marca ?? null,
      tipo: datos.tipo ?? null,
      emisor: datos.emisor ?? null,
      cuotas: datos.cuotas ?? null,
      items: [
        {
          productId: "ficticio",
          categoryId: null,
          totalMinor: BigInt(datos.totalMinor),
        },
      ],
    });
    const texto = (b: (typeof aplican)[number]) => ({
      ...b,
      importeMinor: b.importeMinor.toString(),
      topeMinor: b.topeMinor?.toString() ?? null,
    });
    return { aplican: aplican.map(texto), otros: otros.map(texto) };
  }
}

function aAuditoria(fila: PaymentBenefit) {
  return {
    entity: fila.entity,
    type: fila.type,
    channel: fila.channel,
    cardBrand: fila.cardBrand,
    issuerName: fila.issuerName,
    cardType: fila.cardType,
    percentBps: fila.percentBps,
    capMinor: fila.capMinor?.toString() ?? null,
    minPurchaseMinor: fila.minPurchaseMinor?.toString() ?? null,
    installments: fila.installments,
    weekdays: fila.weekdays,
    validFrom: fila.validFrom.toISOString().slice(0, 10),
    validTo: fila.validTo?.toISOString().slice(0, 10) ?? null,
    stackable: fila.stackable,
    priority: fila.priority,
    status: fila.status,
  };
}

function presentar(fila: PaymentBenefit, hoy: string) {
  const validTo = fila.validTo?.toISOString().slice(0, 10) ?? null;
  return {
    id: fila.id,
    entity: fila.entity,
    type: fila.type,
    channel: fila.channel,
    provider: fila.provider,
    cardBrand: fila.cardBrand,
    issuerName: fila.issuerName,
    cardType: fila.cardType,
    campaignId: fila.campaignId,
    percentBps: fila.percentBps,
    capMinor: fila.capMinor?.toString() ?? null,
    minPurchaseMinor: fila.minPurchaseMinor?.toString() ?? null,
    installments: fila.installments,
    weekdays: fila.weekdays,
    validFrom: fila.validFrom.toISOString().slice(0, 10),
    validTo,
    branchIds: fila.branchIds,
    excludedCategoryIds: fila.excludedCategoryIds,
    excludedProductIds: fila.excludedProductIds,
    activation: fila.activation,
    stackable: fila.stackable,
    priority: fila.priority,
    terms: fila.terms,
    reference: fila.reference,
    source: fila.source,
    status: fila.status,
    /** Vencido sale de la fecha: no se ofrece aunque siga «activo». */
    vencido: Boolean(validTo && validTo < hoy),
    confirmedAt: fila.confirmedAt?.toISOString() ?? null,
    confirmedById: fila.confirmedById,
    createdAt: fila.createdAt.toISOString(),
    updatedAt: fila.updatedAt.toISOString(),
  };
}
