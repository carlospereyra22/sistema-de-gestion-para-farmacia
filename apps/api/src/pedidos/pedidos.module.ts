import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { CatalogoOnlineModule } from "../catalogo-online/catalogo-online.module";
import { middlewareSucursalActual } from "../catalogo-online/sucursal-pedida";
import { PreventaModule } from "../preventa/preventa.module";
import { PedidosController } from "./pedidos.controller";
import { PedidosService } from "./pedidos.service";

/**
 * Pantalla Pedidos (SISTEMA-119): lee los pedidos del catálogo online y de
 * preventa con los servicios de cada módulo. No escribe pedidos.
 */
@Module({
  imports: [AuthModule, CatalogoOnlineModule, PreventaModule],
  controllers: [PedidosController],
  providers: [PedidosService],
})
export class PedidosModule implements NestModule {
  // Los pedidos del catálogo se ven según la sucursal en la que trabaja el
  // usuario (SISTEMA-173).
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(middlewareSucursalActual).forRoutes(PedidosController);
  }
}
