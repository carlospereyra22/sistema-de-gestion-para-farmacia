import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import {
  PreciosParaRevisarService,
  ResolverRevisionesDto,
} from "./precios-para-revisar.service";

// Precios para revisar (SISTEMA-161): compras más caras de productos cuyo
// precio no sigue al PVP. Ver docs/BUSINESS_RULES.md. También con la base sola:
// una pañalera vende productos con PVP (SISTEMA-193).
@Controller("organizations/:organizationId/catalog/precios-para-revisar")
@UseGuards(JwtAccessGuard)
@RequiereModulo("MEDICAMENTOS", "BASE_PVP")
export class PreciosParaRevisarController {
  constructor(private readonly revisar: PreciosParaRevisarService) {}

  @Get()
  listar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.revisar.listar(request.auth!.sub, organizationId);
  }

  @Get("cantidad")
  cantidad(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.revisar.cantidad(request.auth!.sub, organizationId);
  }

  /** Abrir Para revisar los marca como vistos (SISTEMA-209). */
  @Post("vistos")
  marcarVistos(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.revisar.marcarVistos(request.auth!.sub, organizationId);
  }

  @Get("sin-actualizar")
  sinActualizar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.revisar.sinActualizar(request.auth!.sub, organizationId);
  }

  @Post("resolver")
  resolver(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: ResolverRevisionesDto,
  ) {
    return this.revisar.resolver(request.auth!.sub, organizationId, body);
  }
}
