import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { CobrosOnlineModule } from "../cobros-online/cobros-online.module";
import { SalesModule } from "../sales/sales.module";
import { MercadoPagoCobrosService } from "./cobros.service";
import {
  MercadoPagoAvisosController,
  MercadoPagoCobrosController,
  MercadoPagoConexionController,
} from "./mercado-pago.controller";
import { MercadoPagoModule } from "./mercado-pago.module";
import { MercadoPagoTareasService } from "./tareas.service";

@Module({
  // Cobros online del catálogo (SISTEMA-179): los mismos avisos los despiertan.
  imports: [
    AuthModule,
    AuditModule,
    SalesModule,
    MercadoPagoModule,
    CobrosOnlineModule,
  ],
  controllers: [
    MercadoPagoConexionController,
    MercadoPagoCobrosController,
    MercadoPagoAvisosController,
  ],
  providers: [MercadoPagoCobrosService, MercadoPagoTareasService],
  exports: [MercadoPagoCobrosService],
})
export class MercadoPagoCobrosModule {}
