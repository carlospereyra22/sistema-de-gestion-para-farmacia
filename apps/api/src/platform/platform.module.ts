import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { AuthModule } from "../auth/auth.module";
import { FiscalModule } from "../fiscal/fiscal.module";
import { ModuloInterceptor } from "../organizations/modulos";
import { PlatformAdminGuard } from "./platform-admin.guard";
import { PlatformArcaController } from "./platform-arca.controller";
import { PlatformBillingService } from "./platform-billing.service";
import { PlatformController } from "./platform.controller";
import { PlatformEmpresasFiscalesService } from "./platform-empresas-fiscales.service";
import { PlatformPadronController } from "./platform-padron.controller";
import { PlatformPadronService } from "./platform-padron.service";
import { PlatformProveedorFiscalService } from "./platform-proveedor-fiscal.service";
import { PlatformIdentityService } from "./platform-identity.service";
import { PlatformOrganizationsController } from "./platform-organizations.controller";
import { PlatformOrganizationsService } from "./platform-organizations.service";
import { PlatformSoporteController } from "./platform-soporte.controller";
import { PlatformSoporteService } from "./platform-soporte.service";
import { PlatformTokenService } from "./platform-token.service";
import { SubscriptionAccessInterceptor } from "./subscription-access.interceptor";
import {
  SubscriptionStatusController,
  SubscriptionStatusService,
} from "./subscription-status.controller";

@Module({
  imports: [AuthModule, FiscalModule],
  controllers: [
    PlatformController,
    PlatformArcaController,
    PlatformPadronController,
    PlatformOrganizationsController,
    PlatformSoporteController,
    SubscriptionStatusController,
  ],
  providers: [
    PlatformAdminGuard,
    PlatformBillingService,
    PlatformIdentityService,
    PlatformOrganizationsService,
    PlatformSoporteService,
    PlatformTokenService,
    PlatformEmpresasFiscalesService,
    PlatformPadronService,
    PlatformProveedorFiscalService,
    SubscriptionStatusService,
    // Global: aplica el estado comercial a toda ruta con :organizationId.
    { provide: APP_INTERCEPTOR, useClass: SubscriptionAccessInterceptor },
    // Global: corta las rutas de un módulo apagado en la empresa (SISTEMA-178).
    { provide: APP_INTERCEPTOR, useClass: ModuloInterceptor },
  ],
})
export class PlatformModule {}
