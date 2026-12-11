import type {
  ReportBasketPair,
  ReportCostByLaboratory,
  ReportCreditStatus,
  ReportCreditUse,
  ReportPrescriptionId,
  ReportPrescriptionSplit,
  ReportSalesChannel,
  ReportSalesChannelId,
} from "@gestion/contracts";
import { sinClave } from "./report-detalle";
import { changePct, divideRounded, sharePct } from "./report-math";

/**
 * Cuentas puras de los análisis propios de farmacia de Reportes
 * (SISTEMA-137): canales de venta, bajo receta y venta libre, vencimientos,
 * costos por laboratorio, productos que se llevan juntos y uso del crédito.
 * Las consultas están en `report-farmacia-data.ts`.
 */

export const CANALES: readonly { id: ReportSalesChannelId; name: string }[] = [
  { id: "COUNTER", name: "Mostrador" },
  { id: "CATALOG", name: "Catálogo online" },
  { id: "PREVENTA", name: "Preventa" },
];

export const TIPOS_DE_VENTA: readonly {
  id: ReportPrescriptionId;
  name: string;
}[] = [
  { id: "RX", name: "Bajo receta" },
  { id: "OTC", name: "Venta libre" },
  { id: "OTHER", name: "Otros conceptos" },
];

export type VentaPorCanal = {
  channel: ReportSalesChannelId;
  bucket: string;
  tickets: number;
  amount: bigint;
};

/**
 * Canales de venta con el período comparado y su evolución. null si todo se
 * vendió por mostrador en los dos períodos (no hay nada que comparar).
 */
export function canalesDeVenta(
  actual: readonly VentaPorCanal[],
  anterior: readonly VentaPorCanal[] | null,
  buckets: readonly string[],
) {
  const otros = [...actual, ...(anterior ?? [])].some(
    (row) => row.channel !== "COUNTER" && (row.tickets > 0 || row.amount > 0n),
  );
  if (!otros) return null;
  const suma = (
    lista: readonly VentaPorCanal[],
    channel: ReportSalesChannelId,
  ) => {
    const propias = lista.filter((row) => row.channel === channel);
    return {
      tickets: propias.reduce((total, row) => total + row.tickets, 0),
      amount: propias.reduce((total, row) => total + row.amount, 0n),
    };
  };
  const total = actual.reduce((sum, row) => sum + row.amount, 0n);
  const channels: ReportSalesChannel[] = CANALES.map((canal) => {
    const ahora = suma(actual, canal.id);
    const antes = anterior ? suma(anterior, canal.id).amount : null;
    return {
      ...canal,
      tickets: ahora.tickets,
      amountMinor: ahora.amount.toString(),
      averageMinor:
        divideRounded(ahora.amount, ahora.tickets)?.toString() ?? null,
      sharePct: sharePct(ahora.amount, total),
      previousAmountMinor: antes === null ? null : antes.toString(),
      changePct: changePct(ahora.amount, antes),
    };
  });
  const de = (bucket: string, channel: ReportSalesChannelId) =>
    actual
      .filter((row) => row.bucket === bucket && row.channel === channel)
      .reduce((sum, row) => sum + row.amount, 0n)
      .toString();
  return {
    channels,
    channelTrend: buckets.map((bucket) => ({
      bucket,
      counterMinor: de(bucket, "COUNTER"),
      catalogMinor: de(bucket, "CATALOG"),
      preventaMinor: de(bucket, "PREVENTA"),
    })),
  };
}

export type VentaPorTipo = {
  kind: ReportPrescriptionId;
  amount: bigint;
  units: number;
  tickets: number;
};

/**
 * Bajo receta, venta libre y otros conceptos. "Otros conceptos" aparece sólo
 * si hubo; null si no se vendió nada.
 */
export function ventaPorReceta(
  actual: readonly VentaPorTipo[],
  anterior: readonly VentaPorTipo[] | null,
): ReportPrescriptionSplit[] | null {
  if (!actual.length && !anterior?.length) return null;
  const total = actual.reduce((sum, row) => sum + row.amount, 0n);
  return TIPOS_DE_VENTA.map((tipo) => {
    const ahora = actual.find((row) => row.kind === tipo.id);
    const amount = ahora?.amount ?? 0n;
    const antes = anterior
      ? (anterior.find((row) => row.kind === tipo.id)?.amount ?? 0n)
      : null;
    return {
      ...tipo,
      amountMinor: amount.toString(),
      units: ahora?.units ?? 0,
      tickets: ahora?.tickets ?? 0,
      sharePct: sharePct(amount, total),
      previousAmountMinor: antes === null ? null : antes.toString(),
      changePct: changePct(amount, antes),
      hubo: Boolean(ahora) || (antes ?? 0n) !== 0n,
    };
  })
    .filter((row) => row.id !== "OTHER" || row.hubo)
    .map((row) => sinClave(row, "hubo"));
}

/**
 * Cuánto de los lotes que vencen dentro de la ventana no se va a vender a
 * tiempo, si se sigue vendiendo `daily` unidades por día y se despacha
 * primero lo que vence antes. `sellingDays`: días que quedan para venderlo,
 * contando hoy (un lote que vence hoy todavía tiene 1).
 */
export function riesgoDeVencimiento(
  lotes: readonly { quantity: number; sellingDays: number; cost: bigint }[],
  daily: number | null,
) {
  let vendidas = 0;
  let sellable = 0;
  let atRisk = 0;
  let atRiskValue = 0n;
  for (const lote of [...lotes].sort((a, b) => a.sellingDays - b.sellingDays)) {
    const alcanza = Math.floor((daily ?? 0) * Math.max(0, lote.sellingDays));
    const deEste = Math.min(lote.quantity, Math.max(0, alcanza - vendidas));
    vendidas += deEste;
    sellable += deEste;
    const sobra = lote.quantity - deEste;
    atRisk += sobra;
    atRiskValue += BigInt(sobra) * lote.cost;
  }
  return {
    expiringUnits: lotes.reduce((sum, lote) => sum + lote.quantity, 0),
    sellable,
    atRisk,
    atRiskValue,
  };
}

/** Aumento de costos por laboratorio: último costo del período contra el anterior. */
export function aumentoPorLaboratorio(
  rows: readonly {
    lab: string;
    current: bigint;
    previous: bigint;
    quantity: number;
  }[],
  nombre: (lab: string) => string,
): ReportCostByLaboratory[] {
  const grupos = new Map<
    string,
    { products: number; units: number; base: bigint; extra: bigint }
  >();
  for (const row of rows) {
    if (row.previous <= 0n || row.quantity <= 0) continue;
    const grupo = grupos.get(row.lab) ?? {
      products: 0,
      units: 0,
      base: 0n,
      extra: 0n,
    };
    grupo.products += 1;
    grupo.units += row.quantity;
    grupo.base += row.previous * BigInt(row.quantity);
    grupo.extra += (row.current - row.previous) * BigInt(row.quantity);
    grupos.set(row.lab, grupo);
  }
  return [...grupos]
    .map(([lab, grupo]) => ({
      id: lab === "none" ? null : lab,
      name: nombre(lab),
      products: grupo.products,
      units: grupo.units,
      changePct:
        grupo.base === 0n
          ? null
          : Number((grupo.extra * 1000n) / grupo.base) / 10,
      extraMinor: grupo.extra.toString(),
      extra: grupo.extra,
    }))
    .sort((a, b) => (b.extra > a.extra ? 1 : b.extra < a.extra ? -1 : 0))
    .map((row) => sinClave(row, "extra"));
}

/** Porcentaje con un decimal; null sin base. */
function pct(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : null;
}

/** Pares de productos del mismo ticket, con qué tan seguido van juntos. */
export function paresDeProductos(
  pares: readonly {
    a: string;
    aName: string;
    b: string;
    bName: string;
    tickets: number;
  }[],
  ticketsDe: ReadonlyMap<string, number>,
): ReportBasketPair[] {
  return pares.map((par) => ({
    a: { id: par.a, name: par.aName },
    b: { id: par.b, name: par.bName },
    tickets: par.tickets,
    aWithBPct: pct(par.tickets, ticketsDe.get(par.a) ?? 0),
    bWithAPct: pct(par.tickets, ticketsDe.get(par.b) ?? 0),
  }));
}

/** Parte del límite que usa un cliente para quedar "cerca del límite". */
export const CERCA_DEL_LIMITE_PCT = 80;

const ORDEN_DE_ESTADO: Record<ReportCreditStatus, number> = {
  blocked: 0,
  overLimit: 1,
  nearLimit: 2,
  ok: 3,
};

/**
 * Uso del crédito de cada cliente con cuenta corriente. Frenado = tiene
 * deuda vencida y no tiene «Permitir seguir comprando con deuda vencida»,
 * la misma regla que aplica la venta a cuenta.
 */
export function usoDelCredito(
  clientes: readonly {
    id: string;
    name: string;
    balance: bigint;
    /** null = sin límite. */
    limit: bigint | null;
    allowsOverdue: boolean;
    overdue: bigint;
    oldestDaysOverdue: number;
  }[],
): ReportCreditUse {
  const rows = clientes.map((cliente) => {
    const saldo = cliente.balance > 0n ? cliente.balance : 0n;
    const usedPct =
      cliente.limit === null
        ? null
        : cliente.limit > 0n
          ? Number((saldo * 1000n) / cliente.limit) / 10
          : saldo > 0n
            ? 100
            : 0;
    const status: ReportCreditStatus =
      cliente.overdue > 0n && !cliente.allowsOverdue
        ? "blocked"
        : cliente.limit !== null && saldo > cliente.limit
          ? "overLimit"
          : usedPct !== null && usedPct >= CERCA_DEL_LIMITE_PCT && saldo > 0n
            ? "nearLimit"
            : "ok";
    return { cliente, saldo, usedPct, status };
  });
  const conLimite = rows.filter((row) => row.cliente.limit !== null);
  const limite = conLimite.reduce((sum, row) => sum + row.cliente.limit!, 0n);
  const disponible = conLimite.reduce((sum, row) => {
    const libre = row.cliente.limit! - row.saldo;
    return sum + (libre > 0n ? libre : 0n);
  }, 0n);
  const cuantos = (status: ReportCreditStatus) =>
    rows.filter((row) => row.status === status).length;
  return {
    customers: rows.length,
    blocked: cuantos("blocked"),
    overLimit: cuantos("overLimit"),
    nearLimit: cuantos("nearLimit"),
    limitMinor: limite.toString(),
    availableMinor: disponible.toString(),
    rows: rows
      .filter((row) => row.saldo > 0n || row.status !== "ok")
      .sort(
        (a, b) =>
          ORDEN_DE_ESTADO[a.status] - ORDEN_DE_ESTADO[b.status] ||
          (b.saldo > a.saldo ? 1 : b.saldo < a.saldo ? -1 : 0),
      )
      .slice(0, 50)
      .map(({ cliente, saldo, usedPct, status }) => ({
        id: cliente.id,
        name: cliente.name,
        balanceMinor: saldo.toString(),
        limitMinor: cliente.limit === null ? null : cliente.limit.toString(),
        usedPct,
        overdueMinor: cliente.overdue.toString(),
        oldestDaysOverdue: cliente.oldestDaysOverdue,
        allowsOverdue: cliente.allowsOverdue,
        status,
      })),
  };
}
