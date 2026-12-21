import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import type { ReportComparison } from "@gestion/contracts";
import { IsIn, IsOptional, Matches } from "class-validator";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { ReportEmpresasService } from "./report-empresas.service";

const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;

class ReportEmpresasQuery {
  @IsOptional() @Matches(CIVIL_DATE) from?: string;
  @IsOptional() @Matches(CIVIL_DATE) to?: string;
  @IsOptional()
  @IsIn(["previous", "yearAgo", "none"])
  comparison?: ReportComparison;
}

/**
 * Reporte de todas las empresas de quien pregunta (SISTEMA-178). No lleva
 * empresa en la ruta: salen de sus accesos, nunca del navegador.
 */
@Controller("reports")
@UseGuards(JwtAccessGuard)
export class ReportEmpresasController {
  constructor(private readonly reportes: ReportEmpresasService) {}

  @Get("empresas") empresas(
    @Req() req: AuthenticatedRequest,
    @Query() query: ReportEmpresasQuery,
  ) {
    return this.reportes.empresas(req.auth!.sub, query);
  }
}
