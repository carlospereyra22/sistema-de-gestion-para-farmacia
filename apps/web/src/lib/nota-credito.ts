import type { ThermalTicket } from "@gestion/contracts";
import { letraDelTipo } from "@gestion/fiscal";
import type { FiscalTrial, NotaCredito, NotasCreditoVenta } from "./api";

// Vista previa de la nota de crédito (SISTEMA-110). El servidor calcula los
// importes de verdad; esto sólo muestra cuánto se va a devolver.

type Renglon = NotasCreditoVenta["items"][number];

/**
 * Importe de devolver `cantidad` unidades de un renglón, con el descuento de la
 * venta prorrateado por acumulado (igual que el servidor).
 */
export function importeRenglon(item: Renglon, cantidad: number): bigint {
  if (cantidad <= 0 || item.quantity <= 0) return 0n;
  const vendidas = BigInt(item.quantity);
  const previo = BigInt(item.quantity - item.available);
  const neto =
    BigInt(item.unitPriceMinor) * vendidas - BigInt(item.discountMinor);
  return (
    (neto * (previo + BigInt(cantidad))) / vendidas - (neto * previo) / vendidas
  );
}

/** Cantidad elegida por renglón de la venta. */
export type Seleccion = Record<string, number>;

/** Toda la venta: lo que queda sin devolver de cada renglón. */
export function todaLaVenta(items: Renglon[]): Seleccion {
  return Object.fromEntries(
    items
      .filter((item) => item.available > 0)
      .map((item) => [item.id, item.available]),
  );
}

export function totalSeleccion(items: Renglon[], seleccion: Seleccion) {
  return items.reduce(
    (total, item) => total + importeRenglon(item, seleccion[item.id] ?? 0),
    0n,
  );
}

/**
 * Renglones a pedir. "Vuelve al stock" se elige para toda la nota y se aplica
 * a lo que se puede reponer (no a conceptos ni a renglones sin lote).
 */
export function renglonesPedido(
  items: Renglon[],
  seleccion: Seleccion,
  alStock: boolean,
) {
  return items.flatMap((item) => {
    const cantidad = Math.min(seleccion[item.id] ?? 0, item.available);
    if (cantidad <= 0) return [];
    return [
      {
        saleItemId: item.id,
        quantity: cantidad,
        reponer: alStock && item.puedeReponer,
      },
    ];
  });
}

const METODOS_DEVOLUCION = [
  { value: "CASH", label: "Efectivo" },
  { value: "CARD", label: "Tarjeta" },
  { value: "TRANSFER", label: "Transferencia" },
  { value: "MERCADO_PAGO", label: "Mercado Pago" },
] as const;

/** Quién cobró online y puede devolver solo la plata, o null (SISTEMA-225). */
export function vuelvePor(
  datos: Pick<NotasCreditoVenta, "vuelvePor" | "mercadoPagoMinor">,
): NonNullable<NotasCreditoVenta["vuelvePor"]> | null {
  if (datos.vuelvePor !== undefined) return datos.vuelvePor;
  // Una API anterior sólo informa Mercado Pago.
  return BigInt(datos.mercadoPagoMinor ?? "0") > 0n
    ? {
        proveedor: "MERCADO_PAGO",
        nombre: "Mercado Pago",
        disponibleMinor: datos.mercadoPagoMinor!,
      }
    : null;
}

/** En qué se puede devolver la plata de esta venta. */
export function opcionesDeDevolucion(
  datos: Pick<
    NotasCreditoVenta,
    "vuelvePor" | "mercadoPagoMinor" | "tieneCliente"
  >,
): { value: string; label: string }[] {
  const cobro = vuelvePor(datos);
  return [
    ...METODOS_DEVOLUCION.filter(({ value }) => value !== "MERCADO_PAGO"),
    // Por donde se cobró, sólo si queda algo para devolver.
    ...(cobro ? [{ value: cobro.proveedor, label: cobro.nombre }] : []),
    // Sólo con un cliente registrado en la venta.
    ...(datos.tieneCliente
      ? [{ value: "SALDO_A_FAVOR", label: "Saldo a favor" }]
      : []),
  ];
}

/** Cómo volvió la plata: quien la cobró online o el medio elegido. */
export function metodoDevolucion(
  nota: Pick<NotaCredito, "refundMethod" | "devueltoPor">,
) {
  if (nota.devueltoPor) return nota.devueltoPor;
  const method = nota.refundMethod;
  return (
    METODOS_DEVOLUCION.find((metodo) => metodo.value === method)?.label ??
    "Sin devolución en plata"
  );
}

/** Estado del comprobante fiscal de la nota, en palabras. */
export function estadoFiscal(fiscal: FiscalTrial): {
  texto: string;
  tono: "bien" | "atencion" | "error";
} {
  switch (fiscal.status) {
    case "AUTHORIZED":
      return { texto: "Autorizada por ARCA", tono: "bien" };
    case "REJECTED":
      return { texto: "Rechazada por ARCA", tono: "error" };
    case "QUEUED":
      return { texto: "En cola para ARCA", tono: "atencion" };
    case "REVIEW":
      return { texto: "En revisión del encargado", tono: "error" };
    default:
      return { texto: "Esperando respuesta de ARCA", tono: "atencion" };
  }
}

/** La nota lleva la letra de su factura. */
export function tituloTipo(tipo: NotasCreditoVenta["tipo"], letra: string) {
  if (tipo === "INTERNA") return "Nota de crédito interna";
  const nota = `Nota de crédito ${letra}`.trim();
  return tipo === "FACTURA_PRUEBA" ? `${nota} · prueba` : nota;
}

/** Ticket de una nota interna, con el encabezado del comprobante de la venta. */
export function ticketNotaInterna(
  nota: NotaCredito,
  venta: ThermalTicket,
): ThermalTicket {
  return {
    kind: "credit",
    id: nota.id,
    number: nota.id.slice(0, 8).toUpperCase(),
    date: nota.createdAt,
    store: venta.store,
    branch: venta.branch,
    cashier: venta.cashier,
    customer: venta.customer,
    items: nota.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPriceMinor: (
        BigInt(item.amountMinor) / BigInt(Math.max(1, item.quantity))
      ).toString(),
      amountMinor: item.amountMinor,
    })),
    totalMinor: nota.totalMinor,
    payments: [
      ...(BigInt(nota.refundMinor) > 0n
        ? [
            {
              method: nota.refundMethod ?? "CASH",
              amountMinor: nota.refundMinor,
            },
          ]
        : []),
      ...(BigInt(nota.accountMinor) > 0n
        ? [{ method: "ACCOUNT", amountMinor: nota.accountMinor }]
        : []),
    ],
    note: `Comprobante de la venta #${venta.number} · Motivo: ${nota.reason}`,
  };
}

/** Número que se muestra: el de ARCA si ya lo tiene, si no el interno. */
export function comprobanteNota(nota: NotaCredito) {
  const codigo = nota.id.slice(0, 8).toUpperCase();
  if (!nota.fiscal) return { texto: "Nota interna", codigo, prueba: false };
  const prueba = nota.fiscal.environment === "HOMOLOGATION";
  const tipo = `NC ${letraDelTipo(nota.fiscal.voucherType)}`;
  return {
    // Hasta que ARCA autoriza, el número reservado puede cambiar.
    texto:
      nota.fiscal.number && nota.fiscal.status === "AUTHORIZED"
        ? `${tipo} ${String(nota.fiscal.point).padStart(5, "0")}-${String(nota.fiscal.number).padStart(8, "0")}`
        : `${tipo} · sin número`,
    codigo,
    prueba,
  };
}

export type TonoEstado = "bien" | "atencion" | "error" | "neutro";

/** Estado corto para la tabla. */
export function estadoNota(nota: NotaCredito): {
  texto: string;
  tono: TonoEstado;
} {
  if (!nota.fiscal) return { texto: "Interna", tono: "neutro" };
  switch (nota.fiscal.status) {
    case "AUTHORIZED":
      return { texto: "Autorizada", tono: "bien" };
    case "REJECTED":
      return { texto: "Rechazada", tono: "error" };
    case "QUEUED":
      return { texto: "En cola", tono: "atencion" };
    case "REVIEW":
      return { texto: "En revisión", tono: "error" };
    default:
      return { texto: "Esperando ARCA", tono: "atencion" };
  }
}

/** Cómo se devolvió: plata, cuenta corriente o las dos. */
export function resumenDevolucion(nota: NotaCredito) {
  const partes = [
    ...(BigInt(nota.refundMinor) > 0n ? [metodoDevolucion(nota)] : []),
    ...(BigInt(nota.accountMinor) > 0n ? ["Cuenta corriente"] : []),
  ];
  return partes.join(" + ") || "—";
}

/** Unidades devueltas y qué pasó con la mercadería. */
export function mercaderiaNota(nota: NotaCredito) {
  const unidades = nota.items.reduce((total, item) => total + item.quantity, 0);
  const repuestas = nota.items
    .filter((item) => item.restocked)
    .reduce((total, item) => total + item.quantity, 0);
  return {
    unidades,
    texto:
      repuestas === 0
        ? "Quedó apartada"
        : repuestas === unidades
          ? "Volvió al stock"
          : `${repuestas} volvieron al stock`,
  };
}

/**
 * Opciones del filtro de cliente de los historiales: Todos, Público general y
 * los clientes por nombre.
 */
export function opcionesClientes(clientes: { id: string; name: string }[]) {
  return [
    { value: "", label: "Todos" },
    { value: "SIN_CLIENTE", label: "Público general" },
    ...[...clientes]
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
      .map((cliente) => ({ value: cliente.id, label: cliente.name })),
  ];
}
