import { Prisma } from "@prisma/client";
import { cashMovementCategory } from "../cash/cash-movement-category";
import { SALDO_A_FAVOR } from "../accounts/item-allocations";
import {
  CUENTA_POR_DEFECTO,
  NOMBRE_MEDIO,
  rolDeMedio,
  tipoDeMovimientoDeCaja,
  type Rol,
  type TipoMovimiento,
} from "./tesoreria-reglas";

/**
 * Tesorería no se mete en Ventas, Caja ni Cuentas corrientes (SISTEMA-151):
 * copia lo que esos módulos ya registraron a la cuenta que corresponde en ese
 * momento. Cada copia lleva su origen (`origenTipo`, `origenId`, `clave`) y la
 * clave única impide copiarla dos veces, así que se puede correr siempre: al
 * consultar Tesorería y antes de generar asientos. Corre con un bloqueo por
 * farmacia para que dos consultas a la vez no creen la misma cuenta.
 */

type Tx = Prisma.TransactionClient;

export async function bloquearFinanzas(tx: Tx, organizationId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`finanzas:${organizationId}`}))`;
}

/** Fila de configuración: la crea la primera vez con "desde ahora". */
export async function configFinanzas(tx: Tx, organizationId: string) {
  const existente = await tx.finanzasConfig.findUnique({
    where: { organizationId },
  });
  if (existente) return existente;
  return tx.finanzasConfig.create({
    data: { organizationId, tesoreriaDesde: new Date() },
  });
}

/** Cuentas de Tesorería de cajas y medios, creadas cuando hacen falta. */
export class CuentasDeTesoreria {
  private readonly porCaja = new Map<string, string>();
  private readonly porRol = new Map<Rol, string>();
  constructor(
    private readonly tx: Tx,
    private readonly organizationId: string,
  ) {}

  async deCaja(cashRegisterId: string): Promise<string> {
    const previa = this.porCaja.get(cashRegisterId);
    if (previa) return previa;
    let cuenta = await this.tx.cuentaTesoreria.findUnique({
      where: { cashRegisterId },
      select: { id: true },
    });
    if (!cuenta) {
      const caja = await this.tx.cashRegister.findUniqueOrThrow({
        where: { id: cashRegisterId },
        select: { name: true, branchId: true },
      });
      cuenta = await this.tx.cuentaTesoreria.create({
        data: {
          organizationId: this.organizationId,
          tipo: "CAJA",
          nombre: caja.name.slice(0, 80),
          branchId: caja.branchId,
          cashRegisterId,
        },
        select: { id: true },
      });
    }
    this.porCaja.set(cashRegisterId, cuenta.id);
    return cuenta.id;
  }

  async deRol(rol: Rol): Promise<string> {
    const previa = this.porRol.get(rol);
    if (previa) return previa;
    let cuenta = await this.tx.cuentaTesoreria.findUnique({
      where: {
        organizationId_rol: { organizationId: this.organizationId, rol },
      },
      select: { id: true },
    });
    if (!cuenta) {
      const defecto = CUENTA_POR_DEFECTO[rol];
      cuenta = await this.tx.cuentaTesoreria.create({
        data: {
          organizationId: this.organizationId,
          tipo: defecto.tipo,
          nombre: defecto.nombre,
          detalle: defecto.detalle,
          rol,
        },
        select: { id: true },
      });
    }
    this.porRol.set(rol, cuenta.id);
    return cuenta.id;
  }
}

type NuevoMovimiento = Prisma.MovimientoTesoreriaCreateManyInput;

const corto = (id: string) => id.slice(0, 8).toUpperCase();

/**
 * Copia a Tesorería todo lo que falta desde `tesoreriaDesde`. Devuelve cuántos
 * movimientos agregó. Debe correr dentro de una transacción con
 * `bloquearFinanzas` tomado.
 */
export async function sincronizarTesoreria(
  tx: Tx,
  organizationId: string,
): Promise<number> {
  const { tesoreriaDesde: desde } = await configFinanzas(tx, organizationId);
  const cuentas = new CuentasDeTesoreria(tx, organizationId);
  const nuevos: NuevoMovimiento[] = [];
  const org = organizationId;
  const falta = (tipo: string, columna: Prisma.Sql, clave: string) =>
    Prisma.sql`NOT EXISTS (SELECT 1 FROM "MovimientoTesoreria" m
      WHERE m."organizationId" = ${org}::uuid AND m."origenTipo" = ${tipo}
        AND m."origenId" = ${columna} AND m.clave = ${clave})`;

  // Cada caja activa tiene su cuenta y siempre están Tarjetas, Banco y la
  // billetera, aunque todavía no tengan movimientos.
  const cajas = await tx.$queryRaw<{ id: string }[]>`
    SELECT cr.id FROM "CashRegister" cr JOIN "Branch" b ON b.id = cr."branchId"
    WHERE b."organizationId" = ${org}::uuid AND cr.active AND b."deletedAt" IS NULL`;
  for (const caja of cajas) await cuentas.deCaja(caja.id);
  for (const rol of ["TRANSFERENCIA", "MERCADO_PAGO", "TARJETAS"] as const)
    await cuentas.deRol(rol);

  // 1. Cobros de ventas. El efectivo cuenta si entró a una caja; el cobrado
  // sin caja entra cuando se incorpora (movimiento de caja, punto 3).
  const pagos = await tx.$queryRaw<
    {
      id: string;
      medio: string;
      importe: bigint;
      fecha: Date;
      registerId: string | null;
      branchId: string;
      saleId: string;
      cliente: string | null;
      anulada: boolean;
      anuladaAt: Date | null;
      copiado: boolean;
    }[]
  >`
    SELECT sp.id, sp.method::text AS medio, sp."amountMinor" AS importe,
      sp."createdAt" AS fecha, cs."cashRegisterId" AS "registerId",
      s."branchId", s.id AS "saleId", c.name AS cliente,
      s.status = 'CANCELLED' AS anulada,
      (SELECT max(a."createdAt") FROM "AuditLog" a WHERE a."entityType" = 'SALE'
        AND a."entityId" = s.id AND a.action = 'CANCELLED') AS "anuladaAt",
      NOT ${falta("SALE_PAYMENT", Prisma.sql`sp.id`, "")} AS copiado
    FROM "SalePayment" sp
    JOIN "Sale" s ON s.id = sp."saleId"
    LEFT JOIN "CashSession" cs ON cs.id = sp."cashSessionId"
    LEFT JOIN "Customer" c ON c.id = s."customerId"
    WHERE s."organizationId" = ${org}::uuid AND sp."createdAt" >= ${desde}
      AND s.status IN ('COMPLETED', 'CANCELLED')
      AND sp.method <> 'ACCOUNT'
      AND NOT (sp.method = 'CASH' AND sp."cashSessionId" IS NULL)
      AND (${falta("SALE_PAYMENT", Prisma.sql`sp.id`, "")}
        OR (s.status = 'CANCELLED'
          AND ${falta("SALE_PAYMENT", Prisma.sql`sp.id`, "ANULACION")}))`;
  for (const pago of pagos) {
    const cuentaId =
      pago.medio === "CASH" && pago.registerId
        ? await cuentas.deCaja(pago.registerId)
        : await cuentas.deRol(rolDeMedio(pago.medio)!);
    const base = {
      organizationId: org,
      branchId: pago.branchId,
      cuentaId,
      contraparte: pago.cliente?.slice(0, 160) ?? null,
      origenTipo: "SALE_PAYMENT",
      origenId: pago.id,
    };
    if (!pago.copiado)
      nuevos.push({
        ...base,
        fecha: pago.fecha,
        importeMinor: pago.importe,
        tipo: "VENTA" satisfies TipoMovimiento,
        descripcion: `Venta ${corto(pago.saleId)} · ${NOMBRE_MEDIO[pago.medio] ?? pago.medio}`,
        clave: "",
      });
    // Anular la venta deja sin efecto el cobro (como en el esperado de Caja).
    if (pago.anulada)
      nuevos.push({
        ...base,
        fecha: pago.anuladaAt ?? new Date(),
        importeMinor: -pago.importe,
        tipo: "ANULACION" satisfies TipoMovimiento,
        descripcion: `Anulación de venta ${corto(pago.saleId)} · ${NOMBRE_MEDIO[pago.medio] ?? pago.medio}`,
        clave: "ANULACION",
      });
  }

  // 2. Cobros de cuenta corriente con tarjeta, transferencia u otro medio. El
  // efectivo ya está en Caja (punto 3).
  const recibos = await tx.$queryRaw<
    {
      id: string;
      medio: string | null;
      importe: bigint;
      fecha: Date;
      branchId: string;
      cliente: string;
      allocations: Prisma.JsonValue;
    }[]
  >`
    SELECT cam.id, cam."paymentMethod"::text AS medio, cam."amountMinor" AS importe,
      cam."createdAt" AS fecha, cam."branchId", c.name AS cliente, cam.allocations
    FROM "CustomerAccountMovement" cam JOIN "Customer" c ON c.id = cam."customerId"
    WHERE cam."organizationId" = ${org}::uuid AND cam."createdAt" >= ${desde}
      AND cam.type = 'CREDIT' AND cam."saleId" IS NULL
      AND cam."paymentMethod" IS NOT NULL AND cam."paymentMethod" <> 'ACCOUNT'
      AND NOT EXISTS (SELECT 1 FROM "MovimientoTesoreria" m
        WHERE m."organizationId" = ${org}::uuid AND m."origenTipo" = 'ACCOUNT_RECEIPT'
          AND m."origenId" = cam.id)`;
  for (const recibo of recibos)
    for (const parte of partesDelRecibo(recibo)) {
      if (parte.medio === "CASH" || parte.medio === "ACCOUNT") continue;
      const rol = rolDeMedio(parte.medio);
      if (!rol || parte.importe <= 0n) continue;
      nuevos.push({
        organizationId: org,
        branchId: recibo.branchId,
        cuentaId: await cuentas.deRol(rol),
        fecha: recibo.fecha,
        importeMinor: parte.importe,
        tipo: "COBRO",
        descripcion: `Cobro de cuenta corriente · ${NOMBRE_MEDIO[parte.medio] ?? parte.medio}`,
        contraparte: recibo.cliente.slice(0, 160),
        origenTipo: "ACCOUNT_RECEIPT",
        origenId: recibo.id,
        clave: parte.medio,
      });
    }

  // 3. Todo lo que entró o salió de una caja de Caja: vueltos, cobros de
  // cuenta corriente, cobros incorporados, devoluciones, egresos e ingresos.
  const deCaja = await tx.$queryRaw<
    {
      id: string;
      tipo: "IN" | "OUT";
      importe: bigint;
      motivo: string;
      fecha: Date;
      registerId: string;
      branchId: string;
    }[]
  >`
    SELECT cm.id, cm.type::text AS tipo, cm."amountMinor" AS importe,
      cm.reason AS motivo, cm."createdAt" AS fecha, cr.id AS "registerId", cr."branchId"
    FROM "CashMovement" cm
    JOIN "CashSession" cs ON cs.id = cm."cashSessionId"
    JOIN "CashRegister" cr ON cr.id = cs."cashRegisterId"
    JOIN "Branch" b ON b.id = cr."branchId"
    WHERE b."organizationId" = ${org}::uuid AND cm."createdAt" >= ${desde}
      AND ${falta("CASH_MOVEMENT", Prisma.sql`cm.id`, "")}`;
  for (const movimiento of deCaja)
    nuevos.push({
      organizationId: org,
      branchId: movimiento.branchId,
      cuentaId: await cuentas.deCaja(movimiento.registerId),
      fecha: movimiento.fecha,
      importeMinor:
        movimiento.tipo === "IN" ? movimiento.importe : -movimiento.importe,
      tipo: tipoDeMovimientoDeCaja(cashMovementCategory(movimiento.motivo)),
      descripcion: movimiento.motivo.slice(0, 300) || "Movimiento de caja",
      origenTipo: "CASH_MOVEMENT",
      origenId: movimiento.id,
      clave: "",
    });

  // 4. Diferencia de cada cierre (contado menos esperado), en su caja.
  const cierres = await tx.$queryRaw<
    {
      id: string;
      registerId: string;
      branchId: string;
      fecha: Date;
      diferencia: bigint;
    }[]
  >`
    SELECT cs.id, cr.id AS "registerId", cr."branchId", cs."closedAt" AS fecha,
      (cs."closingAmountMinor" - (a.after->>'expectedAmountMinor')::bigint) AS diferencia
    FROM "CashSession" cs
    JOIN "CashRegister" cr ON cr.id = cs."cashRegisterId"
    JOIN "Branch" b ON b.id = cr."branchId"
    JOIN LATERAL (SELECT al.after FROM "AuditLog" al WHERE al."entityType" = 'CASH_SESSION'
      AND al."entityId" = cs.id AND al.action = 'CLOSED'
      ORDER BY al."createdAt" DESC LIMIT 1) a ON true
    WHERE b."organizationId" = ${org}::uuid AND cs."closedAt" >= ${desde}
      AND cs."closingAmountMinor" IS NOT NULL
      AND a.after ? 'expectedAmountMinor'
      AND cs."closingAmountMinor" <> (a.after->>'expectedAmountMinor')::bigint
      AND ${falta("CASH_CLOSURE", Prisma.sql`cs.id`, "DIFERENCIA")}`;
  for (const cierre of cierres)
    nuevos.push({
      organizationId: org,
      branchId: cierre.branchId,
      cuentaId: await cuentas.deCaja(cierre.registerId),
      fecha: cierre.fecha,
      importeMinor: cierre.diferencia,
      tipo: "DIFERENCIA_CAJA",
      descripcion:
        cierre.diferencia < 0n
          ? "Faltante en el cierre de caja"
          : "Sobrante en el cierre de caja",
      origenTipo: "CASH_CLOSURE",
      origenId: cierre.id,
      clave: "DIFERENCIA",
    });

  // 5. Notas de crédito devueltas con tarjeta, transferencia o Mercado Pago
  // (el efectivo sale de la caja, punto 3).
  const devoluciones = await tx.$queryRaw<
    {
      id: string;
      medio: string;
      importe: bigint;
      fecha: Date;
      branchId: string;
      cliente: string | null;
    }[]
  >`
    SELECT cr.id, cr."refundMethod"::text AS medio, cr."refundMinor" AS importe,
      cr."createdAt" AS fecha, cr."branchId", c.name AS cliente
    FROM "CustomerReturn" cr JOIN "Sale" s ON s.id = cr."saleId"
    LEFT JOIN "Customer" c ON c.id = s."customerId"
    WHERE cr."organizationId" = ${org}::uuid AND cr."createdAt" >= ${desde}
      AND cr."refundMinor" > 0 AND cr."refundMethod" IS NOT NULL
      AND cr."refundMethod" NOT IN ('CASH', 'ACCOUNT')
      AND ${falta("CUSTOMER_RETURN", Prisma.sql`cr.id`, "")}`;
  for (const devolucion of devoluciones) {
    const rol = rolDeMedio(devolucion.medio);
    if (!rol) continue;
    nuevos.push({
      organizationId: org,
      branchId: devolucion.branchId,
      cuentaId: await cuentas.deRol(rol),
      fecha: devolucion.fecha,
      importeMinor: -devolucion.importe,
      tipo: "DEVOLUCION",
      descripcion: `Nota de crédito ${corto(devolucion.id)} · ${NOMBRE_MEDIO[devolucion.medio] ?? devolucion.medio}`,
      contraparte: devolucion.cliente?.slice(0, 160) ?? null,
      origenTipo: "CUSTOMER_RETURN",
      origenId: devolucion.id,
      clave: "",
    });
  }

  // 6. Pagos a proveedores (y su anulación). Los que salieron de una caja ya
  // están como movimiento de caja (punto 3).
  const pagosProveedor = await tx.$queryRaw<
    {
      id: string;
      medio: string;
      importe: bigint;
      fecha: Date;
      anuladoAt: Date | null;
      cuentaId: string | null;
      cuentaTipo: string | null;
      branchId: string;
      proveedor: string;
      copiado: boolean;
    }[]
  >`
    SELECT p.id, p.method AS medio, p."amountMinor" AS importe, p."createdAt" AS fecha,
      p."voidedAt" AS "anuladoAt", p."cuentaTesoreriaId" AS "cuentaId",
      ct.tipo AS "cuentaTipo", p."branchId", s.name AS proveedor,
      NOT ${falta("SUPPLIER_PAYMENT", Prisma.sql`p.id`, "")} AS copiado
    FROM "SupplierPayablePayment" p
    JOIN "SupplierPayableInvoice" i ON i.id = p."invoiceId"
    JOIN "Supplier" s ON s.id = i."supplierId"
    LEFT JOIN "CuentaTesoreria" ct ON ct.id = p."cuentaTesoreriaId"
    WHERE p."organizationId" = ${org}::uuid AND p."createdAt" >= ${desde}
      AND (ct.tipo IS NULL OR ct.tipo <> 'CAJA')
      AND (${falta("SUPPLIER_PAYMENT", Prisma.sql`p.id`, "")}
        OR (p."voidedAt" IS NOT NULL
          AND ${falta("SUPPLIER_PAYMENT", Prisma.sql`p.id`, "ANULACION")}))`;
  for (const pago of pagosProveedor) {
    const rol = rolDeMedio(pago.medio) ?? "OTROS";
    const base = {
      organizationId: org,
      branchId: pago.branchId,
      cuentaId: pago.cuentaId ?? (await cuentas.deRol(rol)),
      tipo: "PAGO_PROVEEDOR" satisfies TipoMovimiento,
      contraparte: pago.proveedor.slice(0, 160),
      origenTipo: "SUPPLIER_PAYMENT",
      origenId: pago.id,
    };
    if (!pago.copiado)
      nuevos.push({
        ...base,
        fecha: pago.fecha,
        importeMinor: -pago.importe,
        descripcion: `Pago a proveedor · ${NOMBRE_MEDIO[pago.medio] ?? pago.medio}`,
        clave: "",
      });
    if (pago.anuladoAt)
      nuevos.push({
        ...base,
        fecha: pago.anuladoAt,
        importeMinor: pago.importe,
        descripcion: "Anulación de pago a proveedor",
        clave: "ANULACION",
      });
  }

  // 7. Cobros de preventa entregados sin venta (la entrega que registra la
  // venta ya está en el punto 1).
  const preventa = await tx.$queryRaw<
    {
      id: string;
      medio: string;
      importe: bigint;
      fecha: Date;
      branchId: string;
      numero: number | null;
      cliente: string | null;
    }[]
  >`
    SELECT pp.id, pp.method::text AS medio, pp."amountMinor" AS importe,
      pp."createdAt" AS fecha, o."branchId", o.number AS numero, c.name AS cliente
    FROM "PreventaPayment" pp
    JOIN "PreventaOrder" o ON o.id = pp."orderId"
    LEFT JOIN "Customer" c ON c.id = o."customerId"
    WHERE pp."organizationId" = ${org}::uuid AND pp."createdAt" >= ${desde}
      AND o."saleId" IS NULL AND pp.method <> 'ACCOUNT'
      AND ${falta("PREVENTA_PAYMENT", Prisma.sql`pp.id`, "")}`;
  for (const cobro of preventa) {
    const rol = rolDeMedio(cobro.medio);
    if (!rol) continue;
    nuevos.push({
      organizationId: org,
      branchId: cobro.branchId,
      cuentaId: await cuentas.deRol(rol),
      fecha: cobro.fecha,
      importeMinor: cobro.importe,
      tipo: "COBRO",
      descripcion: `Cobro de preventa${cobro.numero ? ` · Pedido ${cobro.numero}` : ""} · ${NOMBRE_MEDIO[cobro.medio] ?? cobro.medio}`,
      contraparte: cobro.cliente?.slice(0, 160) ?? null,
      origenTipo: "PREVENTA_PAYMENT",
      origenId: cobro.id,
      clave: "",
    });
  }

  // 8. Lo que descuenta Mercado Pago de cada cobro (SISTEMA-179): comisión,
  // costo de cuotas sin interés y retenciones, de la cuenta de Mercado Pago,
  // cuando el cobro ya es una venta (su plata ya entró por el punto 1). Si
  // después cambia (una devolución le devuelve la comisión), se ajusta la
  // diferencia con otro movimiento: nunca se reescribe el anterior.
  const liquidaciones = await tx.$queryRaw<
    {
      id: string;
      costo: bigint;
      fecha: Date;
      branchId: string;
      saleId: string;
      copiado: bigint;
      copias: number;
    }[]
  >`
    SELECT l.id,
      (l."comisionMinor" + l."costoCuotasMinor" + l."retencionesMinor") AS costo,
      l."pagadoAt" AS fecha, s."branchId", s.id AS "saleId",
      COALESCE((SELECT -SUM(m."importeMinor") FROM "MovimientoTesoreria" m
        WHERE m."organizationId" = ${org}::uuid AND m."origenTipo" = 'MP_LIQUIDACION'
          AND m."origenId" = l.id), 0)::bigint AS copiado,
      (SELECT COUNT(*) FROM "MovimientoTesoreria" m
        WHERE m."organizationId" = ${org}::uuid AND m."origenTipo" = 'MP_LIQUIDACION'
          AND m."origenId" = l.id)::int AS copias
    FROM "MercadoPagoLiquidacion" l
    LEFT JOIN "MercadoPagoCobro" c ON l.origen = 'QR' AND c.id = l."cobroId"
    LEFT JOIN "CatalogPayment" p ON l.origen = 'CATALOGO' AND p.id = l."cobroId"
    JOIN "Sale" s ON s.id = COALESCE(c."saleId", p."saleId")
    WHERE l."organizationId" = ${org}::uuid AND l."pagadoAt" >= ${desde}`;
  for (const l of liquidaciones) {
    const diferencia = l.costo - l.copiado;
    if (diferencia === 0n) continue;
    nuevos.push({
      organizationId: org,
      branchId: l.branchId,
      cuentaId: await cuentas.deRol("MERCADO_PAGO"),
      fecha: l.copias ? new Date() : l.fecha,
      importeMinor: -diferencia,
      tipo: "COSTOS_MP" satisfies TipoMovimiento,
      descripcion: l.copias
        ? `Ajuste de comisiones de Mercado Pago · Venta ${corto(l.saleId)}`
        : `Comisión y retenciones de Mercado Pago · Venta ${corto(l.saleId)}`,
      contraparte: "Mercado Pago",
      origenTipo: "MP_LIQUIDACION",
      origenId: l.id,
      clave: l.copias ? `AJUSTE-${l.copias}` : "",
    });
  }

  const validos = nuevos.filter((movimiento) => movimiento.importeMinor !== 0n);
  if (!validos.length) return 0;
  const { count } = await tx.movimientoTesoreria.createMany({
    data: validos,
    skipDuplicates: true,
  });
  return count;
}

/** Partes de un recibo: el desglose de un cobro mixto o el único medio. */
export function partesDelRecibo(recibo: {
  medio: string | null;
  importe: bigint;
  allocations: Prisma.JsonValue;
}): { medio: string; importe: bigint }[] {
  const datos = recibo.allocations;
  if (
    datos &&
    typeof datos === "object" &&
    !Array.isArray(datos) &&
    datos.kind === "MIXED_RECEIPT" &&
    Array.isArray(datos.payments)
  )
    return datos.payments.flatMap((parte) => {
      if (!parte || typeof parte !== "object" || Array.isArray(parte))
        return [];
      const medio = typeof parte.method === "string" ? parte.method : null;
      const importe =
        typeof parte.amountMinor === "number" ||
        typeof parte.amountMinor === "string"
          ? BigInt(parte.amountMinor)
          : null;
      return medio && importe !== null ? [{ medio, importe }] : [];
    });
  return recibo.medio ? [{ medio: recibo.medio, importe: recibo.importe }] : [];
}

/** Notas de crédito: sus créditos en cuenta corriente no son ajustes. */
export const KIND_SALDO_A_FAVOR = SALDO_A_FAVOR;
