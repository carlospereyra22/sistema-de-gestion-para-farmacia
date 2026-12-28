import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";

import { AccountsModule } from "../accounts/accounts.module";
import { AuthModule } from "../auth/auth.module";
import { CatalogModule } from "../catalog/catalog.module";
import { CobrosOnlineModule } from "../cobros-online/cobros-online.module";
import { SalesModule } from "../sales/sales.module";
import { LimiteDeLogin } from "../auth/limite-login";
import { CorreoModule } from "../correo/correo.module";
import { CatalogoBannersService } from "./catalogo-banners.service";
import {
  CatalogoContactosController,
  CatalogoContactosPublicoController,
} from "./catalogo-contactos.controller";
import { CatalogoContactosService } from "./catalogo-contactos.service";
import { CatalogoDisenoService } from "./catalogo-diseno.service";
import { CatalogoGruposService } from "./catalogo-grupos.service";
import { CatalogoChatAsistenteService } from "./catalogo-chat-asistente.service";
import { CatalogoChatController } from "./catalogo-chat.controller";
import { CatalogoChatService } from "./catalogo-chat.service";
import { CatalogoOnlineController } from "./catalogo-online.controller";
import { CatalogoOnlineService } from "./catalogo-online.service";
import { CatalogoPublicoController } from "./catalogo-publico.controller";
import { CatalogoPublicoService } from "./catalogo-publico.service";
import { JuegosController, JuegosPublicoController } from "./juegos.controller";
import { JuegosService } from "./juegos.service";
import { VerificadorGoogle } from "./google-portal";
import { LimiteDeCorreos } from "./limite-correos";
import { RegistroPortalService } from "./registro-portal.service";
import { DireccionesModule } from "./direcciones.module";
import { CatalogoSucursalesService } from "./catalogo-sucursales.service";
import { CatalogoFormasPagoService } from "./catalogo-formas-pago.service";
import { CatalogoConveniosService } from "./catalogo-convenios.service";
import {
  middlewareSucursalActual,
  middlewareSucursalPedida,
} from "./sucursal-pedida";

/**
 * Catálogo online (SISTEMA-107): página pública con los productos de la
 * farmacia, usuarios del portal y pedidos. Ver docs/CATALOGO_ONLINE.md.
 */
@Module({
  imports: [
    AuthModule,
    AccountsModule,
    SalesModule,
    CatalogModule,
    // Correos del registro y de "Olvidé mi contraseña" (SISTEMA-172).
    CorreoModule,
    // Cobros online con tarjeta y Mercado Pago (SISTEMA-179).
    CobrosOnlineModule,
    // De una dirección a un punto del mapa y al revés (SISTEMA-173).
    DireccionesModule,
  ],
  controllers: [
    CatalogoOnlineController,
    CatalogoPublicoController,
    // Juegos del catálogo (SISTEMA-132).
    JuegosController,
    JuegosPublicoController,
    // Chat del catálogo (SISTEMA-135).
    CatalogoChatController,
    // Novedades y arrepentimiento (SISTEMA-189).
    CatalogoContactosPublicoController,
    CatalogoContactosController,
  ],
  providers: [
    CatalogoOnlineService,
    CatalogoPublicoService,
    CatalogoBannersService,
    // Diseño propio del catálogo (SISTEMA-139).
    CatalogoDisenoService,
    CatalogoContactosService,
    CatalogoGruposService,
    JuegosService,
    CatalogoChatService,
    CatalogoChatAsistenteService,
    LimiteDeLogin,
    // Registro de clientes y Google (SISTEMA-172).
    RegistroPortalService,
    LimiteDeCorreos,
    VerificadorGoogle,
    // Catálogo con varias sucursales (SISTEMA-173).
    CatalogoSucursalesService,
    // Formas de pago del catálogo (SISTEMA-179).
    CatalogoFormasPagoService,
    // Convenios y beneficios de pago (SISTEMA-179).
    CatalogoConveniosService,
  ],
  // La pantalla Pedidos (SISTEMA-119) lee los pedidos con este servicio.
  exports: [CatalogoOnlineService],
})
export class CatalogoOnlineModule implements NestModule {
  // La sucursal que eligió el cliente (SISTEMA-173) viaja en un encabezado de
  // cada pedido del sitio del catálogo.
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(middlewareSucursalPedida)
      .forRoutes(CatalogoPublicoController, JuegosPublicoController);
    // La sucursal en la que trabaja el usuario de la gestión: sin "Ver
    // todas las sucursales del catálogo" ve pedidos y mensajes sólo de ésa.
    consumer
      .apply(middlewareSucursalActual)
      .forRoutes(CatalogoOnlineController, CatalogoChatController);
  }
}
