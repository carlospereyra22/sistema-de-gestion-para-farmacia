import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
  IsDefined,
} from "class-validator";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { BranchAccessGuard } from "../auth/branch-access.guard";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { assertNoEsSoporte } from "../auth/soporte";
import { CobrosOnlineService } from "../cobros-online/cobros-online.service";
import { AllowWhenReadOnly } from "../platform/subscription-gate";
import { CompleteSaleDto } from "../sales/sales.controller";
import { MercadoPagoCobrosService } from "./cobros.service";
import { MercadoPagoConexionService } from "./conexion.service";
import { firmaDeAvisoValida } from "./reglas";

class VincularDto {
  @IsString() @MinLength(5) @MaxLength(500) code!: string;
  @IsString() @MinLength(20) @MaxLength(200) state!: string;
}
class UbicacionDto {
  @IsString() @MinLength(2) @MaxLength(120) calle!: string;
  @IsString() @MinLength(1) @MaxLength(20) numero!: string;
  @IsString() @MinLength(2) @MaxLength(100) ciudad!: string;
  @IsString() @MinLength(2) @MaxLength(60) provincia!: string;
  @Type(() => Number) @IsLatitude() latitud!: number;
  @Type(() => Number) @IsLongitude() longitud!: number;
  @IsOptional() @IsString() @MaxLength(120) referencia?: string;
}
class PuntoDto {
  @Type(() => Number) @IsLatitude() latitud!: number;
  @Type(() => Number) @IsLongitude() longitud!: number;
}
class ActivaDto {
  @IsBoolean() activa!: boolean;
}
class CatalogoDto {
  @IsBoolean() habilitar!: boolean;
}
class CrearCobroDto {
  @IsUUID() requestId!: string;
  /** La venta completa, tal como se va a registrar al acreditarse. */
  @IsDefined()
  @ValidateNested()
  @Type(() => CompleteSaleDto)
  venta!: CompleteSaleDto;
}
class RegistrarDto {
  @IsOptional() @IsUUID() cashSessionId?: string;
}
class MotivoDto {
  @IsString() @MinLength(3) @MaxLength(300) motivo!: string;
}

/** Como soporte no se toca la cuenta ni se mueve plata de la farmacia. */
function sinSoporte(request: AuthenticatedRequest) {
  if (request.auth?.soporte)
    throw new ForbiddenException(
      "Como soporte no se puede cambiar la cuenta de Mercado Pago ni devolver plata. Pedíselo a la empresa.",
    );
}

/** Configuración de la cuenta de la farmacia. */
@Controller("organizations/:organizationId/mercado-pago")
@UseGuards(JwtAccessGuard)
export class MercadoPagoConexionController {
  constructor(private readonly conexion: MercadoPagoConexionService) {}

  @Get() detalle(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.conexion.detalle(request.auth!.sub, org);
  }

  @Get("ciudades") ciudades(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query("provincia") provincia: string,
  ) {
    return this.conexion.ciudades(request.auth!.sub, org, provincia);
  }

  /** La dirección del punto marcado en el mapa (SISTEMA-218). */
  @Get("direccion") direccion(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Query() punto: PuntoDto,
  ) {
    return this.conexion.direccionDelPunto(request.auth!.sub, org, punto);
  }

  @Post("conectar") conectar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    sinSoporte(request);
    return this.conexion.conectar(request.auth!.sub, org);
  }

  @Post("vincular") vincular(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: VincularDto,
  ) {
    sinSoporte(request);
    return this.conexion.vincular(request.auth!.sub, org, body);
  }

  /** Qué impide desconectar o cambiar la cuenta, y qué hacer (SISTEMA-182). */
  @Get("pendientes-de-cuenta") pendientesDeCuenta(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.conexion.pendientesDeCuenta(request.auth!.sub, org);
  }

  @Post("desconectar") desconectar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    sinSoporte(request);
    return this.conexion.desconectar(request.auth!.sub, org);
  }

  /** Probar la cuenta sin cargos (SISTEMA-179). */
  @Post("probar") probar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
  ) {
    return this.conexion.probar(request.auth!.sub, org);
  }

  /** «Habilitar en el catálogo» (SISTEMA-179), aparte de las cajas QR. */
  @Patch("catalogo") catalogo(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Body() body: CatalogoDto,
  ) {
    sinSoporte(request);
    return this.conexion.cambiarCatalogo(
      request.auth!.sub,
      org,
      body.habilitar,
    );
  }

  @Put("sucursales/:branchId") activar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Body() body: UbicacionDto,
  ) {
    sinSoporte(request);
    return this.conexion.activarSucursal(request.auth!.sub, org, branch, body);
  }

  @Patch("sucursales/:branchId") cambiar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Body() body: ActivaDto,
  ) {
    sinSoporte(request);
    return this.conexion.cambiarSucursal(
      request.auth!.sub,
      org,
      branch,
      body.activa,
    );
  }
}

/** Cobros con QR de una sucursal. */
@Controller("organizations/:organizationId/branches/:branchId/mercado-pago")
@UseGuards(JwtAccessGuard, BranchAccessGuard)
export class MercadoPagoCobrosController {
  constructor(private readonly cobros: MercadoPagoCobrosService) {}

  @Get() disponibilidad(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
  ) {
    return this.cobros.disponibilidad(request.auth!.sub, org, branch);
  }

  @Get("pendientes") pendientes(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
  ) {
    return this.cobros.pendientes(request.auth!.sub, org, branch);
  }

  @Post("cobros") crear(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Body() body: CrearCobroDto,
  ) {
    if (body.venta.fiscalEnvironment === "PRODUCTION")
      assertNoEsSoporte(request);
    return this.cobros.crear(request.auth!.sub, org, branch, body);
  }

  @Get("cobros/:cobroId") consultar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Param("cobroId", ParseUUIDPipe) id: string,
  ) {
    return this.cobros.consultar(request.auth!.sub, org, branch, id);
  }

  // Cancelar, registrar y devolver terminan algo ya empezado: siguen andando en
  // solo lectura, para no dejar plata del cliente sin resolver.
  @AllowWhenReadOnly()
  @Post("cobros/:cobroId/cancelar")
  cancelar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Param("cobroId", ParseUUIDPipe) id: string,
  ) {
    return this.cobros.cancelar(request.auth!.sub, org, branch, id);
  }

  @AllowWhenReadOnly()
  @Post("cobros/:cobroId/registrar")
  registrar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Param("cobroId", ParseUUIDPipe) id: string,
    @Body() body: RegistrarDto,
  ) {
    return this.cobros.registrar(request.auth!.sub, org, branch, id, {
      cashSessionId: body.cashSessionId,
      esSoporte: Boolean(request.auth?.soporte),
    });
  }

  @AllowWhenReadOnly()
  @Post("cobros/:cobroId/devolver")
  devolver(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Param("cobroId", ParseUUIDPipe) id: string,
    @Body() body: MotivoDto,
  ) {
    sinSoporte(request);
    return this.cobros.devolver(
      request.auth!.sub,
      org,
      branch,
      id,
      body.motivo.trim(),
    );
  }

  @AllowWhenReadOnly()
  @Post("devoluciones/:devolucionId/reintentar")
  reintentar(
    @Req() request: AuthenticatedRequest,
    @Param("organizationId", ParseUUIDPipe) org: string,
    @Param("branchId", ParseUUIDPipe) branch: string,
    @Param("devolucionId", ParseUUIDPipe) id: string,
  ) {
    sinSoporte(request);
    return this.cobros.reintentarDevolucion(request.auth!.sub, org, branch, id);
  }
}

type Aviso = {
  type?: unknown;
  topic?: unknown;
  user_id?: unknown;
  data?: { id?: unknown };
};

/**
 * Avisos de Mercado Pago. Es público: lo que vale es la firma, y aun firmado el
 * cuerpo no se cree. Sólo dice qué orden mirar; el estado se le pregunta a
 * Mercado Pago con el token de la farmacia.
 */
@Controller("mercado-pago")
export class MercadoPagoAvisosController {
  private readonly logger = new Logger("MercadoPagoAvisos");

  constructor(
    private readonly cobros: MercadoPagoCobrosService,
    private readonly online: CobrosOnlineService,
  ) {}

  @Post("avisos")
  @HttpCode(200)
  recibir(
    @Req() request: { body?: Aviso },
    @Headers("x-signature") firma: string | undefined,
    @Headers("x-request-id") requestId: string | undefined,
    @Query("data.id") idDeUrl: string | undefined,
  ) {
    const idDeCuerpo = request.body?.data?.id;
    const dataId =
      typeof idDeUrl === "string"
        ? idDeUrl
        : typeof idDeCuerpo === "string"
          ? idDeCuerpo
          : undefined;
    if (
      !firmaDeAvisoValida(
        { firma, requestId, dataId },
        process.env.MP_WEBHOOK_SECRET?.trim() ?? "",
      )
    )
      throw new UnauthorizedException("Aviso sin firma válida.");
    // Se contesta enseguida: si la consulta falla, la hacen la pantalla o el worker.
    const avisar = (que: string, hacer: () => Promise<unknown>) =>
      void hacer().catch((causa: unknown) => {
        this.logger.warn(
          `No se pudo consultar ${que}: ${causa instanceof Error ? causa.message : "error"}.`,
        );
      });
    const tipo = request.body?.type ?? request.body?.topic;
    if (dataId && tipo === "order") {
      const orderId = dataId.toUpperCase();
      // QR de Ventas y orden online del catálogo (SISTEMA-179) van aparte.
      avisar("la orden avisada", () => this.cobros.avisar(orderId));
      avisar("la orden online avisada", () =>
        this.online.avisar({ externalOrderId: orderId }),
      );
    }
    // Pago de la billetera (Checkout Pro): se consultan los intentos abiertos
    // de esa cuenta; el aviso no se cree.
    if (dataId && tipo === "payment")
      avisar("el pago avisado", () =>
        this.online.avisarPago({
          paymentId: dataId,
          cuenta:
            typeof request.body?.user_id === "string" ||
            typeof request.body?.user_id === "number"
              ? String(request.body.user_id)
              : undefined,
        }),
      );
    return { recibido: true };
  }
}
