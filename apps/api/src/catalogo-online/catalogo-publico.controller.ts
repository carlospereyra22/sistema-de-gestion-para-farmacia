import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
} from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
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
import type { Request, Response } from "express";

import { LimiteDeLogin } from "../auth/limite-login";
import { CatalogoChatService } from "./catalogo-chat.service";
import { enviarArchivo } from "./catalogo-chat.controller";
import {
  ArchivoChatDto,
  bytesDelCuerpo,
  LecturaChatDto,
  lecturaDesdeQuery,
  MensajeChatDto,
} from "./catalogo-chat.dto";
import {
  FORMAS_DEL_PEDIDO,
  type FormaDePagoDelPedido,
} from "./catalogo-formas-pago";
import { CatalogoPublicoService } from "./catalogo-publico.service";
import { RegistroPortalService } from "./registro-portal.service";
import {
  COOKIE_PORTAL,
  DURACION_SESION_PORTAL_MS,
  RUTA_COOKIE_PORTAL,
} from "./portal-sesion";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Uno o varios ids separados por coma (hasta 50, como los destinos de un banner). */
const LISTA_DE_IDS = /^[0-9a-f-]{36}(,[0-9a-f-]{36}){0,49}$/i;

class FiltroProductosDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  /** Sólo de estas categorías. Uno o varios ids, separados por coma (SISTEMA-125). */
  @IsOptional()
  @IsString()
  @Matches(LISTA_DE_IDS)
  categoria?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) pagina?: number;
  /** Múltiplo de las columnas de la pantalla, para completar la última fila (SISTEMA-187). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(72)
  porPagina?: number;
  /** Sólo productos con alguna oferta vigente (apartado Ofertas). */
  @IsOptional() @IsIn(["1"]) ofertas?: "1";
  /** Productos puntuales (los del carrito), separados por coma. Hasta 100. */
  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-f-]{36}(,[0-9a-f-]{36}){0,99}$/i)
  ids?: string;
  /** Sólo de estos laboratorios (SISTEMA-124). Uno o varios ids, separados por coma (SISTEMA-125). */
  @IsOptional()
  @IsString()
  @Matches(LISTA_DE_IDS)
  laboratorio?: string;
  /** Sólo los productos que tocan estas ofertas (SISTEMA-124). Uno o varios ids, separados por coma (SISTEMA-125). */
  @IsOptional()
  @IsString()
  @Matches(LISTA_DE_IDS)
  oferta?: string;
  /** Sólo estos productos (banner con varios productos). Uno o varios ids, separados por coma (SISTEMA-125). */
  @IsOptional()
  @IsString()
  @Matches(LISTA_DE_IDS)
  productos?: string;
  /** Sólo los que tienen stock (SISTEMA-124). */
  @IsOptional() @IsIn(["1"]) stock?: "1";
  /** Sólo los favoritos de quien inició sesión (lista de Productos, SISTEMA-133). */
  @IsOptional() @IsIn(["1"]) favoritos?: "1";
}

class IngresoDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(1) @MaxLength(200) password!: string;
}

/** Registro desde el catálogo (SISTEMA-172). */
class RegistroDto {
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(8) @MaxLength(200) password!: string;
}

/** El secreto del link del correo (SISTEMA-172). */
class TokenDto {
  @IsString() @MinLength(20) @MaxLength(100) token!: string;
}

class GoogleDto {
  /** El token que devuelve el botón de Google (un JWT). */
  @IsString() @MinLength(20) @MaxLength(4096) credential!: string;
}

class RecuperarDto {
  @IsEmail() @MaxLength(254) email!: string;
}

class RestablecerDto {
  @IsString() @MinLength(20) @MaxLength(100) token!: string;
  @IsString() @MinLength(8) @MaxLength(200) password!: string;
}

class RenglonDto {
  @IsUUID() productId!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(999) quantity!: number;
}

class CotizacionDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RenglonDto)
  items!: RenglonDto[];
  /** Puntos que quiere usar (SISTEMA-129). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  pointsToRedeem?: number;
}

class PedidoDto {
  @IsUUID() requestId!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RenglonDto)
  items!: RenglonDto[];
  @IsIn(["PICKUP", "DELIVERY"]) delivery!: "PICKUP" | "DELIVERY";
  @IsOptional() @IsString() @MaxLength(200) deliveryAddress?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsString() @Matches(/^\d{1,15}$/) expectedTotalMinor?: string;
  /** Puntos que aparta para este pedido (SISTEMA-129). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  pointsToRedeem?: number;
  /** Cómo paga (SISTEMA-129 y 179); el servicio exige elegir una. */
  @IsOptional()
  @IsIn(FORMAS_DEL_PEDIDO)
  paymentMethod?: FormaDePagoDelPedido;
  /** Punto de la dirección de entrega (SISTEMA-173). */
  @IsOptional() @Type(() => Number) @IsLatitude() deliveryLatitude?: number;
  @IsOptional() @Type(() => Number) @IsLongitude() deliveryLongitude?: number;
}

/**
 * Pago con tarjeta (SISTEMA-179): sólo el token del formulario seguro del
 * proveedor, la marca, el tipo y las cuotas. Nunca el número ni el código.
 */
class PagoConTarjetaDto {
  @IsString() @Matches(/^[A-Za-z0-9_-]{8,200}$/) token!: string;
  @IsString() @Matches(/^[a-z0-9_]{2,40}$/) metodo!: string;
  @IsIn(["credit_card", "debit_card", "prepaid_card"]) tipo!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(36) cuotas!: number;
  /** Correo del pagador si el formulario lo pide; si no, el del usuario. */
  @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  /** Documento del titular que pide el formulario (SISTEMA-182). */
  @IsOptional() @IsString() @Matches(/^[A-Za-z]{2,10}$/) documentoTipo?: string;
  @IsOptional()
  @IsString()
  @Matches(/^[0-9A-Za-z.\- ]{4,24}$/)
  documentoNumero?: string;
  /** Lo que el cliente vio y aceptó pagar: si cambió, no se cobra. */
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,15}$/)
  importeEsperadoMinor?: string;
}

class PagoConBilleteraDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,15}$/)
  importeEsperadoMinor?: string;
}

/** Lo que se sabe del medio de pago para buscar convenios (SISTEMA-179). */
class BeneficiosDto {
  @IsIn(["TARJETA", "MODO", "BILLETERA_MP"]) canal!:
    "TARJETA" | "MODO" | "BILLETERA_MP";
  @IsOptional() @IsString() @Matches(/^[a-z0-9_]{2,40}$/) marca?: string;
  @IsOptional()
  @IsIn(["credit_card", "debit_card", "prepaid_card"])
  tipo?: string;
  @IsOptional() @IsString() @MaxLength(80) emisor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(36) cuotas?: number;
  /** El pedido (en Mis pedidos) o, en el carrito, sus renglones. */
  @IsOptional() @IsUUID() orderId?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RenglonDto)
  items?: RenglonDto[];
}

/** Ubicación del cliente para ordenar las sucursales (SISTEMA-173). */
class CercaniaDto {
  @IsOptional() @Type(() => Number) @IsLatitude() lat?: number;
  @IsOptional() @Type(() => Number) @IsLongitude() lng?: number;
}

/** Un punto del mapa, para saber su dirección (SISTEMA-173). */
class PuntoDto {
  @Type(() => Number) @IsLatitude() lat!: number;
  @Type(() => Number) @IsLongitude() lng!: number;
}

class BusquedaDireccionDto {
  @IsString() @MinLength(3) @MaxLength(160) q!: string;
}

/** Lo último que eligió el cliente con sesión (SISTEMA-173). */
class MiUbicacionDto {
  @IsOptional() @IsUUID() sucursalId!: string | null;
  @IsOptional() @IsIn(["PICKUP", "DELIVERY"]) entrega!:
    "PICKUP" | "DELIVERY" | null;
  @IsOptional() @IsString() @MaxLength(200) direccion?: string | null;
  @IsOptional() @Type(() => Number) @IsLatitude() latitud?: number | null;
  @IsOptional() @Type(() => Number) @IsLongitude() longitud?: number | null;
}

/** Valida la dirección pública antes de ir a la base. */
/** Nombre del comprobante de transferencia que se sube (SISTEMA-179). */
class ComprobanteDto {
  @IsString() @MinLength(1) @MaxLength(300) nombre!: string;
}

/** Nueva forma de pago de un pedido que espera el pago online (SISTEMA-182). */
class CambioDeFormaDto {
  @IsIn(FORMAS_DEL_PEDIDO)
  paymentMethod!: FormaDePagoDelPedido;
}

/** A cuál cuenta transfirió: su lugar en la lista de la farmacia (SISTEMA-179). */
class CuentaTransferidaDto {
  @IsInt() @Min(0) @Max(4) posicion!: number;
}

export function slugDe(valor: string): string {
  return SLUG.test(valor) && valor.length <= 60 ? valor : "-";
}

/**
 * Rutas públicas del catálogo online (SISTEMA-107). No usan la sesión de la
 * farmacia: el cliente se identifica con la cookie del portal.
 */
@Controller("catalogo/:slug")
export class CatalogoPublicoController {
  constructor(
    private readonly catalogo: CatalogoPublicoService,
    private readonly limite: LimiteDeLogin,
    private readonly chat: CatalogoChatService,
    private readonly registro: RegistroPortalService,
  ) {}

  /** Chat con la droguería (DRO-39): sólo con el usuario de la farmacia. */
  @Get("chat")
  leerChat(
    @Param("slug") slug: string,
    @Query() query: LecturaChatDto,
    @Req() request: Request,
  ) {
    return this.chat.chatDeLaFarmacia(
      slugDe(slug),
      this.cookie(request),
      lecturaDesdeQuery(query),
    );
  }

  @Post("chat")
  @HttpCode(201)
  escribirEnChat(
    @Param("slug") slug: string,
    @Body() body: MensajeChatDto,
    @Req() request: Request,
  ) {
    return this.chat.escribirComoFarmacia(
      slugDe(slug),
      this.cookie(request),
      body,
    );
  }

  /** La farmacia está escribiendo: la droguería ve los puntitos (DRO-40). */
  @Post("chat/escribiendo")
  @HttpCode(204)
  async escribiendoEnChat(
    @Param("slug") slug: string,
    @Req() request: Request,
  ) {
    await this.chat.escribiendoComoFarmacia(slugDe(slug), this.cookie(request));
  }

  /** Archivo de la farmacia: los bytes en el cuerpo, el nombre en la dirección. */
  @Post("chat/archivos")
  @HttpCode(201)
  adjuntarEnChat(
    @Param("slug") slug: string,
    @Query() query: ArchivoChatDto,
    @Req() request: Request,
  ) {
    return this.chat.adjuntarComoFarmacia(
      slugDe(slug),
      this.cookie(request),
      query.requestId,
      query.nombre,
      bytesDelCuerpo(request.body),
    );
  }

  @Get("chat/archivos/:messageId")
  async archivoDelChat(
    @Param("slug") slug: string,
    @Param("messageId", new ParseUUIDPipe()) messageId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const archivo = await this.chat.archivoParaLaFarmacia(
      slugDe(slug),
      this.cookie(request),
      messageId,
    );
    return enviarArchivo(archivo, response);
  }

  /** Stickers para el chat: el set de la droguería y los propios. */
  @Get("stickers")
  stickers(@Param("slug") slug: string, @Req() request: Request) {
    return this.chat.stickersDeLaFarmacia(slugDe(slug), this.cookie(request));
  }

  @Get("stickers/:stickerId/imagen")
  async imagenSticker(
    @Param("slug") slug: string,
    @Param("stickerId") stickerId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { contenido, tipo } = await this.chat.imagenParaLaFarmacia(
      slugDe(slug),
      this.cookie(request),
      stickerId,
    );
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    // El SVG lo arma la API, pero que no corra nada si se abre suelto.
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'",
    );
    response.setHeader(
      "Cache-Control",
      typeof request.query.v === "string"
        ? "private, max-age=86400"
        : "private, no-cache",
    );
    return new StreamableFile(contenido, { type: tipo });
  }

  private cookie(request: Request): unknown {
    return (request.cookies as Record<string, unknown> | undefined)?.[
      COOKIE_PORTAL
    ];
  }

  @Get()
  portada(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.portada(slugDe(slug), this.cookie(request));
  }

  /** Sucursales del catálogo, de la más cercana a la más lejana (SISTEMA-173). */
  @Get("sucursales")
  sucursales(@Param("slug") slug: string, @Query() query: CercaniaDto) {
    return this.catalogo.sucursales(
      slugDe(slug),
      query.lat !== undefined && query.lng !== undefined
        ? { latitud: query.lat, longitud: query.lng }
        : null,
    );
  }

  /** Busca una dirección escrita para ubicarla en el mapa (SISTEMA-173). */
  @Get("direcciones")
  direcciones(
    @Param("slug") slug: string,
    @Query() query: BusquedaDireccionDto,
  ) {
    return this.catalogo.direcciones(slugDe(slug), query.q);
  }

  /** La dirección del punto que marcó el cliente (SISTEMA-173). */
  @Get("direcciones/punto")
  direccionDelPunto(@Param("slug") slug: string, @Query() query: PuntoDto) {
    return this.catalogo.direccionDelPunto(slugDe(slug), {
      latitud: query.lat,
      longitud: query.lng,
    });
  }

  /** Guarda lo que eligió el cliente con sesión (SISTEMA-173). */
  @Put("mi-ubicacion")
  @HttpCode(200)
  miUbicacion(
    @Param("slug") slug: string,
    @Body() body: MiUbicacionDto,
    @Req() request: Request,
  ) {
    return this.catalogo.guardarUbicacion(slugDe(slug), this.cookie(request), {
      sucursalId: body.sucursalId ?? null,
      entrega: body.entrega ?? null,
      direccion: body.direccion ?? null,
      latitud: body.latitud ?? null,
      longitud: body.longitud ?? null,
    });
  }

  @Get("productos")
  productos(
    @Param("slug") slug: string,
    @Query() query: FiltroProductosDto,
    @Req() request: Request,
  ) {
    return this.catalogo.productos(slugDe(slug), this.cookie(request), {
      ...query,
      ids: query.ids?.split(","),
      categoria: query.categoria?.split(","),
      laboratorio: query.laboratorio?.split(","),
      oferta: query.oferta?.split(","),
      productos: query.productos?.split(","),
      soloOfertas: query.ofertas === "1",
      soloConStock: query.stock === "1",
      soloFavoritos: query.favoritos === "1",
    });
  }

  /** Marca un producto como favorito de quien inició sesión (SISTEMA-133). */
  @Put("favoritos/:productId")
  marcarFavorito(
    @Param("slug") slug: string,
    @Param("productId", new ParseUUIDPipe()) productId: string,
    @Req() request: Request,
  ) {
    return this.catalogo.favorito(
      slugDe(slug),
      this.cookie(request),
      productId,
      true,
    );
  }

  /** Lo desmarca: borra la fila, no es un registro comercial (SISTEMA-133). */
  @Delete("favoritos/:productId")
  quitarFavorito(
    @Param("slug") slug: string,
    @Param("productId", new ParseUUIDPipe()) productId: string,
    @Req() request: Request,
  ) {
    return this.catalogo.favorito(
      slugDe(slug),
      this.cookie(request),
      productId,
      false,
    );
  }

  @Get("categorias")
  categorias(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.categorias(slugDe(slug), this.cookie(request));
  }

  /** Laboratorios con productos visibles (SISTEMA-124). */
  @Get("laboratorios")
  laboratorios(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.laboratorios(slugDe(slug), this.cookie(request));
  }

  /** Ofertas vigentes, para filtrar (SISTEMA-124). */
  @Get("ofertas")
  ofertas(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.listaDeOfertas(slugDe(slug), this.cookie(request));
  }

  /**
   * El borrador del diseño propio, para la vista previa del editor de la
   * gestión (SISTEMA-139). Pide el código que dio la gestión.
   */
  @Get("diseno/vista-previa")
  vistaPreviaDiseno(
    @Param("slug") slug: string,
    @Query("codigo") codigo: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!codigo || !/^[A-Za-z0-9_-]{20,64}$/.test(codigo))
      throw new NotFoundException("La vista previa venció.");
    response.setHeader("Cache-Control", "no-store");
    return this.catalogo.vistaPreviaDiseno(
      slugDe(slug),
      this.cookie(request),
      codigo,
    );
  }

  /** Imagen del diseño propio (SISTEMA-139): no cambia, se guarda un año. */
  @Get("diseno/imagenes/:imageId")
  async imagenDeDiseno(
    @Param("slug") slug: string,
    @Param("imageId", new ParseUUIDPipe()) imageId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { contenido, tipo } = await this.catalogo.imagenDeDiseno(
      slugDe(slug),
      imageId,
    );
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    return new StreamableFile(contenido, { type: tipo });
  }

  /** Imagen de un banner: misma regla de acceso y caché que las fotos. */
  @Get("banners/:bannerId/imagen")
  async imagenBanner(
    @Param("slug") slug: string,
    @Param("bannerId", new ParseUUIDPipe()) bannerId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const contenido = await this.catalogo.imagenBanner(
      slugDe(slug),
      this.cookie(request),
      bannerId,
      // ?celu=1: la imagen para celular (SISTEMA-140).
      request.query.celu === "1",
    );
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    response.setHeader(
      "Cache-Control",
      typeof request.query.v === "string"
        ? "private, max-age=86400"
        : "private, no-cache",
    );
    return new StreamableFile(contenido, { type: "image/jpeg" });
  }

  @Get("productos/:productId/imagen")
  async imagen(
    @Param("slug") slug: string,
    @Param("productId", new ParseUUIDPipe()) productId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { foto, v } = request.query;
    const contenido = await this.catalogo.imagen(
      slugDe(slug),
      this.cookie(request),
      productId,
      foto === undefined ? undefined : String(foto),
    );
    // La página del catálogo puede estar en otro origen que la API (en la PC,
    // 5173 y 3000): helmet manda same-origin y el navegador no mostraría la foto.
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    // Con versión (?v=) o con su id (?foto=) no cambia en esa dirección: se
    // guarda un día.
    response.setHeader(
      "Cache-Control",
      typeof v === "string" || foto !== undefined
        ? "private, max-age=86400"
        : "private, no-cache",
    );
    return new StreamableFile(contenido, { type: "image/jpeg" });
  }

  @Get("logo")
  async logo(
    @Param("slug") slug: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { contenido, tipo } = await this.catalogo.logo(slugDe(slug));
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    // Con versión (?v=) el logo no cambia en esa dirección (SISTEMA-189).
    response.setHeader(
      "Cache-Control",
      typeof request.query.v === "string"
        ? "public, max-age=86400"
        : "public, max-age=300",
    );
    return new StreamableFile(contenido, { type: tipo });
  }

  @Post("ingresar")
  @HttpCode(200)
  async ingresar(
    @Param("slug") slug: string,
    @Body() body: IngresoDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const clave = `catalogo:${slug}:${body.email}`;
    this.limite.comprobar(clave);
    let valor: string;
    try {
      valor = await this.catalogo.ingresar(
        slugDe(slug),
        body.email,
        body.password,
      );
    } catch (error) {
      this.limite.registrarFallo(clave);
      throw error;
    }
    this.limite.registrarExito(clave);
    return this.ponerCookie(slug, valor, response);
  }

  /**
   * Registro con correo (SISTEMA-172): le llega el link para confirmarlo.
   * Responde lo mismo aunque el correo ya tenga usuario.
   */
  @Post("registrarse")
  @HttpCode(202)
  registrarse(@Param("slug") slug: string, @Body() body: RegistroDto) {
    return this.registro.registrarse(slugDe(slug), body);
  }

  /** Abrió el link del correo: se crea su usuario y queda ingresado. */
  @Post("registro/confirmar")
  @HttpCode(200)
  async confirmarRegistro(
    @Param("slug") slug: string,
    @Body() body: TokenDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const valor = await this.registro.confirmarRegistro(
      slugDe(slug),
      body.token,
    );
    return this.ponerCookie(slug, valor, response);
  }

  /** Ingreso o registro con Google (SISTEMA-172). */
  @Post("google")
  @HttpCode(200)
  async ingresarConGoogle(
    @Param("slug") slug: string,
    @Body() body: GoogleDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const valor = await this.registro.ingresarConGoogle(
      slugDe(slug),
      body.credential,
    );
    return this.ponerCookie(slug, valor, response);
  }

  /** "Olvidé mi contraseña" (SISTEMA-172). Responde lo mismo exista o no. */
  @Post("recuperar")
  @HttpCode(202)
  recuperar(@Param("slug") slug: string, @Body() body: RecuperarDto) {
    return this.registro.pedirRecuperacion(slugDe(slug), body.email);
  }

  /** Contraseña nueva con el link del correo; deja ingresado (SISTEMA-172). */
  @Post("restablecer")
  @HttpCode(200)
  async restablecer(
    @Param("slug") slug: string,
    @Body() body: RestablecerDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const valor = await this.registro.restablecer(
      slugDe(slug),
      body.token,
      body.password,
    );
    return this.ponerCookie(slug, valor, response);
  }

  /** Cookie de la sesión del portal y la portada de quien quedó ingresado. */
  private ponerCookie(slug: string, valor: string, response: Response) {
    response.cookie(COOKIE_PORTAL, valor, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: RUTA_COOKIE_PORTAL,
      maxAge: DURACION_SESION_PORTAL_MS,
    });
    return this.catalogo.portada(slugDe(slug), valor);
  }

  @Post("salir")
  @HttpCode(204)
  async salir(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.catalogo.salir(this.cookie(request));
    response.clearCookie(COOKIE_PORTAL, { path: RUTA_COOKIE_PORTAL });
  }

  /** Precios y ofertas del carrito, calculados por el servidor. */
  @Post("cotizar")
  @HttpCode(200)
  cotizar(
    @Param("slug") slug: string,
    @Body() body: CotizacionDto,
    @Req() request: Request,
  ) {
    return this.catalogo.cotizar(
      slugDe(slug),
      this.cookie(request),
      body.items,
      body.pointsToRedeem ?? 0,
    );
  }

  /** Puntos del cliente en la farmacia (SISTEMA-129). */
  @Get("puntos")
  misPuntos(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.misPuntos(slugDe(slug), this.cookie(request));
  }

  /** Cuenta corriente de la farmacia: saldo, comprobantes y pagos (SISTEMA-124). */
  @Get("cuenta")
  miCuenta(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.miCuenta(slugDe(slug), this.cookie(request));
  }

  /**
   * Todos los movimientos del cliente (SISTEMA-139): compras con cómo se
   * pagaron, pagos y devoluciones, tenga o no cuenta corriente.
   */
  @Get("cuenta/actividad")
  miActividad(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.miActividad(slugDe(slug), this.cookie(request));
  }

  /** Recibo de un pago de la farmacia (SISTEMA-124). */
  @Get("cuenta/recibos/:movementId")
  miRecibo(
    @Param("slug") slug: string,
    @Param("movementId", new ParseUUIDPipe()) movementId: string,
    @Req() request: Request,
  ) {
    return this.catalogo.miRecibo(
      slugDe(slug),
      this.cookie(request),
      movementId,
    );
  }

  /** Remito y factura de un comprobante de la cuenta (SISTEMA-124). */
  @Get("cuenta/comprobantes/:saleId")
  miComprobante(
    @Param("slug") slug: string,
    @Param("saleId", new ParseUUIDPipe()) saleId: string,
    @Req() request: Request,
  ) {
    return this.catalogo.miComprobante(
      slugDe(slug),
      this.cookie(request),
      saleId,
    );
  }

  @Get("pedidos")
  misPedidos(@Param("slug") slug: string, @Req() request: Request) {
    return this.catalogo.misPedidos(slugDe(slug), this.cookie(request));
  }

  @Post("pedidos")
  crearPedido(
    @Param("slug") slug: string,
    @Body() body: PedidoDto,
    @Req() request: Request,
  ) {
    return this.catalogo.crearPedido(slugDe(slug), this.cookie(request), body);
  }

  @Get("pedidos/:orderId")
  miPedido(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Req() request: Request,
  ) {
    return this.catalogo.miPedido(slugDe(slug), this.cookie(request), orderId);
  }

  /** Pagar con tarjeta (SISTEMA-179). */
  @Post("pedidos/:orderId/pagar")
  @HttpCode(200)
  pagarConTarjeta(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Body() body: PagoConTarjetaDto,
    @Req() request: Request,
  ) {
    return this.catalogo.pagarConTarjeta(
      slugDe(slug),
      this.cookie(request),
      orderId,
      body,
    );
  }

  /**
   * Pagar en la página del proveedor: la billetera de Mercado Pago (SISTEMA-179)
   * o MODO (SISTEMA-225), según la forma de pago del pedido. Devuelve a dónde ir.
   */
  @Post("pedidos/:orderId/pagar-billetera")
  @HttpCode(200)
  pagarEnPagina(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Body() body: PagoConBilleteraDto,
    @Req() request: Request,
  ) {
    return this.catalogo.pagarEnPagina(
      slugDe(slug),
      this.cookie(request),
      orderId,
      body.importeEsperadoMinor,
    );
  }

  /** Estado del cobro online del pedido (SISTEMA-179). */
  @Get("pedidos/:orderId/pago")
  estadoDelPago(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Req() request: Request,
  ) {
    return this.catalogo.estadoDelPago(
      slugDe(slug),
      this.cookie(request),
      orderId,
    );
  }

  /** Convenios de pago que podrían aplicar (SISTEMA-179). Nunca cambia el total. */
  @Post("beneficios")
  @HttpCode(200)
  beneficios(
    @Param("slug") slug: string,
    @Body() body: BeneficiosDto,
    @Req() request: Request,
  ) {
    return this.catalogo.beneficios(slugDe(slug), this.cookie(request), body);
  }

  @Post("pedidos/:orderId/cancelar")
  @HttpCode(200)
  cancelar(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Req() request: Request,
  ) {
    return this.catalogo.cancelar(slugDe(slug), this.cookie(request), orderId);
  }

  @Post("pedidos/:orderId/forma-de-pago")
  @HttpCode(200)
  cambiarFormaDePago(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Body() body: CambioDeFormaDto,
    @Req() request: Request,
  ) {
    return this.catalogo.cambiarFormaDePago(
      slugDe(slug),
      this.cookie(request),
      orderId,
      body.paymentMethod,
    );
  }

  /**
   * Comprobante de la transferencia (SISTEMA-179): los bytes en el cuerpo
   * (hasta 10 MB, lo lee main.ts) y el nombre en la dirección.
   */
  @Post("pedidos/:orderId/comprobantes")
  @HttpCode(201)
  adjuntarComprobante(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Query() query: ComprobanteDto,
    @Req() request: Request,
  ) {
    return this.catalogo.adjuntarComprobante(
      slugDe(slug),
      this.cookie(request),
      orderId,
      query.nombre,
      bytesDelCuerpo(request.body),
    );
  }

  /** A cuál de las cuentas de la farmacia transfirió (SISTEMA-179). */
  @Post("pedidos/:orderId/cuenta")
  @HttpCode(200)
  indicarCuenta(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Body() body: CuentaTransferidaDto,
    @Req() request: Request,
  ) {
    return this.catalogo.indicarCuentaTransferida(
      slugDe(slug),
      this.cookie(request),
      orderId,
      body.posicion,
    );
  }

  @Get("pedidos/:orderId/comprobantes/:receiptId")
  async comprobante(
    @Param("slug") slug: string,
    @Param("orderId", new ParseUUIDPipe()) orderId: string,
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const archivo = await this.catalogo.comprobanteDelPortal(
      slugDe(slug),
      this.cookie(request),
      orderId,
      receiptId,
    );
    return enviarArchivo(archivo, response);
  }
}
