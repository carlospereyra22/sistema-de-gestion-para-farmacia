import {
  Body,
  Controller,
  ExecutionContext,
  Get,
  Header,
  HttpCode,
  Injectable,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { ModalidadFiscal } from "@gestion/contracts";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { SinSoporteEnProduccionGuard } from "../auth/soporte";
import { bytesDelCuerpo } from "../catalogo-online/catalogo-chat.dto";
import { conRechazoDeArca } from "./arca-rechazo";
import { enviarConstancia } from "./constancia-arca";
import { ambienteDelAlta } from "./fiscal-environment";
import { IvaDeProductosService } from "./iva-de-productos.service";
import { PUNTO_MAXIMO } from "./puntos-arca";
import { PuntosFiscalesService } from "./puntos-fiscales.service";
import { VinculosFiscalesService } from "./vinculos-fiscales.service";

class ModalidadDto {
  @IsIn(["OWN", "DELEGATED"]) modo!: ModalidadFiscal;
}
class ComprobanteHabitualDto {
  @IsBoolean() factura!: boolean;
}
class ConstanciaDto {
  @IsString() @MinLength(1) @MaxLength(300) nombre!: string;
}
class AsignarPuntoDto {
  @IsInt() @Min(1) @Max(PUNTO_MAXIMO) punto!: number;
  @IsBoolean() exclusivo!: boolean;
  @IsOptional() @IsBoolean() confirmarCambio?: boolean;
}

/** Con la ARCA de prueba, soporte puede ayudar con el alta; con la real, no. */
@Injectable()
export class AltaSinSoporteGuard extends SinSoporteEnProduccionGuard {
  override canActivate(context: ExecutionContext) {
    return ambienteDelAlta() === "HOMOLOGATION" || super.canActivate(context);
  }
}

/**
 * Alta de la facturación de una empresa (SISTEMA-207): cómo se conecta con
 * ARCA, la autorización y los puntos de venta. Ninguna de estas rutas emite.
 */
@Controller("organizations/:organizationId/vinculo-arca")
@UseGuards(JwtAccessGuard, AltaSinSoporteGuard)
export class VinculoArcaController {
  constructor(
    private readonly vinculos: VinculosFiscalesService,
    private readonly puntos: PuntosFiscalesService,
    private readonly iva: IvaDeProductosService,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  estado(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.vinculos.estado(req.auth!.sub, org);
  }

  @Get("historial")
  @Header("Cache-Control", "no-store")
  historial(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.vinculos.historial(req.auth!.sub, org);
  }

  @Get("otras-empresas")
  @Header("Cache-Control", "no-store")
  otrasEmpresas(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.vinculos.datosDeOtrasEmpresas(req.auth!.sub, org);
  }

  /** Cuántos productos hay con cada IVA, para que la inscripta lo confirme. */
  @Get("iva")
  @Header("Cache-Control", "no-store")
  ivaDeProductos(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.iva.resumen(req.auth!.sub, org);
  }

  @Post("iva")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async confirmarIva(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    await this.iva.confirmar(req.auth!.sub, org);
    return this.vinculos.estado(req.auth!.sub, org);
  }

  /** Si cada cobro de la sucursal arranca en Factura o en comprobante interno. */
  @Put("comprobante-habitual/:branchId")
  @Header("Cache-Control", "no-store")
  comprobanteHabitual(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Req() req: AuthenticatedRequest,
    @Body() { factura }: ComprobanteHabitualDto,
  ) {
    return this.vinculos.elegirComprobanteHabitual(
      req.auth!.sub,
      org,
      branchId,
      factura,
    );
  }

  @Post("modalidad")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  modalidad(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
    @Body() { modo }: ModalidadDto,
  ) {
    return conRechazoDeArca(
      this.vinculos.elegirModalidad(req.auth!.sub, org, modo),
    );
  }

  @Post("aviso")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  avisar(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.vinculos.avisar(req.auth!.sub, org);
  }

  /** La constancia: los bytes en el cuerpo, hasta 10 MB. */
  @Post("constancias")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  subirConstancia(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
    @Query() { nombre }: ConstanciaDto,
  ) {
    return this.vinculos.subirConstancia(
      req.auth!.sub,
      org,
      nombre,
      bytesDelCuerpo(req.body),
    );
  }

  @Get("constancias/:id")
  async constancia(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    return enviarConstancia(
      await this.vinculos.constancia(req.auth!.sub, org, id),
      response,
    );
  }

  @Post("verificar")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  verificar(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return conRechazoDeArca(this.vinculos.verificar(req.auth!.sub, org));
  }

  @Post("desvincular")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  desvincular(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.vinculos.desvincular(req.auth!.sub, org);
  }

  @Get("puntos")
  @Header("Cache-Control", "no-store")
  listarPuntos(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return conRechazoDeArca(this.puntos.listar(req.auth!.sub, org));
  }

  @Put("puntos/:branchId")
  @Header("Cache-Control", "no-store")
  async asignarPunto(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Req() req: AuthenticatedRequest,
    @Body() input: AsignarPuntoDto,
  ) {
    await conRechazoDeArca(
      this.puntos.asignar(req.auth!.sub, org, { branchId, ...input }),
    );
    return this.vinculos.estado(req.auth!.sub, org);
  }

  /** Por qué número va cada comprobante del punto, antes de elegirlo o activar. */
  @Get("puntos/:branchId/series")
  @Header("Cache-Control", "no-store")
  series(
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branchId: string,
    @Req() req: AuthenticatedRequest,
    @Query("punto", new ParseIntPipe({ optional: true })) punto?: number,
  ) {
    return conRechazoDeArca(
      this.puntos.series(req.auth!.sub, org, branchId, punto),
    );
  }
}
