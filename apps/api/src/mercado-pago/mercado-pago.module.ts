import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { DireccionesModule } from "../catalogo-online/direcciones.module";
import { FiscalModule } from "../fiscal/fiscal.module";
import { MercadoPagoConexionService } from "./conexion.service";
import { MercadoPagoDevolucionesService } from "./devoluciones.service";
import { MercadoPagoCliente } from "./mercado-pago-cliente";
import { MercadoPagoLiquidacionesService } from "./liquidaciones.service";

/**
 * Cuenta de cada farmacia y devoluciones (SISTEMA-136). Es la parte que usa
 * Ventas al anular; los cobros, que usan Ventas, van en su propio módulo para no
 * armar un círculo.
 */
@Module({
  imports: [AuthModule, AuditModule, FiscalModule, DireccionesModule],
  providers: [
    MercadoPagoCliente,
    MercadoPagoConexionService,
    MercadoPagoDevolucionesService,
    // Liquidaciones: comisión, retenciones y neto de cada cobro (SISTEMA-179).
    MercadoPagoLiquidacionesService,
  ],
  exports: [
    MercadoPagoCliente,
    MercadoPagoConexionService,
    MercadoPagoDevolucionesService,
    MercadoPagoLiquidacionesService,
  ],
})
export class MercadoPagoModule {}
