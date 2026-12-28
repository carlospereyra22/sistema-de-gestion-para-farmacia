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
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { PuntosService } from "./puntos.service";

class ConfiguracionPuntosDto {
  @IsBoolean() paused!: boolean;
  @IsBoolean() posActive!: boolean;
  @IsBoolean() catalogActive!: boolean;
  @IsIn(["PERCENT", "PER_AMOUNT"]) earnMode!: "PERCENT" | "PER_AMOUNT";
  @ValidateIf((dto: ConfiguracionPuntosDto) => dto.earnMode === "PERCENT")
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  earnPercentBps?: number | null;
  @ValidateIf((dto: ConfiguracionPuntosDto) => dto.earnMode === "PER_AMOUNT")
  @IsString()
  @Matches(/^\d{1,15}$/)
  earnStepMinor?: string | null;
  @IsString() @Matches(/^\d{1,15}$/) pointValueMinor!: string;
  /** "5 puntos = $1": cuántos puntos valen pointValueMinor (SISTEMA-129). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  pointsPerValue?: number;
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  minRedeemPoints!: number;
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  maxRedeemPercentBps!: number;
  @ValidateIf((_dto: unknown, valor: unknown) => valor !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(120)
  expiryMonths!: number | null;
}

class AjustePuntosDto {
  @Type(() => Number)
  @IsInt()
  @Min(-100_000_000)
  @Max(100_000_000)
  points!: number;
  @IsString() @MaxLength(300) note!: string;
  @IsOptional() @IsUUID() branchId?: string;
  /** Clave del ajuste (SISTEMA-216): repetida, no suma ni resta otra vez. */
  @IsOptional() @IsUUID() requestId?: string;
}

/** Puntos de clientes (SISTEMA-129). Ver docs/PUNTOS.md. */
@Controller("organizations/:organizationId/puntos")
@UseGuards(JwtAccessGuard)
export class PuntosController {
  constructor(private readonly puntos: PuntosService) {}

  /** Si el programa está activo y con qué reglas (POS, clientes, cobros). */
  @Get()
  estado(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
  ) {
    return this.puntos.estado(request.auth!.sub, organizationId);
  }

  @Get("configuracion")
  configuracion(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
  ) {
    return this.puntos.configuracion(request.auth!.sub, organizationId);
  }

  @Put("configuracion")
  guardarConfiguracion(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() body: ConfiguracionPuntosDto,
  ) {
    return this.puntos.guardarConfiguracion(request.auth!.sub, organizationId, {
      ...body,
      earnPercentBps: body.earnPercentBps ?? null,
      earnStepMinor: body.earnStepMinor ?? null,
    });
  }

  @Get("clientes/:customerId")
  cliente(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Query("pagina") pagina?: string,
  ) {
    return this.puntos.cliente(
      request.auth!.sub,
      organizationId,
      customerId,
      Number(pagina ?? 1),
    );
  }

  @Post("clientes/:customerId/ajustes")
  ajustar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("customerId", ParseUUIDPipe) customerId: string,
    @Body() body: AjustePuntosDto,
  ) {
    return this.puntos.ajustar(
      request.auth!.sub,
      organizationId,
      customerId,
      body,
    );
  }
}
