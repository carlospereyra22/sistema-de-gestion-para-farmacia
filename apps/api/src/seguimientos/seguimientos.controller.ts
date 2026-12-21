import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { RequiereModulo } from "../organizations/modulos";
import {
  CambioDeSeguimientoDto,
  NuevoSeguimientoDto,
} from "./seguimientos.dto";
import { SeguimientosService } from "./seguimientos.service";

/** Seguimientos de clientes (SISTEMA-163): se ven en la ficha del cliente. */
@Controller("organizations/:organizationId/customers/:customerId/seguimientos")
@UseGuards(JwtAccessGuard)
@RequiereModulo("SEGUIMIENTOS")
export class SeguimientosController {
  constructor(private readonly seguimientos: SeguimientosService) {}
  @Post() crear(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Body() datos: NuevoSeguimientoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.seguimientos.crear(
      req.auth!.sub,
      organizationId,
      customerId,
      datos,
    );
  }
  @Patch(":id") cambiar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() datos: CambioDeSeguimientoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.seguimientos.cambiar(
      req.auth!.sub,
      organizationId,
      customerId,
      id,
      datos,
    );
  }
  @Post(":id/terminar") terminar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.seguimientos.terminar(
      req.auth!.sub,
      organizationId,
      customerId,
      id,
    );
  }
}
