import { Module } from "@nestjs/common";

import { AccountsModule } from "../accounts/accounts.module";
import { AuthModule } from "../auth/auth.module";
import { CatalogModule } from "../catalog/catalog.module";
import { SalesModule } from "../sales/sales.module";
import { LimiteDeLogin } from "../auth/limite-login";
import { CatalogoBannersService } from "./catalogo-banners.service";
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

/**
 * Catálogo online (SISTEMA-107): página pública con los productos de la
 * farmacia, usuarios del portal y pedidos. Ver docs/CATALOGO_ONLINE.md.
 */
@Module({
  imports: [AuthModule, AccountsModule, SalesModule, CatalogModule],
  controllers: [
    CatalogoOnlineController,
    CatalogoPublicoController,
    // Juegos del catálogo (SISTEMA-132).
    JuegosController,
    JuegosPublicoController,
    // Chat del catálogo (SISTEMA-135).
    CatalogoChatController,
  ],
  providers: [
    CatalogoOnlineService,
    CatalogoPublicoService,
    CatalogoBannersService,
    // Diseño propio del catálogo (SISTEMA-139).
    CatalogoDisenoService,
    CatalogoGruposService,
    JuegosService,
    CatalogoChatService,
    CatalogoChatAsistenteService,
    LimiteDeLogin,
  ],
  // La pantalla Pedidos (SISTEMA-119) lee los pedidos con este servicio.
  exports: [CatalogoOnlineService],
})
export class CatalogoOnlineModule {}
