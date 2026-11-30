import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { AccountsController } from "./accounts.controller";
import { AccountsService } from "./accounts.service";
import { PuntosController } from "./puntos.controller";
import { PuntosService } from "./puntos.service";

// Puntos de clientes (SISTEMA-129) vive acá: es otro libro de movimientos del
// cliente, como la cuenta corriente. No es un módulo aparte.
@Module({
  imports: [AuthModule, AuditModule],
  controllers: [AccountsController, PuntosController],
  providers: [AccountsService, PuntosService],
  exports: [AccountsService, PuntosService],
})
export class AccountsModule {}
