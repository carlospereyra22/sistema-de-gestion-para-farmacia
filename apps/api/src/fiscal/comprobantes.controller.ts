import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { IsString, MaxLength, MinLength } from "class-validator";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { SinSoporteEnProduccionGuard } from "../auth/soporte";
import { AllowWhenReadOnly } from "../platform/subscription-gate";
import { EmisionFiscalService } from "./emision-fiscal.service";

class RevisarComprobanteDto {
  @IsString() @MinLength(5) @MaxLength(500) motivo!: string;
}

/** Comprobantes de toda la empresa, sin pasar por su venta (SISTEMA-207). */
@Controller("organizations/:organizationId/comprobantes")
@UseGuards(JwtAccessGuard, SinSoporteEnProduccionGuard)
export class ComprobantesController {
  constructor(private readonly emision: EmisionFiscalService) {}

  /** Resuelve uno que quedó en revisión porque su número tiene otros datos. */
  @AllowWhenReadOnly()
  @Post(":documentId/revisar")
  revisar(
    @Param("organizationId") org: string,
    @Param("documentId", ParseUUIDPipe) documentId: string,
    @Req() req: AuthenticatedRequest,
    @Body() input: RevisarComprobanteDto,
  ) {
    return this.emision.resolverRevision(
      req.auth!.sub,
      org,
      documentId,
      input.motivo,
    );
  }
}
