import { ForbiddenException, Injectable } from "@nestjs/common";
import type {
  ReportComparison,
  ReportEmpresaRow,
  ReportEmpresas,
} from "@gestion/contracts";

import { resolveSubscriptionAccess } from "../platform/subscription-access";
import { PrismaService } from "../prisma/prisma.service";
import { ReportAccessService } from "./report-access.service";
import { cashClosureSummary } from "./report-cash-closures";
import {
  changePct,
  divideRounded,
  kpi,
  sharePct,
  trendBuckets,
  trendGranularity,
  unavailableKpi,
} from "./report-math";
import { parseReportPeriod } from "./report-period";
import {
  emptyTotals,
  netOf,
  profitOf,
  ReportSalesData,
  returnsWhere,
  salesWhere,
  sumTotals,
  type BranchTotals,
} from "./report-sales-data";

type Empresa = {
  id: string;
  name: string;
  branches: { id: string; name: string }[];
  veGanancias: boolean;
};

/**
 * Reporte conjunto de las empresas de una persona (SISTEMA-178). Usa las mismas
 * consultas que el Resumen de cada empresa, así las cifras coinciden. Cada
 * empresa entra sólo con sus sucursales y permisos: REPORT_READ para sumarla,
 * REPORT_PROFIT_READ para sumar su ganancia.
 */
@Injectable()
export class ReportEmpresasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ReportAccessService,
    private readonly salesData: ReportSalesData,
  ) {}

  async empresas(
    actorId: string,
    query: { from?: string; to?: string; comparison?: ReportComparison },
    now = new Date(),
  ): Promise<ReportEmpresas> {
    const period = parseReportPeriod(query, now);
    const { incluidas, bloqueadas } = await this.alcance(actorId, now);
    if (!incluidas.length)
      throw new ForbiddenException(
        bloqueadas.length
          ? "Tus empresas están bloqueadas: hay que regularizar el abono para ver los reportes."
          : "No tenés permiso para ver reportes.",
      );
    const unit = trendGranularity(period);
    const buckets = trendBuckets(period, unit);
    const actuales: BranchTotals[] = [];
    const anteriores: BranchTotals[] = [];
    const conGanancia: BranchTotals[] = [];
    const gananciaAnterior: BranchTotals[] = [];
    const medios = new Map<string, bigint>();
    const series: ReportEmpresas["trend"]["empresas"] = [];
    const filas: (ReportEmpresaRow & { neto: bigint })[] = [];

    // De a una empresa: cada una hace varias consultas a la vez y juntas
    // agotarían las conexiones a la base.
    for (const empresa of incluidas) {
      const ids = empresa.branches.map(({ id }) => id);
      const ventas = salesWhere(empresa.id, ids, period);
      const devoluciones = returnsWhere(empresa.id, ids, period);
      const [porSucursal, previas, tramos, pagos, cajas] = await Promise.all([
        this.salesData.branchTotals(ventas, devoluciones),
        period.previous
          ? this.salesData.branchTotals(
              salesWhere(empresa.id, ids, period.previous),
              returnsWhere(empresa.id, ids, period.previous),
            )
          : null,
        this.salesData.trend(ventas, devoluciones, unit),
        this.salesData.payments(ventas),
        cashClosureSummary(this.prisma, ids, {
          gte: period.start,
          lt: period.end,
        }),
      ]);
      const total = sumTotals(porSucursal.values());
      const antes = previas ? sumTotals(previas.values()) : null;
      actuales.push(total);
      if (antes) anteriores.push(antes);
      if (empresa.veGanancias) {
        conGanancia.push(total);
        if (antes) gananciaAnterior.push(antes);
      }
      for (const { method, amount } of pagos)
        medios.set(method, (medios.get(method) ?? 0n) + amount);
      series.push({
        id: empresa.id,
        name: empresa.name,
        values: buckets.map((bucket) =>
          (tramos.get(bucket)?.amount ?? 0n).toString(),
        ),
      });
      const neto = netOf(total);
      filas.push({
        neto,
        id: empresa.id,
        name: empresa.name,
        netSalesMinor: neto.toString(),
        previousNetSalesMinor: antes ? netOf(antes).toString() : null,
        changePct: changePct(neto, antes ? netOf(antes) : null),
        grossProfitMinor: empresa.veGanancias
          ? profitOf(total).toString()
          : null,
        tickets: total.tickets,
        averageTicketMinor:
          divideRounded(total.invoiced, total.tickets)?.toString() ?? null,
        unitsSold: total.units,
        sharePct: null,
        cash: {
          count: cajas.count,
          expectedMinor: cajas.expectedMinor,
          countedMinor: cajas.countedMinor,
          differenceMinor: cajas.differenceMinor,
        },
        branches: empresa.branches.map((sucursal) => {
          const fila = porSucursal.get(sucursal.id) ?? emptyTotals();
          return {
            id: sucursal.id,
            name: sucursal.name,
            netSalesMinor: netOf(fila).toString(),
            grossProfitMinor: empresa.veGanancias
              ? profitOf(fila).toString()
              : null,
            tickets: fila.tickets,
            unitsSold: fila.units,
            // Parte de las ventas de su empresa.
            sharePct: sharePct(netOf(fila), neto),
          };
        }),
      });
    }

    const total = sumTotals(actuales);
    const antes = period.previous ? sumTotals(anteriores) : null;
    const ganancia = sumTotals(conGanancia);
    const gananciaAntes = period.previous ? sumTotals(gananciaAnterior) : null;
    const facturado = [...medios.values()].reduce((a, b) => a + b, 0n);
    const sinGanancia = incluidas.filter((empresa) => !empresa.veGanancias);

    const warnings: string[] = [];
    if (bloqueadas.length)
      warnings.push(
        `No se suma ${bloqueadas.join(", ")}: está bloqueada por falta de pago.`,
      );
    if (conGanancia.length && sinGanancia.length)
      warnings.push(
        `La ganancia no incluye ${sinGanancia.map(({ name }) => name).join(", ")}: no tenés permiso para verla.`,
      );
    if (conGanancia.length && netOf(ganancia) > 0n) {
      const cobertura = sharePct(ganancia.costedSales, netOf(ganancia)) ?? 0;
      if (cobertura < 100)
        warnings.push(
          `Ganancia estimada sobre el ${cobertura.toLocaleString("es-AR")} % de las ventas: el resto no tiene costo de lote (conceptos manuales).`,
        );
    }

    return {
      meta: {
        from: period.from,
        to: period.to,
        comparison: period.comparison,
        previousFrom: period.previous?.from ?? null,
        previousTo: period.previous?.to ?? null,
        generatedAt: now.toISOString(),
        warnings,
      },
      kpis: {
        netSales: kpi("money", netOf(total), antes ? netOf(antes) : null),
        grossProfit: conGanancia.length
          ? kpi(
              "money",
              profitOf(ganancia),
              gananciaAntes ? profitOf(gananciaAntes) : null,
              { estimated: true },
            )
          : unavailableKpi("money", "FORBIDDEN"),
        averageTicket: total.tickets
          ? kpi(
              "money",
              divideRounded(total.invoiced, total.tickets)!,
              antes?.tickets
                ? divideRounded(antes.invoiced, antes.tickets)
                : null,
            )
          : unavailableKpi("money", "NO_DATA"),
        tickets: kpi("count", total.tickets, antes?.tickets ?? null),
      },
      trend: { unit, buckets, empresas: series },
      paymentMethods: [...medios]
        .sort(([, a], [, b]) => (b > a ? 1 : b < a ? -1 : 0))
        .map(([method, amount]) => ({
          id: method,
          name: method,
          value: amount.toString(),
          sharePct: sharePct(amount, facturado),
        })),
      empresas: filas
        .sort((a, b) => (b.neto > a.neto ? 1 : b.neto < a.neto ? -1 : 0))
        .map(({ neto, ...fila }) => ({
          ...fila,
          sharePct: sharePct(neto, netOf(total)),
        })),
    };
  }

  /** Empresas que se pueden sumar, y las que están bloqueadas por falta de pago. */
  private async alcance(actorId: string, now: Date) {
    const membresias = await this.prisma.userOrganization.findMany({
      where: {
        userId: actorId,
        active: true,
        roles: {
          some: {
            role: {
              permissions: { some: { permission: { code: "REPORT_READ" } } },
            },
          },
        },
      },
      select: {
        organization: {
          select: {
            id: true,
            name: true,
            ticketHeader: true,
            subscription: true,
          },
        },
      },
    });
    const incluidas: Empresa[] = [];
    const bloqueadas: string[] = [];
    for (const { organization } of membresias) {
      const name = nombreVisible(organization);
      const abono = organization.subscription;
      if (abono && resolveSubscriptionAccess(abono, now).access === "BLOCKED") {
        bloqueadas.push(name);
        continue;
      }
      const [permisos, branches] = await Promise.all([
        this.access.access(actorId, organization.id),
        this.access.branches(actorId, organization.id),
      ]);
      if (branches.length)
        incluidas.push({
          id: organization.id,
          name,
          branches,
          veGanancias: permisos.profitability,
        });
    }
    incluidas.sort((a, b) => a.name.localeCompare(b.name, "es-AR"));
    return { incluidas, bloqueadas };
  }
}

/** El nombre comercial de los tickets, como en el resto del sistema. */
function nombreVisible(organization: { name: string; ticketHeader: unknown }) {
  const encabezado = organization.ticketHeader as { name?: unknown } | null;
  return typeof encabezado?.name === "string" && encabezado.name.trim()
    ? encabezado.name.trim()
    : organization.name;
}
