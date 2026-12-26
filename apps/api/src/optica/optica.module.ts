import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { AvisosDeOpticaService } from "./avisos.service";
import { OpticaController } from "./optica.controller";
import { RecetasService } from "./recetas.service";
import { TrabajosService } from "./trabajos.service";

/** Recetas, trabajos, avisos y libro recetario de una óptica (SISTEMA-206). */
@Module({
  imports: [AuthModule],
  controllers: [OpticaController],
  providers: [RecetasService, TrabajosService, AvisosDeOpticaService],
})
export class OpticaModule {}
