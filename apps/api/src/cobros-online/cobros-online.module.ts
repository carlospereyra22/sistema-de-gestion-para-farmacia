import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { MercadoPagoModule } from "../mercado-pago/mercado-pago.module";
import { CobrosOnlineService } from "./cobros-online.service";
import { ProveedorMercadoPago } from "./proveedor-mercado-pago";
import { CobrosOnlineTareasService } from "./tareas.service";

/**
 * Cobros online del catálogo (SISTEMA-179): intentos de cobro de los pedidos,
 * proveedores (hoy Mercado Pago), devoluciones y tareas del worker. Lo usan el
 * catálogo (pagar, confirmar, rechazar, entregar) y los avisos de Mercado Pago.
 * Escribe el estado de pago de `CatalogOrder` en la misma transacción que el
 * intento: es la parte de cobros del catálogo, no otro dominio.
 */
@Module({
  imports: [AuditModule, MercadoPagoModule],
  providers: [
    CobrosOnlineService,
    ProveedorMercadoPago,
    CobrosOnlineTareasService,
  ],
  exports: [CobrosOnlineService],
})
export class CobrosOnlineModule {}
