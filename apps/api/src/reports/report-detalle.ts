import type {
  ReportCustomerChange,
  ReportPaymentBehaviour,
  ReportSupplierPrices,
} from "@gestion/contracts";
import { changePct } from "./report-math";
import { daysBetween } from "./report-tab-helpers";

/**
 * Cuentas puras del detalle de Reportes (SISTEMA-137, de DRO-48): cuánto se tarda
 * en pagar, qué proveedor dejó más barato un producto, cuánto stock sobra y qué
 * clientes cambiaron sus compras. Las consultas están en `report-detalle-data`.
 */

/** Copia de un objeto sin una clave auxiliar (la que se usó para ordenar). */
export function sinClave<T extends object, K extends keyof T>(
  objeto: T,
  clave: K,
): Omit<T, K> {
  const copia = { ...objeto };
  delete copia[clave];
  return copia;
}

/** Parte de un pago imputada a una deuda (venta a cuenta o cuota de factura). */
export type PorcionPagada = {
  amount: bigint;
  /** Días entre la venta/factura y el pago. */
  days: number;
  /** Plazo acordado (vencimiento − emisión); null sin vencimiento. */
  agreedDays: number | null;
  /** null sin vencimiento: no cuenta para "a término". */
  late: boolean | null;
};

export type Deuda = { at: string; amount: bigint; dueOn: string | null };
export type Credito = { at: string; amount: bigint; isPayment: boolean };

/**
 * Imputa los créditos de un cliente a sus ventas a cuenta de la más vieja a la
 * más nueva (FIFO, igual que la antigüedad de la deuda). Devuelve sólo las
 * porciones de los cobros (créditos con medio de pago) hechos entre `from` y
 * `to`; las anulaciones y notas de crédito bajan la deuda pero no son cobros.
 * Las fechas son civiles (YYYY-MM-DD).
 */
export function imputarCobros(
  deudas: readonly Deuda[],
  creditos: readonly Credito[],
  from: string,
  to: string,
): PorcionPagada[] {
  const pendientes = [...deudas]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((deuda) => ({ ...deuda, left: deuda.amount }));
  const porciones: PorcionPagada[] = [];
  let index = 0;
  for (const credito of [...creditos].sort((a, b) =>
    a.at.localeCompare(b.at),
  )) {
    let resto = credito.amount;
    while (resto > 0n && index < pendientes.length) {
      const deuda = pendientes[index]!;
      // Un pago adelantado salda la venta siguiente con 0 días.
      const parte = deuda.left < resto ? deuda.left : resto;
      deuda.left -= parte;
      resto -= parte;
      if (credito.isPayment && credito.at >= from && credito.at <= to)
        porciones.push({
          amount: parte,
          days: Math.max(0, daysBetween(deuda.at, credito.at)),
          agreedDays: deuda.dueOn
            ? Math.max(0, daysBetween(deuda.at, deuda.dueOn))
            : null,
          late: deuda.dueOn ? credito.at > deuda.dueOn : null,
        });
      if (deuda.left <= 0n) index += 1;
    }
  }
  return porciones;
}

/** Promedio ponderado por importe, con un decimal. */
function ponderado(
  porciones: readonly { amount: bigint; value: number }[],
): number | null {
  let base = 0n;
  let suma = 0n;
  for (const porcion of porciones) {
    if (porcion.amount <= 0n) continue;
    base += porcion.amount;
    suma += porcion.amount * BigInt(Math.round(porcion.value * 10));
  }
  return base === 0n ? null : Number(suma / base) / 10;
}

function resumen(porciones: readonly PorcionPagada[]) {
  const paid = porciones.reduce((sum, p) => sum + p.amount, 0n);
  const conVencimiento = porciones.filter((p) => p.late !== null);
  const base = conVencimiento.reduce((sum, p) => sum + p.amount, 0n);
  const late = conVencimiento
    .filter((p) => p.late)
    .reduce((sum, p) => sum + p.amount, 0n);
  return {
    paidMinor: paid.toString(),
    averageDays: ponderado(
      porciones.map((p) => ({ amount: p.amount, value: p.days })),
    ),
    agreedDays: ponderado(
      conVencimiento.map((p) => ({
        amount: p.amount,
        value: p.agreedDays ?? 0,
      })),
    ),
    onTimePct: base === 0n ? null : Number(((base - late) * 1000n) / base) / 10,
    lateMinor: late.toString(),
    paid,
  };
}

/** Comportamiento de pago general y de cada parte (hasta 30, por importe). */
export function comportamientoDePago(
  partes: readonly {
    id: string;
    name: string;
    porciones: readonly PorcionPagada[];
  }[],
): ReportPaymentBehaviour {
  const general = sinClave(
    resumen(partes.flatMap((parte) => parte.porciones)),
    "paid",
  );
  return {
    ...general,
    rows: partes
      .map((parte) => ({
        id: parte.id,
        name: parte.name,
        ...resumen(parte.porciones),
      }))
      .filter((row) => row.paid > 0n)
      .sort((a, b) => (b.paid > a.paid ? 1 : b.paid < a.paid ? -1 : 0))
      .slice(0, 30)
      .map((row) => sinClave(row, "paid")),
  };
}

/**
 * Compara el costo del mismo producto entre proveedores: costo promedio
 * ponderado de cada uno y lo que se pagó de más por no comprarle todo al más
 * barato. Sólo productos recibidos de 2 o más proveedores.
 */
export function compararProveedores(
  filas: readonly {
    productId: string;
    product: string;
    supplier: string;
    units: number;
    amount: bigint;
  }[],
): ReportSupplierPrices {
  const porProducto = new Map<string, (typeof filas)[number][]>();
  for (const fila of filas) {
    if (fila.units <= 0) continue;
    const lista = porProducto.get(fila.productId) ?? [];
    lista.push(fila);
    porProducto.set(fila.productId, lista);
  }
  const rows = [...porProducto.values()]
    .filter((lista) => lista.length >= 2)
    .map((lista) => {
      const proveedores = lista
        .map((fila) => ({
          name: fila.supplier,
          units: fila.units,
          amount: fila.amount,
          cost: fila.amount / BigInt(fila.units),
        }))
        .sort((a, b) => (a.cost < b.cost ? -1 : a.cost > b.cost ? 1 : 0));
      const mejor = proveedores[0]!;
      const extra = proveedores.reduce(
        (sum, p) => sum + (p.amount - mejor.cost * BigInt(p.units)),
        0n,
      );
      return {
        id: lista[0]!.productId,
        name: lista[0]!.product,
        units: proveedores.reduce((sum, p) => sum + p.units, 0),
        bestSupplier: mejor.name,
        bestCostMinor: mejor.cost.toString(),
        extra,
        suppliers: proveedores.map((p) => ({
          name: p.name,
          costMinor: p.cost.toString(),
          units: p.units,
        })),
      };
    })
    .sort((a, b) => (b.extra > a.extra ? 1 : b.extra < a.extra ? -1 : 0));
  return {
    extraMinor: rows.reduce((sum, row) => sum + row.extra, 0n).toString(),
    rows: rows.slice(0, 40).map(({ extra, ...row }) => ({
      ...row,
      extraMinor: extra.toString(),
    })),
  };
}

/**
 * Unidades que sobran: el stock menos lo que se vende en `days` días. Sin
 * ventas diarias sobra todo el stock.
 */
export function excesoDeStock(
  stock: number,
  dailyUnits: number | null,
  days: number,
) {
  if (stock <= 0) return 0;
  if (!dailyUnits || dailyUnits <= 0) return stock;
  return Math.max(0, Math.floor(stock - dailyUnits * days));
}

/**
 * Clientes que más subieron y más bajaron sus compras contra el período
 * comparado: hasta 10 en alza y 15 en baja (las que bajan importan más).
 */
export function cambiosDeClientes(
  actual: ReadonlyMap<string, { name: string; amount: bigint }>,
  anterior: ReadonlyMap<string, { name: string; amount: bigint }>,
  ultimaCompra: ReadonlyMap<string, Date>,
): ReportCustomerChange[] {
  const ids = new Set([...actual.keys(), ...anterior.keys()]);
  const filas = [...ids].map((id) => {
    const hoy = actual.get(id)?.amount ?? 0n;
    const antes = anterior.get(id)?.amount ?? 0n;
    return {
      id,
      name: actual.get(id)?.name ?? anterior.get(id)?.name ?? "Cliente",
      currentMinor: hoy.toString(),
      previousMinor: antes.toString(),
      change: hoy - antes,
      changePct: changePct(hoy, antes),
      lastPurchaseAt: ultimaCompra.get(id)?.toISOString() ?? null,
    };
  });
  const suben = filas
    .filter((fila) => fila.change > 0n)
    .sort((a, b) => (b.change > a.change ? 1 : -1))
    .slice(0, 10);
  const bajan = filas
    .filter((fila) => fila.change < 0n)
    .sort((a, b) => (a.change > b.change ? 1 : -1))
    .slice(0, 15);
  return [...bajan, ...suben].map(({ change, ...fila }) => ({
    ...fila,
    changeMinor: change.toString(),
  }));
}
