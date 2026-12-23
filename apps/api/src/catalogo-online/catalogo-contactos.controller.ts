import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import type { TipoDeContacto } from "@gestion/contracts";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { CatalogoContactosService } from "./catalogo-contactos.service";
import { slugDe } from "./catalogo-publico.controller";

class NovedadesDto {
  @IsEmail() @MaxLength(160) mail!: string;
}
class ArrepentimientoDto {
  @IsString() @IsNotEmpty() @Matches(/\S/) @MaxLength(120) nombre!: string;
  @IsEmail() @MaxLength(160) mail!: string;
  @IsOptional() @IsString() @MaxLength(40) telefono?: string;
  @IsOptional() @IsString() @MaxLength(60) pedido?: string;
  @IsOptional() @IsString() @MaxLength(1000) detalle?: string;
}
class ListaDeContactosDto {
  @IsIn(["NOVEDADES", "ARREPENTIMIENTO"]) tipo!: TipoDeContacto;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  pagina?: number;
}
class AtendidoDto {
  @IsBoolean() atendido!: boolean;
}

/** Lo que el cliente deja en el pie del catálogo (SISTEMA-189). */
@Controller("catalogo/:slug")
export class CatalogoContactosPublicoController {
  constructor(private readonly contactos: CatalogoContactosService) {}

  @Post("novedades")
  @HttpCode(200)
  novedades(@Param("slug") slug: string, @Body() body: NovedadesDto) {
    return this.contactos.sumarANovedades(slugDe(slug), body.mail);
  }

  @Post("arrepentimiento")
  @HttpCode(201)
  arrepentimiento(
    @Param("slug") slug: string,
    @Body() body: ArrepentimientoDto,
  ) {
    return this.contactos.pedirArrepentimiento(slugDe(slug), body);
  }
}

/** Los mismos, para la gestión. */
@Controller("organizations/:organizationId/catalogo-online/contactos")
@UseGuards(JwtAccessGuard)
export class CatalogoContactosController {
  constructor(private readonly contactos: CatalogoContactosService) {}

  @Get("resumen")
  resumen(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contactos.resumen(request.auth!.sub, organizationId);
  }

  @Get("mails")
  mails(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contactos.mails(request.auth!.sub, organizationId);
  }

  @Get()
  listar(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: ListaDeContactosDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contactos.listar(
      request.auth!.sub,
      organizationId,
      query.tipo,
      query.pagina ?? 1,
    );
  }

  @Patch(":id")
  marcar(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: AtendidoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.contactos.marcarAtendido(
      request.auth!.sub,
      organizationId,
      id,
      body.atendido,
    );
  }
}
