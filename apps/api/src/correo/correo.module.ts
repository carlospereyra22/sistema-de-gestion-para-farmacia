import { Module } from "@nestjs/common";

import { CorreoService } from "./correo.service";

/** Correos de la plataforma (SISTEMA-172): un solo SMTP para todas las farmacias. */
@Module({ providers: [CorreoService], exports: [CorreoService] })
export class CorreoModule {}
