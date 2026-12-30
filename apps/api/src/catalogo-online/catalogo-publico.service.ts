import { logoDeDocumentos } from "../organizations/logo-de-documentos";
import { randomUUID } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { hash, verify } from "@node-rs/argon2";
import { isUUID } from "class-validator";
import { Prisma } from "@prisma/client";

import { PuntosService, mensajeDeCanje } from "../accounts/puntos.service";
import {
  canjear,
  descuentoDePuntos,
  maximoCanjeable,
  puntosPorMonto,
} from "../accounts/puntos-reglas";

import { resolveSubscriptionAccess } from "../platform/subscription-access";
import { cargarOfertasMotor, parametrosOferta } from "../offers/ofertas-carga";
import {
  aplicaEn,
  calcularOfertas,
  etiquetaOferta,
  pesos,
  type ContextoOfertas,
  type OfertaMotor,
} from "../offers/ofertas-motor";
import { CorreoService } from "../correo/correo.service";
import { PrismaService } from "../prisma/prisma.service";
import { modulosQueNoTiene } from "../organizations/modulos";
import { googleClientId } from "./google-portal";
import {
  categoriasDelListado,
  laboratoriosDelListado,
  paginaDelListado,
  productosParaOfertas,
  type FiltroDelListado,
} from "./catalogo-listado";
import { conSubcategorias, sinOcultos, type Ocultos } from "./catalogo-ocultos";
import { nivelDeStock } from "./catalogo-stock";
import {
  direccionesCercanas,
  ordenarPorCercania,
  problemaDeEntrega,
  puntoValido,
  sucursalesEfectivas,
  type Punto,
  type SucursalDelCatalogo,
} from "./catalogo-sucursales";
import { sucursalPedida } from "./sucursal-pedida";
import { BuscadorDeDirecciones, type ZonaDeBusqueda } from "./direcciones";

/**
 * Dónde buscar las direcciones (SISTEMA-173): la ciudad y la provincia que más
 * se repiten entre las sucursales del catálogo.
 */
export function zonaDeLasSucursales(
  sucursales: readonly { ciudad: string; provincia: string }[],
): ZonaDeBusqueda {
  const masRepetida = (valores: string[]) => {
    const cuenta = new Map<string, number>();
    for (const v of valores.map((x) => x.trim()).filter(Boolean))
      cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
    return [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  };
  return {
    ciudad: masRepetida(sucursales.map((s) => s.ciudad)),
    provincia: masRepetida(sucursales.map((s) => s.provincia)),
  };
}
import { ajustesPreventa } from "../preventa/preventa-comun";
import { grupoDelCliente, leTocaAlGrupo } from "../parties/grupos-clientes";
import { AccountsService } from "../accounts/accounts.service";
import { avisoDeDeudaVencidaAlPortal } from "../accounts/deuda-vencida";
import {
  destinosDelDiseno,
  disenoPublico,
  hashDeVistaPrevia,
  idsPorTipo,
  leerDiseno,
  mismoHash,
} from "./catalogo-diseno";
import {
  COMPRAS_DE_LA_ACTIVIDAD,
  formaDelPagoOnline,
  DEVOLUCIONES_DE_LA_ACTIVIDAD,
  actividadDelPortal,
  type ActividadDelPortal,
  type VentaParaActividad,
} from "./actividad-portal";
import {
  cuentaDelPortal,
  hoyEnArgentina,
  nombreDeFactura,
  type CuentaDelPortal,
} from "./cuenta-portal";
import { facturaParaElPortal } from "./comprobante-portal";
import { COMPROBANTE_DE_LA_VENTA } from "../fiscal/factura-de-la-venta";
import type {
  ComprobanteParaElAsistente,
  RenglonDelComprobante,
} from "./catalogo-chat-asistente";
import {
  logoDeLaGestion,
  tipoDeImagen,
  type ImagenDeLogo,
} from "./logo-catalogo";
import { readDocumentTemplate } from "../organizations/document-template";
import {
  comprobanteDeTransferencia,
  cuentaElegida,
  efectivoNoVale,
  type FormaDePagoDelPedido,
  efectivoVale,
  FORMAS_DEL_PEDIDO,
  fotoDeCuenta,
  leerCuentaTransferida,
  listaDeFormas,
  MAXIMO_COMPROBANTES,
  NOMBRE_DE_FORMA,
} from "./catalogo-formas-pago";
import {
  cuentasDeTransferencia,
  formasDelCatalogo,
} from "./formas-pago-estado";
import { readFiscalProfile } from "../organizations/fiscal-profile";
import {
  CobrosOnlineService,
  presentarIntento,
  type ImporteACobrar,
} from "../cobros-online/cobros-online.service";
import {
  beneficiosDeLaCompra,
  descuentoInmediatoAplicable,
  type Canal,
} from "../cobros-online/beneficios";
import {
  pagosConPuntos,
  puntosDelPedido,
  type PagoConPuntos,
} from "./cobro-del-pedido";
import { faltanteDeStock, unidadesReservadas } from "./reservas-stock";
import {
  cobraDespuesDeConfirmar,
  esFormaOnline,
  INTENTO_VIVO,
  type FormaOnline,
} from "../cobros-online/reglas";
import { acentoDeDocumentos, leerPaleta } from "../organizations/paleta";
import {
  etiquetaCatalogo,
  mensajeSugerencia,
  ofertasDeLaCompra,
  ofertasDelProducto,
} from "./catalogo-ofertas";
import { precioSinIva } from "./precio-sin-iva";
import {
  faltaParaMinimo,
  minimoQueAplica,
  etiquetaDeVarios,
  idsDelBanner,
  versionBanner,
  type TipoDestino,
} from "./catalogo-banners";
import {
  categoriasConRuta,
  correoNormalizado,
  huellaDelPedido,
  precioDeCatalogo,
  siguienteEstado,
  totalDelPedido,
  unirRenglones,
  type RenglonPedido,
} from "./catalogo-reglas";
import {
  DURACION_SESION_PORTAL_MS,
  leerCookiePortal,
  abrirSesion,
  secretoCoincide,
} from "./portal-sesion";

/**
 * Productos que se pueden mostrar en el catálogo: activos, sin receta y
 * vendibles en la sucursal. También lo usan los banners (SISTEMA-124) para
 * validar el destino "un producto".
 */
export function productosVisibles(
  catalogo: {
    organizationId: string;
    branchId: string;
    /**
     * Sucursales de las que sale lo que se ve (SISTEMA-173): una, o todas las
     * del catálogo si el cliente no eligió. Sin el campo, la de `branchId`.
     */
    sucursales?: readonly string[];
    showPrescription: boolean;
  } & Ocultos,
): Prisma.ProductWhereInput {
  const ocultos = sinOcultos(catalogo);
  const sucursales = catalogo.sucursales?.length
    ? catalogo.sucursales
    : [catalogo.branchId];
  const noArchivado = (branchId: string): Prisma.ProductWhereInput => ({
    branchStates: { none: { branchId, status: { not: "ACTIVE" } } },
  });
  // Con varias sucursales, alcanza con que no esté archivado en alguna.
  const enAlguna =
    sucursales.length === 1
      ? [noArchivado(sucursales[0]!)]
      : [{ OR: sucursales.map(noArchivado) }];
  return {
    organizationId: catalogo.organizationId,
    active: true,
    // Los de venta bajo receta, sólo si la farmacia los publica (SISTEMA-127):
    // llevan la marca "Bajo receta" y la receta se presenta al entregar.
    ...(catalogo.showPrescription ? {} : { prescriptionRequired: false }),
    // Lo que la farmacia sacó del catálogo (SISTEMA-163).
    AND: [...enAlguna, ...ocultos],
  };
}

/**
 * Productos por página del catálogo público: completa filas de 1 a 6 columnas.
 * Con otra cantidad de columnas, el sitio pide `porPagina` (SISTEMA-187).
 */
export const PRODUCTOS_POR_PAGINA = 60;
/** Renovar la sesión si le queda menos que esto (evita escribir en cada pedido). */
const RENOVAR_SI_QUEDA_MS = DURACION_SESION_PORTAL_MS - 24 * 60 * 60 * 1000;

type Catalogo = Prisma.CatalogSettingsGetPayload<{
  include: {
    organization: {
      select: {
        name: true;
        active: true;
        catalogEnabled: true;
        juegosEnabled: true;
        iaCatalogoEnabled: true;
        rubro: true;
        modulosApagados: true;
        paleta: true;
      };
    };
  };
}> & {
  /**
   * Sucursales de las que sale lo que se ve (SISTEMA-173): la elegida por el
   * cliente o, con varias y sin elegir, todas las del catálogo (stock sumado).
   */
  sucursales: string[];
  /** A la que va el pedido; null = el cliente todavía no eligió. */
  sucursalElegida: string | null;
  /** Las sucursales del catálogo con retiro, envío, radio y ubicación. */
  sucursalesDelCatalogo: SucursalPublica[];
};

/** Una sucursal del catálogo tal como la ve el cliente (SISTEMA-173). */
export type SucursalPublica = SucursalDelCatalogo & {
  nombre: string;
  direccion: string;
  ciudad: string;
  provincia: string;
  telefono: string;
};

export type SesionPortal = {
  portalUserId: string;
  sessionId: string;
  customerId: string;
  customerPriceListId: string | null;
  name: string;
  email: string;
  /** Mínimo propio del usuario (SISTEMA-125); null, el de la farmacia. */
  minimumOrderMinor: bigint | null;
};

/**
 * El pedido mínimo de quien compra (SISTEMA-125): el propio del usuario del
 * portal si tiene uno; si no, el de la farmacia.
 */
export function minimoDelUsuario(
  deLaFarmacia: bigint | null,
  sesion: Pick<SesionPortal, "minimumOrderMinor"> | null,
): bigint | null {
  return sesion?.minimumOrderMinor ?? deLaFarmacia;
}

export type PedidoNuevo = {
  requestId: string;
  items: RenglonPedido[];
  delivery: "PICKUP" | "DELIVERY";
  deliveryAddress?: string;
  notes?: string;
  expectedTotalMinor?: string;
  /** Puntos que el cliente aparta para este pedido (SISTEMA-129). */
  pointsToRedeem?: number;
  /**
   * Cómo paga: efectivo, transferencia o cuenta corriente (SISTEMA-129), o
   * tarjeta, Mercado Pago (SISTEMA-179) y MODO (SISTEMA-225), que se cobran
   * online.
   */
  paymentMethod?: FormaDePagoDelPedido;
  /** Punto de la dirección de entrega (SISTEMA-173). */
  deliveryLatitude?: number;
  deliveryLongitude?: number;
};

/** Con qué canal se buscan los convenios de cada forma que se cobra online. */
const CANAL_DE_FORMA: Record<FormaOnline, Canal> = {
  CARD: "TARJETA",
  MERCADO_PAGO: "BILLETERA_MP",
  MODO: "MODO",
};

export const pedidoConRenglones = {
  items: { orderBy: { productName: "asc" } },
  // La sucursal del pedido (SISTEMA-173): Mis pedidos dice dónde se retira.
  branch: { select: { name: true, address: true, city: true } },
  // Último cobro online (SISTEMA-179), para mostrar cómo se pagó.
  payments: { orderBy: { createdAt: "desc" as const }, take: 1 },
  // Comprobantes de transferencia (SISTEMA-179), sin los bytes.
  receipts: {
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  },
} as const;
type PedidoConRenglones = Prisma.CatalogOrderGetPayload<{
  include: typeof pedidoConRenglones;
}>;

/** Lo que hace falta del cliente para armar una sesión del portal. */
const CLIENTE_DE_LA_SESION = {
  active: true,
  organizationId: true,
  priceListId: true,
} as const;
type UsuarioDeLaSesion = Prisma.CatalogPortalUserGetPayload<{
  include: { customer: { select: typeof CLIENTE_DE_LA_SESION } };
}>;

/**
 * Lo que ve y hace el cliente en el catálogo online (SISTEMA-107). Rutas sin
 * sesión de farmacia: todo se busca por la dirección pública (slug) y nunca se
 * devuelve un dato de otra organización ni de la gestión (costos, stock exacto).
 */
@Injectable()
export class CatalogoPublicoService {
  /** Hash de relleno: un correo inexistente tarda lo mismo que uno real. */
  private hashDeRelleno?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cuentas: AccountsService,
    /** Puntos de clientes (SISTEMA-129): saldo, "vas a sumar" y reserva. */
    @Optional() private readonly puntos?: PuntosService,
    /** Correos (SISTEMA-172): sin él no se ofrecen registro ni recuperación. */
    @Optional() private readonly correo?: CorreoService,
    /** Direcciones a puntos del mapa (SISTEMA-173). */
    @Optional() private readonly direccionesExternas?: BuscadorDeDirecciones,
    /** Cobros online: tarjeta y Mercado Pago (SISTEMA-179). */
    @Optional() private readonly cobros?: CobrosOnlineService,
  ) {}

  /**
   * Catálogo publicado de una farmacia activa, o 404. `pedida` es la sucursal
   * que eligió el cliente (SISTEMA-173): por defecto, la del encabezado del
   * pedido HTTP; el asistente del chat pasa la de la conversación.
   */
  async catalogo(
    slug: string,
    pedida: string | null = sucursalPedida(),
  ): Promise<Catalogo> {
    const catalogo = await this.prisma.catalogSettings.findUnique({
      where: { slug },
      // Sin el logo: son bytes y no hacen falta en cada pedido.
      include: {
        organization: {
          select: {
            name: true,
            active: true,
            catalogEnabled: true,
            juegosEnabled: true,
            iaCatalogoEnabled: true,
            rubro: true,
            modulosApagados: true,
            paleta: true,
          },
        },
      },
    });
    if (
      !catalogo?.published ||
      !catalogo.organization.active ||
      !catalogo.organization.catalogEnabled
    )
      throw new NotFoundException("Esta tienda no está disponible.");
    // Con el servicio cortado o en solo lectura, el catálogo no se ofrece.
    const suscripcion = await this.prisma.organizationSubscription.findUnique({
      where: { organizationId: catalogo.organizationId },
      select: {
        exempt: true,
        suspendedAt: true,
        cancelledAt: true,
        trialEndsAt: true,
        paidThrough: true,
        extendedUntil: true,
      },
    });
    if (
      suscripcion &&
      resolveSubscriptionAccess(suscripcion, new Date()).access !== "FULL"
    )
      throw new NotFoundException("Esta tienda no está disponible.");
    const sucursalesDelCatalogo = await this.sucursalesDelCatalogo(catalogo);
    const { sucursales, elegida } = sucursalesEfectivas(
      catalogo.branchMode,
      catalogo.branchId,
      sucursalesDelCatalogo.map((s) => s.id),
      pedida,
    );
    return {
      ...catalogo,
      sucursales,
      sucursalElegida: elegida,
      sucursalesDelCatalogo,
      // El asistente del chat contesta sólo si el superadmin habilitó la IA
      // del catálogo y la farmacia lo prendió (SISTEMA-135).
      chatBotEnabled:
        catalogo.chatBotEnabled && catalogo.organization.iaCatalogoEnabled,
      // Una categoría oculta se lleva sus subcategorías (SISTEMA-163): de acá
      // en adelante `hiddenCategoryIds` ya viene con todo el árbol.
      hiddenCategoryIds: await conSubcategorias(
        this.prisma,
        catalogo.organizationId,
        catalogo.hiddenCategoryIds,
      ),
    };
  }

  /**
   * Las sucursales del catálogo (SISTEMA-173). Con una sucursal, la principal
   * con el retiro y el envío de la configuración. Con varias, las prendidas en
   * `CatalogBranch` que siguen activas.
   */
  private async sucursalesDelCatalogo(
    catalogo: Pick<
      Catalogo,
      | "organizationId"
      | "branchId"
      | "branchMode"
      | "pickupEnabled"
      | "deliveryEnabled"
    >,
  ): Promise<SucursalPublica[]> {
    const datos = {
      id: true,
      name: true,
      address: true,
      city: true,
      province: true,
      phone: true,
      latitude: true,
      longitude: true,
    } as const;
    const publica = (
      b: Prisma.BranchGetPayload<{ select: typeof datos }>,
      ajustes: {
        retiro: boolean;
        envio: boolean;
        radioKm: number | null;
      },
    ): SucursalPublica => ({
      id: b.id,
      nombre: b.name,
      direccion: b.address,
      ciudad: b.city,
      provincia: b.province,
      telefono: b.phone,
      latitud: b.latitude === null ? null : Number(b.latitude),
      longitud: b.longitude === null ? null : Number(b.longitude),
      ...ajustes,
    });
    if (catalogo.branchMode !== "VARIAS") {
      const principal = await this.prisma.branch.findFirst({
        where: {
          id: catalogo.branchId,
          organizationId: catalogo.organizationId,
        },
        select: datos,
      });
      return principal
        ? [
            publica(principal, {
              retiro: catalogo.pickupEnabled,
              envio: catalogo.deliveryEnabled,
              radioKm: null,
            }),
          ]
        : [];
    }
    const filas = await this.prisma.catalogBranch.findMany({
      where: {
        organizationId: catalogo.organizationId,
        enabled: true,
        branch: { active: true, deletedAt: null },
      },
      include: { branch: { select: datos } },
      orderBy: { branch: { name: "asc" } },
    });
    return filas.map((fila) =>
      publica(fila.branch, {
        // Los interruptores de la configuración mandan sobre los de cada una.
        retiro: catalogo.pickupEnabled && fila.pickupEnabled,
        envio: catalogo.deliveryEnabled && fila.deliveryEnabled,
        radioKm:
          fila.deliveryRadiusKm === null ? null : Number(fila.deliveryRadiusKm),
      }),
    );
  }

  /**
   * Las sucursales del catálogo para elegir (SISTEMA-173), de la más cercana a
   * la más lejana si el cliente dio su ubicación o la de su dirección.
   */
  async sucursales(slug: string, punto: Punto | null) {
    const catalogo = await this.catalogo(slug);
    return {
      modo: catalogo.branchMode === "VARIAS" ? "VARIAS" : "UNICA",
      sucursales: ordenarPorCercania(catalogo.sucursalesDelCatalogo, punto),
    };
  }

  /**
   * Busca una dirección escrita (SISTEMA-173) en la ciudad y la provincia de
   * las sucursales, para ubicarla en el mapa.
   */
  async direcciones(slug: string, texto: string) {
    const catalogo = await this.catalogo(slug);
    if (!this.direccionesExternas) return { direcciones: [] };
    // La ciudad y la provincia de todas las sucursales de la farmacia (las
    // del catálogo pueden no tenerlas cargadas).
    const todas = await this.prisma.branch.findMany({
      where: {
        organizationId: catalogo.organizationId,
        active: true,
        deletedAt: null,
      },
      select: { city: true, province: true, latitude: true, longitude: true },
    });
    const encontradas = await this.direccionesExternas.buscar(
      texto,
      zonaDeLasSucursales(
        todas.map((b) => ({ ciudad: b.city, provincia: b.province })),
      ),
      `catalogo:${catalogo.organizationId}`,
    );
    return {
      direcciones: direccionesCercanas(
        encontradas,
        todas.map((b) => ({
          latitud: b.latitude === null ? null : Number(b.latitude),
          longitud: b.longitude === null ? null : Number(b.longitude),
        })),
      ),
    };
  }

  /** La dirección del punto que marcó el cliente (se completa sola). */
  async direccionDelPunto(
    slug: string,
    punto: { latitud: number; longitud: number },
  ) {
    const catalogo = await this.catalogo(slug);
    return {
      direccion:
        (await this.direccionesExternas?.inversa(
          punto,
          `catalogo:${catalogo.organizationId}`,
        )) ?? null,
    };
  }

  /**
   * Lo que eligió el cliente con sesión (SISTEMA-173): así lo encuentra en
   * otro dispositivo y el chat sabe con qué sucursal habla.
   */
  async guardarUbicacion(
    slug: string,
    cookie: unknown,
    datos: {
      sucursalId: string | null;
      entrega: "PICKUP" | "DELIVERY" | null;
      direccion?: string | null;
      latitud?: number | null;
      longitud?: number | null;
    },
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    if (
      datos.sucursalId &&
      !catalogo.sucursalesDelCatalogo.some((s) => s.id === datos.sucursalId)
    )
      throw new BadRequestException("Esa sucursal no está en la tienda.");
    const conPunto = puntoValido(datos.latitud, datos.longitud);
    await this.prisma.catalogPortalUser.update({
      where: { id: sesion.portalUserId },
      data: {
        preferredBranchId: datos.sucursalId,
        deliveryMode: datos.entrega,
        deliveryAddress: datos.direccion?.trim().slice(0, 200) || null,
        deliveryLatitude: conPunto ? datos.latitud : null,
        deliveryLongitude: conPunto ? datos.longitud : null,
      },
    });
    return { ok: true };
  }

  /** Datos de la portada: nombre, opciones y, si hay, quién inició sesión. */
  async portada(slug: string, cookie: unknown) {
    const catalogo = await this.catalogo(slug);
    const sesion = await this.sesion(catalogo, cookie);
    // Avisos y banners (SISTEMA-124): sólo para quien puede ver el catálogo.
    const puedeVer = !catalogo.requireLogin || Boolean(sesion);
    const vigentes = await this.ofertasVigentes(catalogo, sesion);
    // La dirección y el teléfono de la sucursal elegida (SISTEMA-173); con
    // varias y sin elegir, ninguna (el cliente ve la lista para elegir).
    const sucursal = catalogo.sucursalesDelCatalogo.find(
      (s) => s.id === catalogo.sucursalElegida,
    );
    const preferencia = sesion
      ? await this.prisma.catalogPortalUser.findUnique({
          where: { id: sesion.portalUserId },
          select: {
            preferredBranchId: true,
            deliveryMode: true,
            deliveryAddress: true,
            deliveryLatitude: true,
            deliveryLongitude: true,
          },
        })
      : null;
    const hayJuegos = await this.hayJuegos(catalogo, puedeVer);
    return {
      slug: catalogo.slug,
      name: catalogo.displayName,
      organizationName: catalogo.organization.name,
      // El logo propio del catálogo o, si no hay, el de la farmacia
      // (SISTEMA-125). La versión cambia la dirección al reemplazarlo.
      ...(await this.datosDelLogo(catalogo.organizationId)),
      requireLogin: catalogo.requireLogin,
      showPrices: catalogo.showPricesPublic || Boolean(sesion),
      pickupEnabled: catalogo.pickupEnabled,
      deliveryEnabled: catalogo.deliveryEnabled,
      // Los bajo receta se pueden enviar o sólo retirar (SISTEMA-127).
      recetaConEnvio: catalogo.prescriptionDelivery,
      address: [sucursal?.direccion, sucursal?.ciudad]
        .filter(Boolean)
        .join(", "),
      phone: sucursal?.telefono ?? "",
      // Catálogo con varias sucursales (SISTEMA-173).
      sucursales: {
        modo: catalogo.branchMode === "VARIAS" ? "VARIAS" : "UNICA",
        elegida: sucursal ?? null,
        // La que pidió el sitio: si no vale, el sitio deja de pedirla.
        pedida: sucursalPedida(),
        cantidad: catalogo.sucursalesDelCatalogo.length,
        // Lo último que eligió el cliente con sesión (en otro dispositivo).
        guardada:
          preferencia &&
          (preferencia.preferredBranchId || preferencia.deliveryMode)
            ? {
                sucursalId: preferencia.preferredBranchId,
                entrega: preferencia.deliveryMode,
                direccion: preferencia.deliveryAddress,
                latitud:
                  preferencia.deliveryLatitude === null
                    ? null
                    : Number(preferencia.deliveryLatitude),
                longitud:
                  preferencia.deliveryLongitude === null
                    ? null
                    : Number(preferencia.deliveryLongitude),
              }
            : null,
      },
      user: sesion
        ? {
            name: sesion.name,
            email: sesion.email,
            // "Mi cuenta" sólo para quien tiene cuenta corriente (SISTEMA-124).
            cuentaCorriente: await this.tieneCuentaCorriente(
              catalogo.organizationId,
              sesion.customerId,
            ),
            // Puede pagar sus pedidos a cuenta corriente (SISTEMA-129).
            cuentaCorrienteHabilitada: Boolean(
              await this.prisma.customer.findFirst({
                where: {
                  id: sesion.customerId,
                  organizationId: catalogo.organizationId,
                  creditEnabled: true,
                  // Con crédito: límite mayor a $0 o sin límite (SISTEMA-129).
                  OR: [
                    { creditLimitMinor: null },
                    { creditLimitMinor: { gt: 0 } },
                  ],
                },
                select: { id: true },
              }),
            ),
            // Puntos (SISTEMA-129): "Mi cuenta" también muestra los puntos.
            puntos: Boolean(
              await this.puntos?.reglasDelCanal(
                this.prisma,
                catalogo.organizationId,
                "CATALOG",
              ),
            ),
          }
        : null,
      // El apartado Ofertas aparece sólo si hay alguna vigente para mostrar.
      hayOfertas: vigentes.length > 0,
      // Módulo Productos (SISTEMA-133): la lista, el semáforo y los favoritos.
      productosHabilitado: catalogo.productListEnabled,
      // Semáforo de stock (SISTEMA-133), aparte de la lista.
      semaforoHabilitado: catalogo.stockLevelsEnabled,
      // Juegos (SISTEMA-132): el apartado aparece si hay alguno activo y la
      // plataforma habilitó el módulo (SISTEMA-133).
      hayJuegos,
      // El filtro "Con stock" sólo tiene sentido si se muestran los que no tienen.
      showOutOfStock: catalogo.showOutOfStock,
      // Se puede pedir más de lo que hay (SISTEMA-127, de DRO-9 de la
      // droguería): el mismo interruptor que la preventa.
      pedirSinStock: await this.sePuedePedirSinStock(catalogo),
      announcements: puedeVer ? (catalogo.announcements ?? []) : [],
      announcementSpacing: catalogo.announcementSpacing,
      banners: puedeVer ? await this.banners(catalogo, vigentes, sesion) : [],
      // Diseño propio de la farmacia (SISTEMA-139); null, el de siempre.
      diseno: puedeVer
        ? await this.disenoPublicado(catalogo, vigentes, sesion, hayJuegos)
        : null,
      // Pedido mínimo, sobre el total a pagar: la barra del carrito muestra
      // cuánto falta y la API no acepta un pedido menor.
      // Con usuario que tiene mínimo propio, ése (SISTEMA-125).
      minimumOrderMinor:
        minimoDelUsuario(catalogo.minimumOrderMinor, sesion)?.toString() ??
        null,
      // ALL: todo pedido; DELIVERY: sólo el envío a domicilio (SISTEMA-125).
      minimumOrderScope: catalogo.minimumOrderScope,
      // Formas de pago que ofrece la farmacia (SISTEMA-179). Los datos para
      // transferir, sólo a quien inició sesión (es quien puede pedir).
      formasDePago: await this.formasDePagoPublicas(catalogo, Boolean(sesion)),
      // Chat del catálogo (SISTEMA-135): sólo con la sesión iniciada
      // (decisión del usuario); sin sesión el botón no aparece.
      chat:
        catalogo.chatEnabled && sesion
          ? {
              bubble: catalogo.chatBubble,
              greeting: catalogo.chatGreeting,
              quickReplies: catalogo.chatQuickReplies,
              whatsappPhone: catalogo.whatsappPhone,
            }
          : null,
      // Colores de la farmacia (SISTEMA-124): también en la pantalla de ingreso.
      paleta: leerPaleta(catalogo.organization.paleta),
      // Sin medicamentos (SISTEMA-178) la página no habla de droga ni laboratorio.
      conMedicamentos: !modulosQueNoTiene(catalogo.organization).includes(
        "MEDICAMENTOS",
      ),
      // Los banners de ejemplo del diseño hablan de lo que vende (SISTEMA-194).
      rubro: catalogo.organization.rubro,
      // Registro de clientes y Google (SISTEMA-172): qué ofrece la pantalla
      // de ingreso.
      registro: this.opcionesDeRegistro(catalogo),
    };
  }

  /**
   * Formas de pago del catálogo (SISTEMA-179): las que la farmacia prendió y
   * se pueden usar, y las cuentas para transferir si se ofrece transferencia
   * (sólo con la sesión iniciada: es quien puede pedir).
   */
  private async formasDePagoPublicas(catalogo: Catalogo, conSesion: boolean) {
    const disponibles = await formasDelCatalogo(
      this.prisma,
      catalogo.organizationId,
      catalogo,
    );
    // Lo que necesita el formulario de tarjeta (SISTEMA-179): la clave
    // pública del proveedor (no es secreta) y las cuotas y tarjetas que acepta.
    const formulario =
      conSesion && disponibles.includes("CARD")
        ? await this.cobros?.formularioDeTarjeta(
            catalogo.organizationId,
            catalogo.cardProvider,
          )
        : null;
    return {
      disponibles,
      // En qué entregas vale el efectivo (SISTEMA-182): el carrito lo ofrece
      // sólo con esas.
      efectivo: {
        envio: catalogo.cashDeliveryEnabled,
        retiro: catalogo.cashPickupEnabled,
      },
      cuentas:
        conSesion && disponibles.includes("TRANSFER")
          ? await cuentasDeTransferencia(this.prisma, catalogo.organizationId)
          : [],
      tarjeta: formulario
        ? {
            proveedor: formulario.proveedor,
            clavePublica: formulario.clavePublica,
            maxCuotas: catalogo.cardMaxInstallments,
            credito: catalogo.cardCreditEnabled,
            debito: catalogo.cardDebitEnabled,
          }
        : null,
    };
  }

  /**
   * Lo que ofrece la pantalla de ingreso (SISTEMA-172). Sin correo no hay
   * registro con correo ni "Olvidé mi contraseña"; sin `GOOGLE_CLIENT_ID`
   * no hay botón de Google.
   */
  opcionesDeRegistro(catalogo: Pick<Catalogo, "selfSignupEnabled">) {
    const conCorreo = this.correo?.disponible() ?? false;
    return {
      abierto: catalogo.selfSignupEnabled,
      conCorreo: catalogo.selfSignupEnabled && conCorreo,
      recuperar: conCorreo,
      googleClientId: googleClientId(),
    };
  }

  /** Hay algún juego para mostrar (SISTEMA-132, módulo de SISTEMA-133). */
  private async hayJuegos(catalogo: Catalogo, puedeVer: boolean) {
    return (
      puedeVer &&
      catalogo.organization.juegosEnabled &&
      ((
        await this.prisma.juegosConfiguracion.findUnique({
          where: { organizationId: catalogo.organizationId },
          select: { juegosVisibles: true },
        })
      )?.juegosVisibles ??
        true) &&
      (await this.prisma.juego.count({
        where: { organizationId: catalogo.organizationId, activo: true },
      })) > 0
    );
  }

  /** El diseño publicado, si la farmacia lo tiene prendido (SISTEMA-139). */
  private async disenoPublicado(
    catalogo: Catalogo,
    vigentes: OfertaMotor[],
    sesion: SesionPortal | null,
    hayJuegos: boolean,
  ) {
    const fila = await this.prisma.catalogDesign.findUnique({
      where: { organizationId: catalogo.organizationId },
      select: { active: true, published: true },
    });
    if (!fila?.active || !fila.published) return null;
    return this.disenoParaElCliente(
      catalogo,
      vigentes,
      sesion,
      hayJuegos,
      fila.published,
    );
  }

  /**
   * El borrador del diseño, para la vista previa del editor de la gestión
   * (SISTEMA-139): sólo con el código que dio la gestión y mientras valga.
   */
  async vistaPreviaDiseno(slug: string, cookie: unknown, codigo: string) {
    const catalogo = await this.catalogo(slug);
    const fila = await this.prisma.catalogDesign.findUnique({
      where: { organizationId: catalogo.organizationId },
      select: { draft: true, previewTokenHash: true, previewExpiresAt: true },
    });
    if (
      !fila?.previewTokenHash ||
      !fila.previewExpiresAt ||
      fila.previewExpiresAt.getTime() < Date.now() ||
      !mismoHash(fila.previewTokenHash, hashDeVistaPrevia(codigo))
    )
      throw new NotFoundException(
        "La vista previa venció. Volvé a abrir el editor del diseño.",
      );
    const sesion = await this.sesion(catalogo, cookie);
    const vigentes = await this.ofertasVigentes(catalogo, sesion);
    return this.disenoParaElCliente(
      catalogo,
      vigentes,
      sesion,
      await this.hayJuegos(catalogo, true),
      fila.draft,
    );
  }

  /**
   * Imagen del diseño propio (SISTEMA-139). Son imágenes de vidriera
   * (banners, tarjetas, logos de marcas) con id al azar, así que se sirven sin
   * pedir sesión: la vista previa del editor las muestra aunque el catálogo
   * pida ingresar. No cambian: una imagen nueva tiene otro id.
   */
  async imagenDeDiseno(slug: string, imageId: string) {
    const catalogo = await this.catalogo(slug);
    const imagen = await this.prisma.catalogDesignImage.findFirst({
      where: { id: imageId, organizationId: catalogo.organizationId },
      select: { content: true, mimeType: true },
    });
    if (!imagen) throw new NotFoundException("No encontramos esa imagen.");
    return { contenido: Buffer.from(imagen.content), tipo: imagen.mimeType };
  }

  /**
   * El diseño como lo ve este cliente: sin secciones ocultas ni de otros
   * grupos, y con los destinos resueltos como los banners (sólo lo que todavía
   * se ve).
   */
  private async disenoParaElCliente(
    catalogo: Catalogo,
    vigentes: OfertaMotor[],
    sesion: SesionPortal | null,
    hayJuegos: boolean,
    guardado: Prisma.JsonValue,
  ) {
    const diseno = leerDiseno(guardado, randomUUID);
    const ids = idsPorTipo(destinosDelDiseno(diseno));
    const stock =
      ids.PRODUCT.length && !catalogo.showOutOfStock
        ? await this.conStock(catalogo, ids.PRODUCT)
        : null;
    const [laboratorios, categorias, productos, grupo] = await Promise.all([
      ids.LABORATORY.length
        ? this.prisma.laboratory.findMany({
            where: {
              organizationId: catalogo.organizationId,
              active: true,
              id: { in: ids.LABORATORY },
            },
            select: { id: true, name: true },
          })
        : [],
      ids.CATEGORY.length
        ? this.prisma.category.findMany({
            where: {
              organizationId: catalogo.organizationId,
              active: true,
              id: { in: ids.CATEGORY },
            },
            select: { id: true, name: true },
          })
        : [],
      ids.PRODUCT.length
        ? this.prisma.product.findMany({
            where: {
              ...this.filtroBase(catalogo),
              id: {
                in: stock
                  ? ids.PRODUCT.filter((id) => stock.has(id))
                  : ids.PRODUCT,
              },
            },
            select: { id: true, name: true },
          })
        : [],
      sesion
        ? grupoDelCliente(
            this.prisma,
            catalogo.organizationId,
            sesion.customerId,
          )
        : null,
    ]);
    return disenoPublico(diseno, {
      nombres: new Map<string, string>([
        ...vigentes.map((o) => [`OFFER:${o.id}`, o.name] as const),
        ...laboratorios.map((l) => [`LABORATORY:${l.id}`, l.name] as const),
        ...categorias.map((c) => [`CATEGORY:${c.id}`, c.name] as const),
        ...productos.map((p) => [`PRODUCT:${p.id}`, p.name] as const),
      ]),
      hayOfertas: vigentes.length > 0,
      hayJuegos,
      productosHabilitado: catalogo.productListEnabled,
      grupo,
    });
  }

  /**
   * Ofertas que se le muestran al cliente ahora (sin las de medio de pago ni
   * las agotadas). Sin precios a la vista, ninguna.
   */
  private async ofertasVigentes(
    catalogo: Catalogo,
    sesion: SesionPortal | null,
  ): Promise<OfertaMotor[]> {
    if (!catalogo.showPricesPublic && !sesion) return [];
    const ofertas = await this.ofertas(this.prisma, catalogo);
    if (!ofertas.length) return [];
    const contexto = this.contextoOfertas(
      catalogo,
      await this.listas(catalogo, sesion),
    );
    return ofertas.filter(
      (o) =>
        o.type !== "PAYMENT_METHOD" &&
        o.remainingUnits !== 0 &&
        aplicaEn(o, contexto),
    );
  }

  /**
   * Banners del carrusel (SISTEMA-124) con su destino resuelto. Si el destino
   * ya no está (oferta vencida, laboratorio dado de baja, producto que dejó
   * de publicarse), el banner se ve igual pero no lleva a ningún lado.
   */
  private async banners(
    catalogo: Catalogo,
    vigentes: OfertaMotor[],
    sesion: SesionPortal | null,
  ) {
    const todos = await this.prisma.catalogBanner.findMany({
      where: { organizationId: catalogo.organizationId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        title: true,
        linkType: true,
        linkValue: true,
        linkValues: true,
        customerGroupIds: true,
        hasMobileImage: true,
        mobileFit: true,
        updatedAt: true,
      },
    });
    // Un banner con grupos lo ve sólo un cliente de esos grupos (SISTEMA-127).
    const grupo = sesion
      ? await grupoDelCliente(
          this.prisma,
          catalogo.organizationId,
          sesion.customerId,
        )
      : null;
    const banners = todos.filter((b) =>
      leTocaAlGrupo(b.customerGroupIds, grupo),
    );
    if (!banners.length) return [];
    // Uno o varios destinos por banner (SISTEMA-125).
    const ids = (tipo: TipoDestino) =>
      banners
        .filter((b) => b.linkType === tipo)
        .flatMap((b) => idsDelBanner(b));
    const productoIds = ids("PRODUCT");
    const stock =
      productoIds.length && !catalogo.showOutOfStock
        ? await this.conStock(catalogo, productoIds)
        : null;
    const [laboratorios, categorias, productos] = await Promise.all([
      this.prisma.laboratory.findMany({
        where: {
          organizationId: catalogo.organizationId,
          active: true,
          id: { in: ids("LABORATORY") },
        },
        select: { id: true, name: true },
      }),
      this.prisma.category.findMany({
        where: {
          organizationId: catalogo.organizationId,
          active: true,
          id: { in: ids("CATEGORY") },
        },
        select: { id: true, name: true },
      }),
      this.prisma.product.findMany({
        where: {
          ...this.filtroBase(catalogo),
          id: {
            in: stock ? productoIds.filter((id) => stock.has(id)) : productoIds,
          },
        },
        select: { id: true, name: true },
      }),
    ]);
    const nombres = new Map<string, string>([
      ...vigentes.map((o) => [`OFFER:${o.id}`, o.name] as const),
      ...laboratorios.map((l) => [`LABORATORY:${l.id}`, l.name] as const),
      ...categorias.map((c) => [`CATEGORY:${c.id}`, c.name] as const),
      ...productos.map((p) => [`PRODUCT:${p.id}`, p.name] as const),
    ]);
    return banners.map((banner) => {
      const tipo = banner.linkType as TipoDestino | null;
      // Sólo los destinos que todavía se ven; si no queda ninguno, el banner
      // no lleva a ningún lado.
      const visibles = idsDelBanner(banner).filter((id) =>
        nombres.has(`${tipo}:${id}`),
      );
      const etiqueta =
        tipo === "SEARCH"
          ? banner.linkValue
          : tipo === "ALL_OFFERS"
            ? vigentes.length
              ? "Ofertas"
              : null
            : etiquetaDeVarios(
                visibles.map((id) => nombres.get(`${tipo}:${id}`)!),
              );
      return {
        id: banner.id,
        title: banner.title,
        version: versionBanner(banner.updatedAt),
        conCelular: banner.hasMobileImage,
        encuadreCelular: banner.mobileFit,
        destino:
          tipo && etiqueta
            ? {
                tipo,
                // Texto de la búsqueda, o el primer id (compatibilidad).
                valor:
                  tipo === "SEARCH" ? banner.linkValue : (visibles[0] ?? null),
                valores: visibles,
                etiqueta,
              }
            : null,
      };
    });
  }

  /** Imagen de un banner: la misma regla de acceso que las fotos. */
  async imagenBanner(
    slug: string,
    cookie: unknown,
    bannerId: string,
    /** La imagen para celular (SISTEMA-140); si no tiene, la apaisada. */
    celular = false,
  ) {
    const catalogo = await this.catalogo(slug);
    this.exigirAcceso(catalogo, await this.sesion(catalogo, cookie));
    const banner = await this.prisma.catalogBanner.findFirst({
      where: { id: bannerId, organizationId: catalogo.organizationId },
      select: { content: true, mobileContent: celular },
    });
    if (!banner) throw new NotFoundException("No encontramos ese banner.");
    return Buffer.from(banner.mobileContent ?? banner.content);
  }

  /** Ofertas vigentes para filtrar el catálogo (columna de la izquierda). */
  async listaDeOfertas(slug: string, cookie: unknown) {
    const catalogo = await this.catalogo(slug);
    const sesion = await this.sesion(catalogo, cookie);
    this.exigirAcceso(catalogo, sesion);
    return (await this.ofertasVigentes(catalogo, sesion))
      .map((oferta) => ({ id: oferta.id, name: oferta.name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }

  /** Laboratorios que tienen al menos un producto visible, con cuántos. */
  async laboratorios(slug: string, cookie: unknown) {
    const catalogo = await this.catalogo(slug);
    const sesion = await this.sesion(catalogo, cookie);
    this.exigirAcceso(catalogo, sesion);
    const cantidad = await laboratoriosDelListado(
      this.prisma,
      catalogo,
      !catalogo.showOutOfStock,
    );
    const laboratorios = await this.prisma.laboratory.findMany({
      where: {
        organizationId: catalogo.organizationId,
        active: true,
        id: { in: [...cantidad.keys()] },
      },
      select: { id: true, name: true },
    });
    return laboratorios
      .map((l) => ({
        id: l.id,
        name: l.name,
        productos: cantidad.get(l.id) ?? 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }

  /** Productos que se pueden mostrar: activos, sin receta y vendibles en la sucursal. */
  private filtroBase(catalogo: Catalogo): Prisma.ProductWhereInput {
    return productosVisibles(catalogo);
  }

  /** Listas que dan el precio: la del cliente o la del catálogo, su respaldo y la general. */
  private async listas(catalogo: Catalogo, sesion: SesionPortal | null) {
    const general = await this.prisma.priceList.findFirst({
      where: {
        organizationId: catalogo.organizationId,
        name: "Precio general",
        active: true,
      },
      select: { id: true },
    });
    const pedida =
      (sesion?.customerPriceListId ?? catalogo.priceListId) || general?.id;
    const elegida = pedida
      ? await this.prisma.priceList.findFirst({
          where: {
            id: pedida,
            organizationId: catalogo.organizationId,
            active: true,
          },
          select: { id: true, fallbackPriceListId: true },
        })
      : null;
    const id = elegida?.id ?? general?.id;
    if (!id)
      throw new NotFoundException("El local todavía no cargó sus precios.");
    const respaldo = elegida?.fallbackPriceListId
      ? await this.prisma.priceList.findFirst({
          where: {
            id: elegida.fallbackPriceListId,
            organizationId: catalogo.organizationId,
            active: true,
          },
          select: { id: true },
        })
      : null;
    return {
      elegida: id,
      respaldo: respaldo?.id ?? null,
      general: general?.id ?? null,
    };
  }

  /** De estos productos, los que tienen stock en la sucursal del catálogo. */
  private async conStock(catalogo: Catalogo, productIds: string[]) {
    const grupos = await this.prisma.productLot.groupBy({
      by: ["productId"],
      where: {
        organizationId: catalogo.organizationId,
        branchId: { in: catalogo.sucursales },
        quantity: { gt: 0 },
        productId: { in: productIds },
      },
    });
    return new Set(grupos.map(({ productId }) => productId));
  }

  /** Si se puede pedir más de lo que hay (SISTEMA-127): ajuste de la preventa. */
  private async sePuedePedirSinStock(
    catalogo: Catalogo,
    cliente: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    return (await ajustesPreventa(cliente, catalogo.organizationId))
      .allowOutOfStock;
  }

  /**
   * Unidades libres en la sucursal del catálogo de cada producto
   * (SISTEMA-127): el stock menos lo que apartaron los pedidos pagados online
   * y todavía sin entregar (SISTEMA-179).
   */
  private async unidadesEnStock(
    catalogo: Catalogo,
    productIds: string[],
    cliente: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const [grupos, reservadas] = await Promise.all([
      cliente.productLot.groupBy({
        by: ["productId"],
        where: {
          organizationId: catalogo.organizationId,
          branchId: { in: catalogo.sucursales },
          quantity: { gt: 0 },
          productId: { in: productIds },
        },
        _sum: { quantity: true },
      }),
      unidadesReservadas(cliente, {
        organizationId: catalogo.organizationId,
        branchIds: catalogo.sucursales,
        productIds,
      }),
    ]);
    return new Map(
      grupos.map(({ productId, _sum }) => [
        productId,
        Math.max(0, (_sum.quantity ?? 0) - (reservadas.get(productId) ?? 0)),
      ]),
    );
  }

  /**
   * Antes de cobrar online (SISTEMA-179): si el local no deja pedir sin
   * stock, tiene que haber unidades libres para todo el pedido en su
   * sucursal. Corre en la transacción que abre el cobro, con la sucursal
   * bloqueada: dos clientes no pagan la última unidad a la vez.
   */
  private async controlDeStockParaCobrar(
    tx: Prisma.TransactionClient,
    catalogo: Catalogo,
    pedido: { id: string; branchId: string },
  ) {
    if (await this.sePuedePedirSinStock(catalogo, tx)) return;
    await tx.$queryRaw`SELECT id FROM "Branch" WHERE id = ${pedido.branchId}::uuid FOR UPDATE`;
    const items = await tx.catalogOrderItem.findMany({
      where: { orderId: pedido.id },
      select: { productId: true, productName: true, quantity: true },
    });
    const productIds = items.map((i) => i.productId);
    const [grupos, reservadas] = await Promise.all([
      tx.productLot.groupBy({
        by: ["productId"],
        where: {
          organizationId: catalogo.organizationId,
          branchId: pedido.branchId,
          quantity: { gt: 0 },
          productId: { in: productIds },
        },
        _sum: { quantity: true },
      }),
      unidadesReservadas(tx, {
        organizationId: catalogo.organizationId,
        branchIds: [pedido.branchId],
        productIds,
        salvoPedido: pedido.id,
      }),
    ]);
    const falta = faltanteDeStock(
      items,
      new Map(grupos.map((g) => [g.productId, g._sum.quantity ?? 0])),
      reservadas,
    );
    if (falta)
      throw new ConflictException({
        error: "SIN_STOCK_PARA_COBRAR",
        message: falta.libres
          ? `De ${falta.productName} quedan ${falta.libres}. No se hizo ningún cobro: cancelá este pedido y armá otro con lo que hay, o consultá al local.`
          : `${falta.productName} ya no tiene stock. No se hizo ningún cobro: cancelá este pedido y armá otro, o consultá al local.`,
      });
  }

  /** Ids de los productos del filtro que tienen alguna oferta vigente. */
  private async conOferta(
    catalogo: Catalogo,
    filtro: FiltroDelListado,
    ofertas: readonly OfertaMotor[],
    contexto: ContextoOfertas,
  ): Promise<string[]> {
    if (!ofertas.length) return [];
    const productos = await productosParaOfertas(this.prisma, catalogo, filtro);
    return productos
      .filter(
        (p) =>
          ofertasDelProducto(
            ofertas,
            {
              productId: p.id,
              categoryId: p.categoryId,
              laboratoryId: p.laboratoryId,
              isMedication: p.isMedication,
            },
            contexto,
          ).length > 0,
      )
      .map((p) => p.id);
  }

  /** Ofertas publicadas para el catálogo (canal catálogo o ambos). */
  private ofertas(
    cliente: Prisma.TransactionClient,
    catalogo: Catalogo,
    bloquear = false,
  ) {
    return cargarOfertasMotor(cliente, catalogo.organizationId, {
      desde: new Date(),
      canal: "CATALOG",
      bloquear,
    });
  }

  private contextoOfertas(
    catalogo: Catalogo,
    listas: { elegida: string },
    ahora = new Date(),
  ): ContextoOfertas {
    return {
      ahora,
      branchId: catalogo.sucursalElegida ?? catalogo.branchId,
      priceListId: listas.elegida,
    };
  }

  async productos(
    slug: string,
    cookie: unknown,
    filtro: {
      q?: string;
      /** Una o varias categorías (SISTEMA-125). */
      categoria?: string[];
      pagina?: number;
      /** Según las columnas de la pantalla (SISTEMA-187); sin él, el de siempre. */
      porPagina?: number;
      ids?: string[];
      soloOfertas?: boolean;
      /** Sólo de estos laboratorios (columna de la izquierda y banners, SISTEMA-124). */
      laboratorio?: string[];
      /** Sólo los productos que tocan estas ofertas (SISTEMA-124). */
      oferta?: string[];
      /** Sólo estos productos, paginados y con la regla de stock (banner, SISTEMA-125). */
      productos?: string[];
      /** Sólo lo que tiene stock; sin efecto si el catálogo ya los oculta. */
      soloConStock?: boolean;
      /** Sólo los favoritos de quien inició sesión (lista de Productos, SISTEMA-133). */
      soloFavoritos?: boolean;
    },
  ) {
    const catalogo = await this.catalogo(slug);
    const sesion = await this.sesion(catalogo, cookie);
    this.exigirAcceso(catalogo, sesion);
    return this.productosParaLaSesion(catalogo, sesion, filtro);
  }

  /**
   * Los productos tal como los ve esa farmacia (su lista de precios, sus
   * ofertas, el semáforo). También lo usa el asistente del chat (DRO-39), que
   * no tiene la cookie: arma la sesión con `sesionDelUsuario`.
   */
  async productosParaLaSesion(
    catalogo: Catalogo,
    sesion: SesionPortal | null,
    filtro: Parameters<CatalogoPublicoService["productos"]>[2],
  ) {
    // Favoritos son del módulo Productos (SISTEMA-133): apagado, la API no
    // los sirve. El semáforo tiene su propio interruptor.
    const conModulo = catalogo.productListEnabled;
    const conSemaforo = catalogo.stockLevelsEnabled;
    if (filtro.soloFavoritos && !conModulo)
      throw new NotFoundException("La lista de Productos no está habilitada.");
    if (filtro.soloFavoritos && !sesion)
      throw new UnauthorizedException("Ingresá para ver tus favoritos.");
    const listas = await this.listas(catalogo, sesion);
    const idsListas = [listas.elegida, listas.respaldo, listas.general].filter(
      (id): id is string => Boolean(id),
    );
    const verPrecios = catalogo.showPricesPublic || Boolean(sesion);
    // Ofertas del catálogo (SISTEMA-107): sólo si se ven los precios.
    const ofertas = verPrecios ? await this.ofertas(this.prisma, catalogo) : [];
    const contexto = this.contextoOfertas(catalogo, listas);
    // La búsqueda mira nombre, droga, laboratorio, presentación y código de
    // barras, sin importar tildes ni el orden (SISTEMA-133, de DRO-34).
    const base: FiltroDelListado = {
      q: filtro.q,
      listas: idsListas,
      // Los del carrito se piden aunque no tengan stock, para avisarlo.
      conStock:
        !filtro.ids &&
        (!catalogo.showOutOfStock || Boolean(filtro.soloConStock)),
      categorias: filtro.categoria,
      laboratorios: filtro.laboratorio,
      favoritosDe:
        filtro.soloFavoritos && sesion ? sesion.portalUserId : undefined,
      grupos: [
        ...(filtro.ids ? [filtro.ids] : []),
        // Un banner con varios productos (SISTEMA-125).
        ...(filtro.productos?.length ? [filtro.productos] : []),
      ],
    };
    // Apartado Ofertas: sólo los productos que tienen alguna vigente. Con
    // una oferta elegida (banner o columna de la izquierda), sólo los suyos.
    const elegidas = filtro.oferta ?? [];
    const deLaOferta = elegidas.length
      ? ofertas.filter((o) => elegidas.includes(o.id))
      : ofertas;
    if (filtro.soloOfertas || elegidas.length)
      base.grupos!.push(
        await this.conOferta(catalogo, base, deLaOferta, contexto),
      );
    const pagina = Math.max(1, filtro.pagina ?? 1);
    const porPagina = filtro.porPagina ?? PRODUCTOS_POR_PAGINA;
    const { ids, total } = await paginaDelListado(this.prisma, catalogo, base, {
      desde: filtro.ids ? 0 : (pagina - 1) * porPagina,
      cantidad: filtro.ids ? 100 : porPagina,
    });
    const stock = await this.conStock(catalogo, ids);
    const encontrados = new Map(
      (
        await this.prisma.product.findMany({
          where: { id: { in: ids }, organizationId: catalogo.organizationId },
          select: {
            id: true,
            name: true,
            brand: true,
            presentation: true,
            descripcionCatalogo: true,
            categoryId: true,
            laboratoryId: true,
            isMedication: true,
            prescriptionRequired: true,
            laboratory: { select: { name: true } },
            image: { select: { updatedAt: true } },
            masFotos: { select: { id: true }, orderBy: { orden: "asc" } },
            // Ficha del producto en el catálogo (SISTEMA-127).
            concentration: true,
            pharmaceuticalForm: true,
            activeIngredient: true,
            talle: true,
            color: true,
            vatRate: true,
            category: { select: { name: true } },
            barcodes: {
              where: {
                OR: [{ primary: true }, { code: { startsWith: "SG" } }],
              },
              select: { code: true, primary: true },
              orderBy: { primary: "desc" },
              take: 1,
            },
            prices: {
              where: { priceListId: { in: idsListas } },
              select: { priceListId: true, amountMinor: true },
            },
          },
        })
      ).map((p) => [p.id, p]),
    );
    const productos = ids.flatMap((id) => encontrados.get(id) ?? []);
    // Sin pedir sin stock (SISTEMA-127): cuántas unidades hay de cada uno,
    // para no dejar sumar más al carrito. Con pedir sin stock, null. El
    // semáforo (SISTEMA-133) también las necesita, pero sólo manda el nivel.
    const sinTope = await this.sePuedePedirSinStock(catalogo);
    const unidades =
      sinTope && !conSemaforo
        ? null
        : await this.unidadesEnStock(
            catalogo,
            productos.map((p) => p.id),
          );
    const cortes = {
      bajoHasta: catalogo.stockLowMax,
      medioHasta: catalogo.stockMediumMax,
    };
    // Cuáles de la página marcó como favoritos quien inició sesión (SISTEMA-133).
    const favoritos =
      sesion && conModulo
        ? new Set(
            (
              await this.prisma.catalogFavorite.findMany({
                where: {
                  portalUserId: sesion.portalUserId,
                  productId: { in: productos.map((p) => p.id) },
                },
                select: { productId: true },
              })
            ).map((f) => f.productId),
          )
        : new Set<string>();
    return {
      total,
      pagina,
      porPagina,
      items: productos.map((producto) => {
        const precio = precioDeCatalogo(
          new Map(producto.prices.map((p) => [p.priceListId, p.amountMinor])),
          listas,
        );
        const ofertasDeEste = ofertasDelProducto(
          ofertas,
          {
            productId: producto.id,
            categoryId: producto.categoryId,
            laboratoryId: producto.laboratoryId,
            isMedication: producto.isMedication,
          },
          contexto,
          verPrecios ? precio : null,
        );
        // El precio que se muestra es el de la primera oferta, si vale desde 1.
        const mostrado = ofertasDeEste[0]?.precioOfertaMinor ?? precio;
        const sinIva =
          verPrecios && mostrado !== null
            ? precioSinIva(BigInt(mostrado), producto.vatRate)
            : null;
        return {
          id: producto.id,
          name: producto.name,
          brand: producto.brand ?? producto.laboratory?.name ?? null,
          // Laboratorio (lista de Productos, SISTEMA-133).
          laboratorio: producto.laboratory?.name ?? null,
          presentation: producto.presentation,
          categoryId: producto.categoryId,
          hasImage: Boolean(producto.image),
          // Va en la dirección de la foto: si cambia, el navegador la pide de nuevo.
          imageVersion: producto.image
            ? producto.image.updatedAt.getTime().toString(36)
            : null,
          // Las que siguen a la principal, en orden (SISTEMA-184).
          ...(producto.masFotos.length
            ? { fotos: producto.masFotos.map(({ id }) => id) }
            : {}),
          priceMinor: verPrecios && precio !== null ? precio.toString() : null,
          ...(sinIva !== null ? { sinImpuestosMinor: sinIva.toString() } : {}),
          inStock: stock.has(producto.id),
          // Semáforo (SISTEMA-133), con su interruptor: el nivel, nunca las
          // unidades.
          ...(conSemaforo
            ? { stock: nivelDeStock(unidades?.get(producto.id) ?? 0, cortes) }
            : {}),
          // Favorito, sólo con el módulo Productos (SISTEMA-133).
          ...(conModulo ? { favorito: favoritos.has(producto.id) } : {}),
          disponible:
            unidades && !sinTope ? (unidades.get(producto.id) ?? 0) : null,
          // Venta bajo receta (SISTEMA-127): se ve y se pide; la receta se
          // presenta al retirar o recibir.
          receta: producto.prescriptionRequired,
          // La que se escribió para el catálogo (SISTEMA-204). `description` no:
          // son notas internas y la fuente de los datos importados.
          ...(producto.descripcionCatalogo
            ? { descripcion: producto.descripcionCatalogo }
            : {}),
          // Ficha (SISTEMA-127): lo mismo que ve la farmacia al tocar la foto,
          // sin costos ni stock exacto.
          ficha: {
            marca: producto.brand,
            laboratorio: producto.laboratory?.name ?? null,
            categoria: producto.category?.name ?? null,
            concentracion: producto.concentration,
            forma: producto.pharmaceuticalForm,
            droga: producto.isMedication ? producto.activeIngredient : null,
            codigo:
              producto.barcodes.find(({ primary }) => primary)?.code ?? null,
            // Sin código de barras, el interno (SISTEMA-184). Va aparte: el
            // asistente busca medicamentos por `codigo`.
            codigoInterno:
              producto.barcodes.find(({ primary }) => !primary)?.code ?? null,
            talle: producto.talle,
            color: producto.color,
            // Condición de venta (la usa el asistente del chat, SISTEMA-135).
            bajoReceta: producto.prescriptionRequired,
          },
          ofertas: ofertasDeEste,
        };
      }),
    };
  }

  /**
   * Marca o desmarca un producto como favorito de quien inició sesión
   * (SISTEMA-133). Sólo productos que el catálogo muestra; repetir la misma
   * marca no cambia nada. Desmarcar borra la fila: no es un registro
   * comercial. Con el módulo Productos apagado, no se puede.
   */
  async favorito(
    slug: string,
    cookie: unknown,
    productId: string,
    favorito: boolean,
  ) {
    const catalogo = await this.catalogo(slug);
    if (!catalogo.productListEnabled)
      throw new NotFoundException("La lista de Productos no está habilitada.");
    const sesion = await this.sesion(catalogo, cookie);
    if (!sesion)
      throw new UnauthorizedException("Ingresá para guardar tus favoritos.");
    if (favorito) {
      const producto = await this.prisma.product.findFirst({
        where: { id: productId, ...this.filtroBase(catalogo) },
        select: { id: true },
      });
      if (!producto)
        throw new NotFoundException("Ese producto ya no está en la tienda.");
      await this.prisma.catalogFavorite.createMany({
        data: [
          {
            organizationId: catalogo.organizationId,
            portalUserId: sesion.portalUserId,
            productId,
          },
        ],
        skipDuplicates: true,
      });
    } else {
      await this.prisma.catalogFavorite.deleteMany({
        where: { portalUserId: sesion.portalUserId, productId },
      });
    }
    return { productId, favorito };
  }

  /** Categorías que tienen al menos un producto visible. */
  async categorias(slug: string, cookie: unknown) {
    const catalogo = await this.catalogo(slug);
    const sesion = await this.sesion(catalogo, cookie);
    this.exigirAcceso(catalogo, sesion);
    const ids = await categoriasDelListado(
      this.prisma,
      catalogo,
      !catalogo.showOutOfStock,
    );
    // Todas las de la farmacia, para armar la ruta "Padre › Hijo".
    const todas = await this.prisma.category.findMany({
      where: { organizationId: catalogo.organizationId },
      select: { id: true, name: true, parentId: true, active: true },
    });
    return categoriasConRuta(todas, ids);
  }

  /** La principal o, con `foto`, otra de las suyas (SISTEMA-184). */
  async imagen(
    slug: string,
    cookie: unknown,
    productId: string,
    foto?: string,
  ) {
    const catalogo = await this.catalogo(slug);
    this.exigirAcceso(catalogo, await this.sesion(catalogo, cookie));
    const where = {
      productId,
      organizationId: catalogo.organizationId,
      product: this.filtroBase(catalogo),
    };
    const imagen =
      foto === undefined
        ? await this.prisma.productImage.findFirst({
            where,
            select: { content: true },
          })
        : isUUID(foto)
          ? await this.prisma.productoFoto.findFirst({
              where: { ...where, id: foto },
              select: { content: true },
            })
          : null;
    if (!imagen) throw new NotFoundException("El producto no tiene foto.");
    return Buffer.from(imagen.content);
  }

  async logo(slug: string): Promise<ImagenDeLogo> {
    const catalogo = await this.catalogo(slug);
    const conTipo = (bytes: Uint8Array) => ({
      contenido: Buffer.from(bytes),
      tipo: tipoDeImagen(bytes),
    });
    // El propio del catálogo (SISTEMA-125); si no, el mismo que muestra la
    // gestión (SISTEMA-189) y, por último, el del Comprobante A4.
    const propio = await this.prisma.catalogLogo.findUnique({
      where: { organizationId: catalogo.organizationId },
      select: { content: true },
    });
    if (propio) return conTipo(propio.content);
    const organizacion = await this.prisma.organization.findUnique({
      where: { id: catalogo.organizationId },
      select: { documentLogo: true, ticketHeader: true },
    });
    const deLaFarmacia =
      logoDeLaGestion(organizacion?.ticketHeader) ?? organizacion?.documentLogo;
    if (!deLaFarmacia) throw new NotFoundException("El local no tiene logo.");
    return conTipo(deLaFarmacia);
  }

  /**
   * Si hay logo para mostrar y su versión (sin leer los bytes). El de la gestión
   * no guarda fecha: su versión es la huella que calcula PostgreSQL.
   */
  private async datosDelLogo(organizationId: string) {
    const [propio, organizacion, [gestion]] = await Promise.all([
      this.prisma.catalogLogo.findUnique({
        where: { organizationId },
        select: { updatedAt: true },
      }),
      this.prisma.organization.findFirst({
        where: { id: organizationId, documentLogo: { not: null } },
        select: { documentLogoUpdatedAt: true },
      }),
      this.prisma.$queryRaw<{ huella: string | null }[]>`
        SELECT left(md5(nullif("ticketHeader"->>'logoImage', '')), 12) AS huella
        FROM "Organization" WHERE id = ${organizationId}::uuid`,
    ]);
    if (!propio && gestion?.huella)
      return { hasLogo: true, logoVersion: gestion.huella };
    const fecha = propio?.updatedAt ?? organizacion?.documentLogoUpdatedAt;
    return {
      hasLogo: Boolean(propio || organizacion),
      logoVersion: fecha ? fecha.getTime().toString(36) : null,
    };
  }

  /** Ingreso de un usuario del portal. Devuelve el valor de la cookie. */
  async ingresar(slug: string, email: string, password: string) {
    const catalogo = await this.catalogo(slug);
    const usuario = await this.prisma.catalogPortalUser.findUnique({
      where: {
        organizationId_email: {
          organizationId: catalogo.organizationId,
          email: correoNormalizado(email),
        },
      },
      include: { customer: { select: { active: true, organizationId: true } } },
    });
    // Sin contraseña (entra sólo con Google, SISTEMA-172) tarda lo mismo y
    // dice lo mismo que una contraseña equivocada.
    const valida = usuario?.passwordHash
      ? await verify(usuario.passwordHash, password)
      : await verify(await this.relleno(), password).then(() => false);
    if (
      !usuario ||
      !valida ||
      !usuario.active ||
      !usuario.customer.active ||
      usuario.customer.organizationId !== catalogo.organizationId
    )
      throw new UnauthorizedException(
        "El correo o la contraseña no son correctos.",
      );
    return this.prisma.$transaction((tx) => abrirSesion(tx, usuario.id));
  }

  async salir(cookie: unknown) {
    const partes = leerCookiePortal(cookie);
    if (!partes) return;
    await this.prisma.catalogPortalSession.updateMany({
      where: { id: partes.sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Sesión vigente del portal para este catálogo, o null. */
  async sesion(
    catalogo: Catalogo,
    cookie: unknown,
  ): Promise<SesionPortal | null> {
    const partes = leerCookiePortal(cookie);
    if (!partes) return null;
    const sesion = await this.prisma.catalogPortalSession.findUnique({
      where: { id: partes.sessionId },
      include: {
        portalUser: {
          include: { customer: { select: CLIENTE_DE_LA_SESION } },
        },
      },
    });
    const ahora = Date.now();
    if (
      !sesion ||
      sesion.revokedAt ||
      sesion.expiresAt.getTime() <= ahora ||
      !secretoCoincide(sesion.tokenHash, partes.secreto)
    )
      return null;
    const usuario = sesion.portalUser;
    if (!this.usuarioVigente(catalogo, usuario)) return null;
    // Vencimiento deslizante: se renueva como mucho una vez por día.
    if (sesion.expiresAt.getTime() - ahora < RENOVAR_SI_QUEDA_MS)
      await this.prisma.catalogPortalSession.update({
        where: { id: sesion.id },
        data: { expiresAt: new Date(ahora + DURACION_SESION_PORTAL_MS) },
      });
    return this.armarSesion(usuario, sesion.id);
  }

  /**
   * La sesión de un usuario del portal sin su cookie, para el asistente del
   * chat (DRO-39): contesta con lo que ese usuario ve. Null si ya no está
   * activo (él o su farmacia).
   */
  async sesionDelUsuario(
    catalogo: Catalogo,
    portalUserId: string,
  ): Promise<SesionPortal | null> {
    const usuario = await this.prisma.catalogPortalUser.findFirst({
      where: { id: portalUserId, organizationId: catalogo.organizationId },
      include: { customer: { select: CLIENTE_DE_LA_SESION } },
    });
    if (!usuario || !this.usuarioVigente(catalogo, usuario)) return null;
    return this.armarSesion(usuario, "");
  }

  /** Los pedidos de un usuario del portal, como en Mis pedidos. */
  async pedidosDelUsuario(catalogo: Catalogo, portalUserId: string) {
    const pedidos = await this.prisma.catalogOrder.findMany({
      where: { organizationId: catalogo.organizationId, portalUserId },
      orderBy: { createdAt: "desc" },
      // Los 3 últimos para el resumen; más para encontrar uno por su número.
      take: 10,
      include: pedidoConRenglones,
    });
    return this.presentarPedidos(this.prisma, pedidos);
  }

  /** Pedidos para el cliente, con lo que se paga si apartó puntos. */
  private async presentarPedidos(
    db: Prisma.TransactionClient | PrismaService,
    pedidos: PedidoConRenglones[],
  ) {
    const pagos = await pagosConPuntos(db, this.puntos, pedidos);
    return pedidos.map((p) => serializarPedido(p, pagos.get(p.id)));
  }

  private async presentarPedido(
    db: Prisma.TransactionClient | PrismaService,
    pedido: PedidoConRenglones,
  ) {
    return (await this.presentarPedidos(db, [pedido]))[0]!;
  }

  private usuarioVigente(
    catalogo: Catalogo,
    usuario: UsuarioDeLaSesion,
  ): boolean {
    return (
      usuario.organizationId === catalogo.organizationId &&
      usuario.active &&
      usuario.customer.active &&
      usuario.customer.organizationId === catalogo.organizationId
    );
  }

  private armarSesion(
    usuario: UsuarioDeLaSesion,
    sessionId: string,
  ): SesionPortal {
    return {
      portalUserId: usuario.id,
      sessionId,
      customerId: usuario.customerId,
      customerPriceListId: usuario.customer.priceListId,
      name: usuario.name,
      email: usuario.email,
      minimumOrderMinor: usuario.minimumOrderMinor,
    };
  }

  private exigirAcceso(catalogo: Catalogo, sesion: SesionPortal | null) {
    if (catalogo.requireLogin && !sesion)
      throw new UnauthorizedException("Ingresá para ver la tienda.");
  }

  async exigirSesion(slug: string, cookie: unknown) {
    const catalogo = await this.catalogo(slug);
    const sesion = await this.sesion(catalogo, cookie);
    if (!sesion)
      throw new UnauthorizedException("Ingresá para hacer tu pedido.");
    return { catalogo, sesion };
  }

  async crearPedido(slug: string, cookie: unknown, pedido: PedidoNuevo) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const renglones = unirRenglones(pedido.items);
    if (!renglones.length)
      throw new BadRequestException("El carrito está vacío.");
    if (pedido.delivery === "PICKUP" && !catalogo.pickupEnabled)
      throw new BadRequestException("No se ofrece retiro en el local.");
    if (pedido.delivery === "DELIVERY" && !catalogo.deliveryEnabled)
      throw new BadRequestException("El local no ofrece envío a domicilio.");
    const direccion =
      pedido.delivery === "DELIVERY"
        ? pedido.deliveryAddress?.trim()
        : undefined;
    if (pedido.delivery === "DELIVERY" && !direccion)
      throw new BadRequestException("Escribí la dirección de entrega.");
    // Con varias sucursales (SISTEMA-173): la elegida tiene que hacer retiro,
    // o envíos y llegar a la dirección (radio en línea recta).
    const puntoDeEntrega =
      pedido.delivery === "DELIVERY" &&
      puntoValido(pedido.deliveryLatitude, pedido.deliveryLongitude)
        ? {
            latitud: pedido.deliveryLatitude,
            longitud: pedido.deliveryLongitude!,
          }
        : null;
    const sucursalDelPedido =
      catalogo.sucursalesDelCatalogo.find(
        (s) => s.id === catalogo.sucursalElegida,
      ) ?? null;
    const problema = problemaDeEntrega(
      catalogo.branchMode,
      sucursalDelPedido,
      pedido.delivery,
      puntoDeEntrega,
    );
    if (problema) throw new BadRequestException(problema);
    const branchId = catalogo.sucursalElegida ?? catalogo.branchId;
    // Bajo receta y sin envío para ellos (SISTEMA-127): sólo retiro.
    if (pedido.delivery === "DELIVERY" && !catalogo.prescriptionDelivery) {
      const conReceta = await this.prisma.product.count({
        where: {
          organizationId: catalogo.organizationId,
          id: { in: pedido.items.map((item) => item.productId) },
          prescriptionRequired: true,
        },
      });
      if (conReceta)
        throw new BadRequestException(
          "Los medicamentos bajo receta se retiran en el local. Elegí retiro o sacalos del pedido.",
        );
    }
    // Forma de pago (SISTEMA-129): con ella, al entregarlo se registra la
    // venta. Cuenta corriente sólo para quien la tiene habilitada. Efectivo y
    // transferencia, sólo si la farmacia los acepta (SISTEMA-179).
    const formaDePago = pedido.paymentMethod;
    if (!formaDePago || !FORMAS_DEL_PEDIDO.includes(formaDePago))
      throw new BadRequestException("Elegí cómo vas a pagar.");
    await this.exigirFormaDePago(
      catalogo,
      sesion,
      formaDePago,
      pedido.delivery,
    );
    const notas = pedido.notes?.trim() || null;
    const requestHash = huellaDelPedido({
      items: renglones,
      delivery: pedido.delivery,
      deliveryAddress: direccion,
      notes: notas,
    });
    const listas = await this.listas(catalogo, sesion);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const previo = await tx.catalogOrder.findUnique({
          where: {
            organizationId_requestId: {
              organizationId: catalogo.organizationId,
              requestId: pedido.requestId,
            },
          },
          include: pedidoConRenglones,
        });
        if (previo) {
          if (
            previo.requestHash !== requestHash ||
            previo.portalUserId !== sesion.portalUserId ||
            previo.pointsReserved !== (pedido.pointsToRedeem ?? 0) ||
            previo.paymentMethod !== formaDePago ||
            // Otra sucursal (SISTEMA-173).
            previo.branchId !== branchId
          )
            throw new ConflictException(
              "Este pedido ya se envió con otros datos. Revisá Mis pedidos.",
            );
          return this.presentarPedido(tx, previo);
        }
        // El número de pedido es correlativo: se toma con la fila bloqueada.
        await tx.$queryRaw`SELECT "organizationId" FROM "CatalogSettings" WHERE "organizationId" = ${catalogo.organizationId}::uuid FOR UPDATE`;
        // Precios y ofertas otra vez en el servidor; las ofertas con tope
        // quedan bloqueadas hasta terminar (dos pedidos no lo pasan).
        const carrito = await this.armarCarrito(
          tx,
          catalogo,
          listas,
          renglones,
          { estricto: true, bloquear: true },
        );
        // Tarjeta o Mercado Pago (SISTEMA-179): se paga al enviarlo, salvo
        // que tenga algo bajo receta o sin stock confirmado: entonces la
        // farmacia lo confirma primero y el cliente paga desde Mis pedidos.
        const paymentStatus = esFormaOnline(formaDePago)
          ? cobraDespuesDeConfirmar({
              conReceta: carrito.items.some((item) => item.receta),
              sinStock: carrito.items.some((item) => item.sinStockConfirmado),
            })
            ? "ESPERANDO_CONFIRMACION"
            : "ESPERANDO_PAGO"
          : null;
        const items = carrito.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unitPriceMinor: item.unitPriceMinor,
          discountMinor: item.discountMinor,
          totalMinor: item.totalMinor,
        }));
        const total = carrito.totalMinor;
        if (
          pedido.expectedTotalMinor !== undefined &&
          pedido.expectedTotalMinor !== total.toString()
        )
          throw new ConflictException(
            "Los precios cambiaron. Revisá el carrito y volvé a confirmar.",
          );
        // Pedido mínimo de la farmacia, sobre el total a pagar (con las
        // ofertas ya descontadas). Puede aplicar sólo al envío a domicilio.
        // El mínimo propio del usuario reemplaza al de la farmacia.
        const minimo = minimoQueAplica(
          minimoDelUsuario(catalogo.minimumOrderMinor, sesion),
          catalogo.minimumOrderScope,
          pedido.delivery,
        );
        const falta = faltaParaMinimo(total, minimo);
        if (falta > 0n)
          throw new BadRequestException(
            catalogo.minimumOrderScope === "DELIVERY"
              ? `El mínimo para envío a domicilio es de ${pesos(minimo ?? 0n)}: te faltan ${pesos(falta)}. Podés retirarlo en el local.`
              : `El pedido mínimo es de ${pesos(minimo ?? 0n)}: te faltan ${pesos(falta)}.`,
          );
        // Puntos (SISTEMA-129): quedan apartados en el pedido y se aplican
        // como descuento cuando la farmacia lo vende en el POS.
        const puntosReservados = pedido.pointsToRedeem ?? 0;
        if (puntosReservados) {
          const reglas = await this.puntos?.reglasDelCanal(
            tx,
            catalogo.organizationId,
            "CATALOG",
          );
          if (!reglas || !this.puntos)
            throw new BadRequestException(
              "Ahora no se pueden usar puntos en la tienda.",
            );
          await this.puntos.bloquearCliente(tx, sesion.customerId);
          const { disponible } = await this.puntos.saldoDe(
            tx,
            catalogo.organizationId,
            sesion.customerId,
          );
          const canje = canjear(reglas, puntosReservados, disponible, total);
          if ("error" in canje)
            throw new BadRequestException(mensajeDeCanje(canje.error));
        }
        const { lastOrderNumber } = await tx.catalogSettings.update({
          where: { organizationId: catalogo.organizationId },
          data: { lastOrderNumber: { increment: 1 } },
          select: { lastOrderNumber: true },
        });
        const creado = await tx.catalogOrder.create({
          data: {
            organizationId: catalogo.organizationId,
            branchId,
            number: lastOrderNumber,
            customerId: sesion.customerId,
            portalUserId: sesion.portalUserId,
            delivery: pedido.delivery,
            deliveryAddress: direccion ?? null,
            deliveryLatitude: puntoDeEntrega?.latitud ?? null,
            deliveryLongitude: puntoDeEntrega?.longitud ?? null,
            notes: notas,
            priceListId: listas.elegida,
            totalMinor: total,
            requestId: pedido.requestId,
            requestHash,
            pointsReserved: puntosReservados,
            paymentMethod: formaDePago,
            paymentStatus,
            items: { create: items },
          },
          include: pedidoConRenglones,
        });
        await this.guardarOfertas(
          tx,
          catalogo.organizationId,
          creado.id,
          carrito.aplicaciones,
          carrito.ofertas,
        );
        await tx.auditLog.create({
          data: {
            organizationId: catalogo.organizationId,
            branchId,
            actorId: null,
            entityType: "CatalogOrder",
            entityId: creado.id,
            action: "CATALOG_ORDER_CREATED",
            after: {
              number: creado.number,
              portalUserId: sesion.portalUserId,
              customerId: sesion.customerId,
              totalMinor: total.toString(),
              ahorroMinor: carrito.ahorroMinor.toString(),
              items: items.length,
              ...(puntosReservados ? { pointsReserved: puntosReservados } : {}),
              paymentMethod: formaDePago,
              ...(paymentStatus ? { paymentStatus } : {}),
            },
          },
        });
        return this.presentarPedido(tx, creado);
      });
    } catch (error) {
      // Dos envíos simultáneos del mismo pedido: el segundo devuelve el primero.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const previo = await this.prisma.catalogOrder.findUnique({
          where: {
            organizationId_requestId: {
              organizationId: catalogo.organizationId,
              requestId: pedido.requestId,
            },
          },
          include: pedidoConRenglones,
        });
        if (previo?.requestHash === requestHash)
          return this.presentarPedido(this.prisma, previo);
      }
      throw error;
    }
  }

  /**
   * Carrito con precios y ofertas, calculado en el servidor con el mismo motor
   * que Ventas. Estricto (al confirmar): un producto que no se puede pedir
   * corta con un mensaje. Sin estricto (al cotizar): se informa y se sigue.
   */
  private async armarCarrito(
    cliente: Prisma.TransactionClient,
    catalogo: Catalogo,
    listas: {
      elegida: string;
      respaldo: string | null;
      general: string | null;
    },
    renglones: readonly RenglonPedido[],
    opciones: { estricto: boolean; bloquear: boolean },
  ) {
    const idsListas = [listas.elegida, listas.respaldo, listas.general].filter(
      (id): id is string => Boolean(id),
    );
    const productos = await cliente.product.findMany({
      where: {
        ...this.filtroBase(catalogo),
        id: { in: renglones.map(({ productId }) => productId) },
      },
      select: {
        id: true,
        name: true,
        categoryId: true,
        laboratoryId: true,
        isMedication: true,
        prescriptionRequired: true,
        prices: {
          where: { priceListId: { in: idsListas } },
          select: { priceListId: true, amountMinor: true },
        },
      },
    });
    const porId = new Map(productos.map((p) => [p.id, p]));
    const stock = await this.conStock(
      catalogo,
      renglones.map(({ productId }) => productId),
    );
    // Sin pedir sin stock (SISTEMA-127): no más de lo que hay en la sucursal.
    const unidades = (await this.sePuedePedirSinStock(catalogo, cliente))
      ? null
      : await this.unidadesEnStock(
          catalogo,
          renglones.map(({ productId }) => productId),
          cliente,
        );
    const faltaStock: string[] = [];
    const noDisponibles: string[] = [];
    const validos: {
      productId: string;
      productName: string;
      quantity: number;
      unitPriceMinor: bigint;
      categoryId: string | null;
      laboratoryId: string | null;
      isMedication: boolean;
      receta: boolean;
      /** Se pidió sin stock en la sucursal (SISTEMA-179: se cobra al confirmar). */
      sinStockConfirmado: boolean;
    }[] = [];
    for (const { productId, quantity } of renglones) {
      const producto = porId.get(productId);
      const precio = producto
        ? precioDeCatalogo(
            new Map(producto.prices.map((p) => [p.priceListId, p.amountMinor])),
            listas,
          )
        : null;
      const sinStock = !catalogo.showOutOfStock && !stock.has(productId);
      if (opciones.estricto) {
        if (!producto)
          throw new BadRequestException(
            "Algún producto del carrito ya no está disponible. Actualizá el carrito.",
          );
        if (sinStock)
          throw new BadRequestException(
            `${producto.name} ya no tiene stock. Quitalo del carrito para seguir.`,
          );
        if (precio === null)
          throw new BadRequestException(
            `${producto.name} no tiene precio. Quitalo del carrito para seguir.`,
          );
      }
      if (!producto || precio === null || sinStock) {
        noDisponibles.push(productId);
        continue;
      }
      const disponible = unidades ? (unidades.get(productId) ?? 0) : null;
      if (disponible !== null && quantity > disponible) {
        if (opciones.estricto)
          throw new BadRequestException(
            disponible
              ? `De ${producto.name} sólo hay ${disponible}. Bajá la cantidad para seguir.`
              : `${producto.name} no tiene stock. Quitalo del carrito para seguir.`,
          );
        faltaStock.push(productId);
      }
      validos.push({
        productId,
        productName: producto.name.slice(0, 200),
        quantity,
        unitPriceMinor: precio,
        categoryId: producto.categoryId,
        laboratoryId: producto.laboratoryId,
        isMedication: producto.isMedication,
        receta: producto.prescriptionRequired,
        sinStockConfirmado:
          !stock.has(productId) ||
          (disponible !== null && quantity > disponible),
      });
    }
    const ofertas = await this.ofertas(cliente, catalogo, opciones.bloquear);
    const contexto = this.contextoOfertas(catalogo, listas);
    const resultado = calcularOfertas(
      validos.map((v) => ({
        productId: v.productId,
        quantity: v.quantity,
        unitPriceMinor: v.unitPriceMinor,
        categoryId: v.categoryId,
        laboratoryId: v.laboratoryId,
        isMedication: v.isMedication,
        manualPrice: false,
      })),
      ofertas,
      contexto,
    );
    const items = validos.map((v) => {
      const renglon = resultado.renglones.find(
        (r) => r.productId === v.productId,
      );
      const brutoMinor = v.unitPriceMinor * BigInt(v.quantity);
      const discountMinor =
        (renglon?.offerDiscountMinor ?? 0n) > brutoMinor
          ? brutoMinor
          : (renglon?.offerDiscountMinor ?? 0n);
      return {
        ...v,
        discountMinor,
        totalMinor: brutoMinor - discountMinor,
        labels: renglon?.labels ?? [],
        inStock: stock.has(v.productId),
      };
    });
    return {
      items,
      noDisponibles,
      faltaStock,
      ofertas,
      aplicaciones: resultado.aplicaciones,
      sugerencias: resultado.sugerencias,
      deLaCompra: ofertasDeLaCompra(ofertas, contexto),
      ahorroMinor: items.reduce((s, i) => s + i.discountMinor, 0n),
      totalMinor:
        totalDelPedido(items) - items.reduce((s, i) => s + i.discountMinor, 0n),
    };
  }

  /** Foto de las ofertas aplicadas, en la misma transacción del pedido. */
  private async guardarOfertas(
    tx: Prisma.TransactionClient,
    organizationId: string,
    orderId: string,
    aplicaciones: readonly {
      offerId: string;
      version: number;
      name: string;
      label: string;
      type: OfertaMotor["type"];
      discountMinor: bigint;
      items: {
        productId: string;
        units: number;
        grossMinor: bigint;
        discountMinor: bigint;
      }[];
    }[],
    ofertas: readonly OfertaMotor[],
  ) {
    for (const aplicacion of aplicaciones) {
      const oferta = ofertas.find((o) => o.id === aplicacion.offerId);
      const items = aplicacion.items.filter((item) => item.units > 0);
      if (!oferta || !items.length) continue;
      await tx.catalogOrderOffer.create({
        data: {
          organizationId,
          orderId,
          offerId: aplicacion.offerId,
          offerVersion: aplicacion.version,
          name: aplicacion.name.slice(0, 120),
          label: (aplicacion.label || etiquetaOferta(oferta)).slice(0, 60),
          type: aplicacion.type,
          parameters: parametrosOferta(oferta),
          units: items.reduce((suma, item) => suma + item.units, 0),
          discountMinor: aplicacion.discountMinor,
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              units: item.units,
              grossMinor:
                item.grossMinor > item.discountMinor
                  ? item.grossMinor
                  : item.discountMinor,
              discountMinor: item.discountMinor,
            })),
          },
        },
      });
    }
  }

  /**
   * Cotización del carrito (SISTEMA-107): precios, ofertas, ahorro y lo que
   * falta para la próxima oferta. No guarda nada.
   */
  async cotizar(
    slug: string,
    cookie: unknown,
    items: RenglonPedido[],
    /** Puntos que el cliente quiere usar (SISTEMA-129). */
    puntosAUsar = 0,
  ) {
    const catalogo = await this.catalogo(slug);
    const sesion = await this.sesion(catalogo, cookie);
    this.exigirAcceso(catalogo, sesion);
    if (!catalogo.showPricesPublic && !sesion)
      throw new UnauthorizedException("Ingresá para ver tus precios.");
    const listas = await this.listas(catalogo, sesion);
    const carrito = await this.armarCarrito(
      this.prisma,
      catalogo,
      listas,
      unirRenglones(items),
      { estricto: false, bloquear: false },
    );
    return {
      items: carrito.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor.toString(),
        discountMinor: item.discountMinor.toString(),
        totalMinor: item.totalMinor.toString(),
        // La misma etiqueta que la tarjeta ("x2 → 5% | x4 → 10%").
        labels: carrito.aplicaciones
          .filter((a) => a.items.some((i) => i.productId === item.productId))
          .map((a) => {
            const oferta = carrito.ofertas.find((o) => o.id === a.offerId);
            return oferta ? etiquetaCatalogo(oferta) : a.label;
          }),
        inStock: item.inStock,
      })),
      noDisponibles: carrito.noDisponibles,
      // Pedidos de más cuando no se puede pedir sin stock (SISTEMA-127).
      faltaStock: carrito.faltaStock,
      sugerencias: carrito.sugerencias.map((s) => ({
        offerId: s.offerId,
        label: s.label,
        productIds: s.productIds,
        faltan: s.faltan,
        mensaje: mensajeSugerencia(
          carrito.ofertas.find((o) => o.id === s.offerId),
          s,
          carrito.items
            .filter((i) => s.productIds.includes(i.productId))
            .reduce((suma, i) => suma + i.quantity, 0),
        ),
        faltaMinor: s.porMonto?.faltaMinor.toString() ?? null,
      })),
      ofertasDeLaCompra: carrito.deLaCompra,
      aplicadas: carrito.aplicaciones.map((a) => ({
        offerId: a.offerId,
        label: a.label,
        name: a.name,
        discountMinor: a.discountMinor.toString(),
      })),
      ahorroMinor: carrito.ahorroMinor.toString(),
      totalMinor: carrito.totalMinor.toString(),
      puntos: sesion
        ? await this.puntosDelCarrito(
            catalogo.organizationId,
            sesion.customerId,
            carrito.totalMinor,
            puntosAUsar,
          )
        : null,
    };
  }

  /**
   * Puntos en el carrito (SISTEMA-129): cuántos va a sumar con esta compra y
   * cuántos puede usar. Null si el canal Catálogo no está activo.
   */
  private async puntosDelCarrito(
    organizationId: string,
    customerId: string,
    totalMinor: bigint,
    puntosAUsar: number,
  ) {
    const reglas = await this.puntos?.reglasDelCanal(
      this.prisma,
      organizationId,
      "CATALOG",
    );
    if (!reglas || !this.puntos) return null;
    const saldo = await this.puntos.saldoDe(
      this.prisma,
      organizationId,
      customerId,
    );
    const canje =
      puntosAUsar > 0
        ? canjear(reglas, puntosAUsar, saldo.disponible, totalMinor)
        : null;
    const descuentoMinor =
      canje && "descuentoMinor" in canje ? canje.descuentoMinor : 0n;
    return {
      saldo: saldo.saldo,
      disponible: saldo.disponible,
      maximo: maximoCanjeable(reglas, saldo.disponible, totalMinor),
      minimo: reglas.minRedeemPoints,
      valorPuntoMinor: reglas.pointValueMinor.toString(),
      puntosPorValor: reglas.pointsPerValue,
      // Lo que descuenta el máximo (SISTEMA-129).
      maximoMinor: descuentoDePuntos(
        reglas,
        maximoCanjeable(reglas, saldo.disponible, totalMinor),
      ).toString(),
      // Lo que suma se calcula sobre lo que paga (sin el descuento por puntos).
      aSumar: puntosPorMonto(reglas, totalMinor - descuentoMinor),
      canje:
        canje && "descuentoMinor" in canje
          ? { puntos: puntosAUsar, descuentoMinor: descuentoMinor.toString() }
          : null,
      error: canje && "error" in canje ? mensajeDeCanje(canje.error) : null,
    };
  }

  /**
   * Apartado "Puntos" de Mi cuenta (SISTEMA-129): saldo, vencimientos y
   * movimientos. Lo ve cualquier usuario del portal, tenga o no cuenta
   * corriente, mientras el canal Catálogo esté activo.
   */
  async misPuntos(slug: string, cookie: unknown) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const reglas = await this.puntos?.reglasDelCanal(
      this.prisma,
      catalogo.organizationId,
      "CATALOG",
    );
    if (!reglas || !this.puntos)
      throw new NotFoundException("El local no tiene puntos activos.");
    const saldo = await this.puntos.saldoDe(
      this.prisma,
      catalogo.organizationId,
      sesion.customerId,
    );
    const movimientos = await this.prisma.customerPointsMovement.findMany({
      where: {
        organizationId: catalogo.organizationId,
        customerId: sesion.customerId,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: {
        id: true,
        type: true,
        channel: true,
        points: true,
        expiresAt: true,
        createdAt: true,
        catalogOrderId: true,
      },
    });
    const pedidos = await this.prisma.catalogOrder.findMany({
      where: {
        organizationId: catalogo.organizationId,
        id: {
          in: movimientos.flatMap((m) =>
            m.catalogOrderId ? [m.catalogOrderId] : [],
          ),
        },
      },
      select: { id: true, number: true },
    });
    const numero = new Map(pedidos.map((p) => [p.id, p.number]));
    return {
      ...saldo,
      valorPuntoMinor: reglas.pointValueMinor.toString(),
      puntosPorValor: reglas.pointsPerValue,
      // Cuánto valen los disponibles como descuento.
      disponibleMinor: descuentoDePuntos(
        reglas,
        Math.max(0, saldo.disponible),
      ).toString(),
      forma:
        reglas.earnMode === "PER_AMOUNT"
          ? {
              tipo: "PER_AMOUNT" as const,
              cadaMinor: reglas.earnStepMinor?.toString() ?? null,
            }
          : { tipo: "PERCENT" as const, porcentajeBps: reglas.earnPercentBps },
      minimo: reglas.minRedeemPoints,
      vencenEnMeses: reglas.expiryMonths,
      movimientos: movimientos.map((m) => ({
        id: m.id,
        type: m.type,
        channel: m.channel,
        points: m.points,
        expiresAt: m.expiresAt?.toISOString() ?? null,
        createdAt: m.createdAt.toISOString(),
        pedidoNumero: m.catalogOrderId
          ? (numero.get(m.catalogOrderId) ?? null)
          : null,
      })),
    };
  }

  async misPedidos(slug: string, cookie: unknown) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const pedidos = await this.prisma.catalogOrder.findMany({
      where: {
        organizationId: catalogo.organizationId,
        portalUserId: sesion.portalUserId,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: pedidoConRenglones,
    });
    const ventas = await this.ventasDePedidos(
      catalogo.organizationId,
      pedidos.map((p) => p.id),
    );
    return (await this.presentarPedidos(this.prisma, pedidos)).map(
      (pedido) => ({ ...pedido, venta: ventas.get(pedido.id) ?? null }),
    );
  }

  /**
   * Venta de cada pedido ya vendido (SISTEMA-129): su comprobante y, si se
   * facturó en ARCA, su factura, para verlos desde Mis pedidos.
   */
  private async ventasDePedidos(organizationId: string, ids: string[]) {
    if (!ids.length)
      return new Map<string, { saleId: string; factura: boolean }>();
    const ventas = await this.prisma.sale.findMany({
      where: { organizationId, catalogOrderId: { in: ids } },
      select: { id: true, catalogOrderId: true },
    });
    // Los dos ambientes: la farmacia que prueba en homologación ve las suyas.
    const facturas = await this.prisma.fiscalDocument.findMany({
      where: {
        organizationId,
        kind: COMPROBANTE_DE_LA_VENTA,
        status: "AUTHORIZED",
        sourceSaleId: { in: ventas.map((v) => v.id) },
      },
      select: { sourceSaleId: true },
    });
    const conFactura = new Set(facturas.map((f) => f.sourceSaleId));
    return new Map(
      ventas.map((v) => [
        v.catalogOrderId!,
        { saleId: v.id, factura: conFactura.has(v.id) },
      ]),
    );
  }

  async miPedido(slug: string, cookie: unknown, orderId: string) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const pedido = await this.prisma.catalogOrder.findFirst({
      where: {
        id: orderId,
        organizationId: catalogo.organizationId,
        portalUserId: sesion.portalUserId,
      },
      include: pedidoConRenglones,
    });
    if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
    const ventas = await this.ventasDePedidos(catalogo.organizationId, [
      pedido.id,
    ]);
    return {
      ...(await this.presentarPedido(this.prisma, pedido)),
      venta: ventas.get(pedido.id) ?? null,
      // A dónde transferir (SISTEMA-179): las cuentas de hoy de la farmacia,
      // mientras el pedido sigue sin cobrar.
      cuentasDeTransferencia:
        pedido.paymentMethod === "TRANSFER" &&
        !pedido.paymentConfirmedAt &&
        (pedido.status === "RECEIVED" || pedido.status === "CONFIRMED")
          ? await cuentasDeTransferencia(this.prisma, catalogo.organizationId)
          : [],
    };
  }

  /**
   * El cliente adjunta el comprobante de su transferencia (SISTEMA-179): foto
   * o PDF de hasta 10 MB, hasta 5 por pedido, mientras el pedido sigue vivo.
   */
  async adjuntarComprobante(
    slug: string,
    cookie: unknown,
    orderId: string,
    nombre: string,
    contenido: Buffer,
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const archivo = comprobanteDeTransferencia(nombre, contenido);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
      const pedido = await tx.catalogOrder.findFirst({
        where: {
          id: orderId,
          organizationId: catalogo.organizationId,
          portalUserId: sesion.portalUserId,
        },
        select: {
          id: true,
          branchId: true,
          status: true,
          paymentMethod: true,
          transferAccount: true,
          _count: { select: { receipts: true } },
        },
      });
      if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
      if (pedido.paymentMethod !== "TRANSFER")
        throw new BadRequestException(
          "Este pedido no se paga por transferencia.",
        );
      if (pedido.status === "REJECTED" || pedido.status === "CANCELLED")
        throw new ConflictException(
          "El pedido está rechazado o cancelado: no hace falta el comprobante.",
        );
      if (pedido._count.receipts >= MAXIMO_COMPROBANTES)
        throw new BadRequestException(
          `Ya adjuntaste ${MAXIMO_COMPROBANTES} comprobantes a este pedido.`,
        );
      const creado = await tx.catalogOrderReceipt.create({
        data: {
          organizationId: catalogo.organizationId,
          orderId: pedido.id,
          portalUserId: sesion.portalUserId,
          fileName: archivo.nombre,
          mimeType: archivo.tipo,
          sizeBytes: archivo.tamano,
          content: new Uint8Array(contenido),
        },
        select: { id: true },
      });
      // Con una sola cuenta, queda indicada a cuál transfirió.
      if (!pedido.transferAccount) {
        const unica = cuentaElegida(
          await cuentasDeTransferencia(tx, catalogo.organizationId),
          undefined,
        );
        if (unica)
          await tx.catalogOrder.update({
            where: { id: pedido.id },
            data: { transferAccount: fotoDeCuenta(unica) },
          });
      }
      await tx.auditLog.create({
        data: {
          organizationId: catalogo.organizationId,
          branchId: pedido.branchId,
          actorId: null,
          entityType: "CatalogOrder",
          entityId: pedido.id,
          action: "CATALOG_ORDER_RECEIPT_ADDED",
          after: {
            receiptId: creado.id,
            portalUserId: sesion.portalUserId,
            fileName: archivo.nombre,
            sizeBytes: archivo.tamano,
          },
        },
      });
      return this.presentarPedido(
        tx,
        await tx.catalogOrder.findUniqueOrThrow({
          where: { id: pedido.id },
          include: pedidoConRenglones,
        }),
      );
    });
  }

  /**
   * El cliente indica a cuál de las cuentas de la farmacia transfirió
   * (SISTEMA-179), por su lugar en la lista. Se guarda una foto de la cuenta.
   * Se puede cambiar mientras la farmacia no marcó «Pago recibido».
   */
  async indicarCuentaTransferida(
    slug: string,
    cookie: unknown,
    orderId: string,
    posicion: number,
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
      const pedido = await tx.catalogOrder.findFirst({
        where: {
          id: orderId,
          organizationId: catalogo.organizationId,
          portalUserId: sesion.portalUserId,
        },
        select: {
          id: true,
          branchId: true,
          status: true,
          paymentMethod: true,
          paymentConfirmedAt: true,
        },
      });
      if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
      if (pedido.paymentMethod !== "TRANSFER")
        throw new BadRequestException(
          "Este pedido no se paga por transferencia.",
        );
      if (pedido.status === "REJECTED" || pedido.status === "CANCELLED")
        throw new ConflictException("El pedido está rechazado o cancelado.");
      if (pedido.paymentConfirmedAt)
        throw new ConflictException(
          "La farmacia ya controló tu pago: si te equivocaste de cuenta, escribile.",
        );
      const cuenta = cuentaElegida(
        await cuentasDeTransferencia(tx, catalogo.organizationId),
        posicion,
      )!;
      const foto = fotoDeCuenta(cuenta);
      await tx.catalogOrder.update({
        where: { id: pedido.id },
        data: { transferAccount: foto },
      });
      await tx.auditLog.create({
        data: {
          organizationId: catalogo.organizationId,
          branchId: pedido.branchId,
          actorId: null,
          entityType: "CatalogOrder",
          entityId: pedido.id,
          action: "CATALOG_ORDER_TRANSFER_ACCOUNT_SET",
          after: { portalUserId: sesion.portalUserId, cuenta: foto },
        },
      });
      return this.presentarPedido(
        tx,
        await tx.catalogOrder.findUniqueOrThrow({
          where: { id: pedido.id },
          include: pedidoConRenglones,
        }),
      );
    });
  }

  /** Un comprobante propio, para verlo desde Mis pedidos (SISTEMA-179). */
  async comprobanteDelPortal(
    slug: string,
    cookie: unknown,
    orderId: string,
    receiptId: string,
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const comprobante = await this.prisma.catalogOrderReceipt.findFirst({
      where: {
        id: receiptId,
        orderId,
        organizationId: catalogo.organizationId,
        order: { portalUserId: sesion.portalUserId },
      },
      select: { fileName: true, mimeType: true, content: true },
    });
    if (!comprobante)
      throw new NotFoundException("No encontramos ese comprobante.");
    return {
      nombre: comprobante.fileName,
      tipo: comprobante.mimeType,
      contenido: Buffer.from(comprobante.content),
    };
  }

  /** El cliente cancela su pedido mientras la farmacia no lo confirmó. */
  /**
   * Si el cliente puede pagar así (SISTEMA-129, 179 y 182): lo que acepta el
   * local, el efectivo según la entrega y la cuenta corriente sólo para quien
   * la tiene habilitada y sin deuda vencida que frene. La usan el alta del
   * pedido y el cambio de forma de pago.
   */
  private async exigirFormaDePago(
    catalogo: Catalogo,
    sesion: { customerId: string },
    formaDePago: FormaDePagoDelPedido,
    entrega: "PICKUP" | "DELIVERY",
  ) {
    if (formaDePago !== "ACCOUNT") {
      const disponibles = await formasDelCatalogo(
        this.prisma,
        catalogo.organizationId,
        catalogo,
      );
      if (!disponibles.includes(formaDePago))
        throw new BadRequestException(
          disponibles.length
            ? `El local no acepta ${NOMBRE_DE_FORMA[formaDePago]} en la tienda. Elegí ${listaDeFormas(disponibles)}.`
            : `El local no acepta ${NOMBRE_DE_FORMA[formaDePago]} en la tienda. Consultale cómo pagar.`,
        );
      // Efectivo sólo con las entregas que el local acepta (SISTEMA-182).
      if (formaDePago === "CASH" && !efectivoVale(catalogo, entrega))
        throw new BadRequestException(efectivoNoVale(entrega));
    }
    if (
      formaDePago === "ACCOUNT" &&
      !(await this.prisma.customer.findFirst({
        where: {
          id: sesion.customerId,
          organizationId: catalogo.organizationId,
          creditEnabled: true,
          // Con crédito: límite mayor a $0 o sin límite (SISTEMA-129).
          OR: [{ creditLimitMinor: null }, { creditLimitMinor: { gt: 0 } }],
        },
        select: { id: true },
      }))
    )
      throw new BadRequestException(
        "No tenés cuenta corriente habilitada en el local: elegí otra forma de pago.",
      );
    // Con deuda vencida y sin permiso para seguir comprando así, el pedido a
    // cuenta no se acepta (SISTEMA-137): al entregarlo, la venta se frenaría.
    if (formaDePago === "ACCOUNT") {
      const frena = await this.cuentas.deudaQueFrena(
        this.prisma,
        catalogo.organizationId,
        sesion.customerId,
      );
      if (frena)
        throw new BadRequestException(avisoDeDeudaVencidaAlPortal(frena));
    }
  }

  /**
   * Cambiar cómo paga un pedido que espera el pago online (SISTEMA-182):
   * mientras el local no lo confirmó y sin un pago en curso, así nunca queda
   * un cobro doble. A efectivo, transferencia o cuenta corriente deja de
   * esperar el pago online; entre las que se cobran online sigue el mismo plazo.
   */
  async cambiarFormaDePago(
    slug: string,
    cookie: unknown,
    orderId: string,
    formaDePago: FormaDePagoDelPedido,
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const actual = await this.prisma.catalogOrder.findFirst({
      where: {
        id: orderId,
        organizationId: catalogo.organizationId,
        portalUserId: sesion.portalUserId,
      },
      select: { delivery: true },
    });
    if (!actual) throw new NotFoundException("No encontramos ese pedido.");
    await this.exigirFormaDePago(
      catalogo,
      sesion,
      formaDePago,
      actual.delivery as "PICKUP" | "DELIVERY",
    );
    // Primero se le pregunta al proveedor si quedó algo abierto.
    if (await this.cobros?.hayCobroEnCurso(orderId))
      throw new ConflictException(
        "Hay un pago en curso para este pedido. Esperá a que termine y actualizá.",
      );
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
      const pedido = await tx.catalogOrder.findFirstOrThrow({
        where: { id: orderId, organizationId: catalogo.organizationId },
        include: pedidoConRenglones,
      });
      if (pedido.paymentMethod === formaDePago)
        return this.presentarPedido(tx, pedido);
      if (
        pedido.status !== "RECEIVED" ||
        (pedido.paymentStatus !== "ESPERANDO_PAGO" &&
          pedido.paymentStatus !== "ESPERANDO_CONFIRMACION")
      )
        throw new ConflictException(
          "Este pedido ya no puede cambiar de forma de pago. Comunicate con el local.",
        );
      // Otra vez adentro, con el pedido bloqueado: nada pagado ni abierto.
      const vivo = await tx.catalogPayment.findFirst({
        where: { orderId, status: { in: INTENTO_VIVO } },
        select: { id: true },
      });
      if (vivo)
        throw new ConflictException(
          "Hay un pago en curso para este pedido. Esperá a que termine y actualizá.",
        );
      const paymentStatus = esFormaOnline(formaDePago)
        ? pedido.paymentStatus
        : null;
      const actualizado = await tx.catalogOrder.update({
        where: { id: pedido.id },
        data: {
          paymentMethod: formaDePago,
          paymentStatus,
          transferAccount: Prisma.DbNull,
        },
        include: pedidoConRenglones,
      });
      await tx.auditLog.create({
        data: {
          organizationId: catalogo.organizationId,
          branchId: pedido.branchId,
          actorId: null,
          entityType: "CatalogOrder",
          entityId: pedido.id,
          action: "CATALOG_ORDER_PAYMENT_METHOD_CHANGED",
          before: {
            paymentMethod: pedido.paymentMethod,
            paymentStatus: pedido.paymentStatus,
          },
          after: {
            paymentMethod: formaDePago,
            paymentStatus,
            portalUserId: sesion.portalUserId,
          },
        },
      });
      return this.presentarPedido(tx, actualizado);
    });
  }

  async cancelar(slug: string, cookie: unknown, orderId: string) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const resultado = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
      const pedido = await tx.catalogOrder.findFirst({
        where: {
          id: orderId,
          organizationId: catalogo.organizationId,
          portalUserId: sesion.portalUserId,
        },
      });
      if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
      if (pedido.status === "CANCELLED")
        return {
          pedido: serializarPedido(
            await tx.catalogOrder.findUniqueOrThrow({
              where: { id: pedido.id },
              include: pedidoConRenglones,
            }),
          ),
          devolucion: null,
        };
      if (!siguienteEstado(pedido.status, "cancelar"))
        throw new ConflictException(
          "El local ya revisó este pedido. Comunicate para cambiarlo.",
        );
      // Pagado online (SISTEMA-179): la plata vuelve sola, por el mismo medio.
      const devolucion = await this.cobros?.alCerrarPedido(
        tx,
        pedido,
        null,
        "lo canceló el cliente.",
      );
      const actualizado = await tx.catalogOrder.update({
        where: { id: pedido.id },
        data: { status: "CANCELLED" },
        include: pedidoConRenglones,
      });
      await tx.auditLog.create({
        data: {
          organizationId: catalogo.organizationId,
          branchId: pedido.branchId,
          actorId: null,
          entityType: "CatalogOrder",
          entityId: pedido.id,
          action: "CATALOG_ORDER_CANCELLED",
          before: { status: pedido.status },
          after: {
            status: "CANCELLED",
            portalUserId: sesion.portalUserId,
            ...(devolucion ? { devolucionOnline: devolucion } : {}),
          },
        },
      });
      return { pedido: serializarPedido(actualizado), devolucion };
    });
    if (resultado.devolucion)
      await this.cobros?.procesarDevolucionSinFallar(resultado.devolucion);
    return resultado.pedido;
  }

  /**
   * Lo que se cobra online de un pedido (SISTEMA-179), calculado acá: el total
   * menos los puntos apartados (con la misma cuenta que la venta al
   * entregarlo) y el descuento inmediato de un convenio sólo si está
   * confirmado con datos que garantiza el proveedor (marca y tipo, nunca el
   * emisor que dice el navegador). Un reintegro se informa y no descuenta.
   */
  private async importeACobrar(
    catalogo: Catalogo,
    orderId: string,
    portalUserId: string,
    medio: {
      canal: Canal;
      marca: string | null;
      tipo: string | null;
      cuotas: number | null;
    },
  ): Promise<ImporteACobrar> {
    const pedido = await this.prisma.catalogOrder.findFirst({
      where: {
        id: orderId,
        organizationId: catalogo.organizationId,
        portalUserId,
      },
      select: {
        id: true,
        branchId: true,
        organizationId: true,
        customerId: true,
        pointsReserved: true,
        totalMinor: true,
        items: { select: { productId: true, totalMinor: true } },
      },
    });
    if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
    const puntos = await puntosDelPedido(
      this.prisma,
      this.puntos,
      pedido,
      pedido.totalMinor,
    );
    const convenios =
      (await this.cobros?.conveniosActivos(catalogo.organizationId)) ?? [];
    let descuento = 0n;
    let foto: Prisma.InputJsonValue | null = null;
    if (convenios.length) {
      const categorias = new Map(
        (
          await this.prisma.product.findMany({
            where: {
              organizationId: catalogo.organizationId,
              id: { in: pedido.items.map((i) => i.productId) },
            },
            select: { id: true, categoryId: true },
          })
        ).map((p) => [p.id, p.categoryId]),
      );
      const items = pedido.items.map((i) => ({
        productId: i.productId,
        categoryId: categorias.get(i.productId) ?? null,
        totalMinor: i.totalMinor,
      }));
      const { aplican } = beneficiosDeLaCompra(convenios, {
        ahora: new Date(),
        branchId: pedido.branchId,
        canal: medio.canal,
        proveedor: medio.canal === "MODO" ? null : catalogo.cardProvider,
        marca: medio.marca,
        tipo: medio.tipo,
        emisor: null,
        cuotas: medio.cuotas,
        items,
      });
      const porId = new Map(convenios.map((c) => [c.id, c]));
      const descuentos = aplican.filter((b) =>
        descuentoInmediatoAplicable(porId.get(b.id)!, b),
      );
      descuento = descuentos.reduce((s, b) => s + b.importeMinor, 0n);
      // Nunca más que lo que queda después de los puntos.
      const tope = pedido.totalMinor - puntos.descuentoMinor - 1n;
      if (descuento > tope) descuento = tope > 0n ? tope : 0n;
      if (aplican.length) {
        const participan = new Set<string>();
        for (const b of descuentos) {
          const c = porId.get(b.id)!;
          for (const i of items)
            if (
              !c.excludedProductIds.includes(i.productId) &&
              !(i.categoryId && c.excludedCategoryIds.includes(i.categoryId))
            )
              participan.add(i.productId);
        }
        foto = {
          participan: [...participan],
          convenios: aplican.map((b) => ({
            id: b.id,
            entidad: b.entidad,
            tipo: b.tipo,
            estado: b.estado,
            porcentajeBps: b.porcentajeBps,
            importeMinor: b.importeMinor.toString(),
            aplicado: descuentos.some((d) => d.id === b.id),
            origen: b.origen,
          })),
        };
      }
    }
    return {
      amountMinor: pedido.totalMinor - puntos.descuentoMinor - descuento,
      pointsDiscountMinor: puntos.descuentoMinor,
      benefitDiscountMinor: descuento,
      benefit: foto,
    };
  }

  private cobrosOnline(): CobrosOnlineService {
    if (!this.cobros)
      throw new ServiceUnavailableException("Ahora no se puede pagar online.");
    return this.cobros;
  }

  /**
   * Pagar con tarjeta un pedido (SISTEMA-179). El navegador manda sólo el
   * token del formulario seguro del proveedor; acá se controla que la farmacia
   * acepte ese tipo de tarjeta y esas cuotas.
   */
  async pagarConTarjeta(
    slug: string,
    cookie: unknown,
    orderId: string,
    datos: {
      token: string;
      metodo: string;
      tipo: string;
      cuotas: number;
      email?: string;
      importeEsperadoMinor?: string;
      /** El documento que pidió el formulario (SISTEMA-182). */
      documentoTipo?: string;
      documentoNumero?: string;
    },
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const debito = datos.tipo === "debit_card";
    // Débito y prepaga (Ualá, por ejemplo) van siempre en un pago (SISTEMA-182).
    const unPago = datos.tipo !== "credit_card";
    if (debito ? !catalogo.cardDebitEnabled : !catalogo.cardCreditEnabled)
      throw new BadRequestException(
        debito
          ? "El local no acepta tarjetas de débito. Usá una de crédito."
          : "El local sólo acepta tarjetas de débito.",
      );
    if (unPago && datos.cuotas !== 1)
      throw new BadRequestException(
        "Con débito o prepaga se paga en un solo pago.",
      );
    if (
      catalogo.cardMaxInstallments &&
      datos.cuotas > catalogo.cardMaxInstallments
    )
      throw new BadRequestException(
        `El local ofrece hasta ${catalogo.cardMaxInstallments} cuotas.`,
      );
    const usuario = await this.prisma.catalogPortalUser.findUniqueOrThrow({
      where: { id: sesion.portalUserId },
      select: { email: true, name: true },
    });
    // Lo que se compra (SISTEMA-182): sólo se manda si suma lo que se cobra.
    const renglones = await this.prisma.catalogOrderItem.findMany({
      where: { orderId, order: { organizationId: catalogo.organizationId } },
      select: { productName: true, quantity: true, totalMinor: true },
    });
    const importe = await this.importeACobrar(
      catalogo,
      orderId,
      sesion.portalUserId,
      {
        canal: "TARJETA",
        marca: datos.metodo,
        tipo: datos.tipo,
        cuotas: datos.cuotas,
      },
    );
    exigirImporteVisto(importe.amountMinor, datos.importeEsperadoMinor);
    return this.cobrosOnline().pagarConTarjeta(
      catalogo.organizationId,
      orderId,
      sesion.portalUserId,
      {
        importe,
        alAbrir: (tx, pedido) =>
          this.controlDeStockParaCobrar(tx, catalogo, pedido),
        proveedor: catalogo.cardProvider,
        tarjeta: {
          token: datos.token,
          metodo: datos.metodo,
          tipo: datos.tipo,
          cuotas: datos.cuotas,
        },
        email: datos.email ?? usuario.email,
        descripcion: `Compra en ${catalogo.displayName}`,
        pagador: {
          nombre: usuario.name,
          documento:
            datos.documentoTipo && datos.documentoNumero
              ? { tipo: datos.documentoTipo, numero: datos.documentoNumero }
              : null,
        },
        items: renglones.map((renglon) => ({
          titulo: renglon.productName,
          cantidad: Number(renglon.quantity),
          totalMinor: renglon.totalMinor,
        })),
      },
    );
  }

  /**
   * Pagar en la página del proveedor: la billetera de Mercado Pago
   * (SISTEMA-179) o MODO (SISTEMA-225), según cómo eligió pagar el pedido.
   */
  async pagarEnPagina(
    slug: string,
    cookie: unknown,
    orderId: string,
    importeEsperadoMinor?: string,
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const elegida = (
      await this.prisma.catalogOrder.findFirst({
        where: {
          id: orderId,
          organizationId: catalogo.organizationId,
          portalUserId: sesion.portalUserId,
        },
        select: { paymentMethod: true },
      })
    )?.paymentMethod;
    const forma = elegida === "MODO" ? "MODO" : "MERCADO_PAGO";
    const origen = (
      process.env.CATALOGO_ORIGIN ?? "http://localhost:5175"
    ).replace(/\/+$/, "");
    const importe = await this.importeACobrar(
      catalogo,
      orderId,
      sesion.portalUserId,
      {
        canal: CANAL_DE_FORMA[forma],
        marca: null,
        tipo: null,
        cuotas: null,
      },
    );
    exigirImporteVisto(importe.amountMinor, importeEsperadoMinor);
    return this.cobrosOnline().pagarEnPagina(
      catalogo.organizationId,
      orderId,
      sesion.portalUserId,
      {
        importe,
        alAbrir: (tx, pedido) =>
          this.controlDeStockParaCobrar(tx, catalogo, pedido),
        forma,
        titulo: `Compra en ${catalogo.displayName}`,
        // La vuelta es al pedido y no lo da por pagado: se consulta.
        vuelta: `${origen}/${catalogo.slug}/pedidos/${orderId}`,
      },
    );
  }

  async estadoDelPago(slug: string, cookie: unknown, orderId: string) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const estado = await this.cobrosOnline().estadoDelPago(
      catalogo.organizationId,
      orderId,
      sesion.portalUserId,
    );
    // Lo que va a pagar (con los puntos y los descuentos que no dependen de
    // la tarjeta), para mostrarlo antes del cobro.
    const forma = (
      await this.prisma.catalogOrder.findUniqueOrThrow({
        where: { id: orderId },
        select: { paymentMethod: true },
      })
    ).paymentMethod;
    const aCobrar =
      estado.paymentStatus === "ESPERANDO_PAGO"
        ? await this.importeACobrar(catalogo, orderId, sesion.portalUserId, {
            canal: esFormaOnline(forma) ? CANAL_DE_FORMA[forma] : "TARJETA",
            marca: null,
            tipo: null,
            cuotas: null,
          })
        : null;
    return {
      ...estado,
      aCobrarMinor: aCobrar?.amountMinor.toString() ?? null,
      puntosMinor: aCobrar?.pointsDiscountMinor.toString() ?? null,
    };
  }

  /**
   * Convenios de pago que podrían aplicar a la compra (SISTEMA-179), con lo
   * que se sabe del medio de pago en ese momento. El total y los productos
   * salen del servidor; la respuesta nunca cambia lo que se cobra.
   */
  async beneficios(
    slug: string,
    cookie: unknown,
    datos: {
      canal: "TARJETA" | "MODO" | "BILLETERA_MP";
      marca?: string;
      tipo?: string;
      emisor?: string;
      cuotas?: number;
      orderId?: string;
      items?: RenglonPedido[];
    },
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    let renglones: { productId: string; totalMinor: bigint }[];
    let branchId = catalogo.sucursalElegida ?? catalogo.branchId;
    if (datos.orderId) {
      const pedido = await this.prisma.catalogOrder.findFirst({
        where: {
          id: datos.orderId,
          organizationId: catalogo.organizationId,
          portalUserId: sesion.portalUserId,
        },
        select: {
          branchId: true,
          items: { select: { productId: true, totalMinor: true } },
        },
      });
      if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
      branchId = pedido.branchId;
      renglones = pedido.items;
    } else {
      const cotizado = await this.cotizar(slug, cookie, datos.items ?? []);
      renglones = cotizado.items.map((item) => ({
        productId: item.productId,
        totalMinor: BigInt(item.totalMinor),
      }));
    }
    const categorias = new Map(
      (
        await this.prisma.product.findMany({
          where: {
            organizationId: catalogo.organizationId,
            id: { in: renglones.map((r) => r.productId) },
          },
          select: { id: true, categoryId: true },
        })
      ).map((p) => [p.id, p.categoryId]),
    );
    const evaluados = await this.cobrosOnline().beneficios(
      catalogo.organizationId,
      {
        ahora: new Date(),
        branchId,
        canal: datos.canal,
        proveedor:
          datos.canal === "TARJETA"
            ? catalogo.cardProvider
            : datos.canal === "BILLETERA_MP"
              ? "MERCADO_PAGO"
              : null,
        marca: datos.marca ?? null,
        tipo: datos.tipo ?? null,
        emisor: datos.emisor?.trim() || null,
        cuotas: datos.cuotas ?? null,
        items: renglones.map((r) => ({
          productId: r.productId,
          categoryId: categorias.get(r.productId) ?? null,
          totalMinor: r.totalMinor,
        })),
      },
    );
    // Con el pedido: cuánto se cobraría con esta tarjeta (el mismo cálculo
    // que al pagar), para mostrarlo junto al botón.
    const aCobrar = datos.orderId
      ? await this.importeACobrar(
          catalogo,
          datos.orderId,
          sesion.portalUserId,
          {
            canal: datos.canal,
            marca: datos.marca ?? null,
            tipo: datos.tipo ?? null,
            cuotas: datos.cuotas ?? null,
          },
        )
      : null;
    return {
      ...evaluados,
      aCobrarMinor: aCobrar?.amountMinor.toString() ?? null,
      descuentoMinor: aCobrar?.benefitDiscountMinor.toString() ?? null,
    };
  }

  /**
   * "Mi cuenta" (SISTEMA-124, viene de DRO-21 de la droguería): saldo, comprobantes por pagar,
   * pagos y movimientos de la cuenta corriente del cliente que ingresó. Mira
   * todas las sucursales: la cuenta del cliente es una sola.
   */
  async miCuenta(
    slug: string,
    cookie: unknown,
    /** Sin tope de pagos y movimientos (para buscar un recibo viejo). */
    completa = false,
  ): Promise<CuentaDelPortal> {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    return this.cuentaDeLaSesion(catalogo, sesion, completa);
  }

  /**
   * "Todos mis movimientos" de Mi cuenta (SISTEMA-139, viene de DRO-39 de la
   * droguería): cada compra con cómo se pagó (en el momento o a cuenta), cada
   * pago de la cuenta corriente y cada devolución con nota de crédito. Es para
   * cualquier cliente con usuario, tenga o no cuenta corriente. Mira todas las
   * sucursales.
   */
  async miActividad(
    slug: string,
    cookie: unknown,
  ): Promise<ActividadDelPortal> {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const organizationId = catalogo.organizationId;
    const customerId = sesion.customerId;
    const delCliente = {
      organizationId,
      customerId,
      status: "COMPLETED",
    } as const;
    const datosDeVenta = {
      id: true,
      completedAt: true,
      createdAt: true,
      accountDueDate: true,
      totalMinor: true,
      catalogOrderId: true,
      debitNoteOfId: true,
      payments: { select: { method: true, amountMinor: true } },
    } as const;
    const [ventas, comprasTotales, notas, conCuenta] = await Promise.all([
      this.prisma.sale.findMany({
        where: delCliente,
        orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
        take: COMPRAS_DE_LA_ACTIVIDAD,
        select: datosDeVenta,
      }),
      this.prisma.sale.count({ where: delCliente }),
      this.prisma.customerReturn.findMany({
        where: {
          organizationId,
          creditKind: { not: null },
          sale: { customerId },
        },
        orderBy: { createdAt: "desc" },
        take: DEVOLUCIONES_DE_LA_ACTIVIDAD,
        select: {
          id: true,
          saleId: true,
          createdAt: true,
          totalMinor: true,
          accountMinor: true,
          refundMinor: true,
          refundMethod: true,
        },
      }),
      this.tieneCuentaCorriente(organizationId, customerId),
    ]);
    // Los pagos, con lo que cancelaron, como en la cuenta. Sin cuenta, ninguno.
    const pagos = conCuenta
      ? (await this.cuentaDeLaSesion(catalogo, sesion, true)).pagos
      : [];

    // Las ventas que corrigen las notas y no están entre las compras.
    const conCompra = new Set(ventas.map((v) => v.id));
    const faltan = [
      ...new Set(notas.map((n) => n.saleId).filter((id) => !conCompra.has(id))),
    ];
    const ventasDeLasNotas = faltan.length
      ? await this.prisma.sale.findMany({
          where: { id: { in: faltan }, organizationId, customerId },
          select: datosDeVenta,
        })
      : [];
    const todas = [...ventas, ...ventasDeLasNotas];
    const saleIds = todas.map((v) => v.id);
    const pedidoIds = todas.flatMap((v) =>
      v.catalogOrderId ? [v.catalogOrderId] : [],
    );
    const notaIds = notas.map((n) => n.id);
    const datosFiscales = {
      sourceSaleId: true,
      customerReturnId: true,
      voucherType: true,
      point: true,
      number: true,
    } as const;
    const [pedidos, facturas, notasFiscales] = await Promise.all([
      pedidoIds.length
        ? this.prisma.catalogOrder.findMany({
            where: { organizationId, id: { in: pedidoIds } },
            select: { id: true, number: true, portalUserId: true },
          })
        : [],
      // Los dos ambientes: la farmacia que prueba en homologación ve las suyas.
      this.prisma.fiscalDocument.findMany({
        where: {
          organizationId,
          kind: COMPROBANTE_DE_LA_VENTA,
          status: "AUTHORIZED",
          sourceSaleId: { in: saleIds },
          number: { not: null },
        },
        select: datosFiscales,
      }),
      notaIds.length
        ? // Los dos ambientes: la nota sale en el mismo que su factura.
          this.prisma.fiscalDocument.findMany({
            where: {
              organizationId,
              status: "AUTHORIZED",
              customerReturnId: { in: notaIds },
              number: { not: null },
            },
            select: datosFiscales,
          })
        : [],
    ]);
    const facturaDe = new Map<string, string>();
    for (const f of facturas)
      if (f.number !== null)
        facturaDe.set(
          f.sourceSaleId,
          nombreDeFactura(f.voucherType, f.point, f.number),
        );
    const notaFiscalDe = new Map<string, string>();
    for (const f of notasFiscales)
      if (f.customerReturnId && f.number !== null)
        notaFiscalDe.set(
          f.customerReturnId,
          // "NC C 00001-…", como en Comprobantes de la gestión.
          nombreDeFactura(f.voucherType, f.point, f.number).replace(
            /^Nota de crédito/,
            "NC",
          ),
        );
    const pedidoDe = new Map(pedidos.map((p) => [p.id, p]));
    const armar = (v: (typeof ventas)[number]): VentaParaActividad => {
      const pedido = v.catalogOrderId
        ? pedidoDe.get(v.catalogOrderId)
        : undefined;
      return {
        saleId: v.id,
        date: v.completedAt,
        dueDate: v.accountDueDate,
        // Farmacias no emite remitos.
        remito: null,
        remitoAnulado: false,
        pedidoNumero: pedido?.number ?? null,
        // Sólo los pedidos que hizo este usuario se abren en "Mis pedidos".
        pedidoId:
          pedido?.portalUserId === sesion.portalUserId ? pedido.id : null,
        factura: facturaDe.get(v.id) ?? null,
        notaDeDebito: v.debitNoteOfId !== null,
        fecha: v.completedAt ?? v.createdAt,
        totalMinor: v.totalMinor,
        pagos: v.payments,
      };
    };
    return actividadDelPortal({
      ventas: ventas.map(armar),
      comprasTotales,
      ventasDeLasNotas: ventasDeLasNotas.map(armar),
      notas: notas.map((n) => ({
        id: n.id,
        saleId: n.saleId,
        fecha: n.createdAt,
        nombre: notaFiscalDe.get(n.id) ?? "Nota de crédito",
        totalMinor: n.totalMinor ?? 0n,
        aCuentaMinor: n.accountMinor ?? 0n,
        devueltoMinor: n.refundMinor ?? 0n,
        devueltoCon: n.refundMethod,
      })),
      pagos,
      // Pedidos pagados online que todavía no son una venta (SISTEMA-179).
      pagosOnline: (
        await this.prisma.catalogPayment.findMany({
          where: {
            organizationId,
            saleId: null,
            status: { in: ["PAGADO", "REVISAR", "DEVUELTO"] },
            paidAt: { not: null },
            order: { customerId },
          },
          orderBy: { paidAt: "desc" },
          take: COMPRAS_DE_LA_ACTIVIDAD,
          select: {
            id: true,
            status: true,
            kind: true,
            amountMinor: true,
            paidTotalMinor: true,
            installments: true,
            interestFree: true,
            cardBrand: true,
            cardType: true,
            paidAt: true,
            orderId: true,
            order: { select: { number: true } },
            refunds: {
              where: { status: { not: "RECHAZADA" } },
              select: { id: true, amountMinor: true, createdAt: true },
            },
          },
        })
      ).map((p) => ({
        id: p.id,
        fecha: p.paidAt!,
        pedidoId: p.orderId,
        pedidoNumero: p.order.number,
        totalMinor: p.amountMinor,
        forma: formaDelPagoOnline(p),
        devoluciones: p.refunds.map((d) => ({
          id: d.id,
          fecha: d.createdAt,
          importeMinor: d.amountMinor,
        })),
      })),
    });
  }

  /**
   * La cuenta de la farmacia de una sesión ya validada: la usa "Mi cuenta" y
   * el asistente del chat (DRO-39), que no tiene la cookie.
   */
  async cuentaDeLaSesion(
    catalogo: Catalogo,
    sesion: { customerId: string; portalUserId: string },
    completa = false,
  ): Promise<CuentaDelPortal> {
    const organizationId = catalogo.organizationId;
    const customerId = sesion.customerId;
    if (!(await this.tieneCuentaCorriente(organizationId, customerId)))
      throw new NotFoundException("No tenés cuenta corriente en el local.");
    return this.prisma.$transaction(
      async (tx) => {
        const [cliente, sucursales] = await Promise.all([
          tx.customer.findFirstOrThrow({
            where: { id: customerId, organizationId },
            select: { creditLimitMinor: true, accountTermDays: true },
          }),
          tx.branch.findMany({
            where: { organizationId },
            select: { id: true },
          }),
        ]);
        const detalle = await this.cuentas.itemBalances(
          tx,
          "",
          organizationId,
          customerId,
          sucursales.map((s) => s.id),
        );
        const movimientos = await tx.customerAccountMovement.findMany({
          where: { organizationId, customerId },
          select: {
            id: true,
            type: true,
            amountMinor: true,
            createdAt: true,
            paymentMethod: true,
            saleId: true,
            allocations: true,
          },
        });
        const saleIds = [
          ...new Set([
            ...detalle.items.map((i) => i.saleId),
            ...movimientos.flatMap((m) => (m.saleId ? [m.saleId] : [])),
          ]),
        ];
        const factura = {
          organizationId,
          kind: COMPROBANTE_DE_LA_VENTA,
          status: "AUTHORIZED",
          sourceSaleId: { in: saleIds },
        };
        const datosDeFactura = {
          sourceSaleId: true,
          voucherType: true,
          point: true,
          number: true,
        } as const;
        const [ventas, facturas] = await Promise.all([
          tx.sale.findMany({
            where: { id: { in: saleIds }, organizationId, customerId },
            select: {
              id: true,
              completedAt: true,
              accountDueDate: true,
              debitNoteOfId: true,
            },
          }),
          // Los dos ambientes: la farmacia que prueba en homologación ve las suyas.
          tx.fiscalDocument.findMany({
            where: factura,
            select: datosDeFactura,
          }),
        ]);
        const facturaDe = new Map<string, string>();
        for (const f of facturas)
          if (f.number !== null)
            facturaDe.set(
              f.sourceSaleId,
              nombreDeFactura(f.voucherType, f.point, f.number),
            );
        return cuentaDelPortal({
          movimientos,
          items: detalle.items,
          // Farmacias no emite remitos: cada comprobante es la venta, con su
          // factura si la tiene.
          comprobantes: ventas.map((v) => ({
            saleId: v.id,
            date: v.completedAt,
            dueDate: v.accountDueDate,
            remito: null,
            remitoAnulado: false,
            pedidoNumero: null,
            pedidoId: null,
            factura: facturaDe.get(v.id) ?? null,
            notaDeDebito: v.debitNoteOfId !== null,
          })),
          hoy: hoyEnArgentina(),
          limiteMinor: cliente.creditLimitMinor,
          plazoDias: cliente.accountTermDays,
          completa,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  /**
   * Factura de un comprobante de la cuenta (SISTEMA-124, viene de DRO-21 de la droguería),
   * para verla e imprimirla desde "Mi cuenta". Sólo de una venta del cliente
   * que ingresó, y sólo lo que autorizó ARCA (farmacias no emite remitos).
   */
  async miComprobante(slug: string, cookie: unknown, saleId: string) {
    return this.comprobanteDeLaSesion(slug, cookie, saleId);
  }

  /**
   * Las compras del cliente que el asistente del chat le puede pasar
   * (SISTEMA-135, de DRO-39), de la más nueva a la más vieja: las mismas que
   * abre {@link miComprobante}. Farmacias no emite remitos: cada compra tiene
   * su comprobante interno y, si la tiene, su factura de ARCA. Con `numero`,
   * las que tienen esa factura; con `pedido`, la venta de ese pedido del
   * catálogo (`Sale.catalogOrderId`).
   */
  async comprobantesParaElAsistente(
    catalogo: Catalogo,
    sesion: { customerId: string },
    buscar: { numero?: number; pedido?: number } = {},
  ): Promise<ComprobanteParaElAsistente[]> {
    const organizationId = catalogo.organizationId;
    const customerId = sesion.customerId;
    const cuantos = 20;
    const factura = {
      organizationId,
      kind: COMPROBANTE_DE_LA_VENTA,
      status: "AUTHORIZED",
    } as const;
    let saleIds: string[];
    if (buscar.numero) {
      // Los dos ambientes: la farmacia que prueba en homologación ve las suyas.
      const conEseNumero = await this.prisma.fiscalDocument.findMany({
        where: {
          ...factura,
          sourceSale: { customerId },
          number: buscar.numero,
        },
        take: cuantos,
        select: { sourceSaleId: true },
      });
      saleIds = conEseNumero.map((f) => f.sourceSaleId);
      if (!saleIds.length) return [];
    } else if (buscar.pedido) {
      const pedido = await this.prisma.catalogOrder.findFirst({
        where: {
          organizationId,
          number: buscar.pedido,
          portalUser: { customerId },
        },
        select: { id: true },
      });
      const venta = pedido
        ? await this.prisma.sale.findFirst({
            where: { organizationId, catalogOrderId: pedido.id },
            select: { id: true },
          })
        : null;
      if (!venta) return [];
      saleIds = [venta.id];
    } else saleIds = [];
    const ventas = await this.prisma.sale.findMany({
      where: {
        organizationId,
        customerId,
        status: "COMPLETED",
        ...(saleIds.length ? { id: { in: saleIds } } : {}),
      },
      orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
      take: cuantos,
      select: {
        id: true,
        completedAt: true,
        createdAt: true,
        catalogOrderId: true,
      },
    });
    if (!ventas.length) return [];
    const pedidos = await this.prisma.catalogOrder.findMany({
      where: {
        organizationId,
        id: {
          in: ventas.flatMap((v) =>
            v.catalogOrderId ? [v.catalogOrderId] : [],
          ),
        },
      },
      select: { id: true, number: true },
    });
    const numeroDePedido = new Map(pedidos.map((p) => [p.id, p.number]));
    // Los dos ambientes: la farmacia que prueba en homologación ve las suyas.
    const facturas = await this.prisma.fiscalDocument.findMany({
      where: {
        ...factura,
        sourceSaleId: { in: ventas.map((v) => v.id) },
        number: { not: null },
      },
      select: {
        sourceSaleId: true,
        voucherType: true,
        point: true,
        number: true,
      },
    });
    const facturaDe = new Map(facturas.map((f) => [f.sourceSaleId, f]));
    return ventas.map((venta) => {
      const fiscal = facturaDe.get(venta.id);
      return {
        saleId: venta.id,
        fecha: (venta.completedAt ?? venta.createdAt)
          .toISOString()
          .slice(0, 10),
        remito: null,
        factura:
          fiscal && fiscal.number !== null
            ? {
                nombre: nombreDeFactura(
                  fiscal.voucherType,
                  fiscal.point,
                  fiscal.number,
                ),
                punto: fiscal.point,
                numero: fiscal.number,
              }
            : null,
        pedidoNumero: venta.catalogOrderId
          ? (numeroDePedido.get(venta.catalogOrderId) ?? null)
          : null,
      };
    });
  }

  /**
   * Qué tenía una compra del cliente (SISTEMA-135, "¿qué tenía mi última
   * factura?"): sus renglones y el total. Sólo de una venta de ese cliente.
   */
  async contenidoParaElAsistente(
    catalogo: Catalogo,
    sesion: { customerId: string },
    saleId: string,
  ): Promise<{
    renglones: RenglonDelComprobante[];
    totalMinor: string;
  } | null> {
    const venta = await this.prisma.sale.findFirst({
      where: {
        id: saleId,
        organizationId: catalogo.organizationId,
        customerId: sesion.customerId,
      },
      select: {
        totalMinor: true,
        items: {
          orderBy: { createdAt: "asc" },
          select: {
            productId: true,
            description: true,
            quantity: true,
            unitPriceMinor: true,
            discountMinor: true,
          },
        },
      },
    });
    if (!venta) return null;
    const productos = new Map(
      (
        await this.prisma.product.findMany({
          where: {
            organizationId: catalogo.organizationId,
            id: {
              in: venta.items.flatMap((r) =>
                r.productId ? [r.productId] : [],
              ),
            },
          },
          select: { id: true, name: true, presentation: true },
        })
      ).map((p) => [p.id, p]),
    );
    return {
      renglones: venta.items.map((r) => ({
        productId: r.productId,
        descripcion:
          (r.productId ? productos.get(r.productId)?.name : undefined) ??
          r.description ??
          "Concepto",
        presentacion:
          (r.productId ? productos.get(r.productId)?.presentation : null) ??
          null,
        cantidad: r.quantity,
        importeMinor: (
          r.unitPriceMinor * BigInt(r.quantity) -
          r.discountMinor
        ).toString(),
      })),
      totalMinor: venta.totalMinor.toString(),
    };
  }

  /**
   * Remito y factura de un comprobante de la cuenta (DRO-21), para verlos e
   * imprimirlos desde "Mi cuenta". Sólo de una venta de la farmacia que
   * ingresó: el remito es su foto fija; la factura, lo que autorizó ARCA.
   */
  private async comprobanteDeLaSesion(
    slug: string,
    cookie: unknown,
    saleId: string,
  ) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const organizationId = catalogo.organizationId;
    const venta = await this.prisma.sale.findFirst({
      where: { id: saleId, organizationId, customerId: sesion.customerId },
      include: {
        items: true,
        payments: true,
      },
    });
    if (!venta) throw new NotFoundException("No encontramos ese comprobante.");
    const datosDeFactura = {
      environment: true,
      status: true,
      voucherType: true,
      point: true,
      number: true,
      date: true,
      totalMinor: true,
      vatDetail: true,
      cae: true,
      caeExpires: true,
      issuer: true,
      saleSnapshot: true,
      docType: true,
      docNumber: true,
    } as const;
    const [guardada, organizacion] = await Promise.all([
      // Los dos ambientes: la de prueba se imprime como tal.
      this.prisma.fiscalDocument.findFirst({
        where: {
          organizationId,
          sourceSaleId: venta.id,
          kind: COMPROBANTE_DE_LA_VENTA,
          status: "AUTHORIZED",
        },
        select: datosDeFactura,
      }),
      this.plantillaDeDocumentos(organizationId),
    ]);
    const factura = guardada ? facturaParaElPortal(guardada) : null;
    return {
      remito: null,
      factura,
      // Comprobante interno de la venta (SISTEMA-129): toda compra se puede
      // ver, tenga o no factura de ARCA.
      interno: await this.comprobanteInterno(
        organizationId,
        venta,
        organizacion.nombre,
      ),
      emisor: organizacion.nombre,
      plantilla: organizacion.plantilla,
    };
  }

  /**
   * Recibo de un pago del cliente (SISTEMA-124, viene de DRO-21 de la droguería): medios,
   * comprobantes que canceló y el saldo después del pago. Sólo un pago del
   * cliente que ingresó. Farmacias no numera los recibos ("Recibo s/n").
   */
  async miRecibo(slug: string, cookie: unknown, movementId: string) {
    const { catalogo, sesion } = await this.exigirSesion(slug, cookie);
    const cuenta = await this.miCuenta(slug, cookie, true);
    const pago = cuenta.pagos.find((p) => p.id === movementId);
    if (!pago) throw new NotFoundException("No encontramos ese pago.");
    const [datos, organizacion] = await Promise.all([
      this.datosDeImpresion(catalogo.organizationId, sesion.customerId),
      this.plantillaDeDocumentos(catalogo.organizationId),
    ]);
    return {
      recibo: {
        numero: pago.recibo ? `Recibo ${pago.recibo}` : "Recibo s/n",
        fecha: pago.fecha,
        importeMinor: pago.importeMinor,
        medios: pago.medios,
        comprobantes: pago.aplicadoA.map((a) => ({
          nombre: a.comprobante,
          importeMinor: a.importeMinor,
        })),
        referencia: null,
        saldoDespuesMinor: pago.saldoDespuesMinor,
      },
      emisor: datos.emisor,
      cliente: datos.cliente,
      plantilla: organizacion.plantilla,
    };
  }

  /**
   * El cliente tiene cuenta corriente: habilitada o con movimientos (aunque
   * después se la hayan cerrado, puede ver lo que debe y lo que pagó).
   */
  private async tieneCuentaCorriente(
    organizationId: string,
    customerId: string,
  ) {
    const cliente = await this.prisma.customer.findFirst({
      where: { id: customerId, organizationId },
      select: {
        creditEnabled: true,
        _count: { select: { accountMovements: true } },
      },
    });
    return Boolean(
      cliente && (cliente.creditEnabled || cliente._count.accountMovements > 0),
    );
  }

  /**
   * Emisor y cliente para el recibo de "Mi cuenta" (SISTEMA-124): los datos
   * fiscales de la farmacia y los de facturación del cliente.
   */
  private async datosDeImpresion(organizationId: string, customerId: string) {
    const [organizacion, cliente] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { name: true, fiscalProfile: true },
      }),
      this.prisma.customer.findFirst({
        where: { id: customerId, organizationId },
        select: {
          name: true,
          billingName: true,
          billingTaxId: true,
          document: true,
          billingVatCondition: true,
          billingAddress: true,
          billingCity: true,
          billingProvince: true,
          billingPhone: true,
          billingEmail: true,
        },
      }),
    ]);
    if (!cliente) throw new NotFoundException("No se encontró el cliente.");
    const fiscal = readFiscalProfile(organizacion.fiscalProfile);
    return {
      emisor: {
        nombre: organizacion.name,
        razonSocial: fiscal.legalName || null,
        cuit: fiscal.cuit || null,
        condicionIva: fiscal.vatCondition || null,
        domicilio: fiscal.address || null,
        localidad:
          [fiscal.city, fiscal.province].filter(Boolean).join(", ") || null,
      },
      cliente: {
        nombre: cliente.name,
        razonSocial: cliente.billingName || null,
        cuit: cliente.billingTaxId || cliente.document || null,
        condicionIva: cliente.billingVatCondition || null,
        domicilio:
          [cliente.billingAddress, cliente.billingCity, cliente.billingProvince]
            .filter(Boolean)
            .join(", ") || null,
        telefono: cliente.billingPhone || null,
        email: cliente.billingEmail || null,
      },
    };
  }

  /** Plantilla del Comprobante A4: el documento se ve como el impreso (SISTEMA-124). */
  /**
   * El comprobante interno de una venta (SISTEMA-129), en el modelo del
   * documento único (`ComprobanteParaImprimir` de @gestion/documentos):
   * renglones, descuentos, puntos y formas de pago, como lo imprime la gestión.
   */
  private async comprobanteInterno(
    organizationId: string,
    venta: Prisma.SaleGetPayload<{
      include: {
        items: true;
        payments: true;
      };
    }>,
    emisor: string,
  ) {
    const productos = await this.prisma.product.findMany({
      where: {
        organizationId,
        id: {
          in: venta.items.flatMap((i) => (i.productId ? [i.productId] : [])),
        },
      },
      select: { id: true, name: true },
    });
    const nombre = new Map(productos.map((p) => [p.id, p.name]));
    const [cliente, sucursal] = await Promise.all([
      venta.customerId
        ? this.prisma.customer.findFirst({
            where: { id: venta.customerId, organizationId },
            select: {
              name: true,
              billingName: true,
              billingTaxId: true,
              document: true,
              billingVatCondition: true,
            },
          })
        : null,
      this.prisma.branch.findFirst({
        where: { id: venta.branchId, organizationId },
        select: { name: true },
      }),
    ]);
    // Un producto vendido de varios lotes va en un solo renglón.
    const renglones = new Map<
      string,
      { descripcion: string; cantidad: number; unit: bigint; descuento: bigint }
    >();
    for (const item of venta.items) {
      const clave = `${item.productId ?? item.description ?? item.id}:${item.unitPriceMinor}`;
      const previo = renglones.get(clave);
      renglones.set(clave, {
        descripcion:
          item.description ??
          (item.productId ? nombre.get(item.productId) : undefined) ??
          "Producto",
        cantidad: (previo?.cantidad ?? 0) + item.quantity,
        unit: item.unitPriceMinor,
        descuento: (previo?.descuento ?? 0n) + item.discountMinor,
      });
    }
    const subtotal = [...renglones.values()].reduce(
      (suma, r) => suma + r.unit * BigInt(r.cantidad),
      0n,
    );
    const puntos = venta.pointsDiscountMinor;
    const descuentos = subtotal - venta.totalMinor - puntos;
    const medios: Record<string, string> = {
      CASH: "Efectivo",
      CARD: "Tarjeta",
      TRANSFER: "Transferencia",
      ACCOUNT: "Cuenta corriente",
      OTHER: "Otro",
    };
    return {
      // Un cargo sumado a una venta sin factura (SISTEMA-207).
      clase: venta.debitNoteOfId
        ? ("NOTA_DEBITO" as const)
        : ("INTERNO" as const),
      letra: "X",
      numero: venta.id.slice(0, 8).toUpperCase(),
      fecha: (venta.completedAt ?? venta.createdAt).toISOString(),
      emisor: { nombre: emisor },
      cliente: {
        nombre: cliente?.billingName || cliente?.name || "Consumidor final",
        documento: cliente?.billingTaxId || cliente?.document || null,
        condicionIva: cliente?.billingVatCondition ?? null,
      },
      operacion: [
        ["Sucursal", sucursal?.name ?? ""],
        ...(venta.debitNoteOfId
          ? [
              [
                "Se suma a la venta",
                venta.debitNoteOfId.slice(0, 8).toUpperCase(),
              ],
            ]
          : []),
      ] as [string, string][],
      renglones: [...renglones.values()].map((r) => ({
        descripcion: r.descripcion,
        cantidad: r.cantidad,
        precioUnitarioMinor: r.unit.toString(),
        descuentoMinor: r.descuento.toString(),
        importeMinor: (r.unit * BigInt(r.cantidad) - r.descuento).toString(),
      })),
      totales: [
        { etiqueta: "Subtotal", minor: subtotal.toString() },
        ...(descuentos > 0n
          ? [
              {
                etiqueta: "Descuentos",
                minor: descuentos.toString(),
                resta: true,
              },
            ]
          : []),
        ...(puntos > 0n
          ? [
              {
                etiqueta: `Puntos (${venta.pointsRedeemed})`,
                minor: puntos.toString(),
                resta: true,
              },
            ]
          : []),
        { etiqueta: "Total", minor: venta.totalMinor.toString(), fuerte: true },
      ],
      pagos: venta.payments.map((p) => ({
        medio: medios[p.method] ?? p.method,
        importeMinor: p.amountMinor.toString(),
      })),
      nota: venta.pointsEarned
        ? `Con esta compra sumaste ${venta.pointsEarned} ${venta.pointsEarned === 1 ? "punto" : "puntos"}.`
        : null,
      anulado: venta.status === "CANCELLED",
    };
  }

  private async plantillaDeDocumentos(organizationId: string) {
    const organizacion = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        name: true,
        documentTemplate: true,
        documentLogo: true,
        ticketHeader: true,
        paleta: true,
      },
    });
    const plantilla = readDocumentTemplate(organizacion.documentTemplate);
    return {
      nombre: organizacion.name,
      plantilla: {
        accentColor: acentoDeDocumentos(
          organizacion.paleta,
          plantilla.accentColor,
        ),
        footerText: plantilla.footerText,
        logo: logoDeDocumentos(organizacion),
      },
    };
  }

  private relleno() {
    this.hashDeRelleno ??= hash("relleno-para-correos-que-no-existen");
    return this.hashDeRelleno;
  }
}

/**
 * El cliente aceptó un importe: si lo que se cobraría cambió (puntos, un
 * descuento que dejó de aplicar), se le pide que lo vuelva a ver.
 */
function exigirImporteVisto(aCobrar: bigint, visto: string | undefined) {
  if (visto !== undefined && BigInt(visto) !== aCobrar)
    throw new ConflictException({
      error: "IMPORTE_CAMBIO",
      message: `El importe a pagar cambió: ahora es ${pesos(aCobrar)}. Revisalo y volvé a confirmar.`,
      aCobrarMinor: aCobrar.toString(),
    });
}

/** Pedido para el cliente: importes como string de centavos. */
export function serializarPedido(
  pedido: PedidoConRenglones,
  pagoConPuntos: PagoConPuntos | null = null,
) {
  return {
    id: pedido.id,
    number: pedido.number,
    status: pedido.status,
    delivery: pedido.delivery,
    deliveryAddress: pedido.deliveryAddress,
    notes: pedido.notes,
    decisionNote: pedido.decisionNote,
    totalMinor: pedido.totalMinor.toString(),
    // Ahorro por ofertas del catálogo (SISTEMA-107).
    ahorroMinor: pedido.items
      .reduce((suma, item) => suma + item.discountMinor, 0n)
      .toString(),
    createdAt: pedido.createdAt.toISOString(),
    decidedAt: pedido.decidedAt?.toISOString() ?? null,
    deliveredAt: pedido.deliveredAt?.toISOString() ?? null,
    stockDeducted: pedido.stockDeductedAt !== null,
    // Puntos apartados para usar al pagarlo y forma de pago (SISTEMA-129).
    pointsReserved: pedido.pointsReserved,
    // Cuánto se paga descontando los puntos (SISTEMA-216).
    pagoConPuntos,
    paymentMethod: pedido.paymentMethod,
    // «Pago recibido» de la transferencia y sus comprobantes (SISTEMA-179).
    paymentConfirmedAt: pedido.paymentConfirmedAt?.toISOString() ?? null,
    // Cobro online (SISTEMA-179): estado aparte del estado del pedido.
    paymentStatus: pedido.paymentStatus,
    pagoOnline: pedido.payments[0]
      ? presentarIntento(pedido.payments[0])
      : null,
    cuentaTransferida: leerCuentaTransferida(pedido.transferAccount),
    comprobantes: pedido.receipts.map((comprobante) => ({
      id: comprobante.id,
      nombre: comprobante.fileName,
      tipo: comprobante.mimeType,
      tamano: comprobante.sizeBytes,
      createdAt: comprobante.createdAt.toISOString(),
    })),
    // Sucursal del pedido (SISTEMA-173).
    sucursal: {
      nombre: pedido.branch.name,
      direccion: [pedido.branch.address, pedido.branch.city]
        .filter(Boolean)
        .join(", "),
    },
    items: pedido.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor.toString(),
      discountMinor: item.discountMinor.toString(),
      totalMinor: item.totalMinor.toString(),
    })),
  };
}
