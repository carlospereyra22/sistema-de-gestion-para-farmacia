import type { PaymentMethod, Prisma } from "@prisma/client";
import { nombreDelTipo } from "@gestion/fiscal";

import { esSaldoAFavor, readAllocations } from "../accounts/item-allocations";
import { readReceiptPayments } from "../accounts/receipt-payments";
import {
  composicionDeSaldos,
  type AplicacionDeCuenta,
  type ItemDeCuenta,
} from "./composicion-saldos";
import {
  esAjusteDeCuenta,
  tipoDeMovimiento,
  type TipoDeMovimiento,
} from "./movimiento-cuenta";

/**
 * "Mi cuenta" del catálogo online (SISTEMA-124, viene de DRO-21 de la
 * droguería): lo que el cliente ve de su cuenta corriente en la farmacia. Sale
 * de los mismos saldos de Cuentas corrientes (que siguen siendo la autoridad);
 * acá sólo se arma la vista del cliente.
 *
 * Nunca se devuelven las notas internas de los movimientos (las escribe la
 * farmacia para sí), ni quién los cargó, ni la caja.
 */

/** Movimientos que se muestran como mucho (los más nuevos). */
export const MOVIMIENTOS_DEL_PORTAL = 300;
/** Pagos que se muestran como mucho (los más nuevos). */
export const PAGOS_DEL_PORTAL = 100;
/** Días antes del vencimiento en que un comprobante se marca "vence pronto". */
export const DIAS_VENCE_PRONTO = 7;

export type MovimientoDeCuenta = {
  id: string;
  type: "DEBIT" | "CREDIT";
  amountMinor: bigint;
  createdAt: Date;
  paymentMethod: PaymentMethod | null;
  saleId: string | null;
  allocations: Prisma.JsonValue | null;
};

export type ComprobanteDeVenta = {
  saleId: string;
  date: Date | null;
  dueDate: Date | null;
  /**
   * Farmacias no emite remitos: queda siempre null (la vista es la misma que
   * la de la droguería).
   */
  remito: string | null;
  remitoAnulado: boolean;
  /** Pedido de la venta; `pedidoId` sólo si lo hizo este usuario del portal. */
  pedidoNumero: number | null;
  pedidoId: string | null;
  /** "Factura A 00003-00000012", si se facturó en ARCA. */
  factura: string | null;
  /** No es una compra: es un cargo sumado a una factura (SISTEMA-207). */
  notaDeDebito?: boolean;
};

export type EstadoComprobante = "VENCIDO" | "VENCE_PRONTO" | "AL_DIA";

const MEDIOS: Record<string, string> = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  CARD: "Tarjeta",
  ACCOUNT: "Cuenta corriente",
  MERCADO_PAGO: "Mercado Pago",
  MODO: "MODO",
  OTHER: "Otro",
};

/** Hoy en Argentina (AAAA-MM-DD). */
export const hoyEnArgentina = (ahora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);

/** "Factura A 00003-00000012" o "Nota de débito B 00003-00000001". */
export function nombreDeFactura(
  voucherType: number,
  punto: number,
  numero: number,
) {
  return `${nombreDelTipo(voucherType)} ${String(punto).padStart(5, "0")}-${String(numero).padStart(8, "0")}`;
}

export const medio = (metodo: string | null) =>
  metodo ? (MEDIOS[metodo] ?? "Otro") : null;

/** Días corridos entre dos fechas civiles (AAAA-MM-DD). */
export function diasEntre(desde: string, hasta: string) {
  const a = Date.UTC(
    Number(desde.slice(0, 4)),
    Number(desde.slice(5, 7)) - 1,
    Number(desde.slice(8, 10)),
  );
  const b = Date.UTC(
    Number(hasta.slice(0, 4)),
    Number(hasta.slice(5, 7)) - 1,
    Number(hasta.slice(8, 10)),
  );
  return Math.round((b - a) / 86_400_000);
}

/**
 * Vencido: el vencimiento ya pasó (el mismo día todavía no vence). Vence
 * pronto: faltan {@link DIAS_VENCE_PRONTO} días o menos.
 */
export function estadoDelComprobante(
  vence: string | null,
  hoy: string,
): { estado: EstadoComprobante; dias: number | null } {
  if (!vence) return { estado: "AL_DIA", dias: null };
  const dias = diasEntre(hoy, vence);
  return {
    estado:
      dias < 0
        ? "VENCIDO"
        : dias <= DIAS_VENCE_PRONTO
          ? "VENCE_PRONTO"
          : "AL_DIA",
    dias,
  };
}

export function nombreDelComprobante(c: ComprobanteDeVenta | undefined) {
  if (!c) return "Comprobante";
  if (c.remito)
    return `Remito ${c.remito}${c.remitoAnulado ? " (anulado)" : ""}`;
  if (c.notaDeDebito)
    return c.factura ?? `Nota de débito ${c.saleId.slice(0, 8).toUpperCase()}`;
  // Facturada: la venta y su factura (SISTEMA-129); el enlace abre la factura.
  if (c.factura)
    return `Venta ${c.saleId.slice(0, 8).toUpperCase()} · ${c.factura}`;
  return `Venta ${c.saleId.slice(0, 8).toUpperCase()}`;
}

/**
 * Qué se puede abrir de un comprobante en el catálogo (SISTEMA-124): el remito
 * (su foto fija) y la factura de ARCA, si los tiene.
 */
export function documentosDe(c: ComprobanteDeVenta | undefined) {
  return c
    ? {
        saleId: c.saleId,
        remito: Boolean(c.remito),
        factura: Boolean(c.factura),
        // El comprobante interno de la venta, siempre (SISTEMA-129).
        interno: true,
      }
    : null;
}

const CONCEPTOS: Record<TipoDeMovimiento, string> = {
  VENTA: "Compra",
  COBRO: "Pago",
  DEVOLUCION: "Devolución",
  AJUSTE: "Ajuste de cuenta",
};

export function cuentaDelPortal(entrada: {
  movimientos: readonly MovimientoDeCuenta[];
  items: readonly ItemDeCuenta[];
  comprobantes: readonly ComprobanteDeVenta[];
  hoy: string;
  limiteMinor: bigint | null;
  plazoDias: number | null;
  /** Sin tope de pagos y movimientos (para buscar un recibo viejo). */
  completa?: boolean;
}) {
  const { hoy } = entrada;
  const comprobanteDe = new Map(entrada.comprobantes.map((c) => [c.saleId, c]));
  const ventaDeItem = new Map(
    entrada.items.map((i) => [i.saleItemId, i.saleId]),
  );
  const ordenados = [...entrada.movimientos].sort(
    (a, b) =>
      a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  );

  // --- Movimientos con el saldo después de cada uno -----------------------
  let saldo = 0n;
  const movimientos = ordenados.map((m) => {
    saldo += m.type === "DEBIT" ? m.amountMinor : -m.amountMinor;
    const comprobante = m.saleId ? comprobanteDe.get(m.saleId) : undefined;
    const tipo = tipoDeMovimiento({
      type: m.type,
      saleId: m.saleId,
      allocations: m.allocations,
    });
    return {
      id: m.id,
      fecha: m.createdAt.toISOString(),
      tipo,
      concepto:
        tipo === "VENTA" && comprobante?.notaDeDebito
          ? "Nota de débito"
          : CONCEPTOS[tipo],
      comprobante:
        tipo === "COBRO"
          ? "Recibo"
          : m.saleId
            ? nombreDelComprobante(comprobante)
            : tipo === "DEVOLUCION"
              ? "Nota de crédito"
              : "Ajuste",
      factura:
        comprobante?.factura && comprobante.remito ? comprobante.factura : null,
      documentos: tipo === "COBRO" ? null : documentosDe(comprobante),
      /** El pago abre su recibo (SISTEMA-124). */
      reciboId: tipo === "COBRO" ? m.id : null,
      debeMinor: m.type === "DEBIT" ? m.amountMinor.toString() : null,
      haberMinor: m.type === "CREDIT" ? m.amountMinor.toString() : null,
      saldoMinor: saldo.toString(),
    };
  });

  // --- Pagos: cobros con su recibo y los comprobantes que cancelaron ------
  const cobros = ordenados.filter(
    (m) =>
      m.type === "CREDIT" &&
      !m.saleId &&
      !esAjusteDeCuenta(m.allocations) &&
      !esSaldoAFavor(m.allocations),
  );
  // El saldo de la cuenta después de cada pago (va en el recibo).
  const saldoDe = new Map(movimientos.map((m) => [m.id, m.saldoMinor]));
  const pagos = cobros
    .map((m) => {
      const porVenta = new Map<string, bigint>();
      for (const item of readAllocations(m.allocations)) {
        const saleId = ventaDeItem.get(item.saleItemId);
        if (!saleId) continue;
        porVenta.set(
          saleId,
          (porVenta.get(saleId) ?? 0n) + BigInt(item.amountMinor),
        );
      }
      const partes = readReceiptPayments(m.allocations);
      return {
        id: m.id,
        fecha: m.createdAt.toISOString(),
        // Farmacias no numera los recibos de cobro.
        recibo: null as string | null,
        importeMinor: m.amountMinor.toString(),
        saldoDespuesMinor: saldoDe.get(m.id) ?? null,
        medios: partes?.length
          ? partes.map((p) => ({
              medio: medio(p.method) ?? "Otro",
              importeMinor: String(p.amountMinor),
            }))
          : [
              {
                medio: medio(m.paymentMethod) ?? "Otro",
                importeMinor: m.amountMinor.toString(),
              },
            ],
        aplicadoA: [...porVenta].map(([saleId, importe]) => ({
          comprobante: nombreDelComprobante(comprobanteDe.get(saleId)),
          documentos: documentosDe(comprobanteDe.get(saleId)),
          importeMinor: importe.toString(),
        })),
      };
    })
    .reverse()
    .slice(0, entrada.completa ? undefined : PAGOS_DEL_PORTAL);

  // --- Comprobantes con saldo (composición de saldos) ---------------------
  const aplicaciones: AplicacionDeCuenta[] = ordenados
    .filter((m) => m.type === "CREDIT" && !m.saleId)
    .map((m) => ({
      movementId: m.id,
      kind: esAjusteDeCuenta(m.allocations)
        ? "AJUSTE"
        : esSaldoAFavor(m.allocations)
          ? "DEVOLUCION"
          : "COBRO",
      receiptNumber: null,
      createdAt: m.createdAt,
      items: readAllocations(m.allocations),
    }));
  const filas = composicionDeSaldos(
    [...entrada.items],
    entrada.comprobantes.map((c) => ({
      saleId: c.saleId,
      date: c.date,
      dueDate: c.dueDate,
      remitoNumber: c.remito,
      orderNumber: c.pedidoNumero,
    })),
    aplicaciones,
  );
  let vencido = 0n;
  let vencidos = 0;
  let porPagar = 0n;
  const pendientes = filas
    .map((fila) => {
      const c = comprobanteDe.get(fila.saleId);
      const { estado, dias } = estadoDelComprobante(fila.dueDate, hoy);
      const pendiente = BigInt(fila.pendingMinor);
      porPagar += pendiente;
      if (estado === "VENCIDO") {
        vencido += pendiente;
        vencidos += 1;
      }
      return {
        saleId: fila.saleId,
        comprobante: nombreDelComprobante(c),
        factura: c?.factura && c.remito ? c.factura : null,
        documentos: documentosDe(c),
        pedido:
          c?.pedidoNumero != null
            ? { numero: c.pedidoNumero, id: c.pedidoId }
            : null,
        fecha: fila.date,
        vence: fila.dueDate,
        estado,
        dias,
        totalMinor: fila.debitMinor,
        pagadoMinor: (BigInt(fila.debitMinor) - pendiente).toString(),
        saldoMinor: fila.pendingMinor,
      };
    })
    // Lo que vence antes, primero; sin vencimiento, al final.
    .sort(
      (a, b) =>
        (a.vence ?? "9999").localeCompare(b.vence ?? "9999") ||
        (a.fecha ?? "").localeCompare(b.fecha ?? ""),
    );

  const disponible =
    entrada.limiteMinor && entrada.limiteMinor > 0n
      ? entrada.limiteMinor > saldo
        ? entrada.limiteMinor - saldo
        : 0n
      : null;
  const ultimo = cobros[cobros.length - 1];

  return {
    saldoMinor: saldo.toString(),
    porPagarMinor: porPagar.toString(),
    vencidoMinor: vencido.toString(),
    comprobantesVencidos: vencidos,
    limiteMinor:
      entrada.limiteMinor && entrada.limiteMinor > 0n
        ? entrada.limiteMinor.toString()
        : null,
    disponibleMinor: disponible?.toString() ?? null,
    plazoDias: entrada.plazoDias,
    ultimoPago: ultimo
      ? {
          fecha: ultimo.createdAt.toISOString(),
          importeMinor: ultimo.amountMinor.toString(),
        }
      : null,
    pendientes,
    pagos,
    movimientos: movimientos
      .reverse()
      .slice(0, entrada.completa ? undefined : MOVIMIENTOS_DEL_PORTAL),
    movimientosTotales: movimientos.length,
  };
}

export type CuentaDelPortal = ReturnType<typeof cuentaDelPortal>;
