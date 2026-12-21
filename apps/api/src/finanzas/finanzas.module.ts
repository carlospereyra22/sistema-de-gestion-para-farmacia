import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { LimiteDeLogin } from "../auth/limite-login";
import { MercadoPagoModule } from "../mercado-pago/mercado-pago.module";
import { ContabilidadService } from "./contabilidad.service";
import {
  ContadorController,
  InvitacionContadorController,
} from "./contador.controller";
import { ContadorService } from "./contador.service";
import { FinanzasController } from "./finanzas.controller";
import { ImpuestosService } from "./impuestos.service";
import { TesoreriaService } from "./tesoreria.service";

/** Finanzas (SISTEMA-151): Tesorería y Contabilidad. Ver docs/FINANZAS.md. */
@Module({
  imports: [AuthModule, AuditModule, MercadoPagoModule],
  controllers: [
    FinanzasController,
    ContadorController,
    InvitacionContadorController,
  ],
  providers: [
    TesoreriaService,
    ContabilidadService,
    ImpuestosService,
    ContadorService,
    LimiteDeLogin,
  ],
  exports: [TesoreriaService],
})
export class FinanzasModule {}
