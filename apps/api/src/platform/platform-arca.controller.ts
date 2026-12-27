import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { conRechazoDeArca } from "../fiscal/arca-rechazo";
import { enviarConstancia } from "../fiscal/constancia-arca";
import { assertCredentialTransport } from "../fiscal/credential-transport";
import { PlatformAdminGuard } from "./platform-admin.guard";
import { PlatformEmpresasFiscalesService } from "./platform-empresas-fiscales.service";
import { PlatformProveedorFiscalService } from "./platform-proveedor-fiscal.service";

const CUIT = /^\d{11}$/;
const CUIT_MAL = "El CUIT tiene que tener 11 números, sin guiones.";

class IdentidadDto {
  @IsString() @Matches(CUIT, { message: CUIT_MAL }) cuit!: string;
  @IsString() @MinLength(3) @MaxLength(160) nombre!: string;
  @IsOptional() @IsBoolean() confirmarOtroCuit?: boolean;
}
class PrepararDto {
  @IsString()
  @Matches(/^[A-Za-z0-9]{3,50}$/, {
    message: "El nombre del computador va con letras y números, sin espacios.",
  })
  alias!: string;
  @IsOptional() @IsBoolean() reemplazar?: boolean;
}
class CargarDto {
  @IsString() @MinLength(1) @MaxLength(24000) certificado!: string;
}
class ActivarDto {
  @IsOptional() @IsBoolean() confirmarFaltantes?: boolean;
}
class MotivoDto {
  @IsString() @MinLength(5) @MaxLength(300) motivo!: string;
}
class PasosDto {
  @IsOptional() @IsBoolean() designacionAceptada?: boolean;
  @IsOptional() @IsBoolean() computadorAsociado?: boolean;
}
class AprobarDto {
  @IsString() @Matches(CUIT, { message: CUIT_MAL }) cuit!: string;
  @IsOptional() @IsString() @MaxLength(500) motivo?: string;
  @IsOptional() @IsBoolean() confirmarOtroDueno?: boolean;
}
class CorreccionDto {
  @IsString() @MinLength(5) @MaxLength(500) nota!: string;
}

/**
 * Facturación con autorización, del lado de la plataforma (SISTEMA-207): el
 * certificado con el que se firma y las empresas que lo autorizaron.
 */
@Controller("platform/arca")
@UseGuards(PlatformAdminGuard)
export class PlatformArcaController {
  constructor(
    private readonly proveedor: PlatformProveedorFiscalService,
    private readonly empresas: PlatformEmpresasFiscalesService,
  ) {}

  @Get("proveedor")
  @Header("Cache-Control", "no-store")
  estado() {
    return this.proveedor.estado();
  }

  @Get("estado")
  @Header("Cache-Control", "no-store")
  arcaAnda() {
    return conRechazoDeArca(this.proveedor.arcaAnda());
  }

  @Put("proveedor")
  guardarIdentidad(
    @Req() req: AuthenticatedRequest,
    @Body() input: IdentidadDto,
  ) {
    return this.proveedor.guardarIdentidad(req.auth!.sub, input);
  }

  @Post("certificados")
  @HttpCode(200)
  preparar(@Req() req: AuthenticatedRequest, @Body() input: PrepararDto) {
    return this.proveedor.preparar(req.auth!.sub, input);
  }

  @Get("certificados/:id/solicitud")
  @Header("Cache-Control", "no-store")
  solicitud(@Param("id", ParseUUIDPipe) id: string) {
    return this.proveedor.solicitud(id);
  }

  @Post("certificados/:id/archivo")
  @HttpCode(200)
  cargar(
    @Req() req: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { certificado }: CargarDto,
  ) {
    assertCredentialTransport(req);
    return this.proveedor.cargar(req.auth!.sub, id, certificado);
  }

  @Post("certificados/:id/probar")
  @HttpCode(200)
  probar(@Param("id", ParseUUIDPipe) id: string) {
    return conRechazoDeArca(this.proveedor.probar(id));
  }

  @Post("certificados/:id/activar")
  @HttpCode(200)
  activar(
    @Req() req: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: ActivarDto,
  ) {
    return conRechazoDeArca(this.proveedor.activar(req.auth!.sub, id, input));
  }

  @Post("frenar")
  @HttpCode(200)
  frenar(@Req() req: AuthenticatedRequest, @Body() { motivo }: MotivoDto) {
    return this.proveedor.frenar(req.auth!.sub, motivo);
  }

  @Post("reanudar")
  @HttpCode(200)
  reanudar(@Req() req: AuthenticatedRequest) {
    return this.proveedor.reanudar(req.auth!.sub);
  }

  @Get("empresas")
  @Header("Cache-Control", "no-store")
  listar() {
    return this.empresas.listar();
  }

  @Post("empresas/:id/pasos")
  @HttpCode(200)
  marcarPasos(
    @Req() req: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: PasosDto,
  ) {
    return this.empresas.marcarPasos(req.auth!.sub, id, input);
  }

  @Post("empresas/:id/aprobar")
  @HttpCode(200)
  aprobar(
    @Req() req: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: AprobarDto,
  ) {
    return this.empresas.aprobar(req.auth!.sub, id, input);
  }

  @Post("empresas/:id/corregir")
  @HttpCode(200)
  corregir(
    @Req() req: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { nota }: CorreccionDto,
  ) {
    return this.empresas.pedirCorreccion(req.auth!.sub, id, nota);
  }

  @Post("empresas/:id/pausar")
  @HttpCode(200)
  pausar(
    @Req() req: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() { motivo }: MotivoDto,
  ) {
    return this.empresas.pausar(req.auth!.sub, id, motivo);
  }

  @Post("empresas/:id/reanudar")
  @HttpCode(200)
  reanudarEmpresa(
    @Req() req: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.empresas.pausar(req.auth!.sub, id, null);
  }

  @Post("empresas/:id/verificar")
  @HttpCode(200)
  verificar(@Param("id", ParseUUIDPipe) id: string) {
    return conRechazoDeArca(this.empresas.verificar(id));
  }

  @Get("empresas/:id/constancias/:constanciaId")
  async constancia(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("constanciaId", ParseUUIDPipe) constanciaId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return enviarConstancia(
      await this.empresas.constancia(id, constanciaId),
      response,
    );
  }
}
