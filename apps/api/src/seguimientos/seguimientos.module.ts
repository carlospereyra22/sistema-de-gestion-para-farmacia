import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { FiscalModule } from "../fiscal/fiscal.module";
import { AvisosTareasService } from "./avisos-tareas.service";
import { SeguimientosPanelController } from "./panel.controller";
import { SeguimientosPanelService } from "./panel.service";
import { SeguimientosController } from "./seguimientos.controller";
import { SeguimientosService } from "./seguimientos.service";
import { WhatsappCliente } from "./whatsapp-cliente";
import { WhatsappService } from "./whatsapp.service";

/**
 * Seguimientos de clientes (SISTEMA-163): qué toma cada cliente y cada
 * cuánto, los sugeridos y los avisos por WhatsApp (a mano o automáticos).
 * La ficha del cliente usa el panel para su resumen.
 */
@Module({
  imports: [AuthModule, FiscalModule],
  controllers: [SeguimientosController, SeguimientosPanelController],
  providers: [
    SeguimientosService,
    SeguimientosPanelService,
    WhatsappCliente,
    WhatsappService,
    AvisosTareasService,
  ],
  exports: [SeguimientosPanelService],
})
export class SeguimientosModule {}
