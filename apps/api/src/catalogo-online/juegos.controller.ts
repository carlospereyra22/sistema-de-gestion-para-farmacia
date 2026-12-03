import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import type { Request } from "express";

import {
  MAX_PREMIOS,
  MIN_PREMIOS,
  TIPOS_DE_JUEGO,
  TIPOS_DE_PREMIO,
  type TipoDeJuego,
  type TipoDePremio,
} from "../accounts/juegos-reglas";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { JuegosService } from "./juegos.service";
import { COOKIE_PORTAL } from "./portal-sesion";

class ConfiguracionTicketsDto {
  @IsBoolean() ticketsActivos!: boolean;
  @IsOptional() @IsString() @Matches(/^\d{1,15}$/) ticketCadaMinor!:
    string | null;
  @IsBoolean() ticketsEnFarmacia!: boolean;
  @IsBoolean() ticketsEnCatalogo!: boolean;
}

class PremioDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @MinLength(2) @MaxLength(60) nombre!: string;
  @IsIn(TIPOS_DE_PREMIO) tipo!: TipoDePremio;
  @IsOptional() @IsString() @Matches(/^\d{1,12}$/) valor?: string | null;
  @IsInt() @Min(0) @Max(100_000) peso!: number;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) cupo?: number | null;
  @IsOptional() @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) color?: string | null;
  @IsOptional() @IsString() @MaxLength(200) descripcion?: string;
}

class JuegoDto {
  @IsIn(TIPOS_DE_JUEGO) tipo!: TipoDeJuego;
  @IsString() @MinLength(3) @MaxLength(80) nombre!: string;
  @IsOptional() @IsString() @MaxLength(300) descripcion?: string;
  @IsBoolean() activo!: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(100) costoTickets?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(10_000_000) costoPuntos?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(100) limiteDiario?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(365) venceDias?: number;
  @IsArray()
  @ArrayMinSize(MIN_PREMIOS)
  @ArrayMaxSize(MAX_PREMIOS)
  @ValidateNested({ each: true })
  @Type(() => PremioDto)
  premios!: PremioDto[];
}

class EditarJuegoDto extends JuegoDto {
  @IsISO8601({ strict: true }) expectedUpdatedAt!: string;
}

class VisibleDto {
  @IsBoolean() visible!: boolean;
}

class ActivoDto {
  @IsBoolean() activo!: boolean;
}

class CanjeDto {
  @IsString() @MaxLength(20) codigo!: string;
  @IsOptional() @IsUUID() branchId?: string;
}

class JugarDto {
  @IsUUID() requestId!: string;
  @IsIn(["TICKETS", "PUNTOS"]) pago!: "TICKETS" | "PUNTOS";
}

/** Juegos del catálogo desde la gestión (SISTEMA-132). */
@Controller("organizations/:organizationId/catalogo-online/juegos")
@UseGuards(JwtAccessGuard)
export class JuegosController {
  constructor(private readonly juegos: JuegosService) {}

  @Get()
  panel(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
  ) {
    return this.juegos.panel(request.auth!.sub, org);
  }

  @Put("configuracion")
  configuracion(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Body() body: ConfiguracionTicketsDto,
  ) {
    return this.juegos.guardarConfiguracion(request.auth!.sub, org, {
      ...body,
      ticketCadaMinor: body.ticketCadaMinor ?? null,
    });
  }

  @Put("visible")
  visible(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Body() body: VisibleDto,
  ) {
    return this.juegos.cambiarVisible(request.auth!.sub, org, body.visible);
  }

  // Antes de ":juegoId" para que "premios" no se lea como un id.
  @Get("premios")
  buscarPremio(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Query("codigo") codigo = "",
  ) {
    return this.juegos.buscarPremio(request.auth!.sub, org, codigo);
  }

  @Post("premios/canje")
  canjear(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Body() body: CanjeDto,
  ) {
    return this.juegos.canjear(
      request.auth!.sub,
      org,
      body.codigo,
      body.branchId,
    );
  }

  @Post()
  crear(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Body() body: JuegoDto,
  ) {
    return this.juegos.crearJuego(request.auth!.sub, org, body);
  }

  @Put(":juegoId")
  editar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Param("juegoId", new ParseUUIDPipe()) juegoId: string,
    @Body() body: EditarJuegoDto,
  ) {
    return this.juegos.editarJuego(request.auth!.sub, org, juegoId, body);
  }

  @Patch(":juegoId/activo")
  cambiarActivo(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Param("juegoId", new ParseUUIDPipe()) juegoId: string,
    @Body() body: ActivoDto,
  ) {
    return this.juegos.cambiarActivo(
      request.auth!.sub,
      org,
      juegoId,
      body.activo,
    );
  }

  @Delete(":juegoId")
  eliminar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", new ParseUUIDPipe()) org: string,
    @Param("juegoId", new ParseUUIDPipe()) juegoId: string,
  ) {
    return this.juegos.eliminarJuego(request.auth!.sub, org, juegoId);
  }
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const slugDe = (valor: string) =>
  SLUG.test(valor) && valor.length <= 60 ? valor : "-";

/** Juegos del catálogo público (SISTEMA-132): el cliente con su cookie. */
@Controller("catalogo/:slug/juegos")
export class JuegosPublicoController {
  constructor(private readonly juegos: JuegosService) {}

  private cookie(request: Request): unknown {
    return (request.cookies as Record<string, unknown> | undefined)?.[
      COOKIE_PORTAL
    ];
  }

  @Get()
  listar(@Param("slug") slug: string, @Req() request: Request) {
    return this.juegos.juegosPublicos(slugDe(slug), this.cookie(request));
  }

  @Get("premios")
  misPremios(@Param("slug") slug: string, @Req() request: Request) {
    return this.juegos.misPremios(slugDe(slug), this.cookie(request));
  }

  @Post(":juegoId/jugar")
  jugar(
    @Param("slug") slug: string,
    @Param("juegoId", new ParseUUIDPipe()) juegoId: string,
    @Body() body: JugarDto,
    @Req() request: Request,
  ) {
    return this.juegos.jugar(slugDe(slug), this.cookie(request), juegoId, body);
  }
}
