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
import { AllowWhenReadOnly } from "../platform/subscription-gate";
import {
  PreciosParaRevisarService,
  ResolverRevisionesDto,
} from "./precios-para-revisar.service";

// Precios para revisar (SISTEMA-161): compras más caras de productos cuyo
// precio no sigue al PVP. Ver docs/BUSINESS_RULES.md.
@Controller("organizations/:organizationId/catalog/precios-para-revisar")
@UseGuards(JwtAccessGuard)
export class PreciosParaRevisarController {
  constructor(private readonly revisar: PreciosParaRevisarService) {}

  @AllowWhenReadOnly()
  @Get()
  listar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.revisar.listar(request.auth!.sub, organizationId);
  }

  @AllowWhenReadOnly()
  @Get("cantidad")
  cantidad(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.revisar.cantidad(request.auth!.sub, organizationId);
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
