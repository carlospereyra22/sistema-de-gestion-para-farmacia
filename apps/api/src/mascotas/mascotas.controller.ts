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
  AnularAtencionDto,
  CambioDeAtencionDto,
  CambioDeMascotaDto,
  EstadoDeMascotaDto,
  ListaDeMascotasQuery,
  NuevaAtencionDto,
  NuevaMascotaDto,
  ProximaDto,
  ProximosQuery,
} from "./mascotas.dto";
import { MascotasService } from "./mascotas.service";

/** Mascotas de una veterinaria (SISTEMA-202). */
@Controller("organizations/:organizationId/mascotas")
@UseGuards(JwtAccessGuard)
@RequiereModulo("MASCOTAS")
export class MascotasController {
  constructor(private readonly mascotas: MascotasService) {}

  @Get() lista(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() filtros: ListaDeMascotasQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.lista(req.auth!.sub, organizationId, filtros);
  }

  @Get("proximos") proximos(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() { filtro, pagina }: ProximosQuery,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.proximos(
      req.auth!.sub,
      organizationId,
      filtro,
      pagina,
    );
  }

  @Get(":id") ficha(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.ficha(req.auth!.sub, organizationId, id);
  }

  @Post() crear(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: NuevaMascotaDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.crear(req.auth!.sub, organizationId, datos);
  }

  @Patch(":id") cambiar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: CambioDeMascotaDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.cambiar(req.auth!.sub, organizationId, id, datos);
  }

  @Post(":id/estado") estado(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { active }: EstadoDeMascotaDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.cambiarEstado(
      req.auth!.sub,
      organizationId,
      id,
      active,
    );
  }

  @Post(":id/atenciones") atender(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: NuevaAtencionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.atender(req.auth!.sub, organizationId, id, datos);
  }

  @Patch(":id/atenciones/:atencionId") corregir(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("atencionId", ParseUUIDPipe) atencionId: string,
    @Body() datos: CambioDeAtencionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.corregir(
      req.auth!.sub,
      organizationId,
      id,
      atencionId,
      datos,
    );
  }

  @Post(":id/atenciones/:atencionId/anular") anular(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("atencionId", ParseUUIDPipe) atencionId: string,
    @Body() { motivo }: AnularAtencionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.anular(
      req.auth!.sub,
      organizationId,
      id,
      atencionId,
      motivo,
    );
  }

  @Post(":id/atenciones/:atencionId/proxima-lista") proximaLista(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("atencionId", ParseUUIDPipe) atencionId: string,
    @Body() { proximaFecha }: ProximaDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.marcarProxima(
      req.auth!.sub,
      organizationId,
      id,
      atencionId,
      proximaFecha,
      "DESCARTADA",
    );
  }

  @Post(":id/atenciones/:atencionId/avisada") avisada(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("atencionId", ParseUUIDPipe) atencionId: string,
    @Body() { proximaFecha }: ProximaDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mascotas.marcarProxima(
      req.auth!.sub,
      organizationId,
      id,
      atencionId,
      proximaFecha,
      "AVISADA",
    );
  }
}
