import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { BranchAccessGuard } from "../auth/branch-access.guard";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { MINIMO_MAXIMO } from "./stock-minimo";
import {
  REGLAS_MAXIMAS,
  StockMinimosService,
  TIPOS_DE_MINIMO,
  type TipoDeMinimo,
} from "./stock-minimos.service";

class ReglaDeMinimoDto {
  @IsIn(TIPOS_DE_MINIMO) tipo!: TipoDeMinimo;
  @IsUUID() destinoId!: string;
  @IsInt() @Min(0) @Max(MINIMO_MAXIMO) minimo!: number;
}

class GuardarMinimosDto {
  /** null: el predeterminado (5). */
  @ValidateIf((_, valor) => valor !== null)
  @IsInt()
  @Min(0)
  @Max(MINIMO_MAXIMO)
  general!: number | null;
  @IsArray()
  @ArrayMaxSize(REGLAS_MAXIMAS)
  @ValidateNested({ each: true })
  @Type(() => ReglaDeMinimoDto)
  reglas!: ReglaDeMinimoDto[];
}

/** Mínimos para volver a pedir de la sucursal (SISTEMA-178). */
@Controller("organizations/:organizationId/branches/:branchId/stock-minimos")
@UseGuards(JwtAccessGuard, BranchAccessGuard)
export class StockMinimosController {
  constructor(private readonly minimos: StockMinimosService) {}

  @Get() leer(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Param("branchId") branchId: string,
  ) {
    return this.minimos.leer(request.auth!.sub, organizationId, branchId);
  }

  @Put() guardar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId") organizationId: string,
    @Param("branchId") branchId: string,
    @Body() body: GuardarMinimosDto,
  ) {
    return this.minimos.guardar(
      request.auth!.sub,
      organizationId,
      branchId,
      body,
    );
  }
}
