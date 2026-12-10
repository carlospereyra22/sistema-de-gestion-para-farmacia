import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { FiscalModule } from "../fiscal/fiscal.module";
import { MercadoPagoConexionService } from "./conexion.service";
import { MercadoPagoDevolucionesService } from "./devoluciones.service";
import { MercadoPagoCliente } from "./mercado-pago-cliente";

/**
 * Cuenta de cada farmacia y devoluciones (SISTEMA-136). Es la parte que usa
 * Ventas al anular; los cobros, que usan Ventas, van en su propio módulo para no
 * armar un círculo.
 */
@Module({
  imports: [AuthModule, AuditModule, FiscalModule],
  providers: [
    MercadoPagoCliente,
    MercadoPagoConexionService,
    MercadoPagoDevolucionesService,
  ],
  exports: [
    MercadoPagoCliente,
    MercadoPagoConexionService,
    MercadoPagoDevolucionesService,
  ],
})
export class MercadoPagoModule {}
