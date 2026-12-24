import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import {
  AgendaQuery,
  CambioDeTurnoDto,
  EstadoDeTurnoDto,
  NuevoTurnoDto,
} from "./turnos.dto";
import { TurnosService } from "./turnos.service";

/** Agenda de turnos de una veterinaria (SISTEMA-202). */
@Controller("organizations/:organizationId/mascotas-turnos")
@UseGuards(JwtAccessGuard)
@RequiereModulo("MASCOTAS")
export class TurnosController {
  constructor(private readonly turnos: TurnosService) {}

  @Get() agenda(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() filtros: AgendaQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.turnos.agenda(req.auth!.sub, organizationId, filtros);
  }

  @Post() dar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: NuevoTurnoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.turnos.dar(req.auth!.sub, organizationId, datos);
  }

  @Patch(":id") cambiar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: CambioDeTurnoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.turnos.cambiar(req.auth!.sub, organizationId, id, datos);
  }

  @Post(":id/estado") estado(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { estado }: EstadoDeTurnoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.turnos.cambiarEstado(req.auth!.sub, organizationId, id, estado);
  }

  @Post(":id/avisado") avisado(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.turnos.avisado(req.auth!.sub, organizationId, id);
  }
}
