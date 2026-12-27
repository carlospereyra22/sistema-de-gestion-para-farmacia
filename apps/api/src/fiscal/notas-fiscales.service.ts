import { Injectable, BadRequestException } from "@nestjs/common";
import { lockCashSession } from "../cash/lock-cash-session";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { OrganizationsService } from "../organizations/organizations.service";
import { ConfiguracionFiscalService } from "./configuracion-fiscal.service";
import { argentinaDate } from "./fecha-fiscal";
import {
  conNetos,
  conceptoDe,
  desglosesDe,
  importesSegunLetra,
} from "./importes-del-comprobante";
import { obj, list, str } from "./arca-soap";
import { COMPROBANTE_DE_LA_VENTA } from "./factura-de-la-venta";
import { AccountsService } from "../accounts/accounts.service";
import {
  admiteNotaDeCredito,
  llevaIva,
  notaDeCreditoDe,
  type AlicuotaIva,
} from "@gestion/fiscal";

/** Datos de una nota de crédito fiscal, armados por la devolución (SISTEMA-110). */
export type NotaFiscal = {
  requestId: string;
  customerReturnId: string;
  reason: string;
  totalMinor: bigint;
  items: {
    saleItemId: string;
    productId: string | null;
    name: string;
    quantity: number;
    unitPriceMinor: string;
    discountMinor: string;
    amountMinor: string;
    /** El IVA con el que se vendió; null en ventas viejas facturadas con C. */
    vatRate: AlicuotaIva | null;
    isService: boolean;
  }[];
};

/** Notas de crédito de una factura, en el mismo ambiente que ella. */
@Injectable()
export class NotasFiscalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuracion: ConfiguracionFiscalService,
    private readonly organizations: OrganizationsService,
    private readonly accounts: AccountsService,
  ) {}
  private async settlementPreview(
    tx: Prisma.TransactionClient,
    actor: string,
    org: string,
    branch: string,
    saleId: string,
    documentId: string,
  ) {
    const document = await tx.fiscalDocument.findFirstOrThrow({
      where: {
        id: documentId,
        organizationId: org,
        branchId: branch,
        sourceSaleId: saleId,
        environment: "PRODUCTION",
        kind: "CREDIT_NOTE",
        status: "AUTHORIZED",
      },
    });
    const sale = await tx.sale.findUniqueOrThrow({
      where: { id: saleId },
      include: { payments: true },
    });
    const lines = list(obj(document.saleSnapshot).items).map(obj);
    const allocations: { saleItemId: string; amountMinor: number }[] = [];
    if (sale.customerId && sale.payments.some((p) => p.method === "ACCOUNT")) {
      const balances = await this.accounts.itemBalances(
        tx,
        actor,
        org,
        sale.customerId,
      );
      if (
        balances.unassignedReceipts.length ||
        balances.mixedSales.some((s) => s.saleId === saleId)
      )
        throw new BadRequestException(
          "Conciliá los cobros y la financiación por artículo en Cuenta corriente antes de liquidar esta nota.",
        );
      for (const line of lines) {
        const balance = balances.items.find(
          (i) => i.saleItemId === str(line.saleItemId),
        );
        if (!balance)
          throw new BadRequestException(
            "No se encontró el saldo del artículo financiado.",
          );
        const credit = Math.min(
          Number(balance.pendingMinor),
          Number(str(line.amountMinor)),
        );
        if (credit > 0)
          allocations.push({
            saleItemId: str(line.saleItemId),
            amountMinor: credit,
          });
      }
    }
    const accountMinor = allocations.reduce(
      (n, item) => n + item.amountMinor,
      0,
    );
    return {
      document,
      sale,
      allocations,
      accountMinor,
      refundMinor: Number(document.totalMinor) - accountMinor,
    };
  }
  async previewSettlement(
    actor: string,
    org: string,
    branch: string,
    saleId: string,
    documentId: string,
  ) {
    await this.organizations.authorizeFiscalSale(actor, org);
    const value = await this.prisma.$transaction(
      (tx) =>
        this.settlementPreview(tx, actor, org, branch, saleId, documentId),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return {
      accountMinor: value.accountMinor,
      refundMinor: value.refundMinor,
      settledAt: value.document.settledAt,
    };
  }
  async settle(
    actor: string,
    org: string,
    branch: string,
    saleId: string,
    documentId: string,
    input: {
      expectedAccountMinor: number;
      expectedRefundMinor: number;
      method: "CASH" | "CARD" | "TRANSFER";
      cashSessionId?: string;
      reference: string;
      received: boolean;
      confirm: boolean;
    },
  ) {
    await this.organizations.authorizeFiscalSale(actor, org);
    if (
      !input.confirm ||
      input.reference.trim().length < 3 ||
      !["CASH", "CARD", "TRANSFER"].includes(input.method)
    )
      throw new BadRequestException(
        "Confirmá la devolución efectiva y su referencia.",
      );
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "FiscalDocument" WHERE id=${documentId}::uuid AND "organizationId"=${org}::uuid FOR UPDATE`;
        const current = await tx.fiscalDocument.findFirstOrThrow({
          where: {
            id: documentId,
            organizationId: org,
            branchId: branch,
            sourceSaleId: saleId,
            environment: "PRODUCTION",
            kind: "CREDIT_NOTE",
            status: "AUTHORIZED",
          },
        });
        if (current.settledAt) return { settledAt: current.settledAt };
        const value = await this.settlementPreview(
          tx,
          actor,
          org,
          branch,
          saleId,
          documentId,
        );
        if (
          value.accountMinor !== input.expectedAccountMinor ||
          value.refundMinor !== input.expectedRefundMinor
        )
          throw new BadRequestException(
            "Los saldos cambiaron; revisá los importes antes de confirmar.",
          );
        if (value.refundMinor > 0 && input.method === "CASH") {
          if (input.cashSessionId)
            await lockCashSession(tx, input.cashSessionId);
          const session = input.cashSessionId
            ? await tx.cashSession.findFirst({
                where: { id: input.cashSessionId, closedAt: null },
              })
            : null;
          const register = session
            ? await tx.cashRegister.findFirst({
                where: {
                  id: session.cashRegisterId,
                  branchId: branch,
                  active: true,
                },
              })
            : null;
          if (!session || !register)
            throw new BadRequestException(
              "Seleccioná una caja abierta de esta sucursal.",
            );
          await tx.cashMovement.create({
            data: {
              cashSessionId: session.id,
              type: "OUT",
              amountMinor: BigInt(value.refundMinor),
              actorId: actor,
              reason: `Nota de crédito ${documentId}: ${input.reference.trim()}`,
            },
          });
        }
        if (value.accountMinor > 0 && value.sale.customerId)
          await tx.customerAccountMovement.create({
            data: {
              organizationId: org,
              branchId: branch,
              customerId: value.sale.customerId,
              type: "CREDIT",
              amountMinor: BigInt(value.accountMinor),
              actorId: actor,
              clientOperationId: documentId,
              allocations: value.allocations,
              note: `Crédito fiscal ${documentId}; no es un cobro de dinero.`,
            },
          });
        const physicalItems = list(obj(current.saleSnapshot).items).filter(
          (line) => Boolean(str(obj(line).productId)),
        );
        if (input.received && physicalItems.length)
          await tx.customerReturn.create({
            data: {
              organizationId: org,
              branchId: branch,
              saleId,
              actorId: actor,
              reason: `Nota de crédito ${documentId}`,
              items: {
                create: physicalItems.map((line) => ({
                  saleItemId: str(obj(line).saleItemId),
                  quantity: Number(obj(line).quantity),
                })),
              },
            },
          });
        const settlement = {
          accountMinor: value.accountMinor,
          refundMinor: value.refundMinor,
          method: input.method,
          cashSessionId: input.cashSessionId ?? null,
          reference: input.reference.trim(),
          received: input.received,
          restocked: false,
        };
        const updated = await tx.fiscalDocument.update({
          where: { id: documentId },
          data: { settledAt: new Date(), settlement },
        });
        await tx.auditLog.create({
          data: {
            organizationId: org,
            branchId: branch,
            actorId: actor,
            entityType: "FISCAL_DOCUMENT",
            entityId: documentId,
            action: "CREDIT_SETTLED",
            after: settlement,
          },
        });
        return { settledAt: updated.settledAt };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
  /**
   * Nota de crédito, con la letra de su factura (SISTEMA-110): queda en cola dentro de la transacción de
   * la devolución, que ya movió plata y stock; por eso nace liquidada. Requiere
   * la factura autorizada y sale en su mismo ambiente.
   */
  async enqueueCredit(
    tx: Prisma.TransactionClient,
    actor: string,
    org: string,
    branch: string,
    saleId: string,
    nota: NotaFiscal,
    liquidacion: Prisma.InputJsonValue,
  ) {
    // Los dos ambientes: la nota sale en el mismo que la factura.
    const original = await tx.fiscalDocument.findFirst({
      where: {
        sourceSaleId: saleId,
        organizationId: org,
        branchId: branch,
        kind: COMPROBANTE_DE_LA_VENTA,
      },
    });
    if (!original || original.status !== "AUTHORIZED")
      throw new BadRequestException(
        "La factura de la venta todavía no está autorizada por ARCA. Esperá a que se autorice para hacer la nota de crédito.",
      );
    const { environment } = original;
    if (environment === "PRODUCTION")
      await this.configuracion.validate(tx, org, branch);
    const anteriores = await tx.fiscalDocument.findMany({
      where: {
        environment,
        // Una nota de débito también apunta a la factura, y no le descuenta.
        kind: "CREDIT_NOTE",
        originalId: original.id,
        status: { not: "REJECTED" },
      },
      select: { totalMinor: true, vatDetail: true },
    });
    const acreditado = anteriores.reduce((s, d) => s + d.totalMinor, 0n);
    if (
      nota.totalMinor <= 0n ||
      nota.totalMinor + acreditado > original.totalMinor
    )
      throw new BadRequestException(
        "La nota de crédito supera lo que queda de la factura.",
      );
    const snapshot = obj(original.saleSnapshot);
    if (!admiteNotaDeCredito(original.voucherType))
      throw new BadRequestException(
        "La factura de la venta no admite una nota de crédito.",
      );
    const voucherType = notaDeCreditoDe(original.voucherType);
    if (llevaIva(voucherType) && nota.items.some((item) => !item.vatRate))
      throw new BadRequestException(
        "La venta no tiene guardado con qué IVA se facturó. Avisá a soporte antes de hacer la nota.",
      );
    const { columnas, netos } = importesSegunLetra(
      voucherType,
      nota.items.map((item) => ({
        amountMinor: item.amountMinor,
        vatRate: item.vatRate ?? "IVA_21",
      })),
      desglosesDe(anteriores),
    );
    const created = await tx.fiscalDocument.create({
      data: {
        organizationId: org,
        branchId: branch,
        sourceSaleId: saleId,
        requestId: nota.requestId,
        environment,
        kind: "CREDIT_NOTE",
        originalId: original.id,
        customerReturnId: nota.customerReturnId,
        status: "QUEUED",
        issuerCuit: original.issuerCuit,
        point: original.point,
        voucherType,
        date: argentinaDate(),
        totalMinor: nota.totalMinor,
        ...columnas,
        ...conceptoDe(nota.items, original.serviceDate ?? original.date),
        docType: original.docType,
        docNumber: original.docNumber,
        recipientVatId: original.recipientVatId,
        issuer: original.issuer as Prisma.InputJsonValue,
        saleSnapshot: {
          ...snapshot,
          items: conNetos(nota.items, netos),
          originalNumber: `${String(original.point).padStart(5, "0")}-${String(original.number).padStart(8, "0")}`,
        } as Prisma.InputJsonValue,
        reason: nota.reason,
        settledAt: new Date(),
        settlement: liquidacion,
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId: org,
        branchId: branch,
        actorId: actor,
        entityType: "FISCAL_DOCUMENT",
        entityId: created.id,
        action: "CREDIT_QUEUED",
        after: {
          environment,
          originalId: original.id,
          customerReturnId: nota.customerReturnId,
          totalMinor: nota.totalMinor.toString(),
          reason: nota.reason,
        },
      },
    });
    return created;
  }
}
