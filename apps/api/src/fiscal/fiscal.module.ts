import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { CredentialVault } from "./credential-vault";
import { FiscalCredentialsService } from "./fiscal-credentials.service";
import { FiscalCredentialsController } from "./fiscal-credentials.controller";
import { ArcaSoap } from "./arca-soap";
import { ArcaConnectionService } from "./arca-connection.service";
import { PermisosArcaService } from "./permisos-arca.service";
import { PuntosFiscalesService } from "./puntos-fiscales.service";
import { VinculosFiscalesService } from "./vinculos-fiscales.service";
import { IvaDeProductosService } from "./iva-de-productos.service";
import { FiscalTrialService } from "./fiscal-trial.service";
import { FiscalTestingController } from "./fiscal-testing.controller";
import { FiscalProductionController } from "./fiscal-production.controller";
import { EmisionFiscalService } from "./emision-fiscal.service";
import { ConfiguracionFiscalService } from "./configuracion-fiscal.service";
import { NotasFiscalesService } from "./notas-fiscales.service";
import { AccountsModule } from "../accounts/accounts.module";
import { ColaFiscalService } from "./cola-fiscal.service";
import { ComprobantesController } from "./comprobantes.controller";
import { PadronService } from "./padron.service";
import { PadronController } from "./padron.controller";
import { VinculoArcaController } from "./vinculo-arca.controller";
@Module({
  imports: [AuthModule, OrganizationsModule, AccountsModule],
  providers: [
    PadronService,
    ColaFiscalService,
    NotasFiscalesService,
    EmisionFiscalService,
    ConfiguracionFiscalService,
    CredentialVault,
    FiscalCredentialsService,
    ArcaSoap,
    PermisosArcaService,
    ArcaConnectionService,
    PuntosFiscalesService,
    VinculosFiscalesService,
    IvaDeProductosService,
    FiscalTrialService,
  ],
  controllers: [
    ComprobantesController,
    PadronController,
    FiscalCredentialsController,
    FiscalTestingController,
    FiscalProductionController,
    VinculoArcaController,
  ],
  exports: [
    ArcaConnectionService,
    CredentialVault,
    PermisosArcaService,
    VinculosFiscalesService,
    EmisionFiscalService,
    ConfiguracionFiscalService,
    NotasFiscalesService,
  ],
})
export class FiscalModule {}
