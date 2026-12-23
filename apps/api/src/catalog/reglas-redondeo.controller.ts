import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import {
  ALCANCES_REDONDEO,
  MODOS_REDONDEO,
  PASO_MAXIMO_MINOR,
  PRECIO_MAXIMO_MINOR,
  REDONDEO_CON_PVP,
  TRAMOS_MAXIMOS,
  type AlcanceRedondeo,
  type ModoRedondeo,
  type RedondeoConPvp,
} from "./reglas-redondeo";
import {
  DESTINOS_MAXIMOS,
  ReglasRedondeoService,
} from "./reglas-redondeo.service";

class TramoDto {
  /** null: sin tope. */
  @ValidateIf((_, valor) => valor !== null)
  @IsInt()
  @Min(1)
  @Max(PRECIO_MAXIMO_MINOR)
  hasta!: number | null;
  @IsInt() @Min(1) @Max(PASO_MAXIMO_MINOR) paso!: number;
  @IsIn(MODOS_REDONDEO) modo!: ModoRedondeo;
  @IsInt() @Min(0) @Max(PASO_MAXIMO_MINOR) terminacion!: number;
}

class ReglaRedondeoDto {
  @IsString() @MaxLength(80) nombre!: string;
  @IsBoolean() activa!: boolean;
  @IsIn(ALCANCES_REDONDEO) alcance!: AlcanceRedondeo;
  @IsBoolean() redondea!: boolean;
  @IsArray()
  @ArrayMaxSize(TRAMOS_MAXIMOS)
  @ValidateNested({ each: true })
  @Type(() => TramoDto)
  tramos!: TramoDto[];
  @IsIn(REDONDEO_CON_PVP) conPvp!: RedondeoConPvp;
  @IsBoolean() todasLasListas!: boolean;
  @IsArray()
  @ArrayMaxSize(DESTINOS_MAXIMOS)
  @IsUUID(undefined, { each: true })
  destinos!: string[];
}

/** Reglas de redondeo de precios de la empresa (SISTEMA-184). */
@Controller("organizations/:organizationId/catalog/reglas-redondeo")
@UseGuards(JwtAccessGuard)
export class ReglasRedondeoController {
  constructor(private readonly reglas: ReglasRedondeoService) {}

  @Get() listar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reglas.listar(request.auth!.sub, organizationId);
  }

  /** Las activas, para que Ventas muestre el precio redondeado. */
  @Get("para-ventas") paraVentas(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reglas.paraVentas(request.auth!.sub, organizationId);
  }

  @Post() crear(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: ReglaRedondeoDto,
  ) {
    return this.reglas.guardar(request.auth!.sub, organizationId, body);
  }

  @Put(":reglaId") editar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("reglaId", ParseUUIDPipe) reglaId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: ReglaRedondeoDto,
  ) {
    return this.reglas.guardar(
      request.auth!.sub,
      organizationId,
      body,
      reglaId,
    );
  }

  @Delete(":reglaId") borrar(
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("reglaId", ParseUUIDPipe) reglaId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reglas.borrar(request.auth!.sub, organizationId, reglaId);
  }
}
