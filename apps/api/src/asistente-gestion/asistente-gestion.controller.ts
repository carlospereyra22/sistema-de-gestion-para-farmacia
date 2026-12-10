import {
  Body,
  Controller,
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
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";

import { JwtAccessGuard } from "../auth/jwt-access.guard";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { bytesDelCuerpo } from "../catalogo-online/catalogo-chat.dto";
import { LARGO_DEL_MENSAJE } from "./asistente-gestion-ia";
import { AsistenteGestionService } from "./asistente-gestion.service";

class TurnoDto {
  @IsIn(["usuario", "asistente"]) quien!: "usuario" | "asistente";
  @IsString() @MaxLength(4000) texto!: string;
}

class ElegidosDto {
  @IsOptional() @IsUUID() cliente?: string;
  @IsOptional() @IsUUID() proveedor?: string;
  @IsOptional() @IsUUID() producto?: string;
  @IsOptional() @IsUUID() oferta?: string;
}

class MensajeDto {
  @IsString() @MinLength(1) @MaxLength(LARGO_DEL_MENSAJE) mensaje!: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => TurnoDto)
  charla?: TurnoDto[];
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => ElegidosDto)
  elegidos?: ElegidosDto;
}

class ArchivoDto {
  @IsString() @MinLength(1) @MaxLength(300) nombre!: string;
  @IsOptional() @IsString() @MaxLength(500) mensaje?: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsIn(["venta", "pedido"]) uso?: "venta" | "pedido";
  @IsOptional() @IsUUID() cliente?: string;
  /** La respuesta a «¿ajuste o recepción?» (mercadería para el stock). */
  @IsOptional()
  @IsIn(["ajuste", "recepcion"])
  ingreso?: "ajuste" | "recepcion";
  /** La respuesta a «¿sumar o sacar?» del ajuste de stock (DRO-47). */
  @IsOptional()
  @IsIn(["sumar", "sacar"])
  direccion?: "sumar" | "sacar";
}

class RespuestaNuevaDto {
  @IsString() @MinLength(3) @MaxLength(300) question!: string;
  @IsString() @MinLength(2) @MaxLength(1000) answer!: string;
  @IsOptional() @IsUUID() fromQuestionId?: string;
}

class CambioRespuestaDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(300) question?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(1000) answer?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

class ActivoDto {
  @IsBoolean() activo!: boolean;
}

/**
 * Asistente con IA de la gestión (DRO-46). Sólo entiende y arma borradores:
 * las operaciones se confirman con los endpoints de cada módulo.
 */
@Controller("organizations/:organizationId/asistente-gestion")
@UseGuards(JwtAccessGuard)
export class AsistenteGestionController {
  constructor(private readonly asistente: AsistenteGestionService) {}

  @Get()
  estado(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
  ) {
    return this.asistente.estado(req.auth!.sub, organizationId);
  }

  @Put("activo")
  cambiarActivo(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() body: ActivoDto,
  ) {
    return this.asistente.cambiarActivo(
      req.auth!.sub,
      organizationId,
      body.activo,
    );
  }

  // ── Lo que aprende (como el asistente del catálogo) ──────────────────────

  @Get("aprendizaje")
  aprendizaje(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
  ) {
    return this.asistente.aprendizaje(req.auth!.sub, organizationId);
  }

  @Post("respuestas")
  ensenar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() body: RespuestaNuevaDto,
  ) {
    return this.asistente.ensenar(req.auth!.sub, organizationId, body);
  }

  @Patch("respuestas/:id")
  cambiarRespuesta(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: CambioRespuestaDto,
  ) {
    return this.asistente.cambiarRespuesta(
      req.auth!.sub,
      organizationId,
      id,
      body,
    );
  }

  @Post("preguntas/:id/descartar")
  descartarPregunta(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.asistente.descartarPregunta(req.auth!.sub, organizationId, id);
  }

  /** Un archivo (los bytes en el cuerpo, hasta 10 MB); lo demás, en la dirección. */
  @Post("archivos")
  leerArchivo(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Query() datos: ArchivoDto,
  ) {
    return this.asistente.leerArchivo(
      req.auth!.sub,
      organizationId,
      datos,
      bytesDelCuerpo(req.body),
    );
  }

  @Post("mensajes")
  conversar(
    @Req() req: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) organizationId: string,
    @Body() body: MensajeDto,
  ) {
    return this.asistente.conversar(req.auth!.sub, organizationId, body);
  }
}
