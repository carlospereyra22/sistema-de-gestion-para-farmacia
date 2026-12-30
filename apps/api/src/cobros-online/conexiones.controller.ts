import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import {
  CobrosConexionesService,
  PROVEEDORES_CON_CLAVES,
  type ProveedorConClaves,
} from "./conexiones.service";

/** Las claves de la cuenta; qué pide cada proveedor, en conexiones.service.ts. */
class ConectarDto {
  @IsString() @MinLength(1) @MaxLength(60) cuenta!: string;
  @IsOptional() @IsString() @MaxLength(200) clave?: string;
  @IsOptional() @IsString() @MaxLength(120) clavePublica?: string;
  @IsOptional() @IsString() @MaxLength(40) procesador?: string;
}
class HabilitarDto {
  @IsBoolean() habilitar!: boolean;
}

/** Como soporte no se toca la cuenta por donde entra la plata de la empresa. */
function sinSoporte(request: AuthenticatedRequest) {
  if (request.auth?.soporte)
    throw new ForbiddenException(
      "Como soporte no se puede cambiar la cuenta de cobro de la empresa. Pedíselo a ella.",
    );
}

const proveedor = () =>
  Param(
    "proveedor",
    new ParseEnumPipe(
      Object.fromEntries(PROVEEDORES_CON_CLAVES.map((p) => [p, p])),
    ),
  );

/** Cuentas de Payway y de MODO de la empresa (SISTEMA-225). */
@Controller("organizations/:organizationId/cobros-online/:proveedor")
@UseGuards(JwtAccessGuard)
export class CobrosConexionesController {
  constructor(private readonly conexiones: CobrosConexionesService) {}

  @Get() detalle(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @proveedor() cual: ProveedorConClaves,
  ) {
    return this.conexiones.detalle(request.auth!.sub, org, cual);
  }

  @Put() conectar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @proveedor() cual: ProveedorConClaves,
    @Body() body: ConectarDto,
  ) {
    sinSoporte(request);
    return this.conexiones.conectar(request.auth!.sub, org, cual, body);
  }

  /** Prueba las claves guardadas, sin cobrar. */
  @Post("probar") @HttpCode(200) probar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @proveedor() cual: ProveedorConClaves,
  ) {
    return this.conexiones.probar(request.auth!.sub, org, cual);
  }

  @Patch("tienda") tienda(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @proveedor() cual: ProveedorConClaves,
    @Body() body: HabilitarDto,
  ) {
    sinSoporte(request);
    return this.conexiones.cambiarCatalogo(
      request.auth!.sub,
      org,
      cual,
      body.habilitar,
    );
  }

  /** Qué impide desconectar o cambiar la cuenta, y qué hacer. */
  @Get("pendientes") pendientes(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @proveedor() cual: ProveedorConClaves,
  ) {
    return this.conexiones.pendientes(request.auth!.sub, org, cual);
  }

  @Post("desconectar") @HttpCode(200) desconectar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @proveedor() cual: ProveedorConClaves,
  ) {
    sinSoporte(request);
    return this.conexiones.desconectar(request.auth!.sub, org, cual);
  }
}
