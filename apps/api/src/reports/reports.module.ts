import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CashModule } from "../cash/cash.module";
import { ReportAccessService } from "./report-access.service";
import { ReportFiltersController } from "./report-filters.controller";
import { ReportExportService } from "./report-export.service";
import { ReportEmpresasController } from "./report-empresas.controller";
import { ReportEmpresasService } from "./report-empresas.service";
import { ReportOverviewService } from "./report-overview.service";
import { ReportSalesData } from "./report-sales-data";
import { ReportDetalleData } from "./report-detalle-data";
import { ReportSalesService } from "./report-sales.service";
import { ReportProfitabilityService } from "./report-profitability.service";
import { ReportProductsService } from "./report-products.service";
import { ReportInventoryService } from "./report-inventory.service";
import { ReportPurchasesService } from "./report-purchases.service";
import { ReportCustomersService } from "./report-customers.service";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";
@Module({
  imports: [AuthModule, CashModule],
  controllers: [
    ReportsController,
    ReportFiltersController,
    ReportEmpresasController,
  ],
  providers: [
    ReportsService,
    ReportAccessService,
    ReportEmpresasService,
    ReportOverviewService,
    ReportSalesData,
    ReportDetalleData,
    ReportSalesService,
    ReportProfitabilityService,
    ReportProductsService,
    ReportInventoryService,
    ReportPurchasesService,
    ReportCustomersService,
    ReportExportService,
  ],
  // El asistente de la gestión contesta con los mismos reportes (SISTEMA-137).
  exports: [
    ReportAccessService,
    ReportOverviewService,
    ReportSalesService,
    ReportProfitabilityService,
    ReportProductsService,
    ReportInventoryService,
    ReportPurchasesService,
    ReportCustomersService,
  ],
})
export class ReportsModule {}
