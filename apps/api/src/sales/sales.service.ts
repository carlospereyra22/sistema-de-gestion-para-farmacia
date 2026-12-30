import { reopenForHistoricStock } from "../catalog/branch-product-lifecycle";
import { avisoDeDeudaVencida } from "../accounts/deuda-vencida";
import { accountDueDate } from "../accounts/account-due-date";
import { lockCashSession } from "../cash/lock-cash-session";
import {
  cobroQuedaPendiente,
  recordPendingCollection,
} from "../cash/pending-collection";
import {
  fueraDePlazo,
  leyendaComprobante,
  type FacturaDiferida,
} from "../fiscal/factura-diferida";
import { assertCollectionSession } from "../cash/cash-settings";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  offlineConceptName,
  offlineOccurredAt,
  offlineRequestHash,
  type OfflineSaleContext,
} from "./offline-sale";
import { subscriptionAccessAt } from "../platform/subscription-access";
import { subscriptionDenied } from "../platform/subscription-gate";
import { CashMovementType, PaymentMethod, Prisma } from "@prisma/client";

import { AuditService } from "../audit/audit.service";
import { AccountsService } from "../accounts/accounts.service";
import { PuntosService, type CanalPuntos } from "../accounts/puntos.service";
import {
  anotarDevolucion,
  pagoMercadoPago,
  usarCobro,
} from "../mercado-pago/cobro-en-venta";
import {
  cobroOnlineDeVenta,
  usarPagoOnline,
} from "../cobros-online/cobro-en-pedido";
import { nombreDelProcesador } from "../cobros-online/reglas";
import { formaDelPagoOnline } from "../catalogo-online/actividad-portal";

/** El medio de un cobro con QR, como lo informa Mercado Pago. */
function medioDelQr(medio: string | null): string {
  switch (medio) {
    case "account_money":
      return "QR · dinero en Mercado Pago";
    case "credit_card":
      return "QR · tarjeta de crédito";
    case "debit_card":
      return "QR · tarjeta de débito";
    case "prepaid_card":
      return "QR · tarjeta prepaga";
    default:
      return "QR";
  }
}
import { MercadoPagoDevolucionesService } from "../mercado-pago/devoluciones.service";
import { JuegosTicketsService } from "../accounts/juegos-tickets.service";
import {
  descuentoDePuntos,
  repartirDescuento,
} from "../accounts/puntos-reglas";
import { PrismaService } from "../prisma/prisma.service";
import { stockAvailability } from "../inventory/stock-availability";
import type { MetodoDeVenta } from "./metodos-de-venta";
import { allocateSaleLots } from "./sale-lot-allocation";
import type { OpticaEnLaVenta, ThermalTicket } from "@gestion/contracts";
import {
  nombreDelTipo,
  tiposQueEmite,
  type AlicuotaIva,
} from "@gestion/fiscal";
import {
  bloquearTrabajos,
  cobroDeLaVenta,
  enlazarTrabajos,
  pendienteDeLaSenia,
  soltarTrabajos,
} from "../optica/cobro-de-trabajos";
import { groupTicketItems } from "./group-ticket-items";
import { manualConcept } from "./manual-concept";
import { permisosQuePideLaVenta } from "./permisos-de-venta";
import {
  exigirPermiso,
  permisosDelUsuario,
} from "../roles/permisos-del-usuario";
import { recargoPorUnidad, saleUnitPrice } from "./sale-unit-price";
import { renglonImpreso } from "./renglon-impreso";
import {
  whereHistorialVentas,
  type FiltroHistorialVentas,
} from "./historial-ventas";
import { cargarOfertasMotor } from "../offers/ofertas-carga";
import { cargarReglas, precioRedondeado } from "../catalog/reglas-redondeo";
import { calcularOfertas } from "../offers/ofertas-motor";
import {
  aplicacionesSinConexion,
  conOferta,
  guardarOfertasVenta,
  type OfertaAplicadaEnPc,
} from "./sale-offers";
import type {
  FacturaDelPedido,
  FacturacionDelPedido,
  SaleFiscalOptions,
  SaleFiscalCapabilities,
} from "@gestion/contracts";
import { organizationTicketStore } from "../organizations/ticket-header";
import { ConfiguracionFiscalService } from "../fiscal/configuracion-fiscal.service";
import { EmisionFiscalService } from "../fiscal/emision-fiscal.service";
import {
  COMPROBANTE_DE_LA_VENTA,
  facturaEnLista,
  facturaPorAmbiente,
  numeroDelComprobante,
} from "../fiscal/factura-de-la-venta";
import { alicuotaDe } from "../fiscal/importes-del-comprobante";
import { productionIssuanceAvailable } from "../fiscal/production-issuance";
import { firmaValida } from "./firma-venta";
import { sesionReal } from "../cash/offline-cash";
import { obj, str, list } from "../fiscal/arca-soap";
import { sinClaveRegistrada } from "./operacion-firmada";
import { exigirMismaVenta, huellaDeVenta } from "./operacion-repetida";

export type SaleInput = {
  fiscalEnvironment?: "HOMOLOGATION" | "PRODUCTION";
  confirmProduction?: boolean;
  fiscalOptions?: SaleFiscalOptions;
  documentType?: "INTERNAL" | "INVOICE";
  confirmHomologation?: boolean;
  priceListId?: string;
  clientOperationId?: string;
  customerId?: string;
  items: {
    productId?: string;
    description?: string;
    unitPriceMinor?: number;
    quantity: number;
    discountMinor?: number;
    /** Sólo en conceptos a mano: su IVA y si es un servicio (SISTEMA-207). */
    vatRate?: AlicuotaIva;
    isService?: boolean;
    expectedUnitPriceMinor?: string;
    requestedUnitPriceMinor?: number;
    /** Aumento general repartido por unidad (SISTEMA-184), en centavos. */
    surchargeUnitMinor?: number;
    /** Ahorro por ofertas que vio la cajera (SISTEMA-103), en centavos. */
    expectedOfferDiscountMinor?: string;
    /** La cajera eligió no aplicar ofertas a este producto. */
    skipOffers?: boolean;
    packQuantity?: number;
    /** Sin conexión: nombre visto en la PC, por si el producto ya no se vende. */
    productName?: string;
  }[];
  payments: {
    method: MetodoDeVenta;
    amountMinor: number;
    cashSessionId?: string;
    /** Cobro acreditado que respalda un pago MERCADO_PAGO (SISTEMA-136). */
    mercadoPagoCobroId?: string;
    /**
     * Cobro online de un pedido del catálogo (SISTEMA-179). Sólo lo pone el
     * catálogo al entregar (el DTO de Ventas no lo acepta).
     */
    catalogPaymentId?: string;
  }[];
  /** Sin conexión: ofertas que aplicó la PC, para la instantánea. */
  appliedOffers?: OfertaAplicadaEnPc[];
  /** Ofertas que la cajera quitó de esta venta: no se aplican. */
  skippedOfferIds?: string[];
  /** Puntos del cliente que se usan como descuento (SISTEMA-129). */
  pointsToRedeem?: number;
  /** Descuento por puntos que vio la cajera, en centavos. */
  expectedPointsDiscountMinor?: string;
  /** Pedido del catálogo que se vende: aplica sus puntos apartados. */
  catalogOrderId?: string;
  /** Código de un premio de descuento de los juegos (SISTEMA-132). */
  prizeCode?: string;
  /** Descuento del premio que vio la cajera, en centavos. */
  expectedPrizeDiscountMinor?: string;
  /** Trabajos de una óptica que se cobran con esta venta (SISTEMA-206). */
  optica?: OpticaEnLaVenta;
};

/**
 * Venta pedida por otro módulo, con clave de reintento. Sale con comprobante
 * interno, salvo que al entregar se haya elegido factura (SISTEMA-207).
 */
export type ModuleSaleInput = Omit<
  SaleInput,
  | "fiscalEnvironment"
  | "confirmProduction"
  | "fiscalOptions"
  | "documentType"
  | "confirmHomologation"
  | "appliedOffers"
  | "pointsToRedeem"
  | "expectedPointsDiscountMinor"
  | "catalogOrderId"
  | "prizeCode"
  | "expectedPrizeDiscountMinor"
  | "optica"
> & { clientOperationId: string; factura?: FacturaDelPedido };

export type OfflineSaleInput = SaleInput & {
  clientOperationId: string;
  occurredAt: string;
  deviceId: string;
};

/** La factura de un pedido, como la pide una venta del mostrador. */
const comoVentaFacturada = (
  factura: FacturaDelPedido | undefined,
): Partial<SaleInput> =>
  factura
    ? {
        documentType: "INVOICE",
        fiscalEnvironment: factura.environment,
        confirmHomologation: factura.environment === "HOMOLOGATION",
        confirmProduction: factura.environment === "PRODUCTION",
        fiscalOptions: factura.options,
      }
    : {};

/** Lo que queda a cuenta corriente entre los pagos de una venta. */
const aCuentaDe = (pagos: SaleInput["payments"]) =>
  pagos
    .filter(({ method }) => method === PaymentMethod.ACCOUNT)
    .reduce((suma, { amountMinor }) => suma + BigInt(amountMinor), 0n);

/** Corta la transacción de un ensayo: la venta era válida y no se guarda nada. */
class EnsayoCompleto extends Error {}

/** Lo que `serialize` pasa a texto para la web. */
type VentaConImportes = {
  totalMinor: bigint;
  pointsDiscountMinor: bigint;
  items: {
    unitPriceMinor: bigint;
    discountMinor: bigint;
    offerDiscountMinor: bigint;
    pointsDiscountMinor: bigint;
    listUnitPriceMinor: bigint | null;
  }[];
  payments: { amountMinor: bigint }[];
};

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly emision?: EmisionFiscalService,
    @Optional() private readonly configuracion?: ConfiguracionFiscalService,
    /** Para descontar el saldo a favor del cliente (SISTEMA-110). */
    @Optional() private readonly accounts?: AccountsService,
    /** Puntos de clientes (SISTEMA-129): suma, canje y reversión. */
    @Optional() private readonly puntos?: PuntosService,
    /** Tickets de los juegos del catálogo (SISTEMA-132): suma y reversión. */
    @Optional() private readonly tickets?: JuegosTicketsService,
    /** Devuelve por Mercado Pago al anular (SISTEMA-136). */
    @Optional()
    private readonly mercadoPago?: MercadoPagoDevolucionesService,
  ) {}

  async fiscalOptions(
    actor: string,
    org: string,
    branch: string,
  ): Promise<SaleFiscalCapabilities> {
    await this.assert(actor, org, "SALE_MANAGE");
    await this.ensureBranch(org, branch);
    return this.capacidadesFiscales(org, branch);
  }

  /**
   * Con qué se puede facturar un pedido y a quién (SISTEMA-207). El permiso para
   * entregarlo lo revisa cada módulo, como al registrar la venta.
   */
  async facturacionDelPedido(
    org: string,
    branch: string,
    customerId: string,
    esperaCaja: boolean,
  ): Promise<FacturacionDelPedido> {
    const [capabilities, cliente] = await Promise.all([
      this.capacidadesFiscales(org, branch),
      this.prisma.customer.findFirst({
        where: { id: customerId, organizationId: org },
        select: {
          id: true,
          name: true,
          document: true,
          billingName: true,
          billingTaxId: true,
          billingVatCondition: true,
          billingAddress: true,
          billingCity: true,
          billingProvince: true,
        },
      }),
    ]);
    if (!cliente) throw new NotFoundException("El cliente no está disponible.");
    return { capabilities, cliente, esperaCaja };
  }

  private async capacidadesFiscales(
    org: string,
    branch: string,
  ): Promise<SaleFiscalCapabilities> {
    // Una sucursal activada no vuelve a las pruebas aunque hoy no pueda
    // facturar: se muestra el motivo.
    const activada = await this.prisma.fiscalProductionConfiguration.findFirst({
      where: { organizationId: org, branchId: branch, enabled: true },
      select: { id: true },
    });
    const environment = activada ? "PRODUCTION" : "HOMOLOGATION";
    const datos = await this.configuracion?.paraVender(
      org,
      branch,
      environment,
    );
    if (!datos?.emisor)
      return {
        environment,
        voucherTypes: [],
        reason: datos?.reason ?? "La facturación no está disponible.",
      };
    const { condicionIva, aConRetencion = false } = datos.emisor;
    const { invoiceByDefault } = await this.prisma.branch.findFirstOrThrow({
      where: { id: branch, organizationId: org },
      select: { invoiceByDefault: true },
    });
    return {
      environment,
      voucherTypes: tiposQueEmite(datos.emisor).map((code) => ({
        code,
        label: nombreDelTipo(code),
      })),
      emisor: { condicionIva, aConRetencion },
      point: datos.point,
      facturaPorDefecto: invoiceByDefault,
      reason: null,
    };
  }

  async list(actorId: string, organizationId: string, branchId: string) {
    await this.assert(actorId, organizationId, "SALE_READ");
    return this.prisma.sale
      .findMany({
        where: { organizationId, branchId },
        orderBy: { createdAt: "desc" },
        take: 200,
        omit: { requestHash: true },
        include: {
          items: true,
          payments: true,
          // El historial muestra el número de ARCA de la factura (SISTEMA-64).
          fiscalDocuments: facturaEnLista,
        },
      })
      .then((sales) => sales.map((sale) => this.conFactura(sale)));
  }

  /**
   * Historial paginado y filtrado en el servidor (SISTEMA-104): llega a
   * todas las ventas de la sucursal, no solo a las últimas 200 de `list`.
   */
  async history(
    actorId: string,
    organizationId: string,
    branchId: string,
    filtro: FiltroHistorialVentas,
    page: number,
    pageSize: number,
  ) {
    await this.assert(actorId, organizationId, "SALE_READ");
    const where = whereHistorialVentas(organizationId, branchId, filtro);
    const [total, sales] = await this.prisma.$transaction([
      this.prisma.sale.count({ where }),
      this.prisma.sale.findMany({
        where,
        orderBy: [
          { completedAt: { sort: "desc", nulls: "last" } },
          { id: "desc" },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
        omit: { requestHash: true },
        include: {
          items: true,
          payments: true,
          // Qué ofertas se aplicaron, para el detalle del historial.
          offers: {
            orderBy: { createdAt: "asc" },
            select: {
              offerId: true,
              name: true,
              label: true,
              type: true,
              units: true,
              discountMinor: true,
              items: {
                select: {
                  productId: true,
                  units: true,
                  grossMinor: true,
                  discountMinor: true,
                },
              },
            },
          },
          fiscalDocuments: facturaEnLista,
          // Para marcar en el historial las ventas con nota de crédito.
          customerReturns: {
            where: { creditKind: { not: null } },
            select: { id: true },
          },
          // Y las que tienen notas de débito, o son una (SISTEMA-207).
          debitNotes: { where: { status: "COMPLETED" }, select: { id: true } },
          debitNoteOf: {
            select: { id: true, fiscalDocuments: facturaEnLista },
          },
        },
      }),
    ]);
    // Nombre de cada producto: la web carga el catálogo por partes y sin
    // esto mostraba "Producto histórico" (SISTEMA-110).
    const productos = await this.prisma.product.findMany({
      where: {
        organizationId,
        id: {
          in: [
            ...new Set(
              sales.flatMap((sale) =>
                sale.items.flatMap((item) =>
                  item.productId ? [item.productId] : [],
                ),
              ),
            ),
          ],
        },
      },
      // El código principal también (SISTEMA-180): con conexión la web ya no
      // tiene el catálogo entero para buscarlo.
      select: {
        id: true,
        name: true,
        barcodes: {
          select: { code: true },
          orderBy: [{ primary: "desc" }, { code: "asc" }],
          take: 1,
        },
      },
    });
    const nombre = new Map(productos.map((p) => [p.id, p.name]));
    const codigo = new Map(
      productos.map((p) => [p.id, p.barcodes[0]?.code ?? null]),
    );
    // De dónde vino cada venta (SISTEMA-129): pedido del catálogo, pedido de
    // preventa, cobrada sin conexión o en el mostrador.
    const ids = sales.map((sale) => sale.id);
    const [pedidosCatalogo, pedidosPreventa, sinConexion] = await Promise.all([
      this.prisma.catalogOrder.findMany({
        where: {
          organizationId,
          id: {
            in: sales.flatMap((s) =>
              s.catalogOrderId ? [s.catalogOrderId] : [],
            ),
          },
        },
        select: { id: true, number: true },
      }),
      this.prisma.preventaOrder.findMany({
        where: { organizationId, saleId: { in: ids } },
        select: { saleId: true, number: true },
      }),
      this.prisma.offlineOperation.findMany({
        where: { organizationId, kind: "SALE", entityId: { in: ids } },
        select: { entityId: true },
      }),
    ]);
    // Con qué se pagó por Mercado Pago y en qué cuenta (SISTEMA-179): la
    // tarjeta de un pedido pagado online o el medio de un QR. En la caja
    // sigue contando como Mercado Pago, que es donde está la plata.
    const [cobrosOnline, cobrosQr, conexion] = await Promise.all([
      this.prisma.catalogPayment.findMany({
        where: { organizationId, saleId: { in: ids } },
        select: {
          saleId: true,
          provider: true,
          providerAccount: true,
          kind: true,
          cardBrand: true,
          cardType: true,
          installments: true,
          interestFree: true,
        },
      }),
      this.prisma.mercadoPagoCobro.findMany({
        where: { organizationId, saleId: { in: ids } },
        select: { saleId: true, mpUserId: true, medio: true },
      }),
      this.prisma.mercadoPagoConexion.findUnique({
        where: { organizationId },
        select: { mpUserId: true, nombre: true },
      }),
    ]);
    const cuentaMp = (mpUserId: string) =>
      conexion?.mpUserId === mpUserId && conexion.nombre
        ? `${conexion.nombre} (${mpUserId})`
        : mpUserId;
    const detallePago = new Map<
      string,
      {
        forma: string;
        cuenta: string;
        /** Quién cobró y puede devolver la plata al anular (SISTEMA-225). */
        cobradoPor: string;
      }
    >([
      ...cobrosQr.flatMap((c) =>
        c.saleId
          ? [
              [
                c.saleId,
                {
                  forma: medioDelQr(c.medio),
                  cuenta: `Mercado Pago · cuenta ${cuentaMp(c.mpUserId)}`,
                  cobradoPor: "Mercado Pago",
                },
              ] as const,
            ]
          : [],
      ),
      ...cobrosOnline.flatMap((c) =>
        c.saleId
          ? [
              [
                c.saleId,
                {
                  forma:
                    c.kind === "BILLETERA" && !c.cardBrand
                      ? "Billetera de Mercado Pago"
                      : c.kind === "MODO"
                        ? formaDelPagoOnline(c)
                        : `Tarjeta ${formaDelPagoOnline(c)}`,
                  cuenta: `${nombreDelProcesador(c.provider)} · cuenta ${
                    c.provider === "MERCADO_PAGO"
                      ? cuentaMp(c.providerAccount)
                      : c.providerAccount
                  }`,
                  cobradoPor: nombreDelProcesador(c.provider) ?? c.provider,
                },
              ] as const,
            ]
          : [],
      ),
    ]);
    const numeroCatalogo = new Map(
      pedidosCatalogo.map((p) => [p.id, p.number]),
    );
    const numeroPreventa = new Map(
      pedidosPreventa.map((p) => [p.saleId, p.number]),
    );
    const offline = new Set(sinConexion.map((o) => o.entityId));
    const origen = (sale: { id: string; catalogOrderId: string | null }) =>
      sale.catalogOrderId
        ? {
            tipo: "CATALOGO" as const,
            numero: numeroCatalogo.get(sale.catalogOrderId) ?? null,
          }
        : numeroPreventa.has(sale.id)
          ? {
              tipo: "PREVENTA" as const,
              numero: numeroPreventa.get(sale.id) ?? null,
            }
          : offline.has(sale.id)
            ? { tipo: "SIN_CONEXION" as const, numero: null }
            : { tipo: "MOSTRADOR" as const, numero: null };
    return {
      items: sales.map(
        ({ customerReturns, debitNotes, debitNoteOf, ...sale }) => ({
          ...this.conFactura(sale),
          origen: origen(sale),
          items: this.serialize(sale).items.map((item) => ({
            ...item,
            productName: item.productId
              ? (nombre.get(item.productId) ?? null)
              : null,
            productCode: item.productId
              ? (codigo.get(item.productId) ?? null)
              : null,
          })),
          notasCredito: customerReturns.length,
          notasDebito: debitNotes.length,
          notaDeDebitoDe: debitNoteOf && {
            saleId: debitNoteOf.id,
            factura: debitNoteOf.fiscalDocuments.map(numeroDelComprobante)[0],
          },
          detallePago: detallePago.get(sale.id) ?? null,
          offers: sale.offers.map((offer) => ({
            ...offer,
            discountMinor: offer.discountMinor.toString(),
            items: offer.items.map((item) => ({
              ...item,
              grossMinor: item.grossMinor.toString(),
              discountMinor: item.discountMinor.toString(),
            })),
          })),
        }),
      ),
      total,
      page,
      pageSize,
    };
  }

  async invoice(
    actorId: string,
    organizationId: string,
    branchId: string,
    saleId: string,
    process = false,
  ) {
    await this.assert(
      actorId,
      organizationId,
      process ? "SALE_MANAGE" : "SALE_READ",
    );
    // Los dos ambientes: la web avisa si es de prueba.
    const document = await this.prisma.fiscalDocument.findFirst({
      where: {
        sourceSaleId: saleId,
        organizationId,
        branchId,
        kind: COMPROBANTE_DE_LA_VENTA,
      },
    });
    if (!document || !this.emision)
      throw new NotFoundException("La venta no tiene factura.");
    return {
      ...(process
        ? await this.emision.process(actorId, organizationId, branchId, saleId)
        : this.emision.present(document)),
      ticket: await this.buildTicket(organizationId, branchId, saleId, true),
    };
  }

  /**
   * Vuelve a emitir la factura rechazada de una venta (o la que no llegó a
   * ARCA): la pone en cola en el mismo registro y la envía.
   */
  async requeueInvoice(
    actorId: string,
    organizationId: string,
    branchId: string,
    saleId: string,
    /** A quién facturar, como al vender (SISTEMA-129). */
    fiscalOptions?: SaleFiscalOptions,
  ) {
    await this.assert(actorId, organizationId, "SALE_MANAGE");
    if (!this.emision)
      throw new NotFoundException("La venta no tiene factura.");
    await this.emision.requeue(
      actorId,
      organizationId,
      branchId,
      saleId,
      undefined,
      fiscalOptions,
    );
    return this.invoice(actorId, organizationId, branchId, saleId, true);
  }

  /**
   * Manda a ARCA una venta hecha con comprobante interno (SISTEMA-65): a mano,
   * con confirmación y hasta 30 días después. La factura lleva la fecha de hoy
   * y queda marcada como facturada después. Si el cobro todavía no entró a una
   * caja, espera igual que una factura pedida con la caja cerrada.
   */
  async invoiceInternal(
    actorId: string,
    organizationId: string,
    branchId: string,
    saleId: string,
    input: {
      fiscalEnvironment?: "HOMOLOGATION" | "PRODUCTION";
      confirmHomologation?: boolean;
      confirmProduction?: boolean;
      fiscalOptions?: SaleFiscalOptions;
    },
  ) {
    await this.assert(actorId, organizationId, "SALE_MANAGE");
    const isProduction = input.fiscalEnvironment === "PRODUCTION";
    const ambiente = isProduction ? "PRODUCTION" : "HOMOLOGATION";
    const emision = this.emision;
    if (
      !emision ||
      (isProduction
        ? !input.confirmProduction ||
          input.confirmHomologation ||
          !productionIssuanceAvailable()
        : !input.confirmHomologation || input.confirmProduction)
    )
      throw new BadRequestException(
        "Confirmá explícitamente el ambiente fiscal disponible. No se envió nada a ARCA.",
      );
    const resultado = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${saleId}::uuid AND "organizationId" = ${organizationId}::uuid AND "branchId" = ${branchId}::uuid FOR UPDATE`;
        const sale = await tx.sale.findFirst({
          where: { id: saleId, organizationId, branchId },
          include: {
            customerReturns: { select: { id: true } },
            fiscalDocuments: facturaEnLista,
          },
        });
        if (!sale?.completedAt)
          throw new NotFoundException("Venta no encontrada.");
        if (sale.status !== "COMPLETED")
          throw new BadRequestException(
            "La venta está anulada: no se puede enviar a ARCA.",
          );
        if (sale.documentType === "INVOICE") {
          // El mismo pedido repetido (doble clic, corte): devuelve lo hecho.
          const [factura] = sale.fiscalDocuments;
          if (
            factura?.deferredReason === "COMPROBANTE_INTERNO" &&
            factura.environment === ambiente
          )
            return "YA_ENVIADA" as const;
          throw new ConflictException("La venta ya tiene factura.");
        }
        if (sale.customerReturns.length)
          throw new BadRequestException(
            "La venta tiene devoluciones: no se puede enviar a ARCA.",
          );
        const plazo = fueraDePlazo(sale.completedAt, new Date());
        if (plazo) throw new BadRequestException(plazo);
        if (
          sale.debitNoteOfId &&
          !(await tx.fiscalDocument.findFirst({
            where: {
              organizationId,
              sourceSaleId: sale.debitNoteOfId,
              environment: ambiente,
              kind: "INVOICE",
              status: "AUTHORIZED",
            },
            select: { id: true },
          }))
        )
          throw new BadRequestException(
            "Primero enviá a ARCA la venta original: la nota de débito se suma a su factura.",
          );
        if (
          !isProduction &&
          (await tx.fiscalProductionConfiguration.findFirst({
            where: { organizationId, branchId, enabled: true },
          }))
        )
          throw new BadRequestException(
            "Esta sucursal usa producción. Actualizá Ventas; no se registra una nueva factura de prueba.",
          );
        const fiscalOptions = input.fiscalOptions ?? {
          recipient: "FINAL_CONSUMER" as const,
        };
        const cliente = sale.customerId
          ? await tx.customer.findFirst({
              where: { id: sale.customerId, organizationId, active: true },
              select: { id: true },
            })
          : null;
        if (fiscalOptions.recipient === "CUSTOMER" && !cliente)
          throw new BadRequestException(
            "El cliente de la venta ya no está activo: facturá a consumidor final.",
          );
        // El cobro todavía sin caja: la factura espera a que se incorpore.
        const pendiente = await tx.cashPendingCollection.findUnique({
          where: {
            organizationId_sourceType_sourceId: {
              organizationId,
              sourceType: "SALE",
              sourceId: saleId,
            },
          },
        });
        const enEspera = Boolean(
          pendiente && !pendiente.assignedAt && !pendiente.voidedAt,
        );
        const vendedor = await tx.auditLog.findFirst({
          where: {
            organizationId,
            entityType: "SALE",
            entityId: saleId,
            action: "COMPLETED",
          },
          orderBy: { createdAt: "asc" },
          select: { actorId: true },
        });
        const diferida: FacturaDiferida = {
          motivo: "COMPROBANTE_INTERNO",
          enEspera,
          cajeroId: vendedor?.actorId ?? undefined,
        };
        await emision.fijarAlicuotas(tx, saleId);
        const items = await tx.saleItem.findMany({
          where: { saleId },
          orderBy: { createdAt: "asc" },
        });
        if (sale.debitNoteOfId)
          // Sale a nombre de quien dice la factura a la que se suma.
          await emision.enqueueDebit(tx, actorId, organizationId, branchId, {
            saleId,
            originalSaleId: sale.debitNoteOfId,
            ambiente,
            totalMinor: sale.totalMinor,
            items,
            diferida,
          });
        else
          await emision.enqueue(
            tx,
            actorId,
            organizationId,
            branchId,
            ambiente,
            {
              saleId,
              customerId: cliente?.id,
              totalMinor: sale.totalMinor,
              items,
              fecha: sale.completedAt,
              opciones: fiscalOptions,
              diferida,
            },
          );
        await tx.sale.update({
          where: { id: saleId },
          data: { documentType: "INVOICE" },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            branchId,
            actorId,
            entityType: "SALE",
            entityId: saleId,
            action: "FACTURADA_DESPUES",
            before: { documentType: "INTERNAL" },
            after: {
              documentType: "INVOICE",
              environment: ambiente,
              enEspera,
              completedAt: sale.completedAt.toISOString(),
            },
          },
        });
        return enEspera ? ("EN_ESPERA" as const) : ("EN_COLA" as const);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    // Como al vender: ARCA se contacta después del commit. La venta ya quedó
    // facturada en el sistema aunque el envío falle; la cola la reintenta.
    try {
      return await this.invoice(
        actorId,
        organizationId,
        branchId,
        saleId,
        resultado === "EN_COLA",
      );
    } catch {
      return this.invoice(actorId, organizationId, branchId, saleId);
    }
  }

  async ticket(
    actorId: string,
    organizationId: string,
    branchId: string,
    saleId: string,
  ): Promise<ThermalTicket> {
    await this.assert(actorId, organizationId, "SALE_READ");
    return this.buildTicket(organizationId, branchId, saleId, false);
  }

  private async buildTicket(
    organizationId: string,
    branchId: string,
    saleId: string,
    invoice: boolean,
  ): Promise<ThermalTicket> {
    const sale = await this.prisma.sale.findFirst({
      where: {
        id: saleId,
        organizationId,
        branchId,
        status: { in: ["COMPLETED", "CANCELLED"] },
      },
      include: { items: true, payments: true },
    });
    if (!sale || !sale.completedAt)
      throw new NotFoundException("Comprobante no encontrado.");
    // Los dos ambientes: el ticket sale de la factura que tenga la venta.
    const factura =
      sale.documentType === "INVOICE"
        ? await this.prisma.fiscalDocument.findFirst({
            where: {
              sourceSaleId: saleId,
              organizationId,
              branchId,
              kind: COMPROBANTE_DE_LA_VENTA,
            },
          })
        : null;
    // Mientras la factura espera la caja, lo que se entrega es el comprobante
    // interno con su leyenda (SISTEMA-65).
    if (
      sale.documentType === "INVOICE" &&
      !invoice &&
      factura?.status !== "HELD"
    )
      throw new BadRequestException(
        "Esta venta tiene factura: imprimí la factura, no el ticket interno.",
      );
    const [branch, products, customer, audit] = await Promise.all([
      this.prisma.branch.findFirst({
        where: { id: branchId, organizationId },
        include: { organization: true },
      }),
      this.prisma.product.findMany({
        where: {
          organizationId,
          id: {
            in: sale.items.flatMap((item) =>
              item.productId ? [item.productId] : [],
            ),
          },
        },
        select: { id: true, name: true },
      }),
      sale.customerId
        ? this.prisma.customer.findFirst({
            where: { id: sale.customerId, organizationId },
            select: { name: true },
          })
        : null,
      this.prisma.auditLog.findFirst({
        where: {
          organizationId,
          branchId,
          entityType: "SALE",
          entityId: sale.id,
          action: "COMPLETED",
        },
        orderBy: { createdAt: "asc" },
        select: { actorId: true, after: true },
      }),
    ]);
    // Puntos (SISTEMA-129): el saldo es el de ese momento (instantánea).
    const saldoPuntos = obj(obj(audit?.after).points).balance;
    const cashier = audit?.actorId
      ? await this.prisma.userOrganization.findUnique({
          where: {
            userId_organizationId: { userId: audit.actorId, organizationId },
          },
          select: { displayName: true },
        })
      : null;
    const names = new Map(
      products.map((product) => [product.id, product.name]),
    );
    const snapshot = invoice ? obj(factura?.saleSnapshot) : {};
    const snapshotItems = list(snapshot.items).map(obj);
    // Lo que rebajó la cajera se imprime como descuento (SISTEMA-184).
    const impresos = sale.items.map((item) => ({
      ...item,
      ...renglonImpreso(item),
    }));
    // Una factura anterior guardó en su instantánea el precio ya rebajado.
    const deLaInstantanea = snapshotItems.length
      ? snapshotItems.map((item) => ({
          quantity: Number(item.quantity),
          unitPriceMinor: BigInt(str(item.unitPriceMinor)),
          discountMinor: BigInt(str(item.discountMinor) || "0"),
        }))
      : impresos;
    const subtotal = deLaInstantanea.reduce(
      (sum, item) => sum + item.unitPriceMinor * BigInt(item.quantity),
      0n,
    );
    const discount = deLaInstantanea.reduce(
      (sum, item) => sum + item.discountMinor,
      0n,
    );
    // Ofertas (SISTEMA-103): el detalle sale de la instantánea de la venta.
    const offerDiscount = sale.items.reduce(
      (sum, item) => sum + item.offerDiscountMinor,
      0n,
    );
    const saleOffers = offerDiscount
      ? await this.prisma.saleOffer.findMany({
          where: { saleId: sale.id, organizationId },
          orderBy: { createdAt: "asc" },
        })
      : [];
    const offerLines = saleOffers.map((offer) => ({
      label: offer.label,
      name: offer.name,
      amountMinor: offer.discountMinor.toString(),
    }));
    const unexplained =
      offerDiscount -
      saleOffers.reduce((sum, offer) => sum + offer.discountMinor, 0n);
    if (unexplained > 0n)
      offerLines.push({
        label: "",
        name: "Ofertas",
        amountMinor: unexplained.toString(),
      });
    const paid = sale.payments.reduce(
      (sum, payment) => sum + payment.amountMinor,
      0n,
    );
    const cash = sale.payments
      .filter((payment) => payment.method === "CASH")
      .reduce((sum, payment) => sum + payment.amountMinor, 0n);
    const savedStore = obj(snapshot.store);
    const note = leyendaComprobante({
      factura: sale.documentType === "INVOICE",
      estado: factura?.status,
      motivo: factura?.deferredReason,
      venta: sale.completedAt,
      notaDeDebitoDe: sale.debitNoteOfId?.slice(0, 8).toUpperCase(),
    });
    return {
      kind: "sale",
      ...(note ? { note } : {}),
      id: sale.id,
      number: sale.id.slice(0, 8).toUpperCase(),
      date: sale.completedAt.toISOString(),
      store: str(savedStore.name)
        ? {
            name: str(savedStore.name),
            address: str(savedStore.address),
            contact: str(savedStore.contact),
            logoRaster: str(savedStore.logoRaster) || undefined,
          }
        : organizationTicketStore(branch?.organization),
      branch: str(snapshot.branchName) || branch?.name || "",
      customer:
        str(obj(snapshot.recipient).name) ||
        customer?.name ||
        "Público general",
      cashier: str(snapshot.cashier) || cashier?.displayName || undefined,
      cancelled: sale.status === "CANCELLED",
      ...(sale.debitNoteOfId && !invoice ? { debitNote: true } : {}),
      items: snapshotItems.length
        ? snapshotItems.map((item) => ({
            name: str(item.name),
            quantity: Number(item.quantity),
            unitPriceMinor: str(item.unitPriceMinor),
            amountMinor: (
              BigInt(str(item.unitPriceMinor)) * BigInt(Number(item.quantity))
            ).toString(),
          }))
        : groupTicketItems(impresos).map((item) => ({
            name:
              item.description ??
              names.get(item.productId ?? "") ??
              item.productId ??
              "Concepto",
            quantity: item.quantity,
            unitPriceMinor: item.unitPriceMinor.toString(),
            amountMinor: (
              item.unitPriceMinor * BigInt(item.quantity)
            ).toString(),
          })),
      subtotalMinor: subtotal.toString(),
      discountMinor: discount.toString(),
      ...(offerDiscount > 0n
        ? { offerDiscountMinor: offerDiscount.toString(), offers: offerLines }
        : {}),
      ...(discount > 0n ? { savingsMinor: discount.toString() } : {}),
      ...(sale.pointsDiscountMinor > 0n
        ? { pointsDiscountMinor: sale.pointsDiscountMinor.toString() }
        : {}),
      ...(sale.pointsEarned || sale.pointsRedeemed
        ? {
            points: {
              earned: sale.pointsEarned,
              redeemed: sale.pointsRedeemed,
              ...(typeof saldoPuntos === "number"
                ? { balance: saldoPuntos }
                : {}),
            },
          }
        : {}),
      totalMinor: sale.totalMinor.toString(),
      payments: sale.payments.map((payment) => ({
        method: payment.method,
        amountMinor: payment.amountMinor.toString(),
      })),
      ...(cash > 0n
        ? {
            receivedMinor: cash.toString(),
            changeMinor: (paid > sale.totalMinor
              ? paid - sale.totalMinor
              : 0n
            ).toString(),
          }
        : {}),
    };
  }

  /**
   * Venta sin conexión de otro usuario de la misma PC (SISTEMA-66): la manda
   * quien esté conectado y queda a nombre de quien la hizo, si la firma de su
   * clave en esa PC coincide con el texto exacto de la venta.
   */
  async completeOfflineSigned(
    senderId: string,
    organizationId: string,
    branchId: string,
    firma: {
      sellerId: string;
      deviceId: string;
      payload: string;
      signature: string;
    },
    input: OfflineSaleInput,
  ) {
    if (firma.sellerId === senderId)
      return this.completeOffline(senderId, organizationId, branchId, input);
    // Quien la manda sólo la reenvía: alcanza con que sea de la farmacia (la
    // sucursal ya la validó el guard). Cuenta la firma y el permiso del vendedor.
    if (
      !(await this.prisma.userOrganization.findFirst({
        where: { userId: senderId, organizationId, active: true },
      }))
    )
      throw new ForbiddenException("No pertenecés a esta empresa.");
    const clave = await this.prisma.offlineDeviceKey.findUnique({
      where: {
        userId_deviceId: { userId: firma.sellerId, deviceId: firma.deviceId },
      },
    });
    // Sin clave registrada todavía: la venta queda para que la mande su dueño.
    if (!clave) throw sinClaveRegistrada("la venta");
    if (!firmaValida(clave.publicKey, firma.payload, firma.signature))
      throw new BadRequestException(
        "La firma de la venta no es válida: no se registra a nombre de otro usuario.",
      );
    // Quien hizo la venta tiene que poder vender en esta sucursal; si no, la
    // venta queda para revisar a mano (no es un problema de quien la manda).
    try {
      await this.assert(firma.sellerId, organizationId, "SALE_MANAGE");
    } catch {
      throw new BadRequestException(
        "Quien hizo la venta ya no puede vender en esta empresa. Revisala a mano.",
      );
    }
    if (
      !(await this.prisma.userBranch.findFirst({
        where: {
          userId: firma.sellerId,
          branchId,
          branch: { organizationId, active: true },
        },
      }))
    )
      throw new BadRequestException(
        "Quien hizo la venta ya no tiene acceso a esta sucursal. Revisala a mano.",
      );
    const sale = await this.completeOffline(
      firma.sellerId,
      organizationId,
      branchId,
      input,
    );
    if (
      !(await this.prisma.auditLog.findFirst({
        where: {
          organizationId,
          entityType: "SALE",
          entityId: sale.id,
          action: "SINCRONIZADA_POR_OTRO",
        },
      }))
    )
      await this.prisma.auditLog.create({
        data: {
          organizationId,
          branchId,
          actorId: senderId,
          entityType: "SALE",
          entityId: sale.id,
          action: "SINCRONIZADA_POR_OTRO",
          after: { vendedorId: firma.sellerId, deviceId: firma.deviceId },
        },
      });
    return sale;
  }

  /**
   * Venta hecha sin conexión que la PC manda al volver (SISTEMA-63). Se acepta
   * según el estado de la farmacia cuando ocurrió, queda con su fecha real y
   * lo que haya cambiado mientras tanto se registra como aviso "a revisar".
   */
  async completeOffline(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: OfflineSaleInput,
  ) {
    await this.assert(actorId, organizationId, "SALE_MANAGE");
    const occurredAt = offlineOccurredAt(input.occurredAt, new Date());
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId },
    });
    if (subscription) {
      const { access, stage } = subscriptionAccessAt(subscription, occurredAt);
      if (access !== "FULL")
        throw subscriptionDenied(
          access === "READ_ONLY" ? "READ_ONLY" : "BLOCKED",
          stage,
        );
    }
    const sale = await this.complete(actorId, organizationId, branchId, input, {
      occurredAt,
      deviceId: input.deviceId,
      requestHash: offlineRequestHash(input),
      issues: [],
    });
    const issues = await this.prisma.offlineSyncIssue.findMany({
      where: { organizationId, operationId: input.clientOperationId },
      orderBy: { createdAt: "asc" },
    });
    return {
      ...sale,
      offlineIssues: issues.map((issue) => ({
        id: issue.id,
        kind: issue.kind,
        status: issue.status,
        detail: issue.detail,
      })),
    };
  }

  /** Avisos de lo sincronizado sin conexión; por defecto, sólo los abiertos. */
  async offlineIssues(
    actorId: string,
    organizationId: string,
    branchId: string,
    includeResolved = false,
  ) {
    await this.assert(actorId, organizationId, "SALE_READ");
    const issues = await this.prisma.offlineSyncIssue.findMany({
      where: {
        organizationId,
        branchId,
        ...(includeResolved ? {} : { status: "OPEN" }),
      },
      include: {
        operation: { select: { occurredAt: true, deviceId: true } },
        sale: { select: { totalMinor: true, status: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return issues.map((issue) => ({
      id: issue.id,
      kind: issue.kind,
      status: issue.status,
      detail: issue.detail,
      saleId: issue.saleId,
      saleTotalMinor: issue.sale?.totalMinor.toString() ?? null,
      saleStatus: issue.sale?.status ?? null,
      occurredAt: issue.operation.occurredAt,
      deviceId: issue.operation.deviceId,
      createdAt: issue.createdAt,
      resolvedAt: issue.resolvedAt,
      resolutionNote: issue.resolutionNote,
    }));
  }

  /** Marca un aviso como revisado. No cambia la venta ni el stock. */
  async resolveOfflineIssue(
    actorId: string,
    organizationId: string,
    branchId: string,
    issueId: string,
    note?: string,
  ) {
    await this.assert(actorId, organizationId, "SALE_MANAGE");
    return this.prisma.$transaction(async (tx) => {
      const issue = await tx.offlineSyncIssue.findFirst({
        where: { id: issueId, organizationId, branchId },
      });
      if (!issue) throw new NotFoundException("Aviso no encontrado.");
      if (issue.status !== "OPEN")
        throw new ConflictException("Este aviso ya estaba revisado.");
      const resolutionNote = note?.trim() || null;
      const resolved = await tx.offlineSyncIssue.update({
        where: { id: issue.id },
        data: {
          status: "RESOLVED",
          resolvedAt: new Date(),
          resolvedById: actorId,
          resolutionNote,
        },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        branchId,
        actorId,
        entityType: "OFFLINE_SYNC_ISSUE",
        entityId: issue.id,
        action: "RESOLVED",
        before: { status: issue.status },
        after: { status: "RESOLVED", note: resolutionNote },
      });
      return {
        id: resolved.id,
        status: resolved.status,
        resolvedAt: resolved.resolvedAt,
        resolutionNote: resolved.resolutionNote,
      };
    });
  }

  async complete(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: SaleInput,
    offline?: OfflineSaleContext,
  ) {
    await this.assert(actorId, organizationId, "SALE_MANAGE");
    // Una venta hecha sin conexión ya se cobró: no se rechaza por esto.
    if (!offline)
      await this.exigirLoDeLaVenta(actorId, organizationId, branchId, input);
    return this.registrarVenta(
      actorId,
      organizationId,
      branchId,
      input,
      offline,
    );
  }

  /**
   * Hace toda la venta y la deshace (SISTEMA-136): precios, stock, caja, crédito
   * y factura se revisan antes de mostrar el QR, para no cobrar una venta que
   * después no se pueda registrar.
   */
  async ensayar(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: SaleInput,
  ) {
    await this.assert(actorId, organizationId, "SALE_MANAGE");
    await this.exigirLoDeLaVenta(actorId, organizationId, branchId, input);
    try {
      await this.registrarVenta(
        actorId,
        organizationId,
        branchId,
        input,
        undefined,
        { ensayo: true },
      );
    } catch (causa) {
      if (causa instanceof EnsayoCompleto) return;
      throw causa;
    }
    // Sin corte, devolvió una venta que ya existía con esa misma operación.
    throw new ConflictException(
      "Esta venta ya está registrada. Revisala en el historial de ventas.",
    );
  }

  /**
   * Venta que registra otro módulo con su propio permiso ya verificado
   * (Preventa, SISTEMA-108: el repartidor entrega sin tener Ventas). Mismas
   * reglas que una venta del mostrador: precios, stock, caja y crédito.
   */
  async completeFromModule(
    actorId: string,
    organizationId: string,
    branchId: string,
    { factura, ...input }: ModuleSaleInput,
  ) {
    // Lo cobra quien entrega, lejos de una caja: el cobro queda siempre en
    // Cobros pendientes hasta que se rinde (decisión SISTEMA-108).
    return this.registrarVenta(
      actorId,
      organizationId,
      branchId,
      {
        ...input,
        ...comoVentaFacturada(factura),
        payments: input.payments.map(({ method, amountMinor }) => ({
          method,
          amountMinor,
        })),
      },
      undefined,
      // Las ventas de otros módulos (Preventa) no suman puntos en esta
      // versión (SISTEMA-129, ver docs/PUNTOS.md).
      { cobroSinCaja: true, sinPuntos: true, precioAcordado: true },
    );
  }

  /**
   * Venta de un pedido del catálogo online al entregarlo (SISTEMA-129). Lo que
   * no es cuenta corriente entra a la caja abierta que se indique; sin caja,
   * queda en Cobros pendientes. Usa los puntos apartados en el pedido y suma
   * por el canal Catálogo. El id del pedido es la clave de reintento.
   */
  async completeFromCatalog(
    actorId: string,
    organizationId: string,
    branchId: string,
    {
      factura,
      ...input
    }: ModuleSaleInput & {
      catalogOrderId: string;
      pointsToRedeem?: number;
    },
    cashSessionId?: string,
  ) {
    return this.registrarVenta(
      actorId,
      organizationId,
      branchId,
      {
        ...input,
        ...comoVentaFacturada(factura),
        payments: input.payments.map(
          ({ method, amountMinor, catalogPaymentId }) => ({
            method,
            amountMinor,
            ...(method !== PaymentMethod.ACCOUNT && cashSessionId
              ? { cashSessionId }
              : {}),
            // Pedido pagado online (SISTEMA-179).
            ...(catalogPaymentId ? { catalogPaymentId } : {}),
          }),
        ),
      },
      undefined,
      {
        precioAcordado: true,
        ...(cashSessionId ? {} : { cobroSinCaja: true }),
      },
    );
  }

  /**
   * Un cargo que se suma a una venta ya hecha (SISTEMA-207): se cobra o va a la
   * cuenta como cualquier otra, sin productos. Si la original tiene factura, a
   * ARCA va como su nota de débito; si no, queda interna. Los permisos y la
   * factura los revisa quien la pide.
   */
  async completeDebitNote(
    actorId: string,
    organizationId: string,
    branchId: string,
    originalSaleId: string,
    input: SaleInput,
  ) {
    return this.registrarVenta(
      actorId,
      organizationId,
      branchId,
      input,
      undefined,
      // Un interés o un recargo no es una compra: no suma puntos ni tickets.
      { notaDeDebitoDe: originalSaleId, sinPuntos: true },
    );
  }

  /** Descuentos, precios cambiados, conceptos manuales y fiado (SISTEMA-152). */
  private async exigirLoDeLaVenta(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: SaleInput,
  ) {
    const pedidos = permisosQuePideLaVenta(
      await this.sinLoPactado(organizationId, branchId, input),
    );
    if (!pedidos.length) return;
    const permisos = await permisosDelUsuario(
      this.prisma,
      actorId,
      organizationId,
    );
    for (const { code, que } of pedidos) exigirPermiso(permisos, code, que);
  }

  /**
   * Lo que ya se acordó en un trabajo de óptica (SISTEMA-206) no pide permisos
   * de nuevo: ni los cristales escritos a mano, ni el precio que quedó (se revisó
   * al cargarlo), ni dejar el resto a cuenta. Lo que se cambie al cobrar, sí.
   */
  private async sinLoPactado(
    organizationId: string,
    branchId: string,
    input: SaleInput,
  ): Promise<Pick<SaleInput, "items" | "payments">> {
    if (!input.optica) return input;
    // Un reintento de una venta ya registrada: la devuelve `registrarVenta`.
    if (
      input.clientOperationId &&
      (await this.prisma.sale.count({
        where: { organizationId, clientOperationId: input.clientOperationId },
      }))
    )
      return { items: [], payments: [] };
    const { suyos, pactadoMinor } = await cobroDeLaVenta(
      this.prisma,
      { organizationId, branchId },
      input.optica,
      input,
    );
    return {
      items: input.items.map((item, i) =>
        suyos.get(i)?.alPrecio
          ? {
              productId: item.productId ?? "del-trabajo",
              quantity: item.quantity,
              discountMinor: item.discountMinor,
              surchargeUnitMinor: item.surchargeUnitMinor,
            }
          : item,
      ),
      payments:
        aCuentaDe(input.payments) <= pactadoMinor
          ? input.payments.filter(({ method }) => method !== "ACCOUNT")
          : input.payments,
    };
  }

  private async registrarVenta(
    actorId: string,
    organizationId: string,
    branchId: string,
    input: SaleInput,
    offline?: OfflineSaleContext,
    opciones?: {
      cobroSinCaja?: boolean;
      sinPuntos?: boolean;
      ensayo?: boolean;
      /** El precio viene de un pedido: no es una rebaja de la cajera. */
      precioAcordado?: boolean;
      /** Es una nota de débito de esa venta. */
      notaDeDebitoDe?: string;
    },
  ) {
    const pagoMp = pagoMercadoPago(input.payments, {
      ensayo: opciones?.ensayo,
      sinConexion: Boolean(offline),
    });
    const isProduction = input.fiscalEnvironment === "PRODUCTION";
    if (
      input.documentType === "INVOICE" &&
      (!input.clientOperationId ||
        !this.emision ||
        (isProduction
          ? !input.confirmProduction ||
            input.confirmHomologation ||
            // Sin conexión la factura queda en la cola fiscal: sale cuando
            // la emisión esté habilitada.
            (!offline && !productionIssuanceAvailable())
          : !input.confirmHomologation || input.confirmProduction))
    )
      throw new BadRequestException(
        "Confirmá explícitamente el ambiente fiscal disponible y la operación. No se registró ninguna venta ni cobro.",
      );
    if (!input.items.length || !input.payments.length)
      throw new BadRequestException(
        "La venta necesita al menos un producto y un pago.",
      );
    // Puntos (SISTEMA-129): se canjean con un cliente elegido y conexión. Sin
    // conexión no se pide canje (la PC no conoce el saldo); si llegara, se
    // ignora y la venta suma sus puntos al sincronizar.
    const puntosACanjear = offline ? 0 : (input.pointsToRedeem ?? 0);
    if (
      puntosACanjear &&
      (!Number.isSafeInteger(puntosACanjear) || puntosACanjear < 0)
    )
      throw new BadRequestException("Ingresá una cantidad de puntos válida.");
    if ((puntosACanjear || input.catalogOrderId) && !input.customerId)
      throw new BadRequestException(
        "Para usar puntos o vender un pedido de la tienda elegí el cliente.",
      );
    if (puntosACanjear && !this.puntos)
      throw new BadRequestException("Los puntos no están disponibles.");
    // Premio de los juegos (SISTEMA-132): sólo con conexión, como los puntos.
    const codigoPremio = input.prizeCode?.trim() || undefined;
    if (codigoPremio && offline)
      throw new BadRequestException(
        "Sin conexión no se pueden canjear premios. Quitalo para cobrar.",
      );
    if (codigoPremio && !this.tickets)
      throw new BadRequestException("Los premios no están disponibles.");
    if (codigoPremio && !input.customerId)
      throw new BadRequestException(
        "Para canjear un premio elegí al cliente que lo ganó.",
      );
    if (
      new Set(
        input.items
          .filter((item) => item.productId)
          .map((item) => item.productId),
      ).size !== input.items.filter((item) => item.productId).length
    )
      throw new BadRequestException(
        "Cada producto puede aparecer una sola vez en la venta.",
      );
    await this.ensureBranch(organizationId, branchId);
    const customer = input.customerId
      ? await this.prisma.customer.findFirst({
          where: {
            id: input.customerId,
            organizationId,
            // Sin conexión la venta ya se hizo: un cliente dado de baja
            // mientras tanto no la anula, queda como aviso.
            ...(offline ? {} : { active: true }),
          },
          select: {
            active: true,
            priceListId: true,
            creditEnabled: true,
            creditLimitMinor: true,
          },
        })
      : undefined;
    if (input.customerId && !customer)
      throw new NotFoundException("El cliente no está disponible.");
    if (offline && customer && !customer.active)
      offline.issues.push({
        kind: "CLIENTE_INACTIVO",
        detail: { customerId: input.customerId ?? null },
      });
    const generalPriceList = await this.listaGeneral(organizationId);
    const priceListId =
      input.priceListId || customer?.priceListId || generalPriceList?.id;
    if (!priceListId)
      throw new NotFoundException(
        "La lista de precios general no está disponible.",
      );
    // Sólo ventas del mostrador. En las de otros módulos la clave es el pedido:
    // reintentar una entrega es siempre la misma venta, aunque cambie un precio.
    const huella =
      input.clientOperationId && !offline && !opciones?.precioAcordado
        ? huellaDeVenta(input)
        : null;
    const yaRegistrada = (db: Prisma.TransactionClient) =>
      this.ventaYaRegistrada(
        db,
        organizationId,
        branchId,
        input,
        huella,
        opciones?.notaDeDebitoDe,
      );
    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          // Sin conexión: el mismo envío repetido devuelve la venta original;
          // el mismo identificador con otro contenido es un error de la PC.
          if (offline) {
            const operation = await tx.offlineOperation.findFirst({
              where: { id: input.clientOperationId, organizationId },
            });
            if (operation) {
              if (operation.requestHash !== offline.requestHash)
                throw new ConflictException(
                  "Esta venta sin conexión ya se registró con otros datos. Revisala en el historial de ventas.",
                );
              const original = await tx.sale.findFirst({
                where: { id: operation.entityId ?? undefined, organizationId },
                include: {
                  items: true,
                  payments: true,
                  fiscalDocuments: facturaEnLista,
                },
              });
              if (original) return this.conFactura(original);
            }
          }
          const repetida = await yaRegistrada(tx);
          if (repetida) return repetida;
          // Una nota interna, sólo mientras su venta siga vigente y sin factura.
          if (
            opciones?.notaDeDebitoDe &&
            input.documentType !== "INVOICE" &&
            !(await tx.sale.findFirst({
              where: {
                id: opciones.notaDeDebitoDe,
                organizationId,
                branchId,
                status: "COMPLETED",
                documentType: "INTERNAL",
              },
              select: { id: true },
            }))
          )
            throw new ConflictException(
              "La venta cambió mientras hacías la nota de débito. Volvé a abrirla en el historial.",
            );
          const selectedPriceList = await tx.priceList.findFirst({
            where: { id: priceListId, organizationId, active: true },
          });
          let documentType = input.documentType ?? "INTERNAL";
          if (
            documentType === "INVOICE" &&
            !isProduction &&
            (await tx.fiscalProductionConfiguration.findFirst({
              where: { organizationId, branchId, enabled: true },
            }))
          ) {
            const reason =
              "Esta sucursal usa producción. Actualizá Ventas; no se registra una nueva factura de prueba.";
            if (!offline) throw new BadRequestException(reason);
            // Sin conexión se pidió factura de prueba y la sucursal pasó a
            // producción: queda como ticket para facturarla a mano.
            documentType = "INTERNAL";
            offline.issues.push({
              kind: "FACTURA_NO_PREPARADA",
              detail: { motivo: reason },
            });
          }
          if (input.priceListId && !selectedPriceList) {
            if (!offline) throw new NotFoundException("Lista no disponible.");
            // Los precios cobrados se respetan igual; sólo se avisa.
            offline.issues.push({
              kind: "LISTA_INACTIVA",
              detail: { priceListId: input.priceListId },
            });
          }
          const fallbackPriceList = selectedPriceList?.fallbackPriceListId
            ? await tx.priceList.findFirst({
                where: {
                  id: selectedPriceList.fallbackPriceListId,
                  organizationId,
                  active: true,
                },
              })
            : null;
          // Trabajos de una óptica (SISTEMA-206): se bloquean y se revisan acá,
          // así dos cajas no cobran el mismo.
          const optica = offline ? undefined : input.optica;
          if (optica)
            await bloquearTrabajos(tx, { organizationId, branchId }, optica);
          const cobroOptica =
            optica &&
            (await cobroDeLaVenta(
              tx,
              { organizationId, branchId },
              optica,
              input,
            ));
          // Pedido del catálogo que se vende (SISTEMA-129): sus puntos
          // apartados se pueden usar y la venta suma por el canal Catálogo.
          let pedidoCatalogo: string | undefined;
          if (input.catalogOrderId) {
            const pedido = await tx.catalogOrder.findFirst({
              where: {
                id: input.catalogOrderId,
                organizationId,
                customerId: input.customerId,
                status: { in: ["RECEIVED", "CONFIRMED", "DELIVERED"] },
              },
              select: { id: true },
            });
            if (!pedido)
              throw new BadRequestException(
                "El pedido de la tienda no está disponible para vender a este cliente.",
              );
            if (
              await tx.sale.findFirst({
                where: { organizationId, catalogOrderId: pedido.id },
                select: { id: true },
              })
            )
              throw new BadRequestException(
                "Ese pedido de la tienda ya se vendió.",
              );
            pedidoCatalogo = pedido.id;
          }
          const canalPuntos: CanalPuntos = pedidoCatalogo ? "CATALOG" : "POS";
          // El descuento por puntos es puntos × valor: se conoce antes de las
          // ofertas, que lo necesitan para las de medio de pago.
          let descuentoPuntosMinor = 0n;
          if (puntosACanjear) {
            const reglas = await this.puntos!.reglasDelCanal(
              tx,
              organizationId,
              canalPuntos,
            );
            if (!reglas)
              throw new BadRequestException(
                "Los puntos no se pueden usar ahora: el programa está en pausa o apagado en este canal.",
              );
            descuentoPuntosMinor = descuentoDePuntos(reglas, puntosACanjear);
          }
          const items: {
            productId: string | null;
            description?: string;
            lotId: string | null;
            quantity: number;
            unitPriceMinor: bigint;
            discountMinor: bigint;
            offerDiscountMinor?: bigint;
            pointsDiscountMinor?: bigint;
            /** Precio de lista, si la cajera lo cambió (SISTEMA-184). */
            listUnitPriceMinor?: bigint;
            /** IVA de este momento: si cambia el del producto, la venta no. */
            vatRate: AlicuotaIva;
            isService?: boolean;
          }[] = [];
          const priceOverrides: {
            productId: string;
            originalUnitPriceMinor: string;
            unitPriceMinor: string;
            quantity: number;
            reason: string;
          }[] = [];
          // Renglones de productos con su precio: las ofertas se calculan
          // con todo el carrito antes de repartir por lotes.
          const pendientes: {
            line: SaleInput["items"][number];
            product: {
              id: string;
              name: string;
              categoryId: string | null;
              laboratoryId: string | null;
              isMedication: boolean;
              vatRate: AlicuotaIva | null;
            };
            unitPriceMinor: bigint;
            basePriceMinor: bigint;
            /** Aumento general por unidad: va después de las ofertas. */
            recargoMinor: bigint;
          }[] = [];
          // Reglas de redondeo (SISTEMA-184): el precio guardado es exacto y se
          // redondea recién al vender. Un pedido ya tiene su precio acordado.
          const reglasDeRedondeo =
            opciones?.precioAcordado || !input.items.some((i) => i.productId)
              ? []
              : await cargarReglas(tx, organizationId);
          for (const line of input.items) {
            if (line.requestedUnitPriceMinor !== undefined && !line.productId)
              throw new BadRequestException(
                "El precio especial sólo corresponde a productos del catálogo.",
              );
            const recargoMinor = recargoPorUnidad(line.surchargeUnitMinor);
            const concept = manualConcept(line);
            if (concept) {
              concept.unitPriceMinor += recargoMinor;
              items.push(concept);
              continue;
            }
            const product = await tx.product.findFirst({
              where: {
                id: line.productId,
                organizationId,
                active: true,
                branchStates: { none: { branchId, status: { not: "ACTIVE" } } },
              },
              include: {
                prices: {
                  where: {
                    priceListId,
                    priceList: { organizationId, active: true },
                  },
                  take: 1,
                },
              },
            });
            if (!product) {
              if (!offline)
                throw new BadRequestException(
                  "El producto ya no está disponible para vender en esta sucursal. Actualizá el catálogo.",
                );
              // Se archivó o desactivó mientras no había conexión: se registra
              // como concepto con el nombre y el precio cobrados, sin stock.
              const charged =
                BigInt(
                  line.requestedUnitPriceMinor ??
                    line.expectedUnitPriceMinor ??
                    0,
                ) + recargoMinor;
              if (charged < 1n)
                throw new BadRequestException(
                  "Un producto que ya no se vende necesita su precio cobrado para registrar la venta sin conexión.",
                );
              const description = offlineConceptName(line.productName);
              // Lo cobrado incluye el ahorro por ofertas que aplicó la PC.
              const ofertaCobrada = /^\d{1,15}$/.test(
                line.expectedOfferDiscountMinor ?? "",
              )
                ? BigInt(line.expectedOfferDiscountMinor!)
                : 0n;
              items.push({
                productId: null,
                lotId: null,
                description,
                quantity: line.quantity,
                unitPriceMinor: charged,
                discountMinor: BigInt(line.discountMinor ?? 0) + ofertaCobrada,
                offerDiscountMinor: ofertaCobrada,
                vatRate: alicuotaDe(
                  await tx.product.findFirst({
                    where: { id: line.productId, organizationId },
                    select: { vatRate: true, isMedication: true },
                  }),
                ),
              });
              offline.issues.push({
                kind: "PRODUCTO_NO_DISPONIBLE",
                detail: {
                  productId: line.productId ?? null,
                  nombre: description,
                  cantidad: line.quantity,
                },
              });
              continue;
            }
            const price =
              product?.prices[0] ??
              (product && fallbackPriceList
                ? await tx.productPrice.findUnique({
                    where: {
                      productId_priceListId: {
                        productId: product.id,
                        priceListId: fallbackPriceList.id,
                      },
                    },
                  })
                : null) ??
              (product && generalPriceList
                ? await tx.productPrice.findUnique({
                    where: {
                      productId_priceListId: {
                        productId: product.id,
                        priceListId: generalPriceList.id,
                      },
                    },
                  })
                : null);
            const precioDeVenta = price
              ? precioRedondeado(reglasDeRedondeo, product, price.amountMinor, {
                  general: price.priceListId === generalPriceList?.id,
                })
              : null;
            let basePriceMinor: bigint;
            if (offline) {
              // Sin conexión se respeta el precio cobrado; si cambió (por
              // ejemplo, la actualización de las 9 o las 17), queda el aviso.
              if (
                line.expectedUnitPriceMinor === undefined ||
                !/^\d+$/.test(line.expectedUnitPriceMinor)
              )
                throw new BadRequestException(
                  "Falta el precio cobrado de un producto de la venta sin conexión.",
                );
              basePriceMinor = BigInt(line.expectedUnitPriceMinor);
              if (precioDeVenta !== basePriceMinor)
                offline.issues.push({
                  kind: "PRECIO_DISTINTO",
                  detail: {
                    productId: product.id,
                    nombre: product.name,
                    cobradoMinor: basePriceMinor.toString(),
                    actualMinor: precioDeVenta?.toString() ?? null,
                  },
                });
            } else {
              if (precioDeVenta === null)
                throw new NotFoundException(
                  "El producto o su precio no están disponibles.",
                );
              if (
                line.expectedUnitPriceMinor !== undefined &&
                line.expectedUnitPriceMinor !== precioDeVenta.toString()
              )
                throw new BadRequestException(
                  "El precio cambió. Actualizá los precios y revisá el cobro antes de confirmar.",
                );
              basePriceMinor = precioDeVenta;
            }
            const unitPriceMinor = saleUnitPrice(
              basePriceMinor,
              line.requestedUnitPriceMinor,
              offline ? basePriceMinor.toString() : line.expectedUnitPriceMinor,
            );
            if (unitPriceMinor !== basePriceMinor)
              priceOverrides.push({
                productId: product.id,
                originalUnitPriceMinor: basePriceMinor.toString(),
                unitPriceMinor: unitPriceMinor.toString(),
                quantity: line.quantity,
                reason:
                  unitPriceMinor < basePriceMinor
                    ? "Descuento especial por producto"
                    : "Aumento de precio en la venta",
              });
            if (recargoMinor > 0n)
              priceOverrides.push({
                productId: product.id,
                originalUnitPriceMinor: unitPriceMinor.toString(),
                unitPriceMinor: (unitPriceMinor + recargoMinor).toString(),
                quantity: line.quantity,
                reason: "Aumento general de la venta",
              });
            pendientes.push({
              line,
              product,
              unitPriceMinor,
              basePriceMinor,
              recargoMinor,
            });
          }
          // Ofertas (SISTEMA-103): se calculan con todo el carrito, sobre el
          // precio de lista efectivo, antes de repartir por lotes. El precio
          // manual de la cajera reemplaza la oferta. Sin conexión vale la hora
          // en que se hizo la venta.
          const quitadas = new Set(input.skippedOfferIds ?? []);
          const ofertasVenta = pendientes.length
            ? (
                await cargarOfertasMotor(tx, organizationId, {
                  desde: offline?.occurredAt ?? new Date(),
                  bloquear: true,
                })
              ).filter((oferta) => !quitadas.has(oferta.id))
            : [];
          const resultadoOfertas = calcularOfertas(
            pendientes.map(
              ({ line, product, unitPriceMinor, basePriceMinor }) => ({
                productId: product.id,
                quantity: line.quantity,
                unitPriceMinor,
                categoryId: product.categoryId,
                laboratoryId: product.laboratoryId,
                isMedication: product.isMedication,
                manualPrice: unitPriceMinor !== basePriceMinor,
                sinOfertas: line.skipOffers === true,
              }),
            ),
            ofertasVenta,
            {
              ahora: offline?.occurredAt ?? new Date(),
              branchId,
              priceListId: selectedPriceList?.id ?? priceListId,
              // Ofertas por medio de pago: se calculan con los pagos. Lo que
              // no pasa por el motor (conceptos, descuentos generales) entra
              // en el total de la venta.
              cobro: {
                pagos: input.payments.map((payment) => ({
                  method: payment.method,
                  amountMinor: BigInt(payment.amountMinor),
                })),
                otrosMinor:
                  items.reduce(
                    (suma, item) =>
                      suma +
                      item.unitPriceMinor * BigInt(item.quantity) -
                      item.discountMinor,
                    0n,
                  ) -
                  pendientes.reduce(
                    (suma, { line, recargoMinor }) =>
                      suma +
                      BigInt(line.discountMinor ?? 0) -
                      recargoMinor * BigInt(line.quantity),
                    0n,
                  ) -
                  descuentoPuntosMinor,
              },
            },
          );
          const descuentosOferta = pendientes.map(
            ({ line, product }, indice) => {
              const calculado =
                resultadoOfertas.renglones[indice]?.offerDiscountMinor ?? 0n;
              const visto = line.expectedOfferDiscountMinor;
              if (visto !== undefined && !/^\d{1,15}$/.test(visto))
                throw new BadRequestException(
                  "El ahorro por ofertas de un producto no es válido.",
                );
              if (!offline)
                return {
                  calculado,
                  cobrado: calculado,
                  distinto: (visto ?? "0") !== calculado.toString(),
                };
              // Sin conexión se respeta lo cobrado; la diferencia queda como
              // aviso "a revisar".
              const cobrado = BigInt(visto ?? "0");
              if (cobrado !== calculado)
                offline.issues.push({
                  kind: "OFERTA_DISTINTA",
                  detail: {
                    productId: product.id,
                    nombre: product.name,
                    cobradoMinor: cobrado.toString(),
                    calculadoMinor: calculado.toString(),
                  },
                });
              return { calculado, cobrado, distinto: false };
            },
          );
          if (descuentosOferta.some((item) => item.distinto))
            throw new ConflictException({
              // El filtro global publica `error` como `code` y `details` tal cual.
              error: "OFERTAS_CAMBIARON",
              message:
                "Las ofertas de la venta cambiaron (alguna empezó, venció o se modificó). Revisá el carrito actualizado y volvé a confirmar.",
              details: {
                ofertas: resultadoOfertas.renglones.map((renglon) => ({
                  productId: renglon.productId,
                  offerDiscountMinor: renglon.offerDiscountMinor.toString(),
                  labels: renglon.labels,
                })),
              },
            });
          const aplicacionesOferta = offline
            ? await aplicacionesSinConexion(
                tx,
                organizationId,
                input.appliedOffers,
                resultadoOfertas.aplicaciones,
                ofertasVenta,
                pendientes.map(({ product }, indice) => ({
                  productId: product.id,
                  cobradoMinor: descuentosOferta[indice]!.cobrado,
                  calculadoMinor: descuentosOferta[indice]!.calculado,
                })),
                offline.issues,
              )
            : conOferta(resultadoOfertas.aplicaciones, ofertasVenta);
          for (const [
            indice,
            { line, product, basePriceMinor, recargoMinor, ...pendiente },
          ] of pendientes.entries()) {
            const unitPriceMinor = pendiente.unitPriceMinor + recargoMinor;
            // Un pedido (catálogo, preventa) se entrega a su precio acordado:
            // si la lista subió, la diferencia no es un descuento.
            const conPrecioDeLista =
              unitPriceMinor !== basePriceMinor && !opciones?.precioAcordado
                ? { listUnitPriceMinor: basePriceMinor }
                : {};
            const lineOfferMinor = descuentosOferta[indice]!.cobrado;
            const lineGeneralMinor = BigInt(line.discountMinor ?? 0);
            const lineDiscountMinor = lineOfferMinor + lineGeneralMinor;
            const lineSubtotalMinor = unitPriceMinor * BigInt(line.quantity);
            if (lineDiscountMinor > lineSubtotalMinor)
              throw new BadRequestException(
                `El descuento no puede superar el subtotal de ${product.name}.`,
              );
            let remaining = line.quantity;
            let assignedOfferMinor = 0n;
            let assignedGeneralMinor = 0n;
            const physicalLots = await tx.productLot.findMany({
              where: {
                organizationId,
                branchId,
                productId: line.productId!,
                quantity: { gt: 0 },
              },
              orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
            });
            const checkedAt = new Date();
            const lots = physicalLots.filter(
              (lot) => stockAvailability(lot, checkedAt).sellableQuantity > 0,
            );
            const expiredQuantity = physicalLots.reduce(
              (sum, lot) =>
                sum + stockAvailability(lot, checkedAt).expiredQuantity,
              0,
            );
            const available = lots.reduce(
              (total, lot) => total + lot.quantity,
              0,
            );
            if (available < remaining && !offline)
              throw new BadRequestException(
                `${product.name}: stock vendible insuficiente. Disponibles: ${available}; solicitadas: ${remaining}.${expiredQuantity ? ` Hay ${expiredQuantity} unidades vencidas que no se pueden vender.` : " Actualizá el stock e intentá nuevamente."}`,
              );
            // Sin conexión se descuenta lo que hay; el resto queda como
            // faltante sin lote (nunca stock negativo) y con aviso. La oferta
            // y el descuento general se reparten por separado entre lotes;
            // el remanente va al último.
            for (const { lot, quantity } of allocateSaleLots(
              lots,
              Math.min(available, remaining),
              line.packQuantity,
            )) {
              const ultimo = quantity === remaining;
              const lotOfferMinor = ultimo
                ? lineOfferMinor - assignedOfferMinor
                : (lineOfferMinor * BigInt(quantity)) / BigInt(line.quantity);
              const lotGeneralMinor = ultimo
                ? lineGeneralMinor - assignedGeneralMinor
                : (lineGeneralMinor * BigInt(quantity)) / BigInt(line.quantity);
              assignedOfferMinor += lotOfferMinor;
              assignedGeneralMinor += lotGeneralMinor;
              items.push({
                productId: line.productId!,
                lotId: lot.id,
                quantity,
                unitPriceMinor,
                discountMinor: lotOfferMinor + lotGeneralMinor,
                offerDiscountMinor: lotOfferMinor,
                vatRate: alicuotaDe(product),
                ...conPrecioDeLista,
              });
              remaining -= quantity;
              if (!remaining) break;
            }
            if (remaining > 0 && offline) {
              const faltanteOfferMinor = lineOfferMinor - assignedOfferMinor;
              items.push({
                productId: line.productId!,
                lotId: null,
                quantity: remaining,
                unitPriceMinor,
                discountMinor:
                  faltanteOfferMinor + lineGeneralMinor - assignedGeneralMinor,
                offerDiscountMinor: faltanteOfferMinor,
                vatRate: alicuotaDe(product),
                ...conPrecioDeLista,
              });
              offline.issues.push({
                kind: "STOCK_FALTANTE",
                detail: {
                  productId: product.id,
                  nombre: product.name,
                  vendidas: line.quantity,
                  faltantes: remaining,
                },
              });
            }
          }
          // Premio de los juegos (SISTEMA-132): después de ofertas y
          // descuento general y antes de los puntos, repartido entre los
          // renglones como un descuento más (las notas de crédito lo
          // prorratean solas).
          let premio:
            | Awaited<ReturnType<JuegosTicketsService["premioParaVenta"]>>
            | undefined;
          if (codigoPremio) {
            const netos = items.map(
              (item) =>
                item.unitPriceMinor * BigInt(item.quantity) -
                item.discountMinor,
            );
            premio = await this.tickets!.premioParaVenta(tx, {
              org: organizationId,
              codigo: codigoPremio,
              customerId: input.customerId,
              totalMinor: netos.reduce((suma, neto) => suma + neto, 0n),
            });
            if (
              input.expectedPrizeDiscountMinor !== undefined &&
              input.expectedPrizeDiscountMinor !==
                premio.descuentoMinor.toString()
            )
              throw new ConflictException(
                `El descuento del premio cambió: ahora es de $ ${(Number(premio.descuentoMinor) / 100).toLocaleString("es-AR", { minimumFractionDigits: 2 })}. Revisá el total y volvé a cobrar.`,
              );
            const descuento = premio.descuentoMinor;
            repartirDescuento(netos, descuento).forEach((parte, indice) => {
              items[indice]!.discountMinor += parte;
            });
          }
          // Canje de puntos (SISTEMA-129): después de ofertas y descuento
          // general, se valida contra el saldo y el tope, y se reparte entre
          // los renglones como un descuento más (las notas de crédito lo
          // prorratean solas y la factura sale por lo cobrado).
          if (puntosACanjear) {
            const netos = items.map(
              (item) =>
                item.unitPriceMinor * BigInt(item.quantity) -
                item.discountMinor,
            );
            const canje = await this.puntos!.validarCanje(tx, {
              org: organizationId,
              customerId: input.customerId!,
              canal: canalPuntos,
              puntos: puntosACanjear,
              totalMinor: netos.reduce((suma, neto) => suma + neto, 0n),
              pedidoId: pedidoCatalogo,
            });
            if (
              input.expectedPointsDiscountMinor !== undefined &&
              input.expectedPointsDiscountMinor !==
                canje.descuentoMinor.toString()
            )
              throw PuntosService.puntosCambiaron(canje.descuentoMinor);
            descuentoPuntosMinor = canje.descuentoMinor;
            repartirDescuento(netos, descuentoPuntosMinor).forEach(
              (parte, indice) => {
                const item = items[indice]!;
                item.discountMinor += parte;
                item.pointsDiscountMinor = parte;
              },
            );
          }
          const total = items.reduce(
            (sum, item) =>
              sum +
              item.unitPriceMinor * BigInt(item.quantity) -
              item.discountMinor,
            0n,
          );
          const paid = input.payments.reduce(
            (sum, payment) => sum + BigInt(payment.amountMinor),
            0n,
          );
          if (paid < total)
            throw new BadRequestException(
              "Los pagos tienen que cubrir el total de la venta.",
            );
          const accountAmount = input.payments
            .filter((payment) => payment.method === PaymentMethod.ACCOUNT)
            .reduce((sum, payment) => sum + BigInt(payment.amountMinor), 0n);
          // Sin conexión, la venta queda con la fecha en que se hizo.
          const completedAt = offline?.occurredAt ?? new Date();
          let dueDate: Date | null = null;
          if (accountAmount > 0n) {
            if (paid !== total)
              throw new BadRequestException(
                "Una venta a cuenta corriente no puede generar vuelto.",
              );
            const currentCustomer = await tx.customer.findFirst({
              where: {
                id: input.customerId,
                organizationId,
                ...(offline ? {} : { active: true }),
              },
            });
            if (!input.customerId || !currentCustomer)
              throw new BadRequestException(
                "Seleccioná un cliente con cuenta corriente habilitada.",
              );
            // El resto de un trabajo de óptica no es fiado: los anteojos quedan
            // en el local hasta que se paga. No pide cuenta habilitada ni crédito.
            const restoDelTrabajo =
              cobroOptica !== undefined &&
              accountAmount <= cobroOptica.pactadoMinor;
            if (!currentCustomer.creditEnabled && !restoDelTrabajo) {
              if (!offline)
                throw new BadRequestException(
                  "Seleccioná un cliente con cuenta corriente habilitada.",
                );
              offline.issues.push({
                kind: "LIMITE_CREDITO",
                detail: {
                  customerId: input.customerId,
                  motivo: "La cuenta corriente del cliente está deshabilitada.",
                  importeMinor: accountAmount.toString(),
                },
              });
            }
            // Con deuda vencida y sin «Permitir seguir comprando con deuda
            // vencida», no se vende más a cuenta (SISTEMA-137). Mira todas las
            // sucursales: la cuenta es una sola. Sin conexión, la venta ya se
            // hizo: queda para revisar, como el límite de crédito.
            const frena =
              this.accounts && !restoDelTrabajo
                ? await this.accounts.deudaQueFrena(
                    tx,
                    organizationId,
                    currentCustomer.id,
                  )
                : null;
            if (frena) {
              if (!offline)
                throw new BadRequestException(
                  avisoDeDeudaVencida(currentCustomer.name, frena),
                );
              offline.issues.push({
                kind: "LIMITE_CREDITO",
                detail: {
                  customerId: input.customerId,
                  motivo:
                    "El cliente tenía deuda vencida y no tiene permitido seguir comprando a cuenta.",
                  vencidoMinor: frena.vencidoMinor.toString(),
                  importeMinor: accountAmount.toString(),
                },
              });
            }
            dueDate = accountDueDate(
              completedAt,
              currentCustomer.accountTermDays,
            );
            const movements = await tx.customerAccountMovement.groupBy({
              by: ["type"],
              where: { customerId: input.customerId, organizationId },
              _sum: { amountMinor: true },
            });
            const balance = movements.reduce(
              (sum, movement) =>
                sum +
                (movement.type === "DEBIT" ? 1n : -1n) *
                  (movement._sum.amountMinor ?? 0n),
              0n,
            );
            if (
              !restoDelTrabajo &&
              currentCustomer.creditLimitMinor !== null &&
              balance + accountAmount > currentCustomer.creditLimitMinor
            ) {
              if (!offline)
                throw new BadRequestException(
                  "El importe a cuenta corriente supera el crédito disponible del cliente. Reducí ese importe o utilizá otro medio de pago.",
                );
              offline.issues.push({
                kind: "LIMITE_CREDITO",
                detail: {
                  customerId: input.customerId,
                  saldoMinor: balance.toString(),
                  limiteMinor: currentCustomer.creditLimitMinor.toString(),
                  importeMinor: accountAmount.toString(),
                },
              });
            }
          }
          const changeMinor = paid - total;
          const cashPaid = input.payments
            .filter((payment) => payment.method === PaymentMethod.CASH)
            .reduce((sum, payment) => sum + BigInt(payment.amountMinor), 0n);
          if (changeMinor > cashPaid)
            throw new BadRequestException(
              "El vuelto sólo puede salir de un pago en efectivo.",
            );
          const collectionSessions = [
            ...new Set(
              input.payments
                .map((payment) => payment.cashSessionId)
                .filter((id): id is string => Boolean(id)),
            ),
          ];
          if (collectionSessions.length > 1)
            throw new BadRequestException(
              "Los cobros de una venta deben usar la misma sesión de caja.",
            );
          let collectionSessionId = collectionSessions[0];
          // Sin conexión la venta ya se cobró: la regla de exigir caja abierta
          // no la frena; sin caja el cobro queda pendiente de asignar.
          if (!offline && !opciones?.cobroSinCaja)
            await assertCollectionSession(
              tx,
              branchId,
              collectionSessionId,
              input.payments.every(
                (payment) => payment.method === PaymentMethod.ACCOUNT,
              ),
            );
          // Caja abierta sin conexión (SISTEMA-67): la PC usa el id de su
          // apertura, que puede apuntar a la sesión que abrió otra PC.
          if (offline && collectionSessionId)
            collectionSessionId = await sesionReal(
              tx,
              organizationId,
              collectionSessionId,
            );
          if (collectionSessionId) {
            await lockCashSession(tx, collectionSessionId);
            const session = await tx.cashSession.findFirst({
              where: {
                id: collectionSessionId,
                closedAt: null,
                // La caja tenía que estar abierta cuando se hizo la venta.
                ...(offline ? { openedAt: { lte: completedAt } } : {}),
              },
            });
            const register = session
              ? await tx.cashRegister.findFirst({
                  where: { id: session.cashRegisterId, branchId },
                })
              : null;
            if (!register) {
              if (!offline)
                throw new BadRequestException(
                  "La sesión de caja no está abierta en esta sucursal.",
                );
              // Se cerró mientras no había conexión: el cobro va a pendientes
              // de asignar, el circuito de siempre para cobros sin caja.
              offline.issues.push({
                kind: "CAJA_CERRADA",
                detail: { cashSessionId: collectionSessionId },
              });
              collectionSessionId = undefined;
            }
          }
          // Sin conexión, los registros llevan la fecha real de la venta.
          const occurred = offline ? { createdAt: completedAt } : {};
          const sale = await tx.sale.create({
            data: {
              // Sin conexión el id es el que generó la PC: el número del ticket
              // provisorio coincide con el de la venta registrada.
              ...(offline ? { id: input.clientOperationId } : {}),
              organizationId,
              branchId,
              customerId: input.customerId,
              clientOperationId: input.clientOperationId,
              requestHash: huella,
              status: "COMPLETED",
              documentType,
              totalMinor: total,
              completedAt,
              accountDueDate: dueDate,
              pointsRedeemed: puntosACanjear,
              pointsDiscountMinor: descuentoPuntosMinor,
              catalogOrderId: pedidoCatalogo,
              debitNoteOfId: opciones?.notaDeDebitoDe,
            },
          });
          if (opciones?.notaDeDebitoDe && documentType === "INVOICE")
            await this.emision!.enqueueDebit(
              tx,
              actorId,
              organizationId,
              branchId,
              {
                saleId: sale.id,
                originalSaleId: opciones.notaDeDebitoDe,
                ambiente: isProduction ? "PRODUCTION" : "HOMOLOGATION",
                totalMinor: total,
                items,
              },
            );
          else if (documentType === "INVOICE") {
            // Con la caja cerrada el cobro queda pendiente y la factura espera
            // a que se incorpore a una caja: no va a ARCA antes (SISTEMA-65).
            const diferida: FacturaDiferida | undefined =
              !collectionSessionId &&
              cobroQuedaPendiente(input.payments, changeMinor)
                ? { motivo: "CAJA_CERRADA", enEspera: true }
                : undefined;
            try {
              await this.emision!.enqueue(
                tx,
                actorId,
                organizationId,
                branchId,
                isProduction ? "PRODUCTION" : "HOMOLOGATION",
                {
                  saleId: sale.id,
                  customerId: input.customerId,
                  totalMinor: total,
                  items,
                  fecha: completedAt,
                  opciones: input.fiscalOptions,
                  soloEnCola: Boolean(offline),
                  diferida,
                },
              );
            } catch (cause) {
              // Sólo errores de validación (antes de escribir): un error de
              // la base deja la transacción inutilizable y se propaga.
              if (
                !offline ||
                (cause instanceof Prisma.PrismaClientKnownRequestError &&
                  cause.code !== "P2025")
              )
                throw cause;
              documentType = "INTERNAL";
              await tx.sale.update({
                where: { id: sale.id },
                data: { documentType },
              });
              offline.issues.push({
                kind: "FACTURA_NO_PREPARADA",
                detail: {
                  motivo:
                    cause instanceof Error
                      ? cause.message.slice(0, 300)
                      : "No se pudo preparar la factura.",
                },
              });
            }
          }
          for (const item of items) {
            await tx.saleItem.create({ data: { saleId: sale.id, ...item } });
            // Conceptos manuales y faltantes sin conexión: no hay lote que
            // descontar.
            if (item.lotId === null) continue;
            await tx.productLot.update({
              where: { id: item.lotId },
              data: { quantity: { decrement: item.quantity } },
            });
            await tx.inventoryMovement.create({
              data: {
                organizationId,
                branchId,
                productId: item.productId!,
                lotId: item.lotId,
                type: "SALE",
                quantity: -item.quantity,
                actorId,
                referenceType: "SALE",
                referenceId: sale.id,
                ...(offline ? { occurredAt: completedAt } : {}),
              },
            });
          }
          await guardarOfertasVenta(
            tx,
            organizationId,
            sale.id,
            aplicacionesOferta,
            offline ? completedAt : undefined,
          );
          await tx.salePayment.createMany({
            data: input.payments.map((payment) => ({
              saleId: sale.id,
              method: payment.method,
              amountMinor: BigInt(payment.amountMinor),
              cashSessionId:
                payment.method === PaymentMethod.ACCOUNT
                  ? undefined
                  : collectionSessionId,
              ...occurred,
            })),
          });
          const pagoOnline = input.payments.find((p) => p.catalogPaymentId);
          if (pagoOnline && !opciones?.ensayo)
            await usarPagoOnline(tx, {
              organizationId,
              branchId,
              saleId: sale.id,
              catalogOrderId: input.catalogOrderId,
              pago: pagoOnline,
            });
          if (optica)
            await enlazarTrabajos(
              tx,
              { organizationId, branchId },
              optica,
              sale.id,
            );
          if (pagoMp && !opciones?.ensayo)
            await usarCobro(tx, {
              organizationId,
              branchId,
              saleId: sale.id,
              clientOperationId: input.clientOperationId,
              pago: pagoMp,
            });
          if (accountAmount > 0n && input.customerId) {
            const pendiente =
              cobroOptica &&
              (await pendienteDeLaSenia(
                tx,
                sale.id,
                cobroOptica,
                accountAmount,
              ));
            await tx.customerAccountMovement.create({
              data: {
                organizationId,
                branchId,
                customerId: input.customerId,
                saleId: sale.id,
                type: "DEBIT",
                amountMinor: accountAmount,
                note: `Sale ${sale.id}`,
                actorId,
                ...(pendiente
                  ? { allocations: pendiente.map((item) => ({ ...item })) }
                  : {}),
                ...occurred,
              },
            });
            // Si el cliente tenía saldo a favor (nota de crédito), se
            // descuenta de esta compra.
            await this.accounts?.aplicarSaldoAFavor(
              tx,
              actorId,
              organizationId,
              input.customerId,
            );
          }
          // Puntos (SISTEMA-129): primero el canje y después lo que suma lo
          // cobrado en el momento (la parte a cuenta corriente suma al
          // cobrarse). Un saldo que vale en todas las sucursales.
          let puntosSumados = 0;
          if (input.customerId && this.puntos && !opciones?.sinPuntos) {
            if (puntosACanjear)
              await this.puntos.registrarCanje(tx, {
                org: organizationId,
                branchId,
                customerId: input.customerId,
                saleId: sale.id,
                canal: canalPuntos,
                puntos: puntosACanjear,
                descuentoMinor: descuentoPuntosMinor,
                actorId,
                catalogOrderId: pedidoCatalogo,
              });
            puntosSumados = await this.puntos.sumarPorVenta(tx, {
              org: organizationId,
              branchId,
              customerId: input.customerId,
              saleId: sale.id,
              baseMinor: total - accountAmount,
              canal: canalPuntos,
              actorId,
              at: offline ? completedAt : undefined,
              catalogOrderId: pedidoCatalogo,
            });
          }
          // El premio queda usado en esta venta (SISTEMA-132).
          if (premio)
            await this.tickets!.enlazarPremio(tx, {
              org: organizationId,
              branchId,
              actorId,
              saleId: sale.id,
              jugadaId: premio.jugadaId,
              codigo: premio.codigo,
              nombre: premio.nombre,
              descuentoMinor: premio.descuentoMinor,
            });
          // Tickets de los juegos (SISTEMA-132): la misma base que los puntos.
          const ticketsGanados =
            input.customerId && this.tickets && !opciones?.sinPuntos
              ? await this.tickets.sumarPorVenta(tx, {
                  org: organizationId,
                  branchId,
                  customerId: input.customerId,
                  saleId: sale.id,
                  baseMinor: total - accountAmount,
                  canal: canalPuntos,
                  actorId,
                  at: offline ? completedAt : undefined,
                })
              : 0;
          const puntosVenta =
            input.customerId && this.puntos && (puntosSumados || puntosACanjear)
              ? {
                  earned: puntosSumados,
                  redeemed: puntosACanjear,
                  discountMinor: descuentoPuntosMinor.toString(),
                  balance: await this.puntos.saldoActual(
                    tx,
                    organizationId,
                    input.customerId,
                  ),
                }
              : undefined;
          if (!collectionSessionId)
            await recordPendingCollection(
              tx,
              {
                organizationId,
                branchId,
                actorId,
                sourceType: "SALE",
                sourceId: sale.id,
                ...(offline ? { collectedAt: completedAt } : {}),
              },
              input.payments,
              changeMinor,
            );
          if (changeMinor > 0n && collectionSessionId) {
            const cashSessionId = collectionSessionId;
            if (!cashSessionId)
              throw new BadRequestException(
                "Para dar vuelto hace falta una caja abierta.",
              );
            await tx.cashMovement.create({
              data: {
                cashSessionId,
                type: CashMovementType.OUT,
                amountMinor: changeMinor,
                reason: `Vuelto de venta ${sale.id}`,
                actorId,
                ...occurred,
              },
            });
          }
          if (offline) {
            await tx.offlineOperation.create({
              data: {
                id: input.clientOperationId!,
                organizationId,
                branchId,
                kind: "SALE",
                actorId,
                deviceId: offline.deviceId,
                occurredAt: completedAt,
                requestHash: offline.requestHash,
                entityId: sale.id,
              },
            });
            if (offline.issues.length)
              await tx.offlineSyncIssue.createMany({
                data: offline.issues.map((issue) => ({
                  organizationId,
                  branchId,
                  operationId: input.clientOperationId!,
                  saleId: sale.id,
                  kind: issue.kind,
                  detail: issue.detail,
                })),
              });
          }
          await this.audit.recordInTransaction(tx, {
            organizationId,
            branchId,
            actorId,
            entityType: "SALE",
            entityId: sale.id,
            action: "COMPLETED",
            after: {
              customerId: input.customerId ?? null,
              priceListId,
              totalMinor: total.toString(),
              priceOverrides,
              ofertas: aplicacionesOferta.map(({ aplicacion }) => ({
                offerId: aplicacion.offerId,
                version: aplicacion.version,
                label: aplicacion.label,
                units: aplicacion.units,
                discountMinor: aplicacion.discountMinor.toString(),
              })),
              accountDueDate: dueDate?.toISOString().slice(0, 10) ?? null,
              items: items.map((item) => ({
                description: item.description ?? null,
                productId: item.productId,
                lotId: item.lotId,
                quantity: item.quantity,
                unitPriceMinor: item.unitPriceMinor.toString(),
                discountMinor: item.discountMinor.toString(),
                offerDiscountMinor: (item.offerDiscountMinor ?? 0n).toString(),
              })),
              payments: input.payments.map((payment) => ({
                method: payment.method,
                amountMinor: payment.amountMinor,
                cashSessionId:
                  payment.method === PaymentMethod.ACCOUNT
                    ? null
                    : (collectionSessionId ?? null),
                ...(payment.mercadoPagoCobroId
                  ? { mercadoPagoCobroId: payment.mercadoPagoCobroId }
                  : {}),
              })),
              changeMinor: changeMinor.toString(),
              ...(cobroOptica
                ? {
                    optica: {
                      parte: cobroOptica.parte,
                      trabajos: cobroOptica.trabajos.map((t) => t.numero),
                    },
                  }
                : {}),
              ...(premio
                ? {
                    prize: {
                      code: premio.codigo,
                      name: premio.nombre,
                      discountMinor: premio.descuentoMinor.toString(),
                    },
                  }
                : {}),
              ...(puntosVenta
                ? {
                    points: {
                      ...puntosVenta,
                      channel: canalPuntos,
                      catalogOrderId: pedidoCatalogo ?? null,
                    },
                  }
                : {}),
              ...(offline
                ? {
                    // Igual que el resto de los módulos: se filtra por origen.
                    origen: "SIN_CONEXION",
                    offline: {
                      occurredAt: completedAt.toISOString(),
                      deviceId: offline.deviceId,
                      issues: offline.issues.map((issue) => issue.kind),
                    },
                  }
                : {}),
            },
          });
          if (opciones?.ensayo) throw new EnsayoCompleto();
          return {
            ...this.conFactura(
              await tx.sale.findUniqueOrThrow({
                where: { id: sale.id },
                omit: { requestHash: true },
                include: {
                  items: true,
                  payments: true,
                  fiscalDocuments: facturaEnLista,
                },
              }),
            ),
            ...(puntosVenta ? { points: puntosVenta } : {}),
            ...(ticketsGanados ? { gameTickets: ticketsGanados } : {}),
            ...(premio
              ? {
                  prize: {
                    code: premio.codigo,
                    name: premio.nombre,
                    discountMinor: premio.descuentoMinor.toString(),
                  },
                }
              : {}),
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          // Los avisos de lo hecho sin conexión se juntan afuera.
          unaSolaVez: Boolean(offline),
        },
      );
      // Sin conexión no se envía acá: la cola fiscal las emite en orden, sin
      // demorar la sincronización.
      if (result.documentType === "INVOICE" && this.emision && !offline) {
        try {
          const factura = await this.emision.process(
            actorId,
            organizationId,
            branchId,
            result.id,
          );
          return {
            ...result,
            ...(isProduction
              ? { fiscalDocument: factura }
              : { fiscalTrial: factura }),
          };
        } catch {
          return result;
        } // The sale committed: never tell the POS to recreate it.
      }
      return result;
    } catch (cause) {
      // A repeated request can race with the original transaction. The unique
      // operation key is the final guard; returning the original sale keeps
      // confirmation idempotent instead of exposing a database error to POS.
      if (
        input.clientOperationId &&
        cause instanceof Prisma.PrismaClientKnownRequestError &&
        cause.code === "P2002"
      ) {
        const existing = await yaRegistrada(this.prisma);
        if (existing) return existing;
      }
      throw cause;
    }
  }

  /**
   * La venta que ya se registró con esa clave, o null. Corta si la clave es de
   * otra venta: otra sucursal, otro comprobante, otros productos u otros pagos.
   */
  private async ventaYaRegistrada(
    db: Prisma.TransactionClient,
    organizationId: string,
    branchId: string,
    input: SaleInput,
    huella: string | null,
    notaDeDebitoDe?: string,
  ) {
    if (!input.clientOperationId) return null;
    const registrada = await db.sale.findFirst({
      where: { organizationId, clientOperationId: input.clientOperationId },
      include: {
        items: true,
        payments: true,
        fiscalDocuments: facturaEnLista,
      },
    });
    if (!registrada) return null;
    const { requestHash, ...existing } = registrada;
    if (
      input.documentType === "INVOICE" &&
      (existing.fiscalDocuments[0]?.environment === "PRODUCTION") !==
        (input.fiscalEnvironment === "PRODUCTION")
    )
      throw new BadRequestException(
        "La operación ya pertenece a otro ambiente fiscal; consultá la venta original.",
      );
    if (
      existing.branchId !== branchId ||
      existing.documentType !== (input.documentType ?? "INTERNAL") ||
      existing.debitNoteOfId !== (notaDeDebitoDe ?? null)
    )
      throw new BadRequestException(
        "Esta operación ya pertenece a otra sucursal o tipo de comprobante.",
      );
    exigirMismaVenta(requestHash, huella);
    return this.conFactura(existing);
  }

  async cancel(
    actorId: string,
    organizationId: string,
    branchId: string,
    saleId: string,
    reason: string,
    /** Obligatorio si se cobró con Mercado Pago (SISTEMA-136) o MODO. */
    devolverMercadoPago?: boolean,
  ) {
    await this.assert(actorId, organizationId, "SALE_CANCEL");
    const { vuelta, ...anulada } = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${saleId}::uuid AND "organizationId" = ${organizationId}::uuid AND "branchId" = ${branchId}::uuid FOR UPDATE`;
        const sale = await tx.sale.findFirst({
          where: {
            id: saleId,
            organizationId,
            branchId,
            status: "COMPLETED",
          },
          include: {
            items: true,
            payments: true,
            customerReturns: true,
            debitNotes: {
              where: { status: "COMPLETED" },
              select: { id: true },
            },
          },
        });
        if (!sale)
          throw new NotFoundException("No encontramos esa venta completada.");
        if (sale.documentType === "INVOICE") {
          // Los dos ambientes: la regla es la misma.
          const factura = await tx.fiscalDocument.findFirst({
            where: {
              sourceSaleId: saleId,
              organizationId,
              kind: COMPROBANTE_DE_LA_VENTA,
            },
            select: { status: true },
          });
          // En cola, rechazada o en espera de caja: no hay nada emitido en ARCA.
          if (
            factura &&
            !["QUEUED", "REJECTED", "HELD"].includes(factura.status)
          )
            throw new BadRequestException(
              "La factura está autorizada o pendiente en ARCA: esta venta no se anula, requiere una nota de crédito.",
            );
        }
        if (sale.customerReturns.length)
          throw new BadRequestException(
            "No se puede anular una venta que ya tiene devoluciones.",
          );
        // Quedaría cobrado un cargo de una venta que ya no existe.
        if (sale.debitNotes.length)
          throw new BadRequestException(
            "La venta tiene una nota de débito. Anulá primero la nota.",
          );
        const cashSessionIds = sale.payments
          .map((payment) => payment.cashSessionId)
          .filter((id): id is string => Boolean(id));
        const pendingCollection = await tx.cashPendingCollection.findUnique({
          where: {
            organizationId_sourceType_sourceId: {
              organizationId,
              sourceType: "SALE",
              sourceId: sale.id,
            },
          },
        });
        if (pendingCollection?.assignedSessionId)
          cashSessionIds.push(pendingCollection.assignedSessionId);
        if (cashSessionIds.length) {
          for (const id of [...new Set(cashSessionIds)].sort())
            await lockCashSession(tx, id);
          const closedSession = await tx.cashSession.findFirst({
            where: { id: { in: cashSessionIds }, closedAt: { not: null } },
          });
          if (closedSession)
            throw new BadRequestException(
              "No se puede anular una venta cuya sesión de caja ya está cerrada.",
            );
        }
        for (const item of sale.items) {
          if (!item.productId && item.description) continue;
          // Faltante de una venta sin conexión: nunca se descontó de un lote,
          // así que anular no repone nada.
          if (item.productId && !item.lotId) continue;
          if (!item.lotId || !item.productId)
            throw new BadRequestException(
              "El lote original no está disponible para anular la venta.",
            );
          await reopenForHistoricStock(
            tx,
            actorId,
            organizationId,
            branchId,
            item.productId,
            sale.id,
          );
          await tx.productLot.update({
            where: { id: item.lotId },
            data: { quantity: { increment: item.quantity } },
          });
          await tx.inventoryMovement.create({
            data: {
              organizationId,
              branchId,
              productId: item.productId,
              lotId: item.lotId,
              type: "SALE_CANCELLATION",
              quantity: item.quantity,
              actorId,
              referenceType: "SALE",
              referenceId: sale.id,
            },
          });
        }
        // Lo cobrado con Mercado Pago o MODO no vuelve solo: quien anula decide,
        // y queda anotado si la devolvió de otra forma.
        const cobradoPor = sale.payments.some(
          (payment) => payment.method === PaymentMethod.MERCADO_PAGO,
        )
          ? "Mercado Pago"
          : (await cobroOnlineDeVenta(tx, organizationId, sale.id))?.nombre;
        if (cobradoPor && devolverMercadoPago === undefined)
          throw new BadRequestException(
            `Esta venta se cobró con ${cobradoPor}. Indicá si devolvés la plata por ${cobradoPor} o de otra forma.`,
          );
        const devolucionId =
          cobradoPor && devolverMercadoPago
            ? await anotarDevolucion(tx, {
                organizationId,
                branchId,
                actorId,
                saleId: sale.id,
                motivo: `Anulación de venta: ${reason.trim()}`,
              })
            : undefined;
        const debits = await tx.customerAccountMovement.aggregate({
          where: { organizationId, saleId: sale.id, type: "DEBIT" },
          _sum: { amountMinor: true },
        });
        const priorCredits = await tx.customerAccountMovement.aggregate({
          where: { organizationId, saleId: sale.id, type: "CREDIT" },
          _sum: { amountMinor: true },
        });
        const financed =
          (debits._sum.amountMinor ?? 0n) -
          (priorCredits._sum.amountMinor ?? 0n);
        if (financed > 0n && sale.customerId)
          await tx.customerAccountMovement.create({
            data: {
              organizationId,
              branchId,
              customerId: sale.customerId,
              saleId: sale.id,
              type: "CREDIT",
              amountMinor: financed,
              actorId,
              note: `Anulación de venta: ${reason.trim()}`,
            },
          });
        if (pendingCollection && !pendingCollection.voidedAt) {
          if (
            pendingCollection.assignedSessionId &&
            pendingCollection.cashMinor > 0n
          )
            await tx.cashMovement.create({
              data: {
                cashSessionId: pendingCollection.assignedSessionId,
                type: "OUT",
                amountMinor: pendingCollection.cashMinor,
                actorId,
                reason: `Anulación de cobro asignado · Venta ${sale.id}: ${reason.trim()}`,
              },
            });
          await tx.cashPendingCollection.update({
            where: { id: pendingCollection.id },
            data: { voidedAt: new Date() },
          });
        }
        // El pago deja de contar al anular, así que el vuelto entregado también
        // se compensa. El texto anterior sigue en ventas de sesiones aún abiertas.
        const change = cashSessionIds.length
          ? await tx.cashMovement.findFirst({
              where: {
                cashSessionId: { in: cashSessionIds },
                type: CashMovementType.OUT,
                reason: {
                  in: [
                    `Vuelto de venta ${sale.id}`,
                    `Change for sale ${sale.id}`,
                  ],
                },
              },
            })
          : null;
        if (change)
          await tx.cashMovement.create({
            data: {
              cashSessionId: change.cashSessionId,
              type: CashMovementType.IN,
              amountMinor: change.amountMinor,
              actorId,
              reason: `Anulación de vuelto · Venta ${sale.id}: ${reason.trim()}`,
            },
          });
        // Puntos (SISTEMA-129): se revierten los sumados y vuelven los
        // canjeados. El pedido del catálogo queda libre para venderse de nuevo.
        const puntos = this.puntos
          ? await this.puntos.revertirVenta(tx, {
              org: organizationId,
              branchId,
              saleId: sale.id,
              actorId,
              motivo: `Anulación de venta: ${reason.trim()}`,
            })
          : { revertidos: 0, devueltos: 0 };
        // Tickets de los juegos (SISTEMA-132): se sacan los que sumó, y el
        // premio de descuento usado vuelve a estar para canjear.
        if (this.tickets) {
          await this.tickets.revertirVenta(tx, {
            org: organizationId,
            branchId,
            saleId: sale.id,
            actorId,
          });
          await this.tickets.devolverPremio(tx, {
            org: organizationId,
            branchId,
            actorId,
            saleId: sale.id,
          });
        }
        const cancelled = await tx.sale.update({
          where: { id: sale.id },
          data: { status: "CANCELLED", catalogOrderId: null },
        });
        await soltarTrabajos(tx, organizationId, sale.id);
        // Una venta sin conexión anulada ya no tiene nada que revisar: sus
        // avisos abiertos se cierran solos (SISTEMA-64).
        const closedIssues = await tx.offlineSyncIssue.updateMany({
          where: { organizationId, saleId: sale.id, status: "OPEN" },
          data: {
            status: "RESOLVED",
            resolvedAt: new Date(),
            resolvedById: actorId,
            resolutionNote: "Venta anulada",
          },
        });
        await this.audit.recordInTransaction(tx, {
          organizationId,
          branchId,
          actorId,
          entityType: "SALE",
          entityId: sale.id,
          action: "CANCELLED",
          before: {
            status: "COMPLETED",
            totalMinor: sale.totalMinor.toString(),
          },
          after: {
            status: "CANCELLED",
            reason: reason.trim(),
            ...(change
              ? { changeReversedMinor: change.amountMinor.toString() }
              : {}),
            ...(closedIssues.count
              ? { offlineIssuesResolved: closedIssues.count }
              : {}),
            ...(cobradoPor
              ? { devolucionMercadoPago: devolucionId ?? "DE_OTRA_FORMA" }
              : {}),
            ...(puntos.revertidos || puntos.devueltos
              ? {
                  points: {
                    reversed: puntos.revertidos,
                    returned: puntos.devueltos,
                    catalogOrderId: sale.catalogOrderId,
                  },
                }
              : {}),
          },
        });
        return {
          id: cancelled.id,
          status: cancelled.status,
          // Con la transacción cerrada se le pide a quien cobró.
          vuelta: devolucionId && { id: devolucionId, por: cobradoPor },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    if (!vuelta) return anulada;
    const devolucion = await this.mercadoPago?.procesarSinFallar(vuelta.id);
    return {
      ...anulada,
      devolucionMercadoPago: {
        por: vuelta.por,
        estado: devolucion?.estado ?? "PENDIENTE",
        detalle: devolucion?.detalle ?? null,
      },
    };
  }

  async customerReturn(
    actorId: string,
    organizationId: string,
    branchId: string,
    saleId: string,
    input: {
      reason: string;
      items: { saleItemId: string; quantity: number }[];
    },
  ) {
    await this.assert(actorId, organizationId, "SALE_RETURN");
    if (!input.items.length)
      throw new BadRequestException(
        "Elegí al menos un producto para devolver.",
      );
    if (
      new Set(input.items.map((item) => item.saleItemId)).size !==
      input.items.length
    )
      throw new BadRequestException(
        "Cada producto de la venta puede aparecer una sola vez en la devolución.",
      );
    return this.prisma.$transaction(async (tx) => {
      // Bloquea la venta como la anulación: dos devoluciones simultáneas (doble
      // clic, dos PCs) no pueden pasar las dos el control de cantidad, y no se
      // registra una devolución mientras otra PC la anula.
      await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${saleId}::uuid AND "organizationId" = ${organizationId}::uuid AND "branchId" = ${branchId}::uuid FOR UPDATE`;
      const sale = await tx.sale.findFirst({
        where: { id: saleId, organizationId, branchId, status: "COMPLETED" },
        include: { items: true },
      });
      if (!sale)
        throw new NotFoundException("No encontramos esa venta completada.");
      if (sale.documentType === "INVOICE")
        throw new BadRequestException(
          "La devolución de una venta facturada requiere una nota de crédito. Este circuito todavía no está habilitado.",
        );
      const requested = new Map(
        input.items.map((item) => [item.saleItemId, item.quantity]),
      );
      const saleItems = sale.items.filter((item) => requested.has(item.id));
      if (saleItems.some((item) => !item.productId))
        throw new BadRequestException(
          "Los conceptos no tienen devolución física. Para revertir el cobro utilizá la anulación de la venta.",
        );
      if (saleItems.length !== input.items.length)
        throw new BadRequestException(
          "Algún producto de la devolución no es de esta venta.",
        );
      const priorReturns = await tx.customerReturnItem.groupBy({
        by: ["saleItemId"],
        where: { saleItemId: { in: saleItems.map((item) => item.id) } },
        _sum: { quantity: true },
      });
      const alreadyReturned = new Map(
        priorReturns.map((item) => [item.saleItemId, item._sum.quantity ?? 0]),
      );
      for (const item of saleItems) {
        const quantity = requested.get(item.id)!;
        if (quantity + (alreadyReturned.get(item.id) ?? 0) > item.quantity)
          throw new BadRequestException(
            "La cantidad a devolver supera la vendida.",
          );
      }
      const customerReturn = await tx.customerReturn.create({
        data: {
          organizationId,
          branchId,
          saleId,
          actorId,
          reason: input.reason.trim(),
          items: { create: input.items.map((item) => ({ ...item })) },
        },
        include: { items: true },
      });
      await this.audit.recordInTransaction(tx, {
        organizationId,
        branchId,
        actorId,
        entityType: "CUSTOMER_RETURN",
        entityId: customerReturn.id,
        action: "RECEIVED_NOT_RESTOCKED",
        after: {
          saleId,
          reason: input.reason.trim(),
          items: input.items,
        },
      });
      return customerReturn;
    });
  }

  private serialize<T extends VentaConImportes>(sale: T) {
    return {
      ...sale,
      totalMinor: sale.totalMinor.toString(),
      pointsDiscountMinor: sale.pointsDiscountMinor.toString(),
      items: sale.items.map((item) => ({
        ...item,
        unitPriceMinor: item.unitPriceMinor.toString(),
        discountMinor: item.discountMinor.toString(),
        offerDiscountMinor: item.offerDiscountMinor.toString(),
        pointsDiscountMinor: item.pointsDiscountMinor.toString(),
        listUnitPriceMinor: item.listUnitPriceMinor?.toString() ?? null,
      })),
      payments: sale.payments.map((payment) => ({
        ...payment,
        amountMinor: payment.amountMinor.toString(),
      })),
    };
  }
  /** La venta para la web, con su factura de prueba y la real por separado. */
  private conFactura<
    T extends VentaConImportes & {
      fiscalDocuments: { environment: string }[];
    },
  >(sale: T) {
    return {
      ...this.serialize(sale),
      ...facturaPorAmbiente<T["fiscalDocuments"][number]>(sale.fiscalDocuments),
    };
  }
  private async ensureBranch(organizationId: string, branchId: string) {
    if (
      !(await this.prisma.branch.findFirst({
        where: { id: branchId, organizationId, active: true },
      }))
    )
      throw new NotFoundException("La sucursal no está disponible.");
  }
  /** Nace con el primer producto, pero se puede empezar cobrando servicios. */
  private async listaGeneral(organizationId: string) {
    const where = {
      organizationId_name: { organizationId, name: "Precio general" },
    };
    const select = { id: true, active: true };
    const lista =
      (await this.prisma.priceList.findUnique({ where, select })) ??
      (await this.prisma.priceList.upsert({
        where,
        update: {},
        create: where.organizationId_name,
        select,
      }));
    return lista.active ? lista : null;
  }
  /** Chequeo de permisos de ventas, para otros servicios del módulo. */
  autorizar(actorId: string, organizationId: string, code: string) {
    return this.assert(actorId, organizationId, code);
  }
  private async assert(actorId: string, organizationId: string, code: string) {
    const membership = await this.prisma.userOrganization.findUnique({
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
    if (
      !membership?.active ||
      !membership.roles.some(({ role }) =>
        role.permissions.some(({ permission }) => permission.code === code),
      )
    )
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }
}
