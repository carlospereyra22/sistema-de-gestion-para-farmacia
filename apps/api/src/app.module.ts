import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { AuthModule } from "./auth/auth.module";
import { FiscalModule } from "./fiscal/fiscal.module";
import { AccountsModule } from "./accounts/accounts.module";
import { AsistenteGestionModule } from "./asistente-gestion/asistente-gestion.module";
import { AuditModule } from "./audit/audit.module";
import { CatalogModule } from "./catalog/catalog.module";
import { CashModule } from "./cash/cash.module";
import { FinanzasModule } from "./finanzas/finanzas.module";
import { CatalogoOnlineModule } from "./catalogo-online/catalogo-online.module";
import { MercadoPagoCobrosModule } from "./mercado-pago/mercado-pago-cobros.module";
import { PreventaModule } from "./preventa/preventa.module";
import { PedidosModule } from "./pedidos/pedidos.module";

import { EnvironmentModule } from "./config/environment.module";
import { validateEnvironment } from "./config/environment.validation";
import { HealthModule } from "./health/health.module";
import { InventoryModule } from "./inventory/inventory.module";
import { MascotasModule } from "./mascotas/mascotas.module";
import { OpticaModule } from "./optica/optica.module";
import { OffersModule } from "./offers/offers.module";
import { OrganizationsModule } from "./organizations/organizations.module";
import { PartiesModule } from "./parties/parties.module";
import { SeguimientosModule } from "./seguimientos/seguimientos.module";
import { PlatformModule } from "./platform/platform.module";
import { PurchasesModule } from "./purchases/purchases.module";
import { SupplierPayablesModule } from "./supplier-payables/supplier-payables.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RolesModule } from "./roles/roles.module";
import { ReportsModule } from "./reports/reports.module";
import { SalesModule } from "./sales/sales.module";
import { TransfersModule } from "./transfers/transfers.module";
import { UsersModule } from "./users/users.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    EnvironmentModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    AccountsModule,
    AuditModule,
    CatalogModule,
    CashModule,
    FinanzasModule,
    MascotasModule,
    OpticaModule,
    CatalogoOnlineModule,
    PreventaModule,
    PedidosModule,
    InventoryModule,
    SalesModule,
    MercadoPagoCobrosModule,
    OffersModule,
    TransfersModule,
    UsersModule,
    RolesModule,
    ReportsModule,
    OrganizationsModule,
    FiscalModule,
    PartiesModule,
    SeguimientosModule,
    PlatformModule,
    PurchasesModule,
    SupplierPayablesModule,
    AsistenteGestionModule,
  ],
})
export class AppModule {}
