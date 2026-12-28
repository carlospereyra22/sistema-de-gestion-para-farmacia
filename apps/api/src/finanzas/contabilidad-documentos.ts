import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { cashMovementCategory } from "../cash/cash-movement-category";
import { AJUSTES_MANUALES } from "../inventory/lot-suppliers";
import { nombreDeEmpresa } from "../transfers/empresas-del-dueno";
import {
  asientoDeAjusteDeCuenta,
  asientoDeAjusteDeStock,
  asientoDeCobro,
  asientoDeDevolucion,
  asientoDeDiferenciaDeCaja,
  asientoDeFacturaProveedor,
  asientoDeLiquidacionMp,
  asientoDeMovimientoDeCaja,
  asientoDeOperacion,
  asientoDePagoProveedor,
  asientoDeVenta,
  asientoEntreEmpresas,
  consolidar,
  debe,
  haber,
  revertir,
  type LineaAsiento,
  type OrigenAsiento,
  type PagoContable,
  type RefCuenta,
} from "./asientos-reglas";
import {
  CONTABLE_POR_TIPO,
  CUENTA_POR_DEFECTO,
  NOMBRE_MEDIO,
  fechaCivilArgentina,
  rolDeMedio,
  type TipoCuenta,
} from "./tesoreria-reglas";
import { KIND_SALDO_A_FAVOR, partesDelRecibo } from "./tesoreria-sincronizar";
import { datosFiscalesDelMes, escalaMonotributo } from "./impuestos-datos";
import {
  asientoDeIibb,
  asientoDeIvaCompra,
  asientoDeIvaVentas,
  asientoDeLiquidacionIva,
  asientoDeMonotributo,
  impuestoIibb,
} from "./impuestos-reglas";

/**
 * Id fijo de un documento mensual (IVA, ingresos brutos, monotributo): el
 * mismo para la misma farmacia, tipo y mes, así no se genera dos veces.
 */
export function idDelMes(
  organizationId: string,
  tipo: string,
  periodo: string,
): string {
  const hash = createHash("sha256")
    .update(`${organizationId}|${tipo}|${periodo}`)
    .digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

/**
 * Documentos de un período que llevan asiento (SISTEMA-151): ventas,
 * anulaciones, cobros, notas de crédito, facturas y pagos de proveedores,
 * mercadería que pasó entre empresas, ajustes de stock, movimientos y
 * diferencias de caja, operaciones de Tesorería y cobros de preventa. Cada uno arma sus líneas; el
 * servicio las guarda una sola vez.
 */

type Tx = Prisma.TransactionClient;

export type DocumentoContable = {
  origenTipo: OrigenAsiento;
  origenId: string;
  /** Fecha civil "AAAA-MM-DD". */
  fecha: string;
  descripcion: string;
  branchId: string | null;
  lineas: LineaAsiento[];
  /** Venta con renglones sin costo: el CMV quedó corto. */
  sinCosto?: number;
};

type CuentaT = {
  id: string;
  tipo: string;
  rol: string | null;
  cashRegisterId: string | null;
  cuentaContableId: string | null;
};

/** A qué cuenta del plan va la plata de cada medio, caja o cuenta de Tesorería. */
export class CuentasDeDinero {
  private readonly porId = new Map<string, CuentaT>();
  private readonly porCaja = new Map<string, CuentaT>();
  private readonly porRol = new Map<string, CuentaT>();
  constructor(cuentas: readonly CuentaT[]) {
    for (const cuenta of cuentas) {
      this.porId.set(cuenta.id, cuenta);
      if (cuenta.cashRegisterId)
        this.porCaja.set(cuenta.cashRegisterId, cuenta);
      if (cuenta.rol) this.porRol.set(cuenta.rol, cuenta);
    }
  }
  static async cargar(tx: Tx, organizationId: string) {
    return new CuentasDeDinero(
      await tx.cuentaTesoreria.findMany({
        where: { organizationId },
        select: {
          id: true,
          tipo: true,
          rol: true,
          cashRegisterId: true,
          cuentaContableId: true,
        },
      }),
    );
  }
  private contable(cuenta: CuentaT): RefCuenta {
    return cuenta.cuentaContableId
      ? { id: cuenta.cuentaContableId }
      : { sistema: CONTABLE_POR_TIPO[cuenta.tipo as TipoCuenta] ?? "VALORES" };
  }
  deTesoreria(id: string): RefCuenta {
    const cuenta = this.porId.get(id);
    return cuenta ? this.contable(cuenta) : { sistema: "VALORES" };
  }
  /**
   * `fueraDeCaja`: efectivo que no pasa por una caja (preventa, pagos a
   * proveedores sin cuenta): va a "Efectivo fuera de caja", como en Tesorería.
   */
  deMedio(
    medio: string,
    cashRegisterId: string | null,
    fueraDeCaja = false,
  ): RefCuenta {
    if (medio === "CASH" && !fueraDeCaja) {
      const caja = cashRegisterId ? this.porCaja.get(cashRegisterId) : null;
      return caja ? this.contable(caja) : { sistema: "CAJA" };
    }
    const rol = rolDeMedio(medio) ?? "OTROS";
    const cuenta = this.porRol.get(rol);
    return cuenta
      ? this.contable(cuenta)
      : { sistema: CONTABLE_POR_TIPO[CUENTA_POR_DEFECTO[rol].tipo] };
  }
  deCaja(cashRegisterId: string): RefCuenta {
    const caja = this.porCaja.get(cashRegisterId);
    return caja ? this.contable(caja) : { sistema: "CAJA" };
  }
}

const corto = (id: string) => id.slice(0, 8).toUpperCase();

type VentaFila = {
  id: string;
  branchId: string;
  total: bigint;
  fecha: Date;
  cliente: string | null;
};

/** Líneas de una venta: cobros por medio, cuenta corriente y costo. */
async function lineasDeVentas(
  tx: Tx,
  ventas: readonly VentaFila[],
  dinero: CuentasDeDinero,
) {
  const ids = ventas.map((venta) => venta.id);
  const resultado = new Map<
    string,
    { lineas: LineaAsiento[]; sinCosto: number }
  >();
  if (!ids.length) return resultado;
  const pagos = await tx.$queryRaw<
    {
      saleId: string;
      medio: string;
      registerId: string | null;
      importe: bigint;
    }[]
  >`
    SELECT sp."saleId", sp.method::text AS medio, cs."cashRegisterId" AS "registerId",
      sum(sp."amountMinor")::bigint AS importe
    FROM "SalePayment" sp LEFT JOIN "CashSession" cs ON cs.id = sp."cashSessionId"
    WHERE sp."saleId" = ANY(${ids}::uuid[])
    GROUP BY sp."saleId", sp.method, cs."cashRegisterId"`;
  const costos = await tx.$queryRaw<
    { saleId: string; costo: bigint; sinCosto: number }[]
  >`
    SELECT si."saleId",
      coalesce(sum(pl."unitCostMinor" * si.quantity) FILTER (WHERE pl."unitCostMinor" > 0), 0)::bigint AS costo,
      count(*) FILTER (WHERE si."productId" IS NOT NULL
        AND (pl.id IS NULL OR pl."unitCostMinor" <= 0))::int AS "sinCosto"
    FROM "SaleItem" si LEFT JOIN "ProductLot" pl ON pl.id = si."lotId"
    WHERE si."saleId" = ANY(${ids}::uuid[])
    GROUP BY si."saleId"`;
  for (const venta of ventas) {
    const propios = pagos.filter((pago) => pago.saleId === venta.id);
    const cuentaCorriente = propios
      .filter((pago) => pago.medio === "ACCOUNT")
      .reduce((suma, pago) => suma + pago.importe, 0n);
    const sinEfectivo = propios
      .filter((pago) => pago.medio !== "ACCOUNT" && pago.medio !== "CASH")
      .reduce((suma, pago) => suma + pago.importe, 0n);
    const efectivos = propios.filter((pago) => pago.medio === "CASH");
    // El vuelto sale del efectivo: entra lo que falta para el total.
    let efectivoNeto = venta.total - sinEfectivo - cuentaCorriente;
    const lineasPago: PagoContable[] = propios
      .filter((pago) => pago.medio !== "ACCOUNT" && pago.medio !== "CASH")
      .map((pago) => ({
        cuenta: dinero.deMedio(pago.medio, pago.registerId),
        importeMinor: pago.importe,
      }));
    for (const efectivo of efectivos) {
      const parte =
        efectivo === efectivos[efectivos.length - 1]
          ? efectivoNeto
          : efectivo.importe < efectivoNeto
            ? efectivo.importe
            : efectivoNeto;
      if (parte > 0n)
        lineasPago.push({
          cuenta: dinero.deMedio("CASH", efectivo.registerId),
          importeMinor: parte,
        });
      efectivoNeto -= parte;
    }
    const costo = costos.find((fila) => fila.saleId === venta.id);
    resultado.set(venta.id, {
      lineas: asientoDeVenta({
        totalMinor: venta.total,
        pagos: lineasPago,
        cuentaCorrienteMinor: cuentaCorriente,
        costoMinor: costo?.costo ?? 0n,
      }),
      sinCosto: costo?.sinCosto ?? 0,
    });
  }
  return resultado;
}

export async function documentosDelPeriodo(
  tx: Tx,
  organizationId: string,
  rango: { desde: Date; hasta: Date; primerDia: string; ultimoDia: string },
): Promise<DocumentoContable[]> {
  const org = organizationId;
  const { desde, hasta } = rango;
  const dinero = await CuentasDeDinero.cargar(tx, org);
  const documentos: DocumentoContable[] = [];
  const civil = fechaCivilArgentina;

  // Ventas completadas en el período (también las que después se anularon:
  // la anulación lleva su propio asiento).
  const ventas = await tx.$queryRaw<VentaFila[]>`
    SELECT s.id, s."branchId", s."totalMinor" AS total, s."completedAt" AS fecha,
      c.name AS cliente
    FROM "Sale" s LEFT JOIN "Customer" c ON c.id = s."customerId"
    WHERE s."organizationId" = ${org}::uuid AND s.status IN ('COMPLETED', 'CANCELLED')
      AND s."completedAt" >= ${desde} AND s."completedAt" < ${hasta}
      AND s."totalMinor" > 0`;
  const lineasVenta = await lineasDeVentas(tx, ventas, dinero);
  for (const venta of ventas) {
    const armado = lineasVenta.get(venta.id)!;
    documentos.push({
      origenTipo: "VENTA",
      origenId: venta.id,
      fecha: civil(venta.fecha),
      descripcion: `Venta ${corto(venta.id)}${venta.cliente ? ` · ${venta.cliente}` : ""}`,
      branchId: venta.branchId,
      lineas: armado.lineas,
      sinCosto: armado.sinCosto,
    });
  }

  // Anulaciones del período: el asiento de la venta al revés.
  const anuladas = await tx.$queryRaw<(VentaFila & { anuladaAt: Date })[]>`
    SELECT s.id, s."branchId", s."totalMinor" AS total, s."completedAt" AS fecha,
      c.name AS cliente, a."createdAt" AS "anuladaAt"
    FROM "Sale" s LEFT JOIN "Customer" c ON c.id = s."customerId"
    JOIN LATERAL (SELECT al."createdAt" FROM "AuditLog" al WHERE al."entityType" = 'SALE'
      AND al."entityId" = s.id AND al.action = 'CANCELLED'
      ORDER BY al."createdAt" DESC LIMIT 1) a ON true
    WHERE s."organizationId" = ${org}::uuid AND s.status = 'CANCELLED'
      AND s."totalMinor" > 0 AND s."completedAt" IS NOT NULL
      AND a."createdAt" >= ${desde} AND a."createdAt" < ${hasta}`;
  const lineasAnuladas = await lineasDeVentas(tx, anuladas, dinero);
  for (const venta of anuladas)
    documentos.push({
      origenTipo: "ANULACION_VENTA",
      origenId: venta.id,
      fecha: civil(venta.anuladaAt),
      descripcion: `Anulación de venta ${corto(venta.id)}${venta.cliente ? ` · ${venta.cliente}` : ""}`,
      branchId: venta.branchId,
      lineas: revertir(lineasAnuladas.get(venta.id)!.lineas),
    });

  // Movimientos de cuenta corriente sin venta: cobros (con plata) y ajustes.
  // Los de una venta o su anulación y los de una nota de crédito ya están en
  // esos asientos.
  const cuentaCorriente = await tx.$queryRaw<
    {
      id: string;
      tipo: "DEBIT" | "CREDIT";
      medio: string | null;
      importe: bigint;
      fecha: Date;
      branchId: string;
      cliente: string;
      allocations: Prisma.JsonValue;
      registerId: string | null;
    }[]
  >`
    SELECT cam.id, cam.type::text AS tipo, cam."paymentMethod"::text AS medio,
      cam."amountMinor" AS importe, cam."createdAt" AS fecha, cam."branchId",
      c.name AS cliente, cam.allocations, cs."cashRegisterId" AS "registerId"
    FROM "CustomerAccountMovement" cam
    JOIN "Customer" c ON c.id = cam."customerId"
    LEFT JOIN "CashSession" cs ON cs.id = cam."cashSessionId"
    WHERE cam."organizationId" = ${org}::uuid AND cam."saleId" IS NULL
      AND cam."createdAt" >= ${desde} AND cam."createdAt" < ${hasta}
      AND coalesce(cam.allocations->>'kind', '') <> ${KIND_SALDO_A_FAVOR}
      AND NOT EXISTS (SELECT 1 FROM "CustomerReturn" r
        WHERE r."organizationId" = ${org}::uuid AND r.id = cam."clientOperationId")`;
  for (const movimiento of cuentaCorriente) {
    const conPlata =
      movimiento.tipo === "CREDIT" &&
      movimiento.medio !== null &&
      movimiento.medio !== "ACCOUNT";
    if (conPlata) {
      const pagos = partesDelRecibo(movimiento)
        .filter((parte) => parte.medio !== "ACCOUNT" && parte.importe > 0n)
        .map((parte) => ({
          cuenta: dinero.deMedio(parte.medio, movimiento.registerId),
          importeMinor: parte.importe,
        }));
      if (!pagos.length) continue;
      documentos.push({
        origenTipo: "COBRO_CUENTA",
        origenId: movimiento.id,
        fecha: civil(movimiento.fecha),
        descripcion: `Cobro de cuenta corriente · ${movimiento.cliente}`,
        branchId: movimiento.branchId,
        lineas: asientoDeCobro(pagos),
      });
    } else
      documentos.push({
        origenTipo: "AJUSTE_CUENTA",
        origenId: movimiento.id,
        fecha: civil(movimiento.fecha),
        descripcion: `${movimiento.tipo === "DEBIT" ? "Deuda cargada" : "Crédito"} en cuenta corriente · ${movimiento.cliente}`,
        branchId: movimiento.branchId,
        lineas: asientoDeAjusteDeCuenta(movimiento.tipo, movimiento.importe),
      });
  }

  // Notas de crédito.
  const notas = await tx.$queryRaw<
    {
      id: string;
      total: bigint;
      reintegro: bigint | null;
      medio: string | null;
      registerId: string | null;
      fecha: Date;
      branchId: string;
      cliente: string | null;
      costoRepuesto: bigint;
    }[]
  >`
    SELECT r.id, r."totalMinor" AS total, r."refundMinor" AS reintegro,
      r."refundMethod"::text AS medio, cs."cashRegisterId" AS "registerId",
      r."createdAt" AS fecha, r."branchId", c.name AS cliente,
      coalesce((SELECT sum(ri.quantity * pl."unitCostMinor") FROM "CustomerReturnItem" ri
        JOIN "SaleItem" si ON si.id = ri."saleItemId"
        JOIN "ProductLot" pl ON pl.id = si."lotId"
        WHERE ri."customerReturnId" = r.id AND ri.restocked AND pl."unitCostMinor" > 0), 0)::bigint
        AS "costoRepuesto"
    FROM "CustomerReturn" r JOIN "Sale" s ON s.id = r."saleId"
    LEFT JOIN "Customer" c ON c.id = s."customerId"
    LEFT JOIN "CashSession" cs ON cs.id = r."cashSessionId"
    WHERE r."organizationId" = ${org}::uuid AND r."totalMinor" > 0
      AND r."createdAt" >= ${desde} AND r."createdAt" < ${hasta}`;
  for (const nota of notas) {
    const enPlata =
      nota.reintegro &&
      nota.reintegro > 0n &&
      nota.medio &&
      nota.medio !== "ACCOUNT"
        ? {
            cuenta: dinero.deMedio(nota.medio, nota.registerId),
            importeMinor: nota.reintegro,
          }
        : null;
    documentos.push({
      origenTipo: "DEVOLUCION",
      origenId: nota.id,
      fecha: civil(nota.fecha),
      descripcion: `Nota de crédito ${corto(nota.id)}${nota.cliente ? ` · ${nota.cliente}` : ""}`,
      branchId: nota.branchId,
      lineas: asientoDeDevolucion({
        totalMinor: nota.total,
        reintegro: enPlata,
        costoRepuestoMinor: nota.costoRepuesto,
      }),
    });
  }

  // Facturas de proveedores, por su fecha de emisión.
  const facturas = await tx.$queryRaw<
    {
      id: string;
      fecha: Date;
      importe: bigint;
      branchId: string;
      proveedor: string;
      tipoDoc: string;
      punto: string;
      numero: string;
    }[]
  >`
    SELECT i.id, i."issuedOn" AS fecha, i."amountMinor" AS importe, i."branchId",
      s.name AS proveedor, i."documentType" AS "tipoDoc", i."pointOfSale" AS punto,
      i."documentNumber" AS numero
    FROM "SupplierPayableInvoice" i JOIN "Supplier" s ON s.id = i."supplierId"
    WHERE i."organizationId" = ${org}::uuid AND i."amountMinor" > 0
      AND i."issuedOn" >= ${rango.primerDia}::date AND i."issuedOn" <= ${rango.ultimoDia}::date`;
  for (const factura of facturas)
    documentos.push({
      origenTipo: "FACTURA_PROVEEDOR",
      origenId: factura.id,
      fecha: factura.fecha.toISOString().slice(0, 10),
      descripcion: `Factura ${factura.punto}-${factura.numero} · ${factura.proveedor}`,
      branchId: factura.branchId,
      lineas: asientoDeFacturaProveedor(factura.importe),
    });

  // Notas de crédito de proveedores (SISTEMA-163): sólo las recibidas que
  // bajan la deuda; el asiento es el de la factura al revés. Si se anula, se
  // revierte en el período de la anulación.
  const notasProveedor = await tx.$queryRaw<
    {
      id: string;
      fecha: Date;
      importe: bigint;
      anuladaAt: Date | null;
      branchId: string;
      proveedor: string;
      punto: string | null;
      numero: string | null;
    }[]
  >`
    SELECT n.id, n."issuedOn" AS fecha, n."amountMinor" AS importe,
      n."voidedAt" AS "anuladaAt", n."branchId", s.name AS proveedor,
      n."pointOfSale" AS punto, n."documentNumber" AS numero
    FROM "SupplierCreditNote" n
    JOIN "SupplierPayableInvoice" i ON i.id = n."invoiceId"
    JOIN "Supplier" s ON s.id = i."supplierId"
    WHERE n."organizationId" = ${org}::uuid AND n.status = 'RECEIVED'
      AND n."appliesToBalance"
      AND ((n."issuedOn" >= ${rango.primerDia}::date AND n."issuedOn" <= ${rango.ultimoDia}::date)
        OR (n."voidedAt" >= ${desde} AND n."voidedAt" < ${hasta}))`;
  for (const nota of notasProveedor) {
    const lineas = revertir(asientoDeFacturaProveedor(nota.importe));
    const fechaNota = nota.fecha.toISOString().slice(0, 10);
    const numero = nota.numero
      ? ` ${nota.punto ? `${nota.punto}-` : ""}${nota.numero}`
      : "";
    if (fechaNota >= rango.primerDia && fechaNota <= rango.ultimoDia)
      documentos.push({
        origenTipo: "NOTA_CREDITO_PROVEEDOR",
        origenId: nota.id,
        fecha: fechaNota,
        descripcion: `Nota de crédito${numero} · ${nota.proveedor}`,
        branchId: nota.branchId,
        lineas,
      });
    if (nota.anuladaAt && nota.anuladaAt >= desde && nota.anuladaAt < hasta)
      documentos.push({
        origenTipo: "ANULACION_NC_PROVEEDOR",
        origenId: nota.id,
        fecha: civil(nota.anuladaAt),
        descripcion: `Anulación de nota de crédito${numero} · ${nota.proveedor}`,
        branchId: nota.branchId,
        lineas: revertir(lineas),
      });
  }

  // Pagos a proveedores (por su fecha de pago) y sus anulaciones.
  const pagosProveedor = await tx.$queryRaw<
    {
      id: string;
      fecha: Date;
      importe: bigint;
      medio: string;
      cuentaId: string | null;
      anuladoAt: Date | null;
      branchId: string;
      proveedor: string;
    }[]
  >`
    SELECT p.id, p."paidOn" AS fecha, p."amountMinor" AS importe, p.method AS medio,
      p."cuentaTesoreriaId" AS "cuentaId", p."voidedAt" AS "anuladoAt", p."branchId",
      s.name AS proveedor
    FROM "SupplierPayablePayment" p
    JOIN "SupplierPayableInvoice" i ON i.id = p."invoiceId"
    JOIN "Supplier" s ON s.id = i."supplierId"
    WHERE p."organizationId" = ${org}::uuid
      AND ((p."paidOn" >= ${rango.primerDia}::date AND p."paidOn" <= ${rango.ultimoDia}::date)
        OR (p."voidedAt" >= ${desde} AND p."voidedAt" < ${hasta}))`;
  for (const pago of pagosProveedor) {
    const cuenta = pago.cuentaId
      ? dinero.deTesoreria(pago.cuentaId)
      : dinero.deMedio(pago.medio, null, true);
    const lineas = asientoDePagoProveedor(cuenta, pago.importe);
    const fechaPago = pago.fecha.toISOString().slice(0, 10);
    if (fechaPago >= rango.primerDia && fechaPago <= rango.ultimoDia)
      documentos.push({
        origenTipo: "PAGO_PROVEEDOR",
        origenId: pago.id,
        fecha: fechaPago,
        descripcion: `Pago a ${pago.proveedor} · ${NOMBRE_MEDIO[pago.medio] ?? pago.medio}`,
        branchId: pago.branchId,
        lineas,
      });
    if (pago.anuladoAt && pago.anuladoAt >= desde && pago.anuladoAt < hasta)
      documentos.push({
        origenTipo: "ANULACION_PAGO_PROVEEDOR",
        origenId: pago.id,
        fecha: civil(pago.anuladoAt),
        descripcion: `Anulación del pago a ${pago.proveedor}`,
        branchId: pago.branchId,
        lineas: revertir(lineas),
      });
  }

  documentos.push(...(await documentosEntreEmpresas(tx, org, rango)));
  documentos.push(...(await documentosDeStock(tx, org, rango)));

  // Ingresos y egresos manuales de las cajas. Los automáticos (vueltos,
  // cobros, devoluciones, pagos y Tesorería) van en el asiento de su documento.
  const movimientosCaja = await tx.$queryRaw<
    {
      id: string;
      tipo: "IN" | "OUT";
      importe: bigint;
      motivo: string;
      fecha: Date;
      registerId: string;
      branchId: string;
      caja: string;
    }[]
  >`
    SELECT cm.id, cm.type::text AS tipo, cm."amountMinor" AS importe, cm.reason AS motivo,
      cm."createdAt" AS fecha, cr.id AS "registerId", cr."branchId", cr.name AS caja
    FROM "CashMovement" cm
    JOIN "CashSession" cs ON cs.id = cm."cashSessionId"
    JOIN "CashRegister" cr ON cr.id = cs."cashRegisterId"
    JOIN "Branch" b ON b.id = cr."branchId"
    WHERE b."organizationId" = ${org}::uuid
      AND cm."createdAt" >= ${desde} AND cm."createdAt" < ${hasta}`;
  for (const movimiento of movimientosCaja) {
    if (cashMovementCategory(movimiento.motivo) !== "MANUAL") continue;
    documentos.push({
      origenTipo: "MOVIMIENTO_CAJA",
      origenId: movimiento.id,
      fecha: civil(movimiento.fecha),
      descripcion:
        `${movimiento.tipo === "IN" ? "Ingreso" : "Egreso"} de ${movimiento.caja}: ${movimiento.motivo}`.slice(
          0,
          300,
        ),
      branchId: movimiento.branchId,
      lineas: asientoDeMovimientoDeCaja(
        dinero.deCaja(movimiento.registerId),
        movimiento.tipo,
        movimiento.importe,
      ),
    });
  }

  // Diferencias de los cierres de caja.
  const cierres = await tx.$queryRaw<
    {
      id: string;
      fecha: Date;
      diferencia: bigint;
      registerId: string;
      branchId: string;
      caja: string;
    }[]
  >`
    SELECT cs.id, cs."closedAt" AS fecha, cr.id AS "registerId", cr."branchId", cr.name AS caja,
      (cs."closingAmountMinor" - (a.after->>'expectedAmountMinor')::bigint) AS diferencia
    FROM "CashSession" cs
    JOIN "CashRegister" cr ON cr.id = cs."cashRegisterId"
    JOIN "Branch" b ON b.id = cr."branchId"
    JOIN LATERAL (SELECT al.after FROM "AuditLog" al WHERE al."entityType" = 'CASH_SESSION'
      AND al."entityId" = cs.id AND al.action = 'CLOSED'
      ORDER BY al."createdAt" DESC LIMIT 1) a ON true
    WHERE b."organizationId" = ${org}::uuid
      AND cs."closedAt" >= ${desde} AND cs."closedAt" < ${hasta}
      AND cs."closingAmountMinor" IS NOT NULL AND a.after ? 'expectedAmountMinor'
      AND cs."closingAmountMinor" <> (a.after->>'expectedAmountMinor')::bigint`;
  for (const cierre of cierres)
    documentos.push({
      origenTipo: "DIFERENCIA_CAJA",
      origenId: cierre.id,
      fecha: civil(cierre.fecha),
      descripcion: `${cierre.diferencia < 0n ? "Faltante" : "Sobrante"} en el cierre de ${cierre.caja}`,
      branchId: cierre.branchId,
      lineas: asientoDeDiferenciaDeCaja(
        dinero.deCaja(cierre.registerId),
        cierre.diferencia,
      ),
    });

  // Operaciones de Tesorería.
  const operaciones = await tx.operacionTesoreria.findMany({
    where: { organizationId: org, fecha: { gte: desde, lt: hasta } },
    include: {
      movimientos: {
        select: { cuentaId: true, importeMinor: true, branchId: true },
      },
    },
  });
  for (const operacion of operaciones)
    documentos.push({
      origenTipo: "TESORERIA",
      origenId: operacion.id,
      fecha: civil(operacion.fecha),
      descripcion: operacion.descripcion,
      branchId: operacion.movimientos[0]?.branchId ?? null,
      lineas: asientoDeOperacion({
        tipo: operacion.tipo,
        movimientos: operacion.movimientos.map((movimiento) => ({
          cuenta: dinero.deTesoreria(movimiento.cuentaId),
          importeMinor: movimiento.importeMinor,
        })),
        comisionMinor: operacion.comisionMinor,
        retencionesMinor: operacion.retencionesMinor,
        contrapartida: operacion.cuentaContableId
          ? { id: operacion.cuentaContableId }
          : null,
      }),
    });

  // Lo que descontó Mercado Pago de cada cobro (SISTEMA-179): el primer
  // movimiento se abre en comisión, cuotas y retenciones; los ajustes, a
  // comisiones.
  const liquidacionesMp = await tx.$queryRaw<
    {
      id: string;
      cuentaId: string;
      importe: bigint;
      fecha: Date;
      branchId: string | null;
      descripcion: string;
      clave: string;
      comision: bigint | null;
      cuotas: bigint | null;
      retenciones: bigint | null;
    }[]
  >`
    SELECT m.id, m."cuentaId", m."importeMinor" AS importe, m.fecha,
      m."branchId", m.descripcion, m.clave,
      l."comisionMinor" AS comision, l."costoCuotasMinor" AS cuotas,
      l."retencionesMinor" AS retenciones
    FROM "MovimientoTesoreria" m
    LEFT JOIN "MercadoPagoLiquidacion" l ON l.id = m."origenId"
    WHERE m."organizationId" = ${org}::uuid AND m."origenTipo" = 'MP_LIQUIDACION'
      AND m.fecha >= ${desde} AND m.fecha < ${hasta}`;
  for (const movimiento of liquidacionesMp)
    documentos.push({
      origenTipo: "LIQUIDACION_MP",
      origenId: movimiento.id,
      fecha: civil(movimiento.fecha),
      descripcion: movimiento.descripcion,
      branchId: movimiento.branchId,
      lineas: asientoDeLiquidacionMp({
        cuenta: dinero.deTesoreria(movimiento.cuentaId),
        importeMinor: movimiento.importe,
        desglose:
          movimiento.clave === "" && movimiento.comision !== null
            ? {
                comisionMinor: movimiento.comision,
                costoCuotasMinor: movimiento.cuotas ?? 0n,
                retencionesMinor: movimiento.retenciones ?? 0n,
              }
            : null,
      }),
    });

  // Cobros de preventa entregados sin venta: son la venta de ese pedido.
  const preventa = await tx.$queryRaw<
    {
      id: string;
      medio: string;
      importe: bigint;
      fecha: Date;
      branchId: string;
      numero: number;
      cliente: string | null;
    }[]
  >`
    SELECT pp.id, pp.method::text AS medio, pp."amountMinor" AS importe,
      pp."createdAt" AS fecha, o."branchId", o.number AS numero, c.name AS cliente
    FROM "PreventaPayment" pp JOIN "PreventaOrder" o ON o.id = pp."orderId"
    LEFT JOIN "Customer" c ON c.id = o."customerId"
    WHERE pp."organizationId" = ${org}::uuid AND o."saleId" IS NULL
      AND pp.method <> 'ACCOUNT' AND pp."amountMinor" > 0
      AND pp."createdAt" >= ${desde} AND pp."createdAt" < ${hasta}`;
  for (const cobro of preventa)
    documentos.push({
      origenTipo: "COBRO_PREVENTA",
      origenId: cobro.id,
      fecha: civil(cobro.fecha),
      descripcion: `Cobro de preventa · Pedido ${cobro.numero}${cobro.cliente ? ` · ${cobro.cliente}` : ""}`,
      branchId: cobro.branchId,
      lineas: consolidar([
        debe(dinero.deMedio(cobro.medio, null, true), cobro.importe),
        haber({ sistema: "VENTAS" }, cobro.importe),
      ]),
    });

  documentos.push(...(await documentosFiscales(tx, org, rango)));

  return documentos.filter((documento) => documento.lineas.length >= 2);
}

/**
 * Mercadería que pasó entre empresas del mismo dueño (SISTEMA-203), al costo
 * con que salió. Cada una anota su punta el día en que se recibió: mientras
 * está en camino sigue siendo de la que envía, que todavía puede cancelarla.
 */
async function documentosEntreEmpresas(
  tx: Tx,
  org: string,
  rango: { desde: Date; hasta: Date },
): Promise<DocumentoContable[]> {
  const recibidas = await tx.$queryRaw<
    {
      id: string;
      envia: boolean;
      otraId: string;
      branchId: string;
      fecha: Date;
      comprobante: string | null;
      costo: bigint;
    }[]
  >`
    SELECT t.id, p.envia, t."receivedAt" AS fecha, t.comprobante,
      CASE WHEN p.envia THEN t."destinationOrganizationId" ELSE t."organizationId" END AS "otraId",
      CASE WHEN p.envia THEN t."sourceBranchId" ELSE t."destinationBranchId" END AS "branchId",
      sum(i.quantity * i."unitCostMinor")::bigint AS costo
    FROM "Transfer" t JOIN "TransferItem" i ON i."transferId" = t.id
    CROSS JOIN LATERAL (SELECT t."organizationId" = ${org}::uuid AS envia) p
    WHERE t.status = 'RECEIVED' AND t."destinationOrganizationId" IS NOT NULL
      AND (t."organizationId" = ${org}::uuid OR t."destinationOrganizationId" = ${org}::uuid)
      AND t."receivedAt" >= ${rango.desde} AND t."receivedAt" < ${rango.hasta}
    GROUP BY t.id, p.envia HAVING sum(i.quantity * i."unitCostMinor") > 0`;
  if (!recibidas.length) return [];
  const nombres = new Map(
    (
      await tx.organization.findMany({
        where: { id: { in: [...new Set(recibidas.map((r) => r.otraId))] } },
        select: { id: true, name: true, ticketHeader: true },
      })
    ).map((empresa) => [empresa.id, nombreDeEmpresa(empresa)]),
  );
  return recibidas.map((r) => ({
    origenTipo: "TRANSFERENCIA_EMPRESAS",
    origenId: r.id,
    fecha: fechaCivilArgentina(r.fecha),
    descripcion: `Mercadería ${r.envia ? "enviada a" : "recibida de"} ${nombres.get(r.otraId)}${r.comprobante ? ` · ${r.comprobante}` : ""}`,
    branchId: r.branchId,
    lineas: asientoEntreEmpresas(r.envia ? "ENVIA" : "RECIBE", r.costo),
  }));
}

/**
 * Ajustes de stock hechos a mano (SISTEMA-217), al costo del lote: las bajas
 * por rotura, vencimiento o faltante, y las correcciones que las reponen. Lo
 * que se suma con un costo cargado es mercadería que entra, como un ingreso:
 * su asiento es el de la factura del proveedor.
 */
async function documentosDeStock(
  tx: Tx,
  org: string,
  rango: { desde: Date; hasta: Date },
): Promise<DocumentoContable[]> {
  const ajustes = await tx.$queryRaw<
    {
      id: string;
      branchId: string;
      fecha: Date;
      producto: string;
      cantidad: number;
      costo: bigint;
    }[]
  >`
    SELECT m.id, m."branchId", m."occurredAt" AS fecha, p.name AS producto,
      m.quantity AS cantidad, (m.quantity * pl."unitCostMinor")::bigint AS costo
    FROM "InventoryMovement" m
    JOIN "Product" p ON p.id = m."productId"
    JOIN "ProductLot" pl ON pl.id = m."lotId"
    WHERE m."organizationId" = ${org}::uuid
      AND m.type IN ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT')
      AND m."referenceType" = ANY(${[...AJUSTES_MANUALES]}::text[])
      AND (m.quantity < 0 OR m."unitCostMinor" IS NULL)
      AND pl."unitCostMinor" > 0
      AND m."occurredAt" >= ${rango.desde} AND m."occurredAt" < ${rango.hasta}`;
  return ajustes.map((ajuste) => ({
    origenTipo: "AJUSTE_STOCK",
    origenId: ajuste.id,
    fecha: fechaCivilArgentina(ajuste.fecha),
    descripcion: `${ajuste.cantidad < 0 ? "Baja" : "Suma"} de stock: ${Math.abs(ajuste.cantidad)} un. de ${ajuste.producto}`,
    branchId: ajuste.branchId,
    lineas: asientoDeAjusteDeStock(ajuste.costo),
  }));
}

/**
 * Impuestos del mes según la condición de la farmacia. Los mensuales (IVA,
 * ingresos brutos, cuota del monotributo) sólo con el mes terminado, así no
 * quedan con medio mes; el IVA de cada compra, apenas se carga.
 */
async function documentosFiscales(
  tx: Tx,
  org: string,
  rango: { desde: Date; hasta: Date; primerDia: string; ultimoDia: string },
): Promise<DocumentoContable[]> {
  const config = await tx.finanzasConfig.findUnique({
    where: { organizationId: org },
  });
  if (!config) return [];
  const documentos: DocumentoContable[] = [];
  const periodo = rango.primerDia.slice(0, 7);
  const ri = config.condicionFiscal === "RESPONSABLE_INSCRIPTO";

  if (ri) {
    const ivaCompras = await tx.$queryRaw<
      {
        id: string;
        fecha: Date;
        branchId: string;
        proveedor: string;
        punto: string;
        numero: string;
        iva: bigint;
        percepcionIva: bigint;
        percepcionIibb: bigint;
      }[]
    >`
      SELECT i.id, i."issuedOn" AS fecha, i."branchId", s.name AS proveedor,
        i."pointOfSale" AS punto, i."documentNumber" AS numero, ic."ivaMinor" AS iva,
        ic."percepcionIvaMinor" AS "percepcionIva", ic."percepcionIibbMinor" AS "percepcionIibb"
      FROM "IvaCompra" ic JOIN "SupplierPayableInvoice" i ON i.id = ic."invoiceId"
      JOIN "Supplier" s ON s.id = i."supplierId"
      WHERE ic."organizationId" = ${org}::uuid
        AND i."issuedOn" >= ${rango.primerDia}::date AND i."issuedOn" <= ${rango.ultimoDia}::date`;
    for (const compra of ivaCompras)
      documentos.push({
        origenTipo: "IVA_COMPRA",
        origenId: compra.id,
        fecha: compra.fecha.toISOString().slice(0, 10),
        descripcion: `IVA de la factura ${compra.punto}-${compra.numero} · ${compra.proveedor}`,
        branchId: compra.branchId,
        lineas: asientoDeIvaCompra({
          ivaMinor: compra.iva,
          percepcionIvaMinor: compra.percepcionIva,
          percepcionIibbMinor: compra.percepcionIibb,
        }),
      });
  }

  if (rango.ultimoDia >= fechaCivilArgentina(new Date())) return documentos;
  const datos = await datosFiscalesDelMes(tx, org, rango);
  const mensual = (
    tipo: OrigenAsiento,
    descripcion: string,
    lineas: LineaAsiento[],
  ) =>
    documentos.push({
      origenTipo: tipo,
      origenId: idDelMes(org, tipo, periodo),
      fecha: rango.ultimoDia,
      descripcion: `${descripcion} · ${periodo}`,
      branchId: null,
      lineas,
    });

  if (ri) {
    mensual(
      "IVA_VENTAS",
      "IVA débito fiscal de las ventas",
      asientoDeIvaVentas({
        debitoVentasMinor: datos.debitoVentasMinor,
        debitoDevolucionesMinor: datos.debitoDevolucionesMinor,
      }),
    );
    // El saldo a favor que viene es el de la cuenta al empezar el mes.
    const [saldo] = await tx.$queryRaw<{ saldo: bigint }[]>`
      SELECT coalesce(sum(l."debeMinor" - l."haberMinor"), 0)::bigint AS saldo
      FROM "AsientoLinea" l JOIN "AsientoContable" a ON a.id = l."asientoId"
      JOIN "CuentaContable" c ON c.id = l."cuentaId"
      WHERE a."organizationId" = ${org}::uuid AND c.sistema = 'IVA_SALDO_A_FAVOR'
        AND a.fecha < ${rango.primerDia}::date`;
    mensual(
      "LIQUIDACION_IVA",
      "Liquidación de IVA",
      asientoDeLiquidacionIva({
        debitoMinor: datos.debitoVentasMinor - datos.debitoDevolucionesMinor,
        creditoMinor: datos.creditoMinor,
        percepcionesMinor: datos.percepcionIvaMinor,
        saldoAFavorAnteriorMinor: saldo && saldo.saldo > 0n ? saldo.saldo : 0n,
      }),
    );
  } else if (config.categoriaMonotributo) {
    const escala = await escalaMonotributo(tx, org, "soloLectura");
    const categoria = escala.find(
      (item) => item.categoria === config.categoriaMonotributo,
    );
    if (categoria)
      mensual(
        "MONOTRIBUTO",
        `Cuota del monotributo, categoría ${categoria.categoria}`,
        asientoDeMonotributo(categoria.cuotaMinor),
      );
  }

  if (config.alicuotaIibbBp) {
    // Base: las ventas del mes; el responsable inscripto, sin el IVA.
    const base = ri
      ? datos.ventasNetasMinor -
        (datos.debitoVentasMinor - datos.debitoDevolucionesMinor)
      : datos.ventasNetasMinor;
    mensual(
      "IIBB",
      "Ingresos brutos",
      asientoDeIibb(impuestoIibb(base, config.alicuotaIibbBp)),
    );
  }
  return documentos;
}
