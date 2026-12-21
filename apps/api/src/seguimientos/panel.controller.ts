import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import { SeguimientosPanelService } from "./panel.service";
import {
  AvisoDto,
  ConfiguracionWhatsappDto,
  DescarteDto,
  PruebaWhatsappDto,
} from "./seguimientos.dto";
import { WhatsappService } from "./whatsapp.service";

const UUID = /^[0-9a-f-]{36}$/i;

/** Sección Seguimientos y su WhatsApp (SISTEMA-163). */
@Controller("organizations/:organizationId")
@UseGuards(JwtAccessGuard)
@RequiereModulo("SEGUIMIENTOS")
export class SeguimientosPanelController {
  constructor(
    private readonly panel: SeguimientosPanelService,
    private readonly whatsapp: WhatsappService,
  ) {}

  @Get("seguimientos") lista(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() req: AuthenticatedRequest,
    @Query("cliente") cliente?: string,
  ) {
    return this.panel.lista(
      req.auth!.sub,
      organizationId,
      cliente && UUID.test(cliente) ? cliente : undefined,
    );
  }

  @Get("seguimientos/sugeridos") sugeridos(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.panel.sugeridos(req.auth!.sub, organizationId);
  }

  @Post("seguimientos/sugeridos/descartar") descartar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: DescarteDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.panel.descartar(
      req.auth!.sub,
      organizationId,
      datos.customerId,
      datos.productId,
    );
  }

  @Post("seguimientos/:id/avisado") avisado(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: AvisoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.panel.avisado(req.auth!.sub, organizationId, id, datos.mensaje);
  }

  @Post("seguimientos/:id/enviar") enviar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: AvisoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.panel.enviarAhora(
      req.auth!.sub,
      organizationId,
      id,
      datos.mensaje,
    );
  }

  @Get("whatsapp") verWhatsapp(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.whatsapp.ver(req.auth!.sub, organizationId);
  }

  @Put("whatsapp") guardarWhatsapp(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: ConfiguracionWhatsappDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.whatsapp.guardar(req.auth!.sub, organizationId, datos);
  }

  @Post("whatsapp/probar") probarWhatsapp(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() datos: PruebaWhatsappDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.whatsapp.probar(req.auth!.sub, organizationId, datos.telefono);
  }
}
