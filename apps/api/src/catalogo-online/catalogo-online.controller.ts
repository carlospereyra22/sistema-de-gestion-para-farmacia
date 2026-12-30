import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
  type PipeTransform,
} from "@nestjs/common";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
  IsDefined,
} from "class-validator";
import { Type } from "class-transformer";
import type { Response } from "express";
import { BASES_DISENO, type BaseDisenoCatalogo } from "@gestion/contracts";
import { DIAS_DE_MENSAJES } from "./catalogo-chat-vencimiento";
import { CatalogoDisenoService } from "./catalogo-diseno.service";
import { LIMITE_PARA_OCULTAR } from "./productos-para-ocultar";
import { CatalogoSucursalesService } from "./catalogo-sucursales.service";
import { CatalogoFormasPagoService } from "./catalogo-formas-pago.service";
import { CatalogoConveniosService } from "./catalogo-convenios.service";
import { enviarArchivo } from "./catalogo-chat.controller";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { FacturaDelPedidoDto } from "../fiscal/sale-fiscal-options";
import {
  ALCANCES_MINIMO,
  ENCUADRES_CELULAR,
  MAX_BANNERS,
  MAX_DESTINOS,
  SEPARACIONES_AVISO,
  TIPOS_DESTINO,
} from "./catalogo-banners";
import { CatalogoBannersService } from "./catalogo-banners.service";
import { CatalogoGruposService } from "./catalogo-grupos.service";
import { MAX_GRUPOS } from "../parties/grupos-clientes";
import type { EstadoPedido } from "./catalogo-reglas";
import {
  CatalogoOnlineService,
  type DecisionPedido,
} from "./catalogo-online.service";

const ESTADOS: EstadoPedido[] = [
  "RECEIVED",
  "CONFIRMED",
  "REJECTED",
  "DELIVERED",
  "CANCELLED",
];
const DECISIONES: DecisionPedido[] = ["confirmar", "rechazar", "entregar"];

class FranjaHorarioDto {
  @IsInt() @Min(0) @Max(6) day!: number;
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) from!: string;
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) to!: string;
}

class HorasDto {
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) from!: string;
  @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) to!: string;
}

/** Día especial del chat (DRO-39): cerrado o con horario especial. */
class DiaEspecialDto {
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsString() @MaxLength(80) name!: string;
  @IsIn(["cerrado", "especial"]) mode!: "cerrado" | "especial";
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => HorasDto)
  hours!: HorasDto[];
}

/** Lo elegido en el diálogo, sin guardar todavía (SISTEMA-180). */
class OcultosElegidosDto {
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID("all", { each: true })
  productIds!: string[];
  /** Con sus subcategorías. */
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID("all", { each: true })
  categoryIds!: string[];
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID("all", { each: true })
  laboratoryIds!: string[];
  @IsBoolean() hideOpenedBoxUnits!: boolean;
}

/** Una página para elegir qué ocultar, buscada en el servidor. */
class BuscarParaOcultarDto {
  @IsOptional() @IsString() @MaxLength(120) texto?: string;
  /** La categoría elegida con sus subcategorías. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID("all", { each: true })
  categoryIds?: string[];
  @IsOptional() @IsUUID() laboratoryId?: string;
  @IsOptional() @IsBoolean() soloOcultos?: boolean;
  @IsOptional() @IsBoolean() conConteos?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(LIMITE_PARA_OCULTAR) limite?: number;
  @IsDefined()
  @ValidateNested()
  @Type(() => OcultosElegidosDto)
  ocultos!: OcultosElegidosDto;
}

/** Productos del catálogo (SISTEMA-163): lo que la farmacia saca. */
class ProductosOcultosDto {
  @IsArray()
  @ArrayMaxSize(5000)
  @IsUUID("all", { each: true })
  productIds!: string[];
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID("all", { each: true })
  categoryIds!: string[];
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID("all", { each: true })
  laboratoryIds!: string[];
  @IsBoolean() hideOpenedBoxUnits!: boolean;
}

class ConfiguracionDto {
  @IsString() @MinLength(3) @MaxLength(60) slug!: string;
  @IsUUID() branchId!: string;
  @IsBoolean() published!: boolean;
  @IsString() @MinLength(1) @MaxLength(80) displayName!: string;
  @IsBoolean() requireLogin!: boolean;
  @IsBoolean() showPricesPublic!: boolean;
  @IsBoolean() showOutOfStock!: boolean;
  @IsOptional() @IsUUID() priceListId!: string | null;
  @IsBoolean() pickupEnabled!: boolean;
  @IsBoolean() deliveryEnabled!: boolean;
  @IsBoolean() deductStockOnDelivery!: boolean;
  // Pedir sin stock (SISTEMA-127): el ajuste de la preventa.
  @IsOptional() @IsBoolean() allowOutOfStock?: boolean;
  // Receta en el catálogo (SISTEMA-127): publicarlos y si se envían.
  @IsOptional() @IsBoolean() showPrescription?: boolean;
  @IsOptional() @IsBoolean() prescriptionDelivery?: boolean;
  // Módulo Productos (SISTEMA-133): lista y favoritos.
  @IsOptional() @IsBoolean() productListEnabled?: boolean;
  // Semáforo de stock (SISTEMA-133): interruptor propio.
  @IsOptional() @IsBoolean() stockLevelsEnabled?: boolean;
  // Registro de clientes desde el catálogo, con correo o Google (SISTEMA-172).
  @IsOptional() @IsBoolean() selfSignupEnabled?: boolean;
  // Semáforo de stock (SISTEMA-133): hasta cuántas unidades es Bajo y Medio.
  @IsOptional() @IsInt() @Min(1) @Max(1_000_000) stockLowMax?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1_000_000) stockMediumMax?: number;
  // Franjas de aviso (SISTEMA-124): sin el campo, no cambian.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  announcements?: string[];
  @IsOptional() @IsIn(SEPARACIONES_AVISO) announcementSpacing?: string;
  // Pedido mínimo en centavos (SISTEMA-124); vacío o null, sin mínimo.
  @IsOptional()
  @IsString()
  @MaxLength(20)
  minimumOrderMinor?: string | null;
  // A qué pedidos aplica el mínimo (SISTEMA-125): ALL o DELIVERY.
  @IsOptional() @IsIn(ALCANCES_MINIMO) minimumOrderScope?: string;
  // Chat del catálogo (SISTEMA-135); las reglas finas, en catalogo-chat-reglas.ts.
  @IsOptional() @IsBoolean() chatEnabled?: boolean;
  @IsOptional() @IsString() @MaxLength(100) chatBubble?: string;
  @IsOptional() @IsString() @MaxLength(400) chatGreeting?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  chatQuickReplies?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(14)
  @ValidateNested({ each: true })
  @Type(() => FranjaHorarioDto)
  chatHours?: FranjaHorarioDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(120)
  @ValidateNested({ each: true })
  @Type(() => DiaEspecialDto)
  chatHolidays?: DiaEspecialDto[];
  @IsOptional() @IsBoolean() chatBotEnabled?: boolean;
  @IsOptional() @IsIn(["FUERA_DE_HORARIO", "SIEMPRE"]) chatBotMode?: string;
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  chatBotStaffSilenceMinutes?: number;
  /** Días que se guardan los mensajes del chat; null = nunca (SISTEMA-137). */
  @IsOptional() @IsIn(DIAS_DE_MENSAJES) chatRetentionDays?: number | null;
  @IsOptional() @IsString() @MaxLength(60) whatsappPhone?: string | null;
}

class LogoDto {
  // JPEG, PNG o WebP en data URL, hasta 60 KB (SISTEMA-189).
  @IsOptional() @IsString() @MaxLength(82_000) dataUrl?: string | null;
}

class BannerNuevoDto {
  // El data URL de la imagen (hasta 300 KB en base64).
  @IsString() @MaxLength(410_000) image!: string;
  // Imagen para celular (SISTEMA-140), opcional.
  @IsOptional() @IsString() @MaxLength(410_000) mobileImage?: string | null;
  // Sin imagen para celular, qué parte se ve.
  @IsOptional() @IsIn(ENCUADRES_CELULAR) mobileFit?: string;
  @IsString() @MaxLength(200) title!: string;
  // Sin tipo (o null), el banner no lleva a ningún lado.
  @IsOptional() @IsIn(TIPOS_DESTINO) linkType?: string | null;
  @IsOptional() @IsString() @MaxLength(200) linkValue?: string | null;
  // Uno o varios ids del destino (SISTEMA-125).
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_DESTINOS)
  @IsUUID("all", { each: true })
  linkValues?: string[] | null;
  // Grupos de clientes que lo ven (SISTEMA-127); vacío = todos.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_GRUPOS)
  @IsUUID("all", { each: true })
  customerGroupIds?: string[];
}

class CambioBannerDto {
  // Sólo si se reemplaza la imagen.
  @IsOptional() @IsString() @MaxLength(410_000) image?: string;
  // Imagen para celular (SISTEMA-140): sin el campo no cambia; null la quita.
  @IsOptional() @IsString() @MaxLength(410_000) mobileImage?: string | null;
  @IsOptional() @IsIn(ENCUADRES_CELULAR) mobileFit?: string;
  @IsString() @MaxLength(200) title!: string;
  @IsOptional() @IsIn(TIPOS_DESTINO) linkType?: string | null;
  @IsOptional() @IsString() @MaxLength(200) linkValue?: string | null;
  // Uno o varios ids del destino (SISTEMA-125).
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_DESTINOS)
  @IsUUID("all", { each: true })
  linkValues?: string[] | null;
  // Grupos de clientes que lo ven (SISTEMA-127); vacío = todos.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_GRUPOS)
  @IsUUID("all", { each: true })
  customerGroupIds?: string[];
  @IsISO8601() expectedUpdatedAt!: string;
}

/** Nombre de un grupo de clientes (SISTEMA-127). */
class GrupoDto {
  @IsString() @MaxLength(80) name!: string;
}

/** Grupo de un cliente: el id o null para dejarlo sin grupo (SISTEMA-127). */
class GrupoDelClienteDto {
  @IsOptional() @IsUUID() groupId!: string | null;
}

/** Borrador del diseño propio (SISTEMA-139); el documento lo valida el servicio. */
class DisenoDto {
  @IsObject() diseno!: Record<string, unknown>;
  // La versión leída (null si todavía no hay diseño guardado).
  @IsOptional() @IsISO8601() version!: string | null;
}

class BasePredeterminadaDto {
  @IsIn(BASES_DISENO) base!: BaseDisenoCatalogo;
}

class PublicarDisenoDto {
  @IsISO8601() version!: string;
}

class GuardarComoDto {
  @IsString() @MaxLength(200) nombre!: string;
}

class CambiarGuardadoDto {
  @IsOptional() @IsString() @MaxLength(200) nombre?: string;
  // Pone en el guardado lo que hay ahora en el borrador.
  @IsOptional() @IsBoolean() reemplazar?: boolean;
}

class UsarGuardadoDto {
  @IsOptional() @IsISO8601() version!: string | null;
}

class ImagenDisenoDto {
  // Data URL de hasta 400 KB (en base64, unos 535.000 caracteres).
  @IsString() @MaxLength(540_000) dataUrl!: string;
}

class OrdenBannersDto {
  @IsArray()
  @ArrayMaxSize(MAX_BANNERS)
  @IsUUID("all", { each: true })
  ids!: string[];
}

class UsuarioNuevoDto {
  @IsUUID() customerId!: string;
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(8) @MaxLength(200) password!: string;
  // Mínimo propio en centavos (SISTEMA-125); vacío o null, el de la farmacia.
  @IsOptional() @IsString() @MaxLength(20) minimumOrderMinor?: string | null;
}

class CambioUsuarioDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(200) password?: string;
  @IsOptional() @IsString() @MaxLength(20) minimumOrderMinor?: string | null;
}

/** Nombre, dirección y teléfono de una sucursal (SISTEMA-173). */
class DatosDeSucursalDto {
  @IsString() @MinLength(1) @MaxLength(120) nombre!: string;
  @IsString() @MaxLength(160) direccion!: string;
  @IsString() @MaxLength(100) ciudad!: string;
  @IsString() @MaxLength(100) provincia!: string;
  @IsString() @MaxLength(40) telefono!: string;
}

/** Configuración → Sucursales del catálogo (SISTEMA-173). */
class SucursalDelCatalogoDto {
  @IsUUID() branchId!: string;
  @IsBoolean() enabled!: boolean;
  @IsBoolean() pickupEnabled!: boolean;
  @IsBoolean() deliveryEnabled!: boolean;
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  @Max(999.9)
  deliveryRadiusKm!: number | null;
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsLatitude()
  latitud!: number | null;
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsLongitude()
  longitud!: number | null;
  /** Datos de la sucursal, editables desde acá (SISTEMA-173). */
  @IsOptional()
  @ValidateNested()
  @Type(() => DatosDeSucursalDto)
  datos?: DatosDeSucursalDto;
}

class SucursalesDelCatalogoDto {
  @IsIn(["UNICA", "VARIAS"]) modo!: "UNICA" | "VARIAS";
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SucursalDelCatalogoDto)
  sucursales!: SucursalDelCatalogoDto[];
}

class PuntoGestionDto {
  @Type(() => Number) @IsLatitude() lat!: number;
  @Type(() => Number) @IsLongitude() lng!: number;
}

class BusquedaDireccionGestionDto {
  @IsString() @MinLength(3) @MaxLength(160) q!: string;
}

class FiltroPedidosDto {
  @IsOptional() @IsIn(ESTADOS) estado?: EstadoPedido;
  /** Sólo una de sus sucursales (SISTEMA-173). */
  @IsOptional() @IsUUID() sucursal?: string;
  /** Página de la lista y cuántos por página (SISTEMA-211). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  pagina?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  porPagina?: number;
  /** Uno solo, para «Ver pedido» (SISTEMA-211). */
  @IsOptional() @IsUUID() pedido?: string;
}

class DecisionDto {
  @IsIn(ESTADOS) expectedStatus!: EstadoPedido;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  /** Al entregar: la factura elegida; sin ella, comprobante interno. */
  @IsOptional()
  @ValidateNested()
  @Type(() => FacturaDelPedidoDto)
  factura?: FacturaDelPedidoDto;
  /** Al entregar: la caja en la que está trabajando ese equipo. */
  @IsOptional() @IsUUID() cashRegisterId?: string;
}

/** Datos para transferir (SISTEMA-179); las reglas, en catalogo-formas-pago.ts. */
class DatosDeTransferenciaDto {
  @IsOptional() @IsString() @MaxLength(40) cbu?: string | null;
  @IsOptional() @IsString() @MaxLength(40) alias?: string | null;
  @IsOptional() @IsString() @MaxLength(160) titular?: string | null;
  @IsOptional() @IsString() @MaxLength(20) cuit?: string | null;
  @IsOptional() @IsString() @MaxLength(120) banco?: string | null;
  @IsOptional() @IsString() @MaxLength(300) nota?: string | null;
}

/** Cómo terminó un cobro que requería revisión (SISTEMA-182). */
class ResolverRevisionDto {
  @IsIn(["COBRADO", "NO_COBRADO"]) resultado!: "COBRADO" | "NO_COBRADO";
}

/** Formas de pago del catálogo (SISTEMA-179). */
class FormasDePagoDto {
  @IsBoolean() cashEnabled!: boolean;
  /** En qué entregas vale el efectivo (SISTEMA-182); sin mandar, quedan igual. */
  @IsOptional() @IsBoolean() cashDeliveryEnabled?: boolean;
  @IsOptional() @IsBoolean() cashPickupEnabled?: boolean;
  @IsBoolean() transferEnabled!: boolean;
  @IsBoolean() cardEnabled!: boolean;
  @IsBoolean() mercadoPagoEnabled!: boolean;
  /** MODO (SISTEMA-225); sin mandar, queda como estaba. */
  @IsOptional() @IsBoolean() modoEnabled?: boolean;
  /** Cuotas y financiación (SISTEMA-179); sin mandar, quedan como estaban. */
  @IsOptional()
  @ValidateIf((_, valor) => valor !== null)
  @IsInt()
  @Min(1)
  @Max(36)
  cardMaxInstallments?: number | null;
  @IsOptional() @IsBoolean() cardCreditEnabled?: boolean;
  @IsOptional() @IsBoolean() cardDebitEnabled?: boolean;
  // Una o varias cuentas (el tope y lo demás, en catalogo-formas-pago.ts).
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => DatosDeTransferenciaDto)
  cuentas!: DatosDeTransferenciaDto[];
}

/** Convenio o beneficio de pago (SISTEMA-179); las reglas, en cobros-online/beneficios.ts. */
class ConvenioDto {
  @IsString() @MinLength(2) @MaxLength(80) entity!: string;
  @IsIn(["DESCUENTO_INMEDIATO", "REINTEGRO", "CUOTAS_SIN_INTERES"])
  type!: string;
  @IsIn(["TARJETA", "MODO", "BILLETERA_MP"]) channel!: string;
  @IsOptional() @IsIn(["MERCADO_PAGO", "PAYWAY", null]) provider?:
    string | null;
  @IsOptional() @IsString() @Matches(/^[a-z0-9_]{2,40}$/) cardBrand?:
    string | null;
  @IsOptional() @IsString() @MaxLength(80) issuerName?: string | null;
  @IsOptional()
  @IsIn(["credit_card", "debit_card", "prepaid_card", null])
  cardType?: string | null;
  @IsOptional() @IsString() @MaxLength(80) campaignId?: string | null;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(10000)
  percentBps?: number | null;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(/^\d{1,15}$/)
  capMinor?: string | null;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(/^\d{1,15}$/)
  minPurchaseMinor?: string | null;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(2)
  @Max(36)
  installments?: number | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekdays?: number[];
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) validFrom!: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validTo?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("all", { each: true })
  branchIds?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID("all", { each: true })
  excludedCategoryIds?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2000)
  @IsUUID("all", { each: true })
  excludedProductIds?: string[];
  @IsOptional() @IsString() @MaxLength(200) activation?: string | null;
  @IsOptional() @IsBoolean() stackable?: boolean;
  @IsOptional() @IsInt() @Min(-100) @Max(100) priority?: number;
  @IsOptional() @IsString() @MaxLength(1000) terms?: string | null;
  @IsOptional() @IsString() @MaxLength(200) reference?: string | null;
}

class EstadoConvenioDto {
  @IsIn(["ACTIVO", "PAUSADO", "BORRADOR"]) estado!:
    "ACTIVO" | "PAUSADO" | "BORRADOR";
  /** Quien activa confirma que el convenio está vigente con la entidad. */
  @IsOptional() @IsBoolean() confirmo?: boolean;
}

class VistaPreviaConvenioDto {
  @IsIn(["TARJETA", "MODO", "BILLETERA_MP"]) canal!:
    "TARJETA" | "MODO" | "BILLETERA_MP";
  @IsOptional() @IsString() @Matches(/^[a-z0-9_]{2,40}$/) marca?: string;
  @IsOptional()
  @IsIn(["credit_card", "debit_card", "prepaid_card"])
  tipo?: string;
  @IsOptional() @IsString() @MaxLength(80) emisor?: string;
  @IsOptional() @IsInt() @Min(1) @Max(36) cuotas?: number;
  @IsString() @Matches(/^\d{1,15}$/) totalMinor!: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsUUID() incluirId?: string;
}

/** «Pago recibido» de una transferencia (SISTEMA-179). */
class PagoRecibidoDto {
  @IsIn(ESTADOS) expectedStatus!: EstadoPedido;
  /** En qué cuenta llegó: su lugar en la lista de cuentas de la farmacia. */
  @IsOptional() @IsInt() @Min(0) @Max(4) posicion?: number;
}

class ParseDecisionPipe implements PipeTransform<string, DecisionPedido> {
  transform(value: string): DecisionPedido {
    if (!(DECISIONES as string[]).includes(value))
      throw new BadRequestException("Acción de pedido desconocida.");
    return value as DecisionPedido;
  }
}

/** Catálogo online desde la gestión de la farmacia (SISTEMA-107). */
@Controller("organizations/:organizationId/catalogo-online")
@UseGuards(JwtAccessGuard)
export class CatalogoOnlineController {
  constructor(
    private readonly catalogo: CatalogoOnlineService,
    private readonly banners: CatalogoBannersService,
    private readonly grupos: CatalogoGruposService,
    private readonly diseno: CatalogoDisenoService,
    private readonly sucursalesDelCatalogo: CatalogoSucursalesService,
    private readonly formasDePago: CatalogoFormasPagoService,
    private readonly convenios: CatalogoConveniosService,
  ) {}

  // Diseño propio del catálogo (SISTEMA-139, "Opciones avanzadas"). El
  // borrador y las imágenes aceptan cuerpos de hasta 600 KB (main.ts).
  @Get("diseno")
  verDiseno(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.obtener(request.auth!.sub, organizationId);
  }

  @Put("diseno")
  guardarDiseno(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: DisenoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.guardar(request.auth!.sub, organizationId, {
      diseno: body.diseno,
      version: body.version ?? null,
    });
  }

  @Post("diseno/publicar")
  publicarDiseno(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: PublicarDisenoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.publicar(
      request.auth!.sub,
      organizationId,
      body.version,
    );
  }

  /** Diseño al que lleva "Volver al de siempre" (SISTEMA-140). */
  @Put("diseno/base-predeterminada")
  elegirBasePredeterminada(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: BasePredeterminadaDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.elegirBasePredeterminada(
      request.auth!.sub,
      organizationId,
      body.base,
    );
  }

  /** Vuelve al catálogo de siempre; el diseño queda guardado. */
  @Post("diseno/desactivar")
  desactivarDiseno(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.desactivar(request.auth!.sub, organizationId);
  }

  @Post("diseno/imagenes")
  subirImagenDiseno(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: ImagenDisenoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.subirImagen(
      request.auth!.sub,
      organizationId,
      body.dataUrl,
    );
  }

  /** Código para ver el borrador en el catálogo (vista previa del editor). */
  // Mis diseños (SISTEMA-139): hasta 5 copias con nombre del borrador.
  @Get("diseno/guardados")
  verGuardados(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.guardados(request.auth!.sub, organizationId);
  }

  @Post("diseno/guardados")
  guardarDisenoComo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: GuardarComoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.guardarComo(
      request.auth!.sub,
      organizationId,
      body.nombre,
    );
  }

  @Patch("diseno/guardados/:id")
  cambiarGuardado(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: CambiarGuardadoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.cambiarGuardado(
      request.auth!.sub,
      organizationId,
      id,
      body,
    );
  }

  @Post("diseno/guardados/:id/usar")
  @HttpCode(200)
  usarGuardado(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: UsarGuardadoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.usarGuardado(
      request.auth!.sub,
      organizationId,
      id,
      body.version ?? null,
    );
  }

  @Delete("diseno/guardados/:id")
  borrarGuardado(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.borrarGuardado(request.auth!.sub, organizationId, id);
  }

  @Post("diseno/vista-previa")
  vistaPreviaDiseno(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.diseno.vistaPrevia(request.auth!.sub, organizationId);
  }

  // Grupos de clientes (SISTEMA-127): se arman en Usuarios del portal.
  @Get("grupos")
  listarGrupos(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.grupos.listar(request.auth!.sub, organizationId);
  }

  @Post("grupos")
  crearGrupo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: GrupoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.grupos.crear(request.auth!.sub, organizationId, body.name);
  }

  @Patch("grupos/:groupId")
  renombrarGrupo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("groupId", new ParseUUIDPipe()) groupId: string,
    @Body() body: GrupoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.grupos.renombrar(
      request.auth!.sub,
      organizationId,
      groupId,
      body.name,
    );
  }

  @Delete("grupos/:groupId")
  borrarGrupo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("groupId", new ParseUUIDPipe()) groupId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.grupos.borrar(request.auth!.sub, organizationId, groupId);
  }

  @Put("clientes/:customerId/grupo")
  grupoDelCliente(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("customerId", new ParseUUIDPipe()) customerId: string,
    @Body() body: GrupoDelClienteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.grupos.asignar(
      request.auth!.sub,
      organizationId,
      customerId,
      body.groupId ?? null,
    );
  }

  @Get("configuracion")
  configuracion(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.configuracion(request.auth!.sub, organizationId);
  }

  @Put("configuracion")
  guardarConfiguracion(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: ConfiguracionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.guardarConfiguracion(
      request.auth!.sub,
      organizationId,
      {
        ...body,
        priceListId: body.priceListId ?? null,
      },
    );
  }

  /** Formas de pago del catálogo (SISTEMA-179). */
  @Get("formas-de-pago")
  verFormasDePago(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.formasDePago.leer(request.auth!.sub, organizationId);
  }

  @Put("formas-de-pago")
  guardarFormasDePago(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: FormasDePagoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.formasDePago.guardar(request.auth!.sub, organizationId, body);
  }

  /** «Verificar configuración» de cuotas contra el proveedor (SISTEMA-179). */
  @Post("formas-de-pago/verificar-cuotas")
  @HttpCode(200)
  verificarCuotas(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.formasDePago.verificarCuotas(request.auth!.sub, organizationId);
  }

  /** Convenios y beneficios de pago (SISTEMA-179). */
  @Get("convenios")
  listarConvenios(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.convenios.listar(request.auth!.sub, organizationId);
  }

  @Post("convenios")
  crearConvenio(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: ConvenioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.convenios.crear(request.auth!.sub, organizationId, body);
  }

  @Post("convenios/vista-previa")
  @HttpCode(200)
  vistaPreviaConvenios(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: VistaPreviaConvenioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.convenios.vistaPrevia(request.auth!.sub, organizationId, body);
  }

  @Put("convenios/:convenioId")
  editarConvenio(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("convenioId", new ParseUUIDPipe()) convenioId: string,
    @Body() body: ConvenioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.convenios.editar(
      request.auth!.sub,
      organizationId,
      convenioId,
      body,
    );
  }

  @Post("convenios/:convenioId/estado")
  @HttpCode(200)
  estadoConvenio(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("convenioId", new ParseUUIDPipe()) convenioId: string,
    @Body() body: EstadoConvenioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.convenios.cambiarEstado(
      request.auth!.sub,
      organizationId,
      convenioId,
      body.estado,
      body.confirmo ?? false,
    );
  }

  /** Productos del catálogo (SISTEMA-163): lo que la farmacia sacó. */
  @Get("sucursales")
  sucursales(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sucursalesDelCatalogo.leer(request.auth!.sub, organizationId);
  }

  @Put("sucursales")
  guardarSucursales(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: SucursalesDelCatalogoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sucursalesDelCatalogo.guardar(
      request.auth!.sub,
      organizationId,
      body,
    );
  }

  @Get("direcciones/punto")
  direccionDelPunto(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PuntoGestionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sucursalesDelCatalogo.direccionDelPunto(
      request.auth!.sub,
      organizationId,
      { latitud: query.lat, longitud: query.lng },
    );
  }

  @Get("direcciones")
  buscarDireccion(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: BusquedaDireccionGestionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sucursalesDelCatalogo.buscarDireccion(
      request.auth!.sub,
      organizationId,
      query.q,
    );
  }

  @Get("productos-ocultos")
  productosOcultos(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.productosOcultos(request.auth!.sub, organizationId);
  }

  @Post("productos-ocultos/buscar")
  @HttpCode(200)
  productosParaOcultar(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: BuscarParaOcultarDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.productosParaOcultar(
      request.auth!.sub,
      organizationId,
      {
        texto: body.texto,
        categoryIds: body.categoryIds,
        laboratoryId: body.laboratoryId,
        soloOcultos: body.soloOcultos,
        conConteos: body.conConteos,
        limite: body.limite ?? LIMITE_PARA_OCULTAR,
        ocultos: {
          productIds: body.ocultos.productIds,
          categoryIds: body.ocultos.categoryIds,
          laboratoryIds: body.ocultos.laboratoryIds,
          hideOpenedBoxUnits: body.ocultos.hideOpenedBoxUnits,
        },
      },
    );
  }

  @Put("productos-ocultos")
  guardarProductosOcultos(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: ProductosOcultosDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.guardarProductosOcultos(
      request.auth!.sub,
      organizationId,
      body,
    );
  }

  /** Logo del catálogo: el propio y el de la farmacia (SISTEMA-125). */
  @Get("logo")
  logo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.logo(request.auth!.sub, organizationId);
  }

  /** Elegir el logo propio; dataUrl null vuelve al de la farmacia. */
  @Put("logo")
  guardarLogo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: LogoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.guardarLogo(
      request.auth!.sub,
      organizationId,
      body.dataUrl ?? null,
    );
  }

  // Banners de la vitrina (SISTEMA-124). Estas rutas aceptan cuerpos de
  // hasta 600 KB (main.ts); el resto de la API sigue con 100 KB.
  @Get("banners")
  listarBanners(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.banners.listar(request.auth!.sub, organizationId);
  }

  @Post("banners")
  crearBanner(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: BannerNuevoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.banners.crear(request.auth!.sub, organizationId, body);
  }

  // Antes de "banners/:bannerId" para que "orden" no se lea como un id.
  @Put("banners/orden")
  ordenarBanners(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: OrdenBannersDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.banners.ordenar(request.auth!.sub, organizationId, body.ids);
  }

  @Put("banners/:bannerId")
  cambiarBanner(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("bannerId", new ParseUUIDPipe()) bannerId: string,
    @Body() body: CambioBannerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.banners.cambiar(
      request.auth!.sub,
      organizationId,
      bannerId,
      body,
    );
  }

  @Delete("banners/:bannerId")
  @HttpCode(204)
  async borrarBanner(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("bannerId", new ParseUUIDPipe()) bannerId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.banners.borrar(request.auth!.sub, organizationId, bannerId);
  }

  @Get("usuarios")
  usuarios(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.usuarios(request.auth!.sub, organizationId);
  }

  @Post("usuarios")
  crearUsuario(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: UsuarioNuevoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.crearUsuario(request.auth!.sub, organizationId, body);
  }

  @Patch("usuarios/:userId")
  cambiarUsuario(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("userId", new ParseUUIDPipe()) userId: string,
    @Body() body: CambioUsuarioDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.cambiarUsuario(
      request.auth!.sub,
      organizationId,
      userId,
      body,
    );
  }

  @Delete("usuarios/:userId")
  eliminarUsuario(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("userId", new ParseUUIDPipe()) userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.eliminarUsuario(
      request.auth!.sub,
      organizationId,
      userId,
    );
  }

  /** Numerito del menú: pedidos que llegaron sin ver (SISTEMA-132). */
  @Get("pedidos/sin-ver")
  pedidosSinVer(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.pedidosSinVer(request.auth!.sub, organizationId);
  }

  /** Abrir la lista de pedidos los marca como vistos (SISTEMA-132). */
  @Post("pedidos/vistos")
  marcarPedidosVistos(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.marcarPedidosVistos(request.auth!.sub, organizationId);
  }

  @Get("pedidos")
  pedidos(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: FiltroPedidosDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.pedidos(request.auth!.sub, organizationId, query);
  }

  /**
   * Cobro online para revisar (SISTEMA-182): consultarlo y resolverlo. Van
   * antes de la ruta de las decisiones, que tomaría "revision" como acción.
   */
  @Get("pedidos/:orderId/revision")
  revisionDelCobro(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.revisionDelCobro(
      request.auth!.sub,
      organizationId,
      orderId,
    );
  }

  @Post("pedidos/:orderId/revision")
  resolverRevision(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Body() body: ResolverRevisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.resolverRevision(
      request.auth!.sub,
      organizationId,
      orderId,
      body.resultado,
    );
  }

  /**
   * «Pago recibido» de una transferencia (SISTEMA-179). Va antes de la ruta de
   * las decisiones, que tomaría "pago-recibido" como acción.
   */
  @Post("pedidos/:orderId/pago-recibido")
  pagoRecibido(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Body() body: PagoRecibidoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.marcarPagoRecibido(
      request.auth!.sub,
      organizationId,
      orderId,
      body.expectedStatus,
      body.posicion,
    );
  }

  /** Las cuentas para transferir, para elegir en cuál llegó un pago (SISTEMA-179). */
  /**
   * Unidades apartadas por pedidos del catálogo pagados online en una
   * sucursal (SISTEMA-179): Ventas avisa antes de venderlas en el mostrador.
   */
  @Get("reservas")
  reservasParaVentas(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query("branchId", new ParseUUIDPipe()) branchId: string,
    @Query("productIds") productIds: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    const ids = (productIds ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
      .slice(0, 200);
    return this.catalogo.reservasParaVentas(
      request.auth!.sub,
      organizationId,
      branchId,
      ids,
    );
  }

  @Get("pedidos/cuentas-de-transferencia")
  cuentasParaPedidos(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.cuentasParaPedidos(request.auth!.sub, organizationId);
  }

  /** Comprobante de transferencia que adjuntó el cliente (SISTEMA-179). */
  @Get("pedidos/:orderId/comprobantes/:receiptId")
  async comprobante(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const archivo = await this.catalogo.comprobante(
      request.auth!.sub,
      organizationId,
      orderId,
      receiptId,
    );
    return enviarArchivo(archivo, response);
  }

  /** Con qué se puede facturar el pedido al entregarlo (SISTEMA-207). */
  @Get("pedidos/:orderId/facturacion")
  facturacionDelPedido(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.facturacionDelPedido(
      request.auth!.sub,
      organizationId,
      orderId,
    );
  }

  @Post("pedidos/:orderId/:accion")
  decidir(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Param("accion", new ParseDecisionPipe()) accion: DecisionPedido,
    @Body() body: DecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalogo.decidir(
      request.auth!.sub,
      organizationId,
      orderId,
      accion,
      body,
    );
  }
}
