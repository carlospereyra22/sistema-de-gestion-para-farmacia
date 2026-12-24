import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { MascotasController } from "./mascotas.controller";
import { MascotasService } from "./mascotas.service";
import { TurnosController } from "./turnos.controller";
import { TurnosService } from "./turnos.service";

/** Mascotas, historia clínica, turnos y próximas fechas de una veterinaria (SISTEMA-202). */
@Module({
  imports: [AuthModule],
  controllers: [MascotasController, TurnosController],
  providers: [MascotasService, TurnosService],
})
export class MascotasModule {}
