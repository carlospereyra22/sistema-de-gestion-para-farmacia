import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { FiscalModule } from "../fiscal/fiscal.module";
import { MercadoPagoModule } from "../mercado-pago/mercado-pago.module";
import { CobrosAvisosController } from "./avisos.controller";
import { CobrosOnlineService } from "./cobros-online.service";
import { CobrosConexionesController } from "./conexiones.controller";
import { CobrosConexionesService } from "./conexiones.service";
import { ModoCliente } from "./modo-cliente";
import { PaywayCliente } from "./payway-cliente";
import { ProveedorMercadoPago } from "./proveedor-mercado-pago";
import { ProveedorModo } from "./proveedor-modo";
import { CobrosOnlineTareasService } from "./tareas.service";

/**
 * Cobros online del catálogo (SISTEMA-179): intentos de cobro de los pedidos,
 * proveedores (Mercado Pago y MODO), devoluciones y tareas del worker. Lo usan
 * el catálogo (pagar, confirmar, rechazar, entregar) y los avisos de Mercado
 * Pago. Desde SISTEMA-225 también guarda las cuentas de Payway y de MODO.
 * Escribe el estado de pago de `CatalogOrder` en la misma transacción que el
 * intento: es la parte de cobros del catálogo, no otro dominio.
 */
@Module({
  imports: [AuditModule, AuthModule, FiscalModule, MercadoPagoModule],
  controllers: [CobrosConexionesController, CobrosAvisosController],
  providers: [
    CobrosOnlineService,
    CobrosConexionesService,
    ProveedorMercadoPago,
    ProveedorModo,
    ModoCliente,
    PaywayCliente,
    CobrosOnlineTareasService,
  ],
  exports: [CobrosOnlineService],
})
export class CobrosOnlineModule {}
