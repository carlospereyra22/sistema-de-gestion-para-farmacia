import { ForbiddenException, Injectable } from "@nestjs/common";
import type { ReportTab } from "@gestion/contracts";
import { moduloApagado } from "../organizations/modulos";
import { PrismaService } from "../prisma/prisma.service";
import { planillaXlsx } from "./planilla-xlsx";
import { ReportAccessService } from "./report-access.service";
import { ReportCustomersService } from "./report-customers.service";
import type { ReportFiltersQuery } from "./report-filters.dto";
import { ReportInventoryService } from "./report-inventory.service";
import { ReportOverviewService } from "./report-overview.service";
import { ReportProductsService } from "./report-products.service";
import { ReportProfitabilityService } from "./report-profitability.service";
import { ReportPurchasesService } from "./report-purchases.service";
import { ReportSalesService } from "./report-sales.service";
import { hojasDeLaPestana, type DatosDePestana } from "./report-tablas";

/**
 * Excel de una pestaña de Reportes (SISTEMA-217). Pide «Exportar reportes» y
 * arma el archivo con el mismo servicio que la pantalla, que vuelve a controlar
 * el permiso de la pestaña y las sucursales de quien lo pide.
 */
@Injectable()
export class ReportExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ReportAccessService,
    private readonly overview: ReportOverviewService,
    private readonly sales: ReportSalesService,
    private readonly profitability: ReportProfitabilityService,
    private readonly products: ReportProductsService,
    private readonly inventory: ReportInventoryService,
    private readonly purchases: ReportPurchasesService,
    private readonly customers: ReportCustomersService,
  ) {}

  async exportar(
    actorId: string,
    organizationId: string,
    pestana: ReportTab,
    filtros: ReportFiltersQuery,
  ): Promise<Buffer> {
    const acceso = await this.access.access(actorId, organizationId);
    if (!acceso.export)
      throw new ForbiddenException("No tenés permiso para exportar reportes.");
    const args = [actorId, organizationId, filtros] as const;
    const leer: {
      [K in ReportTab]: () => Promise<DatosDePestana[K]>;
    } = {
      summary: () => this.overview.overview(...args),
      sales: () => this.sales.sales(...args),
      profitability: () => this.profitability.profitability(...args),
      products: () => this.products.products(...args),
      inventory: () => this.inventory.inventory(...args),
      purchases: () => this.purchases.purchases(...args),
      customers: () => this.customers.customers(...args),
      accounts: () => this.customers.customers(...args),
    };
    const armar = async <K extends ReportTab>(clave: K) => {
      const datos = await leer[clave]();
      const [sinMedicamentos, sucursales] = await Promise.all([
        moduloApagado(this.prisma, organizationId, "MEDICAMENTOS"),
        this.prisma.branch.findMany({
          where: { organizationId, id: { in: datos.meta.branchIds } },
          select: { name: true },
          orderBy: { name: "asc" },
        }),
      ]);
      return hojasDeLaPestana(clave, datos, {
        conMedicamentos: !sinMedicamentos,
        sucursales: sucursales.map(({ name }) => name),
      });
    };
    return planillaXlsx(await armar(pestana));
  }
}
