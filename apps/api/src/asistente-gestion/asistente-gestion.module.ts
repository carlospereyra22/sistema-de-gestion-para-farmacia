import { Module } from "@nestjs/common";

import { AccountsModule } from "../accounts/accounts.module";
import { AuthModule } from "../auth/auth.module";
import { CashModule } from "../cash/cash.module";
import { CatalogModule } from "../catalog/catalog.module";
import { InventoryModule } from "../inventory/inventory.module";
import { OffersModule } from "../offers/offers.module";
import { PreventaModule } from "../preventa/preventa.module";
import { PurchasesModule } from "../purchases/purchases.module";
import { ReportsModule } from "../reports/reports.module";
import { SupplierPayablesModule } from "../supplier-payables/supplier-payables.module";
import { AsistenteGestionController } from "./asistente-gestion.controller";
import { AsistenteGestionService } from "./asistente-gestion.service";

/**
 * Asistente con IA de la gestión (SISTEMA-135, de DRO-46 de la droguería). Ver docs/ASISTENTE_GESTION.md.
 * Lee con los servicios de cada módulo; no escribe en sus tablas.
 */
@Module({
  imports: [
    AuthModule,
    AccountsModule,
    CashModule,
    CatalogModule,
    InventoryModule,
    OffersModule,
    PreventaModule,
    PurchasesModule,
    ReportsModule,
    SupplierPayablesModule,
  ],
  controllers: [AsistenteGestionController],
  providers: [AsistenteGestionService],
})
export class AsistenteGestionModule {}
