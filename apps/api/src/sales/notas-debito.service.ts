import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { llevaIva, type AlicuotaIva } from "@gestion/fiscal";
import type { NotasDebitoVenta } from "@gestion/contracts";
import {
  COMPROBANTE_DE_LA_VENTA,
  porQueNoAdmiteNota,
} from "../fiscal/factura-de-la-venta";
import { PrismaService } from "../prisma/prisma.service";
import {
  exigirPermiso,
  permisosDelUsuario,
} from "../roles/permisos-del-usuario";
import { SalesService } from "./sales.service";

export type NotaDebitoInput = {
  /** Uno por intento: repetirlo devuelve la nota ya hecha. */
  requestId: string;
  /** Qué se cobra de más, como sale impreso: «Interés por pago tarde». */
  reason: string;
  amountMinor: number;
  /** En una factura A o B. */
  vatRate?: AlicuotaIva;
  /** ACCOUNT: queda en la cuenta corriente del cliente. */
  method: "CASH" | "CARD" | "TRANSFER" | "ACCOUNT";
  cashSessionId?: string;
  /** Factura real: confirma que se emite un comprobante productivo. */
  confirmProduction?: boolean;
};

/**
 * Nota de débito (SISTEMA-207): le suma un importe a una venta ya hecha (un
 * interés, un flete, algo cobrado de menos). Es una venta más, sin productos,
 * ligada a la original: por eso la caja, la cuenta corriente y los reportes no
 * tienen nada especial. Sobre una factura va a ARCA; sobre un comprobante
 * interno es interna. Si salió mal se corrige con una nota de crédito sobre
 * ella. Ver docs/NOTAS_DEBITO.md.
 */
@Injectable()
export class NotasDebitoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sales: SalesService,
  ) {}

  /** La venta con su factura y su cliente, y si se le puede hacer una nota. */
  private async original(org: string, branch: string, saleId: string) {
    const sale = await this.prisma.sale.findFirst({
      where: { id: saleId, organizationId: org, branchId: branch },
      include: { items: { select: { vatRate: true, isService: true } } },
    });
    if (!sale) throw new NotFoundException("No encontramos esa venta.");
    const [factura, cliente, enProduccion] = await Promise.all([
      // Los dos ambientes: la nota sale en el mismo que la factura.
      this.prisma.fiscalDocument.findFirst({
        where: { organizationId: org, sourceSaleId: saleId, kind: "INVOICE" },
        select: {
          status: true,
          environment: true,
          voucherType: true,
          concept: true,
        },
      }),
      sale.customerId
        ? this.prisma.customer.findFirst({
            where: { id: sale.customerId, organizationId: org, active: true },
            select: { id: true, creditEnabled: true },
          })
        : null,
      this.prisma.fiscalProductionConfiguration.findFirst({
        where: { organizationId: org, branchId: branch, enabled: true },
        select: { id: true },
      }),
    ]);
    const interna = sale.documentType !== "INVOICE";
    const motivo =
      sale.status !== "COMPLETED"
        ? "La venta está anulada."
        : sale.debitNoteOfId
          ? "Ya es una nota de débito. Hacé otra desde la venta original."
          : interna
            ? null
            : factura?.status !== "AUTHORIZED"
              ? porQueNoAdmiteNota(factura?.status ?? "QUEUED")
              : factura.environment !== "PRODUCTION" && enProduccion
                ? "La factura es de prueba y esta sucursal ya factura de verdad."
                : null;
    const tipo: NotasDebitoVenta["tipo"] = motivo
      ? null
      : interna
        ? "INTERNA"
        : factura?.environment === "PRODUCTION"
          ? "FACTURA"
          : "FACTURA_PRUEBA";
    // Si toda la venta fue con un mismo IVA, el cargo suele llevar ése.
    const [alicuota, ...otras] = new Set(sale.items.map((i) => i.vatRate));
    return {
      factura,
      cliente,
      motivo,
      tipo,
      alicuota: (!otras.length && alicuota) || ("IVA_21" as const),
      // Lo mismo que la venta: ARCA pide la fecha si fue un servicio.
      esServicio: factura
        ? factura.concept === 2
        : sale.items.length > 0 && sale.items.every((i) => i.isService),
    };
  }

  async detalle(
    actor: string,
    org: string,
    branch: string,
    saleId: string,
  ): Promise<NotasDebitoVenta> {
    await this.sales.autorizar(actor, org, "SALE_READ");
    const { factura, cliente, motivo, tipo, alicuota } = await this.original(
      org,
      branch,
      saleId,
    );
    return {
      tipo,
      motivo,
      cuentaCorriente: Boolean(cliente?.creditEnabled),
      alicuotaSugerida:
        factura && llevaIva(factura.voucherType) ? alicuota : null,
      notas: await this.deLaVenta(org, saleId),
    };
  }

  /** Las notas de débito de una venta, de la más nueva a la más vieja. */
  private async deLaVenta(
    org: string,
    saleId: string,
  ): Promise<NotasDebitoVenta["notas"]> {
    const notas = await this.prisma.sale.findMany({
      where: { organizationId: org, debitNoteOfId: saleId },
      include: {
        items: { select: { description: true } },
        payments: { select: { method: true } },
        // Los dos ambientes: cada nota muestra el comprobante que tenga.
        fiscalDocuments: { where: { kind: COMPROBANTE_DE_LA_VENTA } },
      },
      orderBy: { createdAt: "desc" },
    });
    return notas.map((nota) => {
      const [fiscal] = nota.fiscalDocuments;
      return {
        saleId: nota.id,
        date: (nota.completedAt ?? nota.createdAt).toISOString(),
        reason: nota.items[0]?.description ?? "Nota de débito",
        totalMinor: nota.totalMinor.toString(),
        method: nota.payments[0]?.method ?? "OTHER",
        cancelled: nota.status === "CANCELLED",
        fiscal: fiscal
          ? {
              environment: fiscal.environment as "HOMOLOGATION" | "PRODUCTION",
              status: fiscal.status,
              voucherType: fiscal.voucherType,
              point: fiscal.point,
              number: fiscal.number,
              detail: fiscal.detail,
            }
          : null,
      };
    });
  }

  async crear(
    actor: string,
    org: string,
    branch: string,
    saleId: string,
    input: NotaDebitoInput,
  ) {
    await this.sales.autorizar(actor, org, "SALE_MANAGE");
    const permisos = await permisosDelUsuario(this.prisma, actor, org);
    exigirPermiso(permisos, "SALE_MANUAL_ITEM", "cobrar conceptos a mano");
    const aCuenta = input.method === "ACCOUNT";
    if (aCuenta)
      exigirPermiso(permisos, "SALE_ACCOUNT", "vender a cuenta corriente");
    const { factura, cliente, motivo, tipo, alicuota, esServicio } =
      await this.original(org, branch, saleId);
    if (!tipo) throw new BadRequestException(motivo);
    const interna = tipo === "INTERNA";
    const real = tipo === "FACTURA";
    if (real && !input.confirmProduction)
      throw new BadRequestException(
        "Confirmá que se emite una nota de débito real en ARCA.",
      );
    if (aCuenta && !cliente?.creditEnabled)
      throw new BadRequestException(
        "El cliente de la venta no tiene cuenta corriente habilitada.",
      );
    if (!aCuenta && !input.cashSessionId)
      throw new BadRequestException(
        "Para cobrarla hace falta una caja abierta.",
      );
    if (factura && llevaIva(factura.voucherType) && !input.vatRate)
      throw new BadRequestException("Elegí el IVA de la nota de débito.");
    const nota = await this.sales.completeDebitNote(
      actor,
      org,
      branch,
      saleId,
      {
        ...(interna
          ? { documentType: "INTERNAL" as const }
          : {
              documentType: "INVOICE" as const,
              fiscalEnvironment: real
                ? ("PRODUCTION" as const)
                : ("HOMOLOGATION" as const),
              ...(real
                ? { confirmProduction: true }
                : { confirmHomologation: true }),
            }),
        clientOperationId: input.requestId,
        // Si el cliente ya no está activo, se cobra igual sin sumarla a su ficha.
        customerId: cliente?.id,
        items: [
          {
            description: input.reason,
            quantity: 1,
            unitPriceMinor: input.amountMinor,
            // Interna, queda guardado por si después se manda a ARCA.
            vatRate: input.vatRate ?? (interna ? alicuota : undefined),
            isService: esServicio,
          },
        ],
        payments: [
          {
            method: input.method,
            amountMinor: input.amountMinor,
            ...(aCuenta ? {} : { cashSessionId: input.cashSessionId }),
          },
        ],
      },
    );
    return {
      notaId: nota.id,
      ...(await this.detalle(actor, org, branch, saleId)),
    };
  }
}
