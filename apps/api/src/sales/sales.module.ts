import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { SalesController } from "./sales.controller";
import { SalesService } from "./sales.service";
import { FiscalModule } from "../fiscal/fiscal.module";
import { AccountsModule } from "../accounts/accounts.module";
import { MercadoPagoModule } from "../mercado-pago/mercado-pago.module";
import { NotasCreditoService } from "./notas-credito.service";
import { NotasDebitoService } from "./notas-debito.service";

@Module({
  imports: [
    AuthModule,
    AuditModule,
    FiscalModule,
    AccountsModule,
    MercadoPagoModule,
  ],
  controllers: [SalesController],
  providers: [SalesService, NotasCreditoService, NotasDebitoService],
  exports: [SalesService],
})
export class SalesModule {}
