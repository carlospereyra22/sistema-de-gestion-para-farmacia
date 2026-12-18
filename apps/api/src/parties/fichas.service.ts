import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SupplierPayablesService } from "../supplier-payables/supplier-payables.service";
import { SeguimientosPanelService } from "../seguimientos/panel.service";
import { productosDelProveedor } from "./ficha-proveedor";
import {
  comprasPorMes,
  fechaArgentina,
  productosQueRepite,
  resumenDeCompras,
} from "./ficha-cliente";

/** Ventas por página en el historial de la ficha. */
export const VENTAS_POR_PAGINA = 20;

/**
 * Fichas de clientes y proveedores (SISTEMA-163): el historial y los
 * indicadores de cada uno, en una pantalla propia. Sólo lectura.
 */
@Injectable()
export class FichasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deudas: SupplierPayablesService,
    private readonly seguimientos: SeguimientosPanelService,
  ) {}

  /**
   * Resumen de los seguimientos del cliente (SISTEMA-163): se manejan en su
   * propia sección; la ficha sólo dice cuántos hay y cuántos avisar.
   */
  private async resumenDeSeguimientos(
    organizationId: string,
    customerId: string,
    codigos: Set<string>,
    sucursales: string[],
  ) {
    const items = await this.seguimientos.items(
      organizationId,
      codigos,
      sucursales,
      { customerId },
    );
    return {
      activos: items.length,
      paraAvisar: items.filter(
        (s) => (s.estado === "PRONTO" || s.estado === "ATRASADO") && !s.avisado,
      ).length,
      productos: items.map((s) => s.productId),
    };
  }

  /** Permisos del usuario y las sucursales que puede ver. */
  private async alcance(actorId: string, organizationId: string) {
    const miembro = await this.prisma.userOrganization.findUnique({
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
    if (!miembro?.active)
      throw new ForbiddenException("No tenés acceso a esta organización.");
    const codigos = new Set(
      miembro.roles.flatMap(({ role }) =>
        role.permissions.map(({ permission }) => permission.code),
      ),
    );
    const sucursales = (
      await this.prisma.userBranch.findMany({
        where: { userId: actorId, branch: { organizationId } },
        select: { branchId: true },
      })
    ).map(({ branchId }) => branchId);
    return { codigos, sucursales };
  }

  /**
   * Ficha del cliente: lo que compró (en las sucursales que el usuario ve),
   * cada cuánto, qué productos repite, su cuenta corriente, puntos y pedidos
   * del catálogo. Las ventas requieren SALE_READ; sin él, sólo lo demás.
   */
  async fichaCliente(
    actorId: string,
    organizationId: string,
    customerId: string,
    pagina = 1,
  ) {
    const { codigos, sucursales } = await this.alcance(actorId, organizationId);
    if (!codigos.has("PARTY_READ"))
      throw new ForbiddenException(
        "No tenés permiso para ver clientes. Pedíselo al dueño de la farmacia.",
      );
    const cliente = await this.prisma.customer.findFirst({
      where: { id: customerId, organizationId },
      select: { id: true, creditEnabled: true, creditLimitMinor: true },
    });
    if (!cliente) throw new NotFoundException("Cliente no disponible.");
    const hoy = new Date();

    const [cuenta, puntos, catalogo] = await Promise.all([
      this.prisma.$queryRaw<{ saldo: bigint; movimientos: bigint }[]>`
        SELECT COALESCE(SUM(CASE WHEN type = 'DEBIT' THEN "amountMinor" ELSE -"amountMinor" END), 0)::bigint AS saldo,
          COUNT(*)::bigint AS movimientos
        FROM "CustomerAccountMovement"
        WHERE "organizationId" = ${organizationId}::uuid AND "customerId" = ${customerId}::uuid`,
      this.prisma.customerPointsMovement.aggregate({
        where: { organizationId, customerId },
        _sum: { points: true },
        _count: true,
      }),
      this.prisma.catalogOrder.aggregate({
        where: { organizationId, customerId },
        _count: true,
        _max: { createdAt: true },
      }),
    ]);
    const datosCuenta = cuenta[0]!;
    const extras = {
      puedeCambiarSeguimientos: codigos.has("PARTY_MANAGE"),
      seguimientos: await this.resumenDeSeguimientos(
        organizationId,
        customerId,
        codigos,
        sucursales,
      ),
      cuentaCorriente:
        cliente.creditEnabled || datosCuenta.movimientos > 0n
          ? {
              habilitada: cliente.creditEnabled,
              limiteMinor: cliente.creditLimitMinor?.toString() ?? null,
              saldoMinor: datosCuenta.saldo.toString(),
            }
          : null,
      puntos: puntos._count ? (puntos._sum.points ?? 0) : null,
      catalogo: catalogo._count
        ? {
            pedidos: catalogo._count,
            ultimoPedido: catalogo._max.createdAt
              ? fechaArgentina(catalogo._max.createdAt)
              : null,
          }
        : null,
    };
    if (!codigos.has("SALE_READ") || !sucursales.length)
      return { puedeVerVentas: false, ...extras };

    const filtro = Prisma.sql`s."organizationId" = ${organizationId}::uuid
      AND s."customerId" = ${customerId}::uuid AND s.status = 'COMPLETED'
      AND s."completedAt" IS NOT NULL
      AND s."branchId" IN (${Prisma.join(sucursales.map((id) => Prisma.sql`${id}::uuid`))})`;
    const [ventas, renglones] = await Promise.all([
      this.prisma.$queryRaw<
        {
          id: string;
          completedAt: Date;
          totalMinor: bigint;
          branchName: string;
          documentType: string;
          catalogo: boolean;
          devuelta: boolean;
        }[]
      >`
        SELECT s.id, s."completedAt", s."totalMinor", b.name AS "branchName",
          s."documentType", s."catalogOrderId" IS NOT NULL AS catalogo,
          EXISTS (SELECT 1 FROM "CustomerReturn" r WHERE r."saleId" = s.id) AS devuelta
        FROM "Sale" s JOIN "Branch" b ON b.id = s."branchId"
        WHERE ${filtro}
        ORDER BY s."completedAt" DESC`,
      this.prisma.$queryRaw<
        {
          saleId: string;
          productId: string | null;
          description: string | null;
          quantity: number;
          totalMinor: bigint;
        }[]
      >`
        SELECT i."saleId", i."productId", i.description, i.quantity,
          (i."unitPriceMinor" * i.quantity - i."discountMinor")::bigint AS "totalMinor"
        FROM "SaleItem" i JOIN "Sale" s ON s.id = i."saleId"
        WHERE ${filtro}`,
    ]);
    const cuando = new Map(ventas.map((v) => [v.id, v.completedAt]));
    const unidades = new Map<string, number>();
    for (const r of renglones)
      unidades.set(r.saleId, (unidades.get(r.saleId) ?? 0) + r.quantity);
    const paraResumen = ventas.map((v) => ({
      completedAt: v.completedAt,
      totalMinor: v.totalMinor,
      unidades: unidades.get(v.id) ?? 0,
    }));
    const repetidos = productosQueRepite(
      renglones.flatMap((r) =>
        r.productId
          ? [
              {
                saleId: r.saleId,
                productId: r.productId,
                completedAt: cuando.get(r.saleId)!,
                quantity: r.quantity,
                totalMinor: r.totalMinor,
              },
            ]
          : [],
      ),
      hoy,
    );

    const paginas = Math.max(1, Math.ceil(ventas.length / VENTAS_POR_PAGINA));
    const actual = Math.min(Math.max(1, pagina), paginas);
    const deLaPagina = ventas.slice(
      (actual - 1) * VENTAS_POR_PAGINA,
      actual * VENTAS_POR_PAGINA,
    );
    const ids = new Set(deLaPagina.map((v) => v.id));
    const [pagos, productos] = await Promise.all([
      this.prisma.salePayment.findMany({
        where: { saleId: { in: [...ids] } },
        select: { saleId: true, method: true, amountMinor: true },
      }),
      this.prisma.product.findMany({
        where: {
          organizationId,
          id: {
            in: [
              ...new Set([
                ...repetidos.map((p) => p.productId),
                ...renglones
                  .filter((r) => ids.has(r.saleId) && r.productId)
                  .map((r) => r.productId!),
              ]),
            ],
          },
        },
        select: {
          id: true,
          name: true,
          presentation: true,
          image: { select: { updatedAt: true } },
        },
      }),
    ]);
    const producto = new Map(productos.map((p) => [p.id, p]));
    const datosProducto = (id: string | null, descripcion: string | null) => {
      const p = id ? producto.get(id) : undefined;
      return {
        productId: id,
        name: p?.name ?? descripcion ?? "Concepto",
        presentation: p?.presentation ?? null,
        imageUpdatedAt: p?.image?.updatedAt.toISOString() ?? null,
      };
    };

    return {
      puedeVerVentas: true,
      ...extras,
      resumen: resumenDeCompras(paraResumen, hoy),
      meses: comprasPorMes(paraResumen, hoy),
      productos: repetidos.map((p) => ({
        ...p,
        ...datosProducto(p.productId, null),
      })),
      ventas: {
        pagina: actual,
        paginas,
        total: ventas.length,
        items: deLaPagina.map((v) => ({
          id: v.id,
          completedAt: v.completedAt.toISOString(),
          branchName: v.branchName,
          documentType: v.documentType,
          totalMinor: v.totalMinor.toString(),
          catalogo: v.catalogo,
          devuelta: v.devuelta,
          pagos: [
            ...new Set(
              pagos.filter((p) => p.saleId === v.id).map((p) => p.method),
            ),
          ],
          renglones: renglones
            .filter((r) => r.saleId === v.id)
            .map((r) => ({
              ...datosProducto(r.productId, r.description),
              quantity: r.quantity,
              totalMinor: r.totalMinor.toString(),
            })),
        })),
      },
    };
  }
  /**
   * Ficha del proveedor: lo que le compro (PURCHASE_READ), qué productos y a
   * qué costo, y su cuenta (PAYABLE_READ): saldo, vencido, deudas, pagos y
   * notas de crédito. Sólo en las sucursales que el usuario ve.
   */
  async fichaProveedor(
    actorId: string,
    organizationId: string,
    supplierId: string,
    pagina = 1,
  ) {
    const { codigos, sucursales } = await this.alcance(actorId, organizationId);
    if (!codigos.has("PARTY_READ"))
      throw new ForbiddenException(
        "No tenés permiso para ver proveedores. Pedíselo al dueño de la farmacia.",
      );
    const proveedor = await this.prisma.supplier.findFirst({
      where: { id: supplierId, organizationId },
      select: { id: true },
    });
    if (!proveedor) throw new NotFoundException("Proveedor no disponible.");
    const hoy = new Date();
    const verCompras = codigos.has("PURCHASE_READ") && sucursales.length > 0;
    const verCuenta = codigos.has("PAYABLE_READ") && sucursales.length > 0;
    const enSucursales = Prisma.join(
      sucursales.map((id) => Prisma.sql`${id}::uuid`),
    );

    let compras = null;
    if (verCompras) {
      const filas = await this.prisma.$queryRaw<
        {
          id: string;
          createdAt: Date;
          status: string;
          reference: string | null;
          branchName: string;
          renglones: number;
          pedidoMinor: bigint;
          recibidoMinor: bigint;
          unidades: number;
        }[]
      >`
        SELECT p.id, p."createdAt", p.status::text AS status, p.reference,
          b.name AS "branchName", COUNT(i.id)::int AS renglones,
          COALESCE(SUM(i."orderedQuantity" * i."unitCostMinor"), 0)::bigint AS "pedidoMinor",
          COALESCE(SUM(i."receivedQuantity" * i."unitCostMinor"), 0)::bigint AS "recibidoMinor",
          COALESCE(SUM(i."receivedQuantity"), 0)::int AS unidades
        FROM "Purchase" p
        JOIN "Branch" b ON b.id = p."branchId"
        LEFT JOIN "PurchaseItem" i ON i."purchaseId" = p.id
        WHERE p."organizationId" = ${organizationId}::uuid
          AND p."supplierId" = ${supplierId}::uuid
          AND p.status <> 'DRAFT' AND p."branchId" IN (${enSucursales})
        GROUP BY p.id, b.name
        ORDER BY p."createdAt" DESC`;
      const recibidas = filas
        .filter((f) => f.recibidoMinor > 0n)
        .map((f) => ({
          completedAt: f.createdAt,
          totalMinor: f.recibidoMinor,
          unidades: f.unidades,
        }));
      const renglones = await this.prisma.$queryRaw<
        {
          productId: string;
          productName: string;
          receivedAt: Date;
          quantity: number;
          unitCostMinor: bigint;
        }[]
      >`
        SELECT ri."productId", ri."productName", r."createdAt" AS "receivedAt",
          ri.quantity, ri."unitCostMinor"
        FROM "PurchaseReceiptItem" ri
        JOIN "PurchaseReceipt" r ON r.id = ri."receiptId"
        JOIN "Purchase" p ON p.id = r."purchaseId"
        WHERE p."organizationId" = ${organizationId}::uuid
          AND p."supplierId" = ${supplierId}::uuid
          AND p."branchId" IN (${enSucursales})`;
      const productos = productosDelProveedor(renglones, hoy);
      const fotos = new Map(
        (
          await this.prisma.product.findMany({
            where: {
              organizationId,
              id: { in: productos.map((p) => p.productId) },
            },
            select: {
              id: true,
              presentation: true,
              image: { select: { updatedAt: true } },
            },
          })
        ).map((p) => [p.id, p]),
      );
      const paginas = Math.max(1, Math.ceil(filas.length / VENTAS_POR_PAGINA));
      const actual = Math.min(Math.max(1, pagina), paginas);
      compras = {
        resumen: resumenDeCompras(recibidas, hoy),
        meses: comprasPorMes(recibidas, hoy),
        porRecibir: filas.filter((f) =>
          ["ORDERED", "PARTIALLY_RECEIVED"].includes(f.status),
        ).length,
        productos: productos.map((p) => ({
          ...p,
          presentation: fotos.get(p.productId)?.presentation ?? null,
          imageUpdatedAt:
            fotos.get(p.productId)?.image?.updatedAt.toISOString() ?? null,
        })),
        lista: {
          pagina: actual,
          paginas,
          total: filas.length,
          items: filas
            .slice((actual - 1) * VENTAS_POR_PAGINA, actual * VENTAS_POR_PAGINA)
            .map((f) => ({
              id: f.id,
              createdAt: f.createdAt.toISOString(),
              status: f.status,
              reference: f.reference,
              branchName: f.branchName,
              renglones: f.renglones,
              pedidoMinor: f.pedidoMinor.toString(),
              recibidoMinor: f.recibidoMinor.toString(),
            })),
        },
      };
    }

    let cuenta = null;
    if (verCuenta) {
      const deudas = await this.deudas.deudasDelProveedor(
        organizationId,
        supplierId,
        sucursales,
      );
      const suma = (valores: string[]) =>
        valores.reduce((s, v) => s + BigInt(v), 0n).toString();
      const haceUnAnio = fechaArgentina(
        new Date(hoy.getTime() - 365 * 86_400_000),
      );
      const pagos = deudas
        .flatMap((d) =>
          d.payments.map((p) => ({
            ...p,
            invoiceId: d.id,
            comprobante: d.documentNumber
              ? `${d.pointOfSale ? `${d.pointOfSale}-` : ""}${d.documentNumber}`
              : null,
          })),
        )
        .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
      const notas = deudas
        .flatMap((d) => d.creditNotes.map((n) => ({ ...n, invoiceId: d.id })))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const abiertas = deudas.filter((d) => d.balanceMinor !== "0");
      cuenta = {
        saldoMinor: suma(deudas.map((d) => d.balanceMinor)),
        vencidoMinor: suma(abiertas.map((d) => d.overdueMinor)),
        proximoVencimiento:
          abiertas
            .flatMap((d) => (d.nextDueOn ? [d.nextDueOn] : []))
            .sort()[0] ?? null,
        notasEsperadasMinor: suma(deudas.map((d) => d.expectedCreditMinor)),
        pagado12MesesMinor: suma(
          pagos
            .filter((p) => !p.voidedAt && p.paidOn >= haceUnAnio)
            .map((p) => p.amountMinor),
        ),
        deudasAbiertas: abiertas.length,
        // Primero las que tienen saldo; después las últimas saldadas.
        deudas: [...abiertas, ...deudas.filter((d) => d.balanceMinor === "0")]
          .slice(0, 100)
          .map((d) => ({
            id: d.id,
            documentType: d.documentType,
            pointOfSale: d.pointOfSale,
            documentNumber: d.documentNumber,
            issuedOn: d.issuedOn,
            nextDueOn: d.nextDueOn,
            dueStatus: d.dueStatus,
            amountMinor: d.amountMinor,
            balanceMinor: d.balanceMinor,
            paymentStatus: d.paymentStatus,
            purchaseId: d.purchaseId,
          })),
        pagos: pagos.slice(0, 100).map((p) => ({
          id: p.id,
          invoiceId: p.invoiceId,
          comprobante: p.comprobante,
          paidOn: p.paidOn,
          method: p.method,
          amountMinor: p.amountMinor,
          reference: p.reference,
          voidedAt: p.voidedAt,
        })),
        notas: notas.slice(0, 30).map((n) => ({
          id: n.id,
          invoiceId: n.invoiceId,
          status: n.status,
          reason: n.reason,
          amountMinor: n.amountMinor,
          documentNumber: n.documentNumber,
          issuedOn: n.issuedOn,
          appliesToBalance: n.appliesToBalance,
          voidedAt: n.voidedAt,
          createdAt: n.createdAt,
        })),
      };
    }
    return {
      puedeVerCompras: verCompras,
      puedeVerCuenta: verCuenta,
      compras,
      cuenta,
    };
  }
}
