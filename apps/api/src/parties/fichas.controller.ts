import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { FichasService } from "./fichas.service";

/** Fichas de clientes y proveedores (SISTEMA-163). Sólo lectura. */
@Controller("organizations/:organizationId")
@UseGuards(JwtAccessGuard)
export class FichasController {
  constructor(private readonly fichas: FichasService) {}
  @Get("customers/:customerId/ficha") fichaCliente(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Query("pagina") pagina: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.fichas.fichaCliente(
      req.auth!.sub,
      organizationId,
      customerId,
      Math.min(Math.max(Number.parseInt(pagina ?? "1", 10) || 1, 1), 100000),
    );
  }
  @Get("suppliers/:supplierId/ficha") fichaProveedor(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("supplierId", ParseUUIDPipe) supplierId: string,
    @Query("pagina") pagina: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.fichas.fichaProveedor(
      req.auth!.sub,
      organizationId,
      supplierId,
      Math.min(Math.max(Number.parseInt(pagina ?? "1", 10) || 1, 1), 100000),
    );
  }
}
