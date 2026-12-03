import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { AccountsController } from "./accounts.controller";
import { AccountsService } from "./accounts.service";
import { PuntosController } from "./puntos.controller";
import { PuntosService } from "./puntos.service";
import { JuegosTicketsService } from "./juegos-tickets.service";

// Puntos de clientes (SISTEMA-129) vive acá: es otro libro de movimientos del
// cliente, como la cuenta corriente. No es un módulo aparte. Los tickets de
// los juegos del catálogo (SISTEMA-132), por lo mismo.
@Module({
  imports: [AuthModule, AuditModule],
  controllers: [AccountsController, PuntosController],
  providers: [AccountsService, PuntosService, JuegosTicketsService],
  exports: [AccountsService, PuntosService, JuegosTicketsService],
})
export class AccountsModule {}
