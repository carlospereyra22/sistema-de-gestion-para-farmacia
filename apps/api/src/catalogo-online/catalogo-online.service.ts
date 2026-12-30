import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { hash } from "@node-rs/argon2";
import { PaymentMethod, Prisma } from "@prisma/client";

import type { FacturaDelPedido } from "@gestion/contracts";
import { PuntosService } from "../accounts/puntos.service";
import { pesos as pesosDeCentavos } from "../offers/ofertas-motor";
import { esFormaOnline } from "../cobros-online/reglas";
import { leerParticipantes } from "../cobros-online/beneficios";
import { CobrosOnlineService } from "../cobros-online/cobros-online.service";
import { PEDIDO_CON_RESERVA, VISIBLE_PARA_EL_LOCAL } from "./reservas-stock";
import {
  pagosConPuntos,
  puntosDelPedido,
  repartirDescuentoDelConvenio,
} from "./cobro-del-pedido";
import { listasDelCliente, precioEnListas } from "../preventa/preventa-comun";
import {
  descuentoParaLaVenta,
  precioParaLaVenta,
} from "../preventa/preventa-reglas";
import { SalesService } from "../sales/sales.service";

import {
  decodificarLogo,
  logoComoDataUrl,
  logoDeLaGestion,
} from "./logo-catalogo";
import { PrismaService } from "../prisma/prisma.service";
import {
  correoNormalizado,
  repartirEntrega,
  siguienteEstado,
  slugDesdeNombre,
  slugValido,
  type AccionPedido,
  type EstadoPedido,
} from "./catalogo-reglas";
import { CORTES_STOCK_INICIALES, cortesDeStock } from "./catalogo-stock";
import {
  PERMISO_TODAS_LAS_SUCURSALES,
  sucursalesQueVe,
} from "./catalogo-sucursales";
import { sucursalActual } from "./sucursal-pedida";
import { conSubcategorias } from "./catalogo-ocultos";
import {
  consultaDeConteos,
  consultaDePagina,
  consultaDeTotal,
  condicionParaOcultar,
  productoParaOcultar,
  type ConsultaParaOcultar,
  type FilaParaOcultar,
} from "./productos-para-ocultar";

/** Lo que la farmacia saca del catálogo online (SISTEMA-163). */
export type OcultosNuevos = {
  productIds: string[];
  categoryIds: string[];
  laboratoryIds: string[];
  hideOpenedBoxUnits: boolean;
};
import {
  pedidoConRenglones,
  serializarPedido,
} from "./catalogo-publico.service";
import {
  COLUMNAS_DE_PAGO,
  cuentasDeTransferencia,
  formasDelCatalogo,
} from "./formas-pago-estado";
import { cuentaElegida, fotoDeCuenta } from "./catalogo-formas-pago";
import {
  avisosDelCatalogo,
  alcanceDelMinimo,
  minimoDeCompra,
  separacionDeAvisos,
} from "./catalogo-banners";
import {
  burbujaDelChat,
  CHAT_INICIAL,
  consultasDelChat,
  feriadosDelChat,
  feriadosGuardados,
  horarioDelChat,
  horarioGuardado,
  momentoArgentino,
  type DiaEspecial,
  saludoDelChat,
  telefonoDeWhatsapp,
  type FranjaHorario,
} from "./catalogo-chat-reglas";
import { MODOS_ASISTENTE, type ModoAsistente } from "./catalogo-chat-asistente";
import { configuracionIa } from "./catalogo-chat-ia";
import { configuracionCorreo } from "../correo/configuracion-correo";
import { googleClientId } from "./google-portal";
import { DIAS_DE_MENSAJES } from "./catalogo-chat-vencimiento";

export type ConfiguracionCatalogo = {
  slug: string;
  branchId: string;
  published: boolean;
  displayName: string;
  requireLogin: boolean;
  showPricesPublic: boolean;
  showOutOfStock: boolean;
  priceListId: string | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  deductStockOnDelivery: boolean;
  /** Franjas de aviso (SISTEMA-124). Sin el campo, no cambian. */
  announcements?: string[];
  /** Espacio entre los avisos. Sin el campo, no cambia. */
  announcementSpacing?: string;
  /** Pedido mínimo en centavos; vacío, sin mínimo. Sin el campo, no cambia. */
  minimumOrderMinor?: string | null;
  /** A qué pedidos aplica el mínimo: ALL o DELIVERY. Sin el campo, no cambia. */
  minimumOrderScope?: string;
  /**
   * Se puede pedir más de lo que hay (SISTEMA-127, de DRO-9 de la droguería).
   * Es el ajuste de la preventa: una sola regla para los dos. Sin el campo,
   * no cambia.
   */
  allowOutOfStock?: boolean;
  /** Publicar los bajo receta (SISTEMA-127). Sin el campo, no cambia. */
  showPrescription?: boolean;
  /** Los bajo receta se pueden enviar (SISTEMA-127). Sin el campo, no cambia. */
  prescriptionDelivery?: boolean;
  /** Módulo Productos (SISTEMA-133). Sin el campo, no cambia. */
  productListEnabled?: boolean;
  /** Semáforo de stock, aparte de la lista (SISTEMA-133). Sin el campo, no cambia. */
  stockLevelsEnabled?: boolean;
  /**
   * Semáforo de stock (SISTEMA-133): hasta cuántas unidades es "Bajo" y hasta
   * cuántas "Medio". Sin el campo, no cambia.
   */
  stockLowMax?: number;
  stockMediumMax?: number;
  /** Registro de clientes desde el catálogo (SISTEMA-172). Sin el campo, no cambia. */
  selfSignupEnabled?: boolean;
  /**
   * Chat del catálogo (SISTEMA-135): prendido, burbuja, saludo, consultas
   * rápidas, horario de atención y WhatsApp secundario. Sin el campo, no cambia.
   */
  chatEnabled?: boolean;
  chatBubble?: string;
  chatGreeting?: string;
  chatQuickReplies?: string[];
  chatHours?: FranjaHorario[];
  /** Días especiales: cerrado o con horario especial. */
  chatHolidays?: DiaEspecial[];
  /** Asistente automático: prendido y cuándo contesta. */
  chatBotEnabled?: boolean;
  chatBotMode?: string;
  /** Minutos que se calla después de que escribe el equipo (DRO-40). */
  chatBotStaffSilenceMinutes?: number;
  /** Días que se guardan los mensajes del chat; null = nunca (SISTEMA-137). */
  chatRetentionDays?: number | null;
  whatsappPhone?: string | null;
};

export type UsuarioPortalNuevo = {
  customerId: string;
  name: string;
  email: string;
  password: string;
  /** Mínimo propio en centavos; vacío o null, el de la farmacia (SISTEMA-125). */
  minimumOrderMinor?: string | null;
};

export type CambioUsuarioPortal = {
  name?: string;
  active?: boolean;
  password?: string;
  /** Mínimo propio; vacío o null, el de la farmacia. Sin el campo, no cambia. */
  minimumOrderMinor?: string | null;
};

/** Acciones de la farmacia sobre un pedido (cancelar es sólo del cliente). */
export type DecisionPedido = Exclude<AccionPedido, "cancelar">;

/** 00:00 de un día civil de Argentina (UTC-3), como en Preventa. */
const inicioDelDia = (fecha: string) => new Date(`${fecha}T03:00:00.000Z`);

export type FiltroPedidosCatalogo = {
  estado?: EstadoPedido;
  /** Varios estados y rango de fechas: pantalla Pedidos (SISTEMA-119). */
  estados?: readonly EstadoPedido[];
  desde?: string;
  hasta?: string;
  /** Sólo una de sus sucursales (SISTEMA-173). */
  sucursal?: string;
  /** Uno solo, sin importar en qué página está: «Ver pedido». */
  pedido?: string;
  /** Sólo éstos, de los que puede ver. */
  ids?: readonly string[];
  /** Los de esos clientes o esos números (lo que se buscó). */
  busqueda?: { clientes: string[]; pedidos: string[] };
};

/**
 * Catálogo online del lado de la farmacia (SISTEMA-107): configuración,
 * usuarios del portal y pedidos. Configurar y dar usuarios pide
 * ORGANIZATION_MANAGE; ver pedidos, SALE_READ; resolverlos, SALE_MANAGE.
 */
@Injectable()
export class CatalogoOnlineService {
  constructor(
    private readonly prisma: PrismaService,
    /** Pedidos con forma de pago: al entregarlos se registra la venta (SISTEMA-129). */
    @Optional() private readonly sales?: SalesService,
    @Optional() private readonly puntos?: PuntosService,
    /** Cobros online: tarjeta y Mercado Pago (SISTEMA-179). */
    @Optional() private readonly cobros?: CobrosOnlineService,
  ) {}

  /**
   * Logo del catálogo (SISTEMA-125): el propio, si se eligió uno, y el de la
   * farmacia, que es el que se usa si no hay propio.
   */
  async logo(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    return this.leerLogos(organizationId);
  }

  /** Elegir el logo propio del catálogo; null vuelve al de la farmacia. */
  async guardarLogo(
    actorId: string,
    organizationId: string,
    dataUrl: string | null,
  ) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const contenido =
      dataUrl === null ? null : new Uint8Array(decodificarLogo(dataUrl));
    await this.prisma.$transaction(async (tx) => {
      if (contenido)
        await tx.catalogLogo.upsert({
          where: { organizationId },
          create: { organizationId, content: contenido },
          update: { content: contenido },
        });
      else await tx.catalogLogo.deleteMany({ where: { organizationId } });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          action: contenido ? "CATALOG_LOGO_UPDATED" : "CATALOG_LOGO_REMOVED",
          entityType: "CatalogLogo",
          entityId: organizationId,
          after: { propio: Boolean(contenido) },
        },
      });
    });
    return this.leerLogos(organizationId);
  }

  private async leerLogos(organizationId: string) {
    const [propio, organizacion] = await Promise.all([
      this.prisma.catalogLogo.findUnique({
        where: { organizationId },
        select: { content: true },
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { documentLogo: true, ticketHeader: true },
      }),
    ]);
    const comoDataUrl = (bytes: Uint8Array | null | undefined) =>
      bytes ? logoComoDataUrl(bytes) : null;
    return {
      propio: comoDataUrl(propio?.content),
      // El mismo que muestra la gestión (SISTEMA-189); si no, el del A4.
      deLaFarmacia: comoDataUrl(
        logoDeLaGestion(organizacion?.ticketHeader) ??
          organizacion?.documentLogo,
      ),
    };
  }

  async configuracion(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const actual =
      (await this.prisma.catalogSettings.findUnique({
        where: { organizationId },
      })) ?? (await this.crearConfiguracionInicial(actorId, organizationId));
    const allowOutOfStock = await this.sePuedePedirSinStock(organizationId);
    // El superadmin habilita la IA del catálogo (DRO-46): sin eso el
    // asistente no contesta aunque esté prendido.
    const chatBotHabilitado =
      await this.iaDelCatalogoHabilitada(organizationId);
    if (actual)
      return {
        exists: true,
        ...this.serializarConfiguracion(actual),
        allowOutOfStock,
        chatBotHabilitado,
      };
    // Sin sucursal activa no se puede crear: se propone con lo que hay.
    const [organizacion, sucursal] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { name: true },
      }),
      this.prisma.branch.findFirst({
        where: { organizationId, active: true, deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      }),
    ]);
    return {
      exists: false,
      slug: slugDesdeNombre(organizacion.name),
      branchId: sucursal?.id ?? "",
      published: false,
      displayName: organizacion.name.slice(0, 80),
      requireLogin: false,
      showPricesPublic: true,
      showOutOfStock: false,
      priceListId: null,
      pickupEnabled: true,
      deliveryEnabled: false,
      deductStockOnDelivery: false,
      announcements: [],
      announcementSpacing: "NORMAL",
      minimumOrderMinor: null,
      minimumOrderScope: "ALL",
      allowOutOfStock,
      showPrescription: false,
      prescriptionDelivery: false,
      productListEnabled: false,
      stockLevelsEnabled: false,
      stockLowMax: CORTES_STOCK_INICIALES.bajoHasta,
      stockMediumMax: CORTES_STOCK_INICIALES.medioHasta,
      // Prendido de entrada (SISTEMA-172, decisión del usuario).
      selfSignupEnabled: true,
      ...opcionesDelServidor(),
      chatEnabled: false,
      chatBubble: CHAT_INICIAL.bubble,
      chatGreeting: CHAT_INICIAL.greeting,
      chatQuickReplies: [],
      chatHours: [],
      chatHolidays: [],
      chatBotEnabled: false,
      chatBotMode: "FUERA_DE_HORARIO",
      chatBotStaffSilenceMinutes: 15,
      // Los mensajes de más de 7 días se borran, de entrada (SISTEMA-173,
      // pedido del usuario).
      chatRetentionDays: 7,
      chatBotAi: configuracionIa() !== null,
      chatBotHabilitado,
      whatsappPhone: null,
      updatedAt: null,
    };
  }

  /**
   * La primera vez que se abre la configuración se crea sola, sin publicar
   * (SISTEMA-195): antes había que guardar para ver Cobros, Entrega, Chat y
   * Vitrina. El resto queda con los valores iniciales de la base.
   */
  private async crearConfiguracionInicial(
    actorId: string,
    organizationId: string,
  ) {
    const [organizacion, sucursal] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { name: true },
      }),
      this.prisma.branch.findFirst({
        where: { organizationId, active: true, deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      }),
    ]);
    if (!sucursal) return null;
    const base = slugDesdeNombre(organizacion.name);
    // La dirección es única entre todas las empresas: si está usada, otra.
    for (let n = 1; n <= 50; n++) {
      const slug =
        n === 1 ? base : `${base.slice(0, 56).replace(/-+$/, "")}-${n}`;
      const creada = await this.prisma.$transaction(async (tx) => {
        // Dos pestañas a la vez, o una dirección ya usada: no inserta nada.
        const { count } = await tx.catalogSettings.createMany({
          data: [
            {
              organizationId,
              slug,
              branchId: sucursal.id,
              displayName: organizacion.name.slice(0, 80),
            },
          ],
          skipDuplicates: true,
        });
        if (count)
          await tx.auditLog.create({
            data: {
              organizationId,
              actorId,
              entityType: "CatalogSettings",
              entityId: organizationId,
              action: "CATALOG_SETTINGS_CREATED",
              after: { slug, branchId: sucursal.id, automatica: true },
            },
          });
        return tx.catalogSettings.findUnique({ where: { organizationId } });
      });
      if (creada) return creada;
    }
    return null;
  }

  /** Si el superadmin habilitó la IA del catálogo (SISTEMA-135). */
  private async iaDelCatalogoHabilitada(organizationId: string) {
    const organizacion = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { iaCatalogoEnabled: true },
    });
    return organizacion?.iaCatalogoEnabled ?? false;
  }

  /** La regla única de pedidos sin stock (SISTEMA-127); sin configurar, se puede. */
  private async sePuedePedirSinStock(organizationId: string) {
    const ajustes = await this.prisma.preventaSettings.findUnique({
      where: { organizationId },
      select: { allowOutOfStock: true },
    });
    return ajustes?.allowOutOfStock ?? true;
  }

  /**
   * Productos del catálogo (SISTEMA-163): lo que la farmacia sacó, con
   * nombres para mostrarlo, y cuántos blísteres de cajas abiertas hay.
   */
  async productosOcultos(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const ajustes = await this.prisma.catalogSettings.findUnique({
      where: { organizationId },
      select: {
        hiddenProductIds: true,
        hiddenCategoryIds: true,
        hiddenLaboratoryIds: true,
        hideOpenedBoxUnits: true,
      },
    });
    return this.detalleDeOcultos(
      this.prisma,
      organizationId,
      ajustes ?? {
        hiddenProductIds: [],
        hiddenCategoryIds: [],
        hiddenLaboratoryIds: [],
        hideOpenedBoxUnits: true,
      },
      Boolean(ajustes),
    );
  }

  /**
   * Una página de productos para elegir qué ocultar, buscada en el servidor
   * (SISTEMA-180): el diálogo ya no baja el catálogo entero. Con `conConteos`
   * suma cuántos productos tiene cada categoría y cada laboratorio.
   */
  async productosParaOcultar(
    actorId: string,
    organizationId: string,
    consulta: ConsultaParaOcultar & { conConteos?: boolean },
  ) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const condicion = condicionParaOcultar(organizationId, consulta);
    const [filas, [cuenta], conteos] = await Promise.all([
      this.prisma.$queryRaw<FilaParaOcultar[]>(
        consultaDePagina(organizationId, condicion, consulta.limite),
      ),
      this.prisma.$queryRaw<{ total: number }[]>(consultaDeTotal(condicion)),
      consulta.conConteos
        ? this.prisma.$queryRaw<
            {
              tipo: "categoria" | "laboratorio";
              id: string;
              cantidad: number;
            }[]
          >(consultaDeConteos(organizationId, consulta.ocultos.productIds))
        : Promise.resolve(undefined),
    ]);
    return {
      productos: filas.map(productoParaOcultar),
      total: cuenta?.total ?? 0,
      ...(conteos
        ? {
            conteos: {
              categorias: Object.fromEntries(
                conteos
                  .filter(({ tipo }) => tipo === "categoria")
                  .map(({ id, cantidad }) => [id, cantidad]),
              ),
              laboratorios: Object.fromEntries(
                conteos
                  .filter(({ tipo }) => tipo === "laboratorio")
                  .map(({ id, cantidad }) => [id, cantidad]),
              ),
            },
          }
        : {}),
    };
  }

  async guardarProductosOcultos(
    actorId: string,
    organizationId: string,
    datos: OcultosNuevos,
  ) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const nuevos = {
      hiddenProductIds: [...new Set(datos.productIds)],
      hiddenCategoryIds: [...new Set(datos.categoryIds)],
      hiddenLaboratoryIds: [...new Set(datos.laboratoryIds)],
      hideOpenedBoxUnits: datos.hideOpenedBoxUnits,
    };
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.catalogSettings.findUnique({
        where: { organizationId },
        select: {
          hiddenProductIds: true,
          hiddenCategoryIds: true,
          hiddenLaboratoryIds: true,
          hideOpenedBoxUnits: true,
        },
      });
      if (!antes)
        throw new BadRequestException(
          "Guardá primero la configuración de la tienda.",
        );
      // Sólo de esta farmacia: un id ajeno o inexistente no se guarda.
      const [productos, categorias, laboratorios] = await Promise.all([
        tx.product.count({
          where: { organizationId, id: { in: nuevos.hiddenProductIds } },
        }),
        tx.category.count({
          where: { organizationId, id: { in: nuevos.hiddenCategoryIds } },
        }),
        tx.laboratory.count({
          where: { organizationId, id: { in: nuevos.hiddenLaboratoryIds } },
        }),
      ]);
      if (
        productos !== nuevos.hiddenProductIds.length ||
        categorias !== nuevos.hiddenCategoryIds.length ||
        laboratorios !== nuevos.hiddenLaboratoryIds.length
      )
        throw new BadRequestException(
          "Algún producto, categoría o laboratorio ya no existe. Actualizá y volvé a intentarlo.",
        );
      await tx.catalogSettings.update({
        where: { organizationId },
        data: nuevos,
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogSettings",
          entityId: organizationId,
          action: "CATALOG_HIDDEN_PRODUCTS_UPDATED",
          before: antes,
          after: nuevos,
        },
      });
      return this.detalleDeOcultos(tx, organizationId, nuevos, true);
    });
  }

  private async detalleDeOcultos(
    db: Pick<
      Prisma.TransactionClient,
      "product" | "category" | "laboratory" | "$queryRaw"
    >,
    organizationId: string,
    ocultos: {
      hiddenProductIds: string[];
      hiddenCategoryIds: string[];
      hiddenLaboratoryIds: string[];
      hideOpenedBoxUnits: boolean;
    },
    configurado: boolean,
  ) {
    const [productos, categorias, laboratorios, blisteres, subcategorias] =
      await Promise.all([
        db.product.findMany({
          where: { organizationId, id: { in: ocultos.hiddenProductIds } },
          select: { id: true, name: true, presentation: true },
          orderBy: { name: "asc" },
        }),
        db.category.findMany({
          where: { organizationId, id: { in: ocultos.hiddenCategoryIds } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
        db.laboratory.findMany({
          where: { organizationId, id: { in: ocultos.hiddenLaboratoryIds } },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
        // Los que salen de abrir una caja (SISTEMA-103), para el interruptor.
        db.product.count({
          where: { organizationId, active: true, splitSources: { some: {} } },
        }),
        conSubcategorias(db, organizationId, ocultos.hiddenCategoryIds),
      ]);
    return {
      configurado,
      hideOpenedBoxUnits: ocultos.hideOpenedBoxUnits,
      blisteres,
      productos,
      categorias,
      laboratorios,
      // Con sus subcategorías: lo que de verdad queda afuera.
      categoriasOcultas: subcategorias.length,
    };
  }

  async guardarConfiguracion(
    actorId: string,
    organizationId: string,
    datos: ConfiguracionCatalogo,
  ) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const slug = datos.slug.trim().toLowerCase();
    if (!slugValido(slug))
      throw new BadRequestException(
        "La dirección lleva entre 3 y 60 letras minúsculas, números o guiones.",
      );
    const displayName = datos.displayName.trim();
    if (!displayName)
      throw new BadRequestException("Escribí el nombre que ve el cliente.");
    if (!datos.pickupEnabled && !datos.deliveryEnabled)
      throw new BadRequestException(
        "Elegí al menos una forma de entrega: retiro o envío.",
      );
    const sucursal = await this.prisma.branch.findFirst({
      where: {
        id: datos.branchId,
        organizationId,
        active: true,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!sucursal)
      throw new BadRequestException("Elegí una sucursal activa de la empresa.");
    if (datos.priceListId) {
      const lista = await this.prisma.priceList.findFirst({
        where: { id: datos.priceListId, organizationId, active: true },
        select: { id: true },
      });
      if (!lista)
        throw new BadRequestException("Elegí una lista de precios activa.");
    }
    // Cortes del semáforo (SISTEMA-133): si llega uno solo, se valida con el
    // otro que ya estaba guardado.
    const cortes =
      datos.stockLowMax !== undefined || datos.stockMediumMax !== undefined
        ? await this.cortesNuevos(organizationId, datos)
        : {};
    const chat = chatNuevo(datos);
    // Formas de pago (SISTEMA-179): no se publica un catálogo en el que no se
    // puede pagar. Uno que ya estaba publicado sigue así (la gestión avisa).
    if (datos.published) {
      const pago = await this.prisma.catalogSettings.findUnique({
        where: { organizationId },
        select: { ...COLUMNAS_DE_PAGO, published: true },
      });
      if (
        !pago?.published &&
        (!pago ||
          !(await formasDelCatalogo(this.prisma, organizationId, pago)).length)
      )
        throw new BadRequestException(
          "Para publicar la tienda hace falta una forma de pago. Guardá con «Tienda publicada» apagado, prendé una en «Cobros» y después publicalo.",
        );
    }
    const valores = {
      slug,
      branchId: datos.branchId,
      published: datos.published,
      displayName: displayName.slice(0, 80),
      requireLogin: datos.requireLogin,
      showPricesPublic: datos.showPricesPublic,
      showOutOfStock: datos.showOutOfStock,
      priceListId: datos.priceListId,
      pickupEnabled: datos.pickupEnabled,
      deliveryEnabled: datos.deliveryEnabled,
      deductStockOnDelivery: datos.deductStockOnDelivery,
      ...(datos.announcements !== undefined
        ? { announcements: avisosDelCatalogo(datos.announcements) }
        : {}),
      ...(datos.announcementSpacing !== undefined
        ? {
            announcementSpacing: separacionDeAvisos(datos.announcementSpacing),
          }
        : {}),
      ...(datos.minimumOrderMinor !== undefined
        ? { minimumOrderMinor: minimoDeCompra(datos.minimumOrderMinor) }
        : {}),
      ...(datos.minimumOrderScope !== undefined
        ? { minimumOrderScope: alcanceDelMinimo(datos.minimumOrderScope) }
        : {}),
      ...(datos.showPrescription !== undefined
        ? { showPrescription: datos.showPrescription }
        : {}),
      ...(datos.prescriptionDelivery !== undefined
        ? { prescriptionDelivery: datos.prescriptionDelivery }
        : {}),
      ...(datos.productListEnabled !== undefined
        ? { productListEnabled: datos.productListEnabled }
        : {}),
      ...(datos.stockLevelsEnabled !== undefined
        ? { stockLevelsEnabled: datos.stockLevelsEnabled }
        : {}),
      ...(datos.selfSignupEnabled !== undefined
        ? { selfSignupEnabled: datos.selfSignupEnabled }
        : {}),
      ...cortes,
      ...chat,
    };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const antes = await tx.catalogSettings.findUnique({
          where: { organizationId },
        });
        const guardado = await tx.catalogSettings.upsert({
          where: { organizationId },
          create: { organizationId, ...valores },
          update: valores,
        });
        const sinStockAntes = await tx.preventaSettings.findUnique({
          where: { organizationId },
          select: { allowOutOfStock: true },
        });
        if (datos.allowOutOfStock !== undefined) {
          // La configuración de la preventa puede no existir todavía.
          await tx.$executeRaw`INSERT INTO "PreventaSettings" ("organizationId", "branchId", "updatedAt") VALUES (${organizationId}::uuid, ${datos.branchId}::uuid, now()) ON CONFLICT ("organizationId") DO NOTHING`;
          await tx.preventaSettings.update({
            where: { organizationId },
            data: { allowOutOfStock: datos.allowOutOfStock },
          });
        }
        const allowOutOfStock =
          datos.allowOutOfStock ?? sinStockAntes?.allowOutOfStock ?? true;
        await tx.auditLog.create({
          data: {
            organizationId,
            actorId,
            entityType: "CatalogSettings",
            entityId: organizationId,
            action: antes
              ? "CATALOG_SETTINGS_UPDATED"
              : "CATALOG_SETTINGS_CREATED",
            before: antes
              ? {
                  ...this.serializarConfiguracion(antes),
                  allowOutOfStock: sinStockAntes?.allowOutOfStock ?? true,
                }
              : Prisma.DbNull,
            after: {
              ...this.serializarConfiguracion(guardado),
              allowOutOfStock,
            },
          },
        });
        return {
          exists: true,
          ...this.serializarConfiguracion(guardado),
          allowOutOfStock,
          chatBotHabilitado: await this.iaDelCatalogoHabilitada(organizationId),
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          "Esa dirección ya la usa otra empresa. Elegí otra.",
        );
      throw error;
    }
  }

  async usuarios(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const usuarios = await this.prisma.catalogPortalUser.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: {
        customer: {
          select: {
            name: true,
            groupId: true,
            group: { select: { name: true, active: true } },
          },
        },
      },
    });
    return usuarios.map((usuario) => this.serializarUsuario(usuario));
  }

  async crearUsuario(
    actorId: string,
    organizationId: string,
    datos: UsuarioPortalNuevo,
  ) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const cliente = await this.prisma.customer.findFirst({
      where: { id: datos.customerId, organizationId, active: true },
      select: { id: true },
    });
    if (!cliente)
      throw new BadRequestException("Elegí un cliente activo de la empresa.");
    const email = correoNormalizado(datos.email);
    const name = datos.name.trim();
    if (!name) throw new BadRequestException("Escribí el nombre del usuario.");
    const passwordHash = await hash(datos.password);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const creado = await tx.catalogPortalUser.create({
          data: {
            organizationId,
            customerId: cliente.id,
            name: name.slice(0, 120),
            email,
            passwordHash,
            minimumOrderMinor: minimoDeCompra(datos.minimumOrderMinor),
          },
          include: {
            customer: {
              select: {
                name: true,
                groupId: true,
                group: { select: { name: true, active: true } },
              },
            },
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorId,
            entityType: "CatalogPortalUser",
            entityId: creado.id,
            action: "CATALOG_PORTAL_USER_CREATED",
            after: { email, customerId: cliente.id, name: creado.name },
          },
        });
        return this.serializarUsuario(creado);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException(
          "Ya hay un usuario del portal con ese correo.",
        );
      throw error;
    }
  }

  async cambiarUsuario(
    actorId: string,
    organizationId: string,
    userId: string,
    cambio: CambioUsuarioPortal,
  ) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    const passwordHash = cambio.password
      ? await hash(cambio.password)
      : undefined;
    return this.prisma.$transaction(async (tx) => {
      const antes = await tx.catalogPortalUser.findFirst({
        where: { id: userId, organizationId, deletedAt: null },
      });
      if (!antes)
        throw new NotFoundException("No encontramos ese usuario del portal.");
      const name = cambio.name?.trim();
      if (cambio.name !== undefined && !name)
        throw new BadRequestException("Escribí el nombre del usuario.");
      const actualizado = await tx.catalogPortalUser.update({
        where: { id: antes.id },
        data: {
          ...(name ? { name: name.slice(0, 120) } : {}),
          ...(cambio.active !== undefined ? { active: cambio.active } : {}),
          ...(passwordHash ? { passwordHash } : {}),
          ...(cambio.minimumOrderMinor !== undefined
            ? { minimumOrderMinor: minimoDeCompra(cambio.minimumOrderMinor) }
            : {}),
        },
        include: {
          customer: {
            select: {
              name: true,
              groupId: true,
              group: { select: { name: true, active: true } },
            },
          },
        },
      });
      // Desactivarlo o cambiarle la clave cierra sus sesiones abiertas.
      if (cambio.active === false || passwordHash)
        await tx.catalogPortalSession.updateMany({
          where: { portalUserId: antes.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogPortalUser",
          entityId: antes.id,
          action: "CATALOG_PORTAL_USER_UPDATED",
          before: {
            name: antes.name,
            active: antes.active,
            minimumOrderMinor: antes.minimumOrderMinor?.toString() ?? null,
          },
          after: {
            name: actualizado.name,
            active: actualizado.active,
            minimumOrderMinor:
              actualizado.minimumOrderMinor?.toString() ?? null,
            passwordChanged: Boolean(passwordHash),
          },
        },
      });
      return this.serializarUsuario(actualizado);
    });
  }

  /**
   * Elimina un usuario del catálogo (SISTEMA-216): pierde el acceso y sale de la
   * lista. La fila queda sin sus datos de ingreso, porque los pedidos y mensajes
   * la nombran; la ficha del cliente no se toca. Su correo queda libre.
   */
  async eliminarUsuario(
    actorId: string,
    organizationId: string,
    userId: string,
  ) {
    await this.exigir(actorId, organizationId, ["CATALOGO_ONLINE_MANAGE"]);
    return this.prisma.$transaction(async (tx) => {
      // De a uno: dos clics seguidos no la eliminan dos veces.
      await tx.$queryRaw`SELECT id FROM "CatalogPortalUser" WHERE id=${userId}::uuid AND "organizationId"=${organizationId}::uuid FOR UPDATE`;
      const antes = await tx.catalogPortalUser.findFirst({
        where: { id: userId, organizationId, deletedAt: null },
      });
      if (!antes)
        throw new NotFoundException("No encontramos ese usuario del portal.");
      const ahora = new Date();
      await tx.catalogPortalSession.updateMany({
        where: { portalUserId: antes.id, revokedAt: null },
        data: { revokedAt: ahora },
      });
      await tx.catalogPortalToken.deleteMany({
        where: { portalUserId: antes.id },
      });
      await tx.catalogFavorite.deleteMany({
        where: { portalUserId: antes.id },
      });
      await tx.catalogPortalUser.update({
        where: { id: antes.id },
        data: {
          active: false,
          deletedAt: ahora,
          email: `eliminado-${antes.id}@catalogo.invalid`,
          passwordHash: null,
          googleSub: null,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "CatalogPortalUser",
          entityId: antes.id,
          action: "CATALOG_PORTAL_USER_DELETED",
          before: {
            name: antes.name,
            email: antes.email,
            customerId: antes.customerId,
          },
        },
      });
      return { id: antes.id };
    });
  }

  /**
   * Pedidos del catálogo sin ver (SISTEMA-132, como DRO-12 de la droguería):
   * los que llegaron después de la última vez que el usuario abrió la lista,
   * sin cancelar. Es el numerito del menú; `ultimos` alimenta el aviso de
   * "Llegó un pedido nuevo". La primera consulta de un usuario arranca de cero.
   */
  async pedidosSinVer(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId, ["SALE_READ"]);
    // Sólo avisa los pedidos de sus sucursales (SISTEMA-173).
    const sucursales = await this.sucursalesDelUsuario(actorId, organizationId);
    await this.prisma.catalogPedidosVistos.createMany({
      data: [{ organizationId, userId: actorId, seenUntil: new Date() }],
      skipDuplicates: true,
    });
    const visto = await this.prisma.catalogPedidosVistos.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId, userId: actorId } },
    });
    const nuevos: Prisma.CatalogOrderWhereInput = {
      organizationId,
      branchId: { in: sucursales },
      status: { not: "CANCELLED" as const },
      AND: [
        VISIBLE_PARA_EL_LOCAL,
        {
          OR: [
            { createdAt: { gt: visto.seenUntil } },
            // Pagado online después (SISTEMA-179): para el local llega ahora.
            { payments: { some: { paidAt: { gt: visto.seenUntil } } } },
          ],
        },
      ],
    };
    const [cantidad, ultimos] = await this.prisma.$transaction([
      this.prisma.catalogOrder.count({ where: nuevos }),
      this.prisma.catalogOrder.findMany({
        where: nuevos,
        orderBy: { number: "desc" },
        take: 5,
        select: {
          id: true,
          number: true,
          createdAt: true,
          customer: { select: { name: true } },
        },
      }),
    ]);
    return {
      cantidad,
      vistosHasta: visto.seenUntil.toISOString(),
      ultimos: ultimos.map((p) => ({
        id: p.id,
        number: p.number,
        customerName: p.customer.name,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  }

  /**
   * Abrir la lista marca los pedidos como vistos. Devuelve hasta cuándo los
   * había visto antes, para marcar "Nuevo" lo que llegó después (null: nunca
   * abrió la lista, no se marca nada).
   */
  async marcarPedidosVistos(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId, ["SALE_READ"]);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "userId" FROM "CatalogPedidosVistos" WHERE "organizationId" = ${organizationId}::uuid AND "userId" = ${actorId}::uuid FOR UPDATE`;
      const antes = await tx.catalogPedidosVistos.findUnique({
        where: { organizationId_userId: { organizationId, userId: actorId } },
      });
      const ahora = new Date();
      await tx.catalogPedidosVistos.upsert({
        where: { organizationId_userId: { organizationId, userId: actorId } },
        create: { organizationId, userId: actorId, seenUntil: ahora },
        update: { seenUntil: ahora },
      });
      return {
        anterior: antes?.seenUntil.toISOString() ?? null,
        vistosHasta: ahora.toISOString(),
      };
    });
  }

  /** Qué pedidos ve quien pregunta, con el filtro de la pantalla. */
  private async pedidosQueVe(
    actorId: string,
    organizationId: string,
    filtro: FiltroPedidosCatalogo,
  ): Promise<{ sucursales: string[]; where: Prisma.CatalogOrderWhereInput }> {
    await this.exigir(actorId, organizationId, ["SALE_READ"]);
    // Sólo los pedidos de sus sucursales (SISTEMA-173).
    const sucursales = await this.sucursalesDelUsuario(
      actorId,
      organizationId,
      filtro.sucursal,
    );
    const where: Prisma.CatalogOrderWhereInput = {
      organizationId,
      ...(filtro.pedido ? { id: filtro.pedido } : {}),
      ...(filtro.ids ? { id: { in: [...filtro.ids] } } : {}),
      ...(filtro.busqueda
        ? {
            AND: {
              OR: [
                { customerId: { in: filtro.busqueda.clientes } },
                { id: { in: filtro.busqueda.pedidos } },
              ],
            },
          }
        : {}),
      branchId: { in: sucursales },
      // Con pago online, sólo los pagados (SISTEMA-179).
      ...VISIBLE_PARA_EL_LOCAL,
      ...(filtro.estado ? { status: filtro.estado } : {}),
      ...(filtro.estados ? { status: { in: [...filtro.estados] } } : {}),
      ...(filtro.desde || filtro.hasta
        ? {
            createdAt: {
              ...(filtro.desde ? { gte: inicioDelDia(filtro.desde) } : {}),
              ...(filtro.hasta
                ? {
                    lt: new Date(
                      inicioDelDia(filtro.hasta).getTime() + 86_400_000,
                    ),
                  }
                : {}),
            },
          }
        : {}),
    };
    return { sucursales, where };
  }

  /** Cuántos faltan confirmar en sus sucursales y si entregar baja el stock. */
  async pendientesDelLocal(actorId: string, organizationId: string) {
    const sucursales = await this.sucursalesDelUsuario(actorId, organizationId);
    const [recibidos, ajustes] = await this.prisma.$transaction([
      this.prisma.catalogOrder.count({
        where: {
          organizationId,
          branchId: { in: sucursales },
          status: "RECEIVED",
          ...VISIBLE_PARA_EL_LOCAL,
        },
      }),
      this.prisma.catalogSettings.findUnique({
        where: { organizationId },
        select: { deductStockOnDelivery: true },
      }),
    ]);
    return {
      recibidos,
      descuentaStock: ajustes?.deductStockOnDelivery ?? false,
    };
  }

  /**
   * Para juntarlos con los de preventa (SISTEMA-211): los primeros `tope` del
   * filtro, sin sus renglones, y los totales de todo el filtro. Los de la
   * página que se muestra se piden después por `ids`.
   */
  async indiceDePedidos(
    actorId: string,
    organizationId: string,
    filtro: FiltroPedidosCatalogo,
    tope: number,
  ) {
    const { where } = await this.pedidosQueVe(actorId, organizationId, filtro);
    const [filas, total, vivos] = await this.prisma.$transaction([
      this.prisma.catalogOrder.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { number: "desc" }],
        take: tope,
        select: { id: true, createdAt: true },
      }),
      this.prisma.catalogOrder.count({ where }),
      this.prisma.catalogOrder.aggregate({
        where: {
          AND: [where, { status: { notIn: ["REJECTED", "CANCELLED"] } }],
        },
        _count: true,
        _sum: { totalMinor: true },
      }),
    ]);
    return {
      filas,
      total,
      vivos: vivos._count,
      totalMinor: vivos._sum.totalMinor ?? 0n,
    };
  }

  async pedidos(
    actorId: string,
    organizationId: string,
    filtro: FiltroPedidosCatalogo & {
      /** Página de la lista (SISTEMA-211); sin ella, los últimos 200. */
      pagina?: number;
      porPagina?: number;
    },
  ) {
    const { sucursales, where } = await this.pedidosQueVe(
      actorId,
      organizationId,
      filtro,
    );
    const porPagina = filtro.pagina
      ? (filtro.porPagina ?? 10)
      : (filtro.ids?.length ?? 200);
    const [pedidos, total, recibidos] = await this.prisma.$transaction([
      this.prisma.catalogOrder.findMany({
        where,
        // El número desempata: un pedido no se repite entre dos páginas.
        orderBy: [{ createdAt: "desc" }, { number: "desc" }],
        skip: ((filtro.pagina ?? 1) - 1) * porPagina,
        take: porPagina,
        include: {
          ...pedidoConRenglones,
          customer: { select: { name: true } },
        },
      }),
      this.prisma.catalogOrder.count({ where }),
      this.prisma.catalogOrder.count({
        where: {
          organizationId,
          branchId: { in: sucursales },
          status: "RECEIVED",
          ...VISIBLE_PARA_EL_LOCAL,
        },
      }),
    ]);
    const ajustes = await this.prisma.catalogSettings.findUnique({
      where: { organizationId },
      select: { deductStockOnDelivery: true },
    });
    const pagos = await pagosConPuntos(this.prisma, this.puntos, pedidos);
    return {
      total,
      recibidos,
      descuentaStock: ajustes?.deductStockOnDelivery ?? false,
      items: pedidos.map((pedido) => ({
        ...serializarPedido(pedido, pagos.get(pedido.id)),
        customerId: pedido.customerId,
        customerName: pedido.customer.name,
        branchId: pedido.branchId,
        branchName: pedido.branch.name,
        // Punto de la entrega, para "Ver en el mapa" (SISTEMA-173).
        deliveryLatitude:
          pedido.deliveryLatitude === null
            ? null
            : Number(pedido.deliveryLatitude),
        deliveryLongitude:
          pedido.deliveryLongitude === null
            ? null
            : Number(pedido.deliveryLongitude),
      })),
    };
  }

  async decidir(
    actorId: string,
    organizationId: string,
    orderId: string,
    accion: DecisionPedido,
    datos: {
      expectedStatus: EstadoPedido;
      note?: string;
      factura?: FacturaDelPedido;
      /** Caja en la que está trabajando el equipo que entrega. */
      cashRegisterId?: string;
    },
  ) {
    await this.exigir(actorId, organizationId, ["SALE_MANAGE"]);
    // Un pedido de otra sucursal no existe para ese usuario (SISTEMA-173).
    const deSusSucursales = await this.prisma.catalogOrder.findFirst({
      where: {
        id: orderId,
        organizationId,
        branchId: {
          in: await this.sucursalesDelUsuario(actorId, organizationId),
        },
      },
      select: { id: true },
    });
    if (!deSusSucursales)
      throw new NotFoundException("No encontramos ese pedido.");
    // Con forma de pago, entregar registra la venta (SISTEMA-129): Ventas es
    // la autoridad de precios, stock, caja, cuenta corriente y puntos. El id
    // del pedido es la clave de reintento: entregar dos veces no duplica.
    const saleId =
      accion === "entregar"
        ? await this.ventaDelPedido(
            actorId,
            organizationId,
            orderId,
            datos.expectedStatus,
            datos.factura,
            datos.cashRegisterId,
          )
        : null;
    const resultado = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
      const pedido = await tx.catalogOrder.findFirst({
        where: { id: orderId, organizationId },
      });
      if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
      if (pedido.status !== datos.expectedStatus)
        throw new ConflictException(
          saleId
            ? "El pedido cambió mientras lo mirabas, pero la venta ya quedó registrada: revisala en Ventas."
            : "El pedido cambió mientras lo mirabas. Actualizá y volvé a intentarlo.",
        );
      const estado = siguienteEstado(pedido.status, accion);
      if (!estado)
        throw new ConflictException("Este pedido ya no admite ese cambio.");
      if (datos.factura && accion === "entregar" && !saleId)
        throw new BadRequestException(
          "Este pedido no registra una venta al entregarlo, así que no lleva factura. Hacela desde Ventas.",
        );
      // Cobro online (SISTEMA-179): un pedido que se paga al enviarlo no se
      // confirma hasta que se acredita; uno que esperaba la confirmación
      // (receta o sin stock) pasa a esperar el pago del cliente.
      const online = esFormaOnline(pedido.paymentMethod);
      if (
        online &&
        accion === "confirmar" &&
        pedido.paymentStatus === "ESPERANDO_PAGO"
      )
        throw new ConflictException(
          "El cliente todavía no pagó este pedido. Se confirma cuando se acredite el pago.",
        );
      if (
        online &&
        accion === "confirmar" &&
        pedido.paymentStatus === "REVISAR"
      )
        throw new ConflictException(
          "El cobro online de este pedido está para revisar: resolvelo antes de confirmarlo.",
        );
      const pagoTrasConfirmar =
        online &&
        accion === "confirmar" &&
        pedido.paymentStatus === "ESPERANDO_CONFIRMACION";
      const devolucion =
        accion === "rechazar"
          ? ((await this.cobros?.alCerrarPedido(
              tx,
              pedido,
              actorId,
              `lo rechazó el local${datos.note?.trim() ? `: ${datos.note.trim()}` : "."}`,
            )) ?? null)
          : null;
      const nota = datos.note?.trim() || null;
      const ahora = new Date();
      // La venta ya descontó el stock: no se descuenta otra vez.
      const descontar =
        accion === "entregar" &&
        !saleId &&
        Boolean(
          (
            await tx.catalogSettings.findUnique({
              where: { organizationId },
              select: { deductStockOnDelivery: true },
            })
          )?.deductStockOnDelivery,
        );
      if (descontar) await this.descontarStock(tx, pedido, actorId, ahora);
      // Entregar una transferencia sin «Pago recibido» es decir que se cobró
      // (la gestión lo pregunta antes, SISTEMA-179).
      const cobraLaTransferencia =
        accion === "entregar" &&
        pedido.paymentMethod === PaymentMethod.TRANSFER &&
        !pedido.paymentConfirmedAt;
      const actualizado = await tx.catalogOrder.update({
        where: { id: pedido.id },
        data: {
          status: estado,
          ...(accion === "entregar"
            ? {
                deliveredAt: ahora,
                ...(descontar ? { stockDeductedAt: ahora } : {}),
                ...(cobraLaTransferencia
                  ? { paymentConfirmedAt: ahora, paymentConfirmedById: actorId }
                  : {}),
              }
            : { decidedAt: ahora, decidedById: actorId }),
          ...(accion === "rechazar" ? { decisionNote: nota } : {}),
          ...(pagoTrasConfirmar ? { paymentStatus: "ESPERANDO_PAGO" } : {}),
        },
        include: {
          ...pedidoConRenglones,
          customer: { select: { name: true } },
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          branchId: pedido.branchId,
          actorId,
          entityType: "CatalogOrder",
          entityId: pedido.id,
          action: `CATALOG_ORDER_${estado}`,
          before: { status: pedido.status },
          after: {
            status: estado,
            note: nota,
            stockDeducted: descontar,
            ...(saleId ? { saleId, paymentMethod: pedido.paymentMethod } : {}),
            ...(cobraLaTransferencia ? { paymentConfirmed: true } : {}),
            ...(pagoTrasConfirmar ? { paymentStatus: "ESPERANDO_PAGO" } : {}),
            ...(devolucion ? { devolucionOnline: devolucion } : {}),
          },
        },
      });
      return {
        pedido: {
          ...serializarPedido(
            actualizado,
            (await pagosConPuntos(tx, this.puntos, [actualizado])).get(
              actualizado.id,
            ),
          ),
          customerId: actualizado.customerId,
          customerName: actualizado.customer.name,
          branchName: actualizado.branch.name,
        },
        devolucion,
      };
    });
    // La devolución se pide con la transacción cerrada; si no contesta, la
    // reintenta el worker.
    if (resultado.devolucion)
      await this.cobros?.procesarDevolucionSinFallar(resultado.devolucion);
    return resultado.pedido;
  }

  /**
   * Cobro online «para revisar» de un pedido (SISTEMA-182): lo guardado y lo
   * que dice hoy el proveedor, para resolverlo con lo que se ve en la cuenta.
   */
  async revisionDelCobro(
    actorId: string,
    organizationId: string,
    orderId: string,
  ) {
    await this.exigir(actorId, organizationId, ["SALE_MANAGE"]);
    const sucursales = await this.sucursalesDelUsuario(actorId, organizationId);
    const pedido = await this.prisma.catalogOrder.findFirst({
      where: { id: orderId, organizationId, branchId: { in: sucursales } },
      select: { id: true },
    });
    if (!pedido || !this.cobros)
      throw new NotFoundException("No encontramos ese pedido.");
    return this.cobros.consultarRevision(organizationId, pedido.id);
  }

  /**
   * «Resolver revisión» (SISTEMA-182): la farmacia revisó en su cuenta el
   * cobro que quedó para revisar y dice si se cobró o no. Antes no había
   * salida: el pedido quedaba trabado y la cuenta no se podía cambiar.
   */
  async resolverRevision(
    actorId: string,
    organizationId: string,
    orderId: string,
    resultado: "COBRADO" | "NO_COBRADO",
  ) {
    await this.exigir(actorId, organizationId, ["SALE_MANAGE"]);
    const sucursales = await this.sucursalesDelUsuario(actorId, organizationId);
    const cobros = this.cobros;
    if (!cobros) throw new NotFoundException("No encontramos ese pedido.");
    const resultadoDeLaTx = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
      const pedido = await tx.catalogOrder.findFirst({
        where: { id: orderId, organizationId, branchId: { in: sucursales } },
        select: { id: true, paymentStatus: true },
      });
      if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
      if (pedido.paymentStatus !== "REVISAR")
        throw new ConflictException(
          "Este pedido ya no tiene un cobro para revisar. Actualizá la pantalla.",
        );
      const devolucion = await cobros.resolverRevision(tx, {
        organizationId,
        orderId,
        actorId,
        resultado,
      });
      const actualizado = await tx.catalogOrder.findUniqueOrThrow({
        where: { id: orderId },
        include: {
          ...pedidoConRenglones,
          customer: { select: { name: true } },
        },
      });
      return {
        pedido: {
          ...serializarPedido(
            actualizado,
            (await pagosConPuntos(tx, this.puntos, [actualizado])).get(
              actualizado.id,
            ),
          ),
          customerId: actualizado.customerId,
          customerName: actualizado.customer.name,
          branchName: actualizado.branch.name,
        },
        devolucion,
      };
    });
    if (resultadoDeLaTx.devolucion)
      await cobros.procesarDevolucionSinFallar(resultadoDeLaTx.devolucion);
    return resultadoDeLaTx.pedido;
  }

  /**
   * «Pago recibido» de un pedido por transferencia (SISTEMA-179): la farmacia
   * controló que la plata llegó. Marcarlo otra vez no cambia nada.
   */
  async marcarPagoRecibido(
    actorId: string,
    organizationId: string,
    orderId: string,
    expectedStatus: EstadoPedido,
    /** En qué cuenta llegó (su lugar en la lista), si la farmacia la elige. */
    posicion?: number,
  ) {
    await this.exigir(actorId, organizationId, ["SALE_MANAGE"]);
    const sucursales = await this.sucursalesDelUsuario(actorId, organizationId);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "CatalogOrder" WHERE id = ${orderId}::uuid FOR UPDATE`;
      const pedido = await tx.catalogOrder.findFirst({
        where: { id: orderId, organizationId, branchId: { in: sucursales } },
      });
      if (!pedido) throw new NotFoundException("No encontramos ese pedido.");
      if (pedido.status !== expectedStatus)
        throw new ConflictException(
          "El pedido cambió mientras lo mirabas. Actualizá y volvé a intentarlo.",
        );
      if (pedido.paymentMethod !== PaymentMethod.TRANSFER)
        throw new BadRequestException(
          "Sólo los pedidos por transferencia se marcan como pagados acá.",
        );
      if (pedido.status === "REJECTED" || pedido.status === "CANCELLED")
        throw new ConflictException(
          "El pedido está rechazado o cancelado: no se marca el pago.",
        );
      if (!pedido.paymentConfirmedAt) {
        const ahora = new Date();
        // En qué cuenta llegó (SISTEMA-179): la que elige la farmacia, la
        // que indicó el cliente o, si hay una sola, ésa. Con varias y sin
        // indicar, hay que elegirla.
        const cuentas = await cuentasDeTransferencia(tx, organizationId);
        const elegida =
          posicion !== undefined || !pedido.transferAccount
            ? cuentaElegida(cuentas, posicion)
            : null;
        if (!pedido.transferAccount && !elegida && cuentas.length > 1)
          throw new BadRequestException(
            "Elegí en qué cuenta te llegó la transferencia.",
          );
        await tx.catalogOrder.update({
          where: { id: pedido.id },
          data: {
            paymentConfirmedAt: ahora,
            paymentConfirmedById: actorId,
            ...(elegida ? { transferAccount: fotoDeCuenta(elegida) } : {}),
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            branchId: pedido.branchId,
            actorId,
            entityType: "CatalogOrder",
            entityId: pedido.id,
            action: "CATALOG_ORDER_PAYMENT_RECEIVED",
            before: { paymentConfirmedAt: null },
            after: {
              paymentMethod: pedido.paymentMethod,
              paymentConfirmedAt: ahora.toISOString(),
              ...(elegida ? { cuenta: fotoDeCuenta(elegida) } : {}),
            },
          },
        });
      }
      const actualizado = await tx.catalogOrder.findUniqueOrThrow({
        where: { id: pedido.id },
        include: {
          ...pedidoConRenglones,
          customer: { select: { name: true } },
        },
      });
      return {
        ...serializarPedido(
          actualizado,
          (await pagosConPuntos(tx, this.puntos, [actualizado])).get(
            actualizado.id,
          ),
        ),
        customerId: actualizado.customerId,
        customerName: actualizado.customer.name,
        branchName: actualizado.branch.name,
      };
    });
  }

  /**
   * Las cuentas para transferir de la farmacia, para elegir en cuál llegó un
   * pago (SISTEMA-179). Las ve quien ve los pedidos.
   */
  async reservasParaVentas(
    actorId: string,
    organizationId: string,
    branchId: string,
    productIds: readonly string[],
  ) {
    await this.exigir(actorId, organizationId, ["SALE_READ"]);
    const sucursales = await this.sucursalesDelUsuario(actorId, organizationId);
    if (!sucursales.includes(branchId) || !productIds.length)
      return { reservas: [] };
    const items = await this.prisma.catalogOrderItem.findMany({
      where: {
        productId: { in: [...productIds] },
        order: { organizationId, branchId, ...PEDIDO_CON_RESERVA },
      },
      select: {
        productId: true,
        productName: true,
        quantity: true,
        order: { select: { number: true } },
      },
    });
    const porProducto = new Map<
      string,
      { productId: string; nombre: string; unidades: number; pedidos: number[] }
    >();
    for (const item of items) {
      const actual = porProducto.get(item.productId) ?? {
        productId: item.productId,
        nombre: item.productName,
        unidades: 0,
        pedidos: [],
      };
      actual.unidades += item.quantity;
      if (!actual.pedidos.includes(item.order.number))
        actual.pedidos.push(item.order.number);
      porProducto.set(item.productId, actual);
    }
    return { reservas: [...porProducto.values()] };
  }

  /**
   * Las cuentas para transferir de la farmacia, para elegir en cuál llegó un
   * pago (SISTEMA-179). Las ve quien ve los pedidos.
   */
  async cuentasParaPedidos(actorId: string, organizationId: string) {
    await this.exigir(actorId, organizationId, ["SALE_READ"]);
    return cuentasDeTransferencia(this.prisma, organizationId);
  }

  /** Un comprobante de transferencia del pedido, para verlo o bajarlo (SISTEMA-179). */
  async comprobante(
    actorId: string,
    organizationId: string,
    orderId: string,
    receiptId: string,
  ) {
    await this.exigir(actorId, organizationId, ["SALE_READ"]);
    const comprobante = await this.prisma.catalogOrderReceipt.findFirst({
      where: {
        id: receiptId,
        orderId,
        organizationId,
        order: {
          branchId: {
            in: await this.sucursalesDelUsuario(actorId, organizationId),
          },
        },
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

  /** El cobro online acreditado y sin usar del pedido, o el motivo para no entregarlo. */
  private async cobroAcreditado(pedido: {
    id: string;
    paymentStatus: string | null;
  }) {
    if (pedido.paymentStatus !== "PAGADO")
      throw new ConflictException(
        pedido.paymentStatus === "REVISAR"
          ? "El cobro online de este pedido está para revisar: resolvelo antes de entregarlo."
          : "El cliente todavía no pagó este pedido online. Esperá la acreditación o rechazalo.",
      );
    const cobro = await this.prisma.catalogPayment.findFirst({
      where: { orderId: pedido.id, status: "PAGADO", saleId: null },
    });
    if (!cobro)
      throw new ConflictException(
        "No encontramos el cobro acreditado de este pedido. Actualizá y volvé a intentarlo.",
      );
    return cobro;
  }

  /**
   * Venta de un pedido con forma de pago (SISTEMA-129), con los precios del
   * pedido (si la lista bajó, el de hoy) y sus ofertas, los puntos apartados
   * como descuento y el cobro en la caja abierta de la sucursal o, sin caja,
   * en Cobros pendientes. Null si el pedido es de antes (sin forma de pago).
   */
  private async ventaDelPedido(
    actorId: string,
    organizationId: string,
    orderId: string,
    estadoEsperado: EstadoPedido,
    factura?: FacturaDelPedido,
    cajaDelEquipo?: string,
  ): Promise<string | null> {
    const pedido = await this.prisma.catalogOrder.findFirst({
      where: { id: orderId, organizationId },
      include: {
        items: true,
        customer: { select: { name: true, creditEnabled: true } },
      },
    });
    if (
      !pedido?.paymentMethod ||
      pedido.status !== estadoEsperado ||
      !siguienteEstado(pedido.status, "entregar")
    )
      return null;
    // Sin Ventas (comandos de servidor) se entrega como antes.
    if (!this.sales) return null;
    const metodo = pedido.paymentMethod;
    // Pagado online (SISTEMA-179): se vende al precio pagado y con ese cobro.
    const cobroOnline = esFormaOnline(metodo)
      ? await this.cobroAcreditado(pedido)
      : null;
    if (metodo === PaymentMethod.ACCOUNT && !pedido.customer.creditEnabled)
      throw new BadRequestException(
        `${pedido.customer.name} no tiene cuenta corriente habilitada: habilitásela en Cuentas corrientes para entregar este pedido.`,
      );
    const listas = await listasDelCliente(
      this.prisma,
      organizationId,
      pedido.priceListId,
    );
    const precios = await this.prisma.productPrice.findMany({
      where: {
        productId: { in: pedido.items.map((i) => i.productId) },
        priceListId: {
          in: [listas.elegida, listas.respaldo, listas.general].filter(
            (id): id is string => Boolean(id),
          ),
        },
      },
      select: { productId: true, priceListId: true, amountMinor: true },
    });
    let subtotal = 0n;
    // Descuento inmediato de un convenio ya cobrado: se reparte entre los
    // renglones que participaron, así la venta suma lo mismo que el cobro.
    const participan = new Set(
      leerParticipantes(cobroOnline?.benefit) ??
        pedido.items.map((i) => i.productId),
    );
    const delConvenio = cobroOnline
      ? repartirDescuentoDelConvenio(
          pedido.items.map((item) => ({
            netoMinor: item.totalMinor,
            participa: participan.has(item.productId),
          })),
          cobroOnline.benefitDiscountMinor,
        )
      : [];
    const items = pedido.items.map((item, indice) => {
      const listado = precioEnListas(
        precios.filter((p) => p.productId === item.productId),
        listas,
      );
      if (listado === null && !cobroOnline)
        throw new BadRequestException(
          `${item.productName} ya no tiene precio. Cargalo para entregar el pedido.`,
        );
      const hoy = listado ?? item.unitPriceMinor;
      // Ya pagado: el precio del pedido, sin el ajuste de «si bajó, el de hoy».
      const especial = cobroOnline
        ? item.unitPriceMinor === hoy
          ? undefined
          : item.unitPriceMinor
        : precioParaLaVenta(item.unitPriceMinor, hoy);
      const unit = especial ?? hoy;
      const discount = cobroOnline
        ? item.discountMinor + (delConvenio[indice] ?? 0n)
        : descuentoParaLaVenta(item.discountMinor, unit, item.quantity);
      subtotal += unit * BigInt(item.quantity) - discount;
      return {
        productId: item.productId,
        quantity: item.quantity,
        expectedUnitPriceMinor: hoy.toString(),
        ...(especial !== undefined
          ? { requestedUnitPriceMinor: Number(especial) }
          : {}),
        discountMinor: Number(discount),
        // La oferta ya está en el descuento del pedido: no se aplica dos veces.
        skipOffers: true,
      };
    });
    // Puntos apartados: se usan los que todavía se pueden (si el programa
    // se pausó o el saldo bajó, los que alcancen).
    const { puntos, descuentoMinor: descuento } = await puntosDelPedido(
      this.prisma,
      this.puntos,
      pedido,
      // Los puntos se calculan sobre lo mismo que al cobrar: sin el convenio.
      subtotal + (cobroOnline?.benefitDiscountMinor ?? 0n),
    );
    // Lo cobrado online tiene que ser exactamente la venta: si cambió algo
    // (por ejemplo, el saldo de puntos), no se vende distinto en silencio.
    if (cobroOnline && subtotal - descuento !== cobroOnline.amountMinor)
      throw new ConflictException(
        `El total del pedido (${pesosDeCentavos(subtotal - descuento)}) ya no coincide con lo que pagó el cliente (${pesosDeCentavos(cobroOnline.amountMinor)}), probablemente por los puntos. Rechazá el pedido para devolverle el pago o revisalo con el cliente.`,
      );
    const caja =
      metodo === PaymentMethod.ACCOUNT
        ? undefined
        : await this.cajaAbierta(pedido.branchId, actorId, cajaDelEquipo);
    const venta = await this.sales.completeFromCatalog(
      actorId,
      organizationId,
      pedido.branchId,
      {
        clientOperationId: pedido.id,
        customerId: pedido.customerId,
        priceListId: pedido.priceListId,
        items,
        payments: [
          cobroOnline
            ? {
                // En caja entra por donde está la plata: Mercado Pago o, con
                // otro procesador (MODO), tarjetas a acreditar.
                method:
                  cobroOnline.provider === "MERCADO_PAGO"
                    ? PaymentMethod.MERCADO_PAGO
                    : PaymentMethod.CARD,
                amountMinor: Number(cobroOnline.amountMinor),
                catalogPaymentId: cobroOnline.id,
              }
            : {
                // MODO siempre trae su cobro: no llega acá.
                method: metodo === "MODO" ? PaymentMethod.CARD : metodo,
                amountMinor: Number(subtotal - descuento),
              },
        ],
        catalogOrderId: pedido.id,
        ...(puntos ? { pointsToRedeem: puntos } : {}),
        factura,
      },
      caja,
    );
    return venta.id;
  }

  /** Con qué se puede facturar el pedido al entregarlo (SISTEMA-207). */
  async facturacionDelPedido(
    actorId: string,
    organizationId: string,
    orderId: string,
  ) {
    await this.exigir(actorId, organizationId, ["SALE_MANAGE"]);
    const pedido = await this.prisma.catalogOrder.findFirst({
      where: {
        id: orderId,
        organizationId,
        branchId: {
          in: await this.sucursalesDelUsuario(actorId, organizationId),
        },
      },
      select: { branchId: true, customerId: true, paymentMethod: true },
    });
    if (!pedido || !this.sales)
      throw new NotFoundException("No encontramos ese pedido.");
    return this.sales.facturacionDelPedido(
      organizationId,
      pedido.branchId,
      pedido.customerId,
      pedido.paymentMethod !== PaymentMethod.ACCOUNT &&
        !(await this.cajaAbierta(pedido.branchId, actorId)),
    );
  }

  /**
   * Caja abierta de la sucursal para el cobro: la que eligió el equipo, como en
   * Ventas; si no, la última que abrió quien entrega (puede tener varias) o la
   * última de la sucursal. Sin caja abierta, el cobro queda pendiente.
   */
  private async cajaAbierta(
    branchId: string,
    actorId: string,
    cajaDelEquipo?: string,
  ) {
    const cajas = await this.prisma.cashRegister.findMany({
      where: { branchId, active: true },
      select: { id: true },
    });
    const abiertas = await this.prisma.cashSession.findMany({
      where: {
        cashRegisterId: { in: cajas.map((c) => c.id) },
        closedAt: null,
      },
      orderBy: { openedAt: "desc" },
      select: { id: true, cashRegisterId: true, openedById: true },
    });
    return (
      abiertas.find((sesion) => sesion.cashRegisterId === cajaDelEquipo) ??
      abiertas.find((sesion) => sesion.openedById === actorId) ??
      abiertas[0]
    )?.id;
  }

  /**
   * Descuenta el stock de un pedido al entregarlo (si la farmacia lo eligió).
   * Mismas reglas que Ventas: primero lo que vence antes, nunca un lote
   * vencido ni stock negativo. Si falta algo, no se entrega nada.
   */
  private async descontarStock(
    tx: Prisma.TransactionClient,
    pedido: { id: string; organizationId: string; branchId: string },
    actorId: string,
    ahora: Date,
  ) {
    const renglones = await tx.catalogOrderItem.findMany({
      where: { orderId: pedido.id },
      orderBy: { productId: "asc" },
    });
    for (const renglon of renglones) {
      // Los lotes quedan bloqueados hasta terminar: nadie vende lo mismo a la vez.
      await tx.$queryRaw`SELECT id FROM "ProductLot" WHERE "organizationId" = ${pedido.organizationId}::uuid AND "branchId" = ${pedido.branchId}::uuid AND "productId" = ${renglon.productId}::uuid FOR UPDATE`;
      const lotes = await tx.productLot.findMany({
        where: {
          organizationId: pedido.organizationId,
          branchId: pedido.branchId,
          productId: renglon.productId,
          quantity: { gt: 0 },
        },
        select: { id: true, quantity: true, expiresAt: true },
      });
      const { salidas, faltante } = repartirEntrega(
        lotes,
        renglon.quantity,
        ahora,
      );
      if (faltante > 0)
        throw new ConflictException(
          `No hay stock suficiente de ${renglon.productName} para entregarlo: faltan ${faltante}. Cargá el stock o apagá "Descontar stock al entregar".`,
        );
      for (const salida of salidas) {
        await tx.productLot.update({
          where: { id: salida.lotId },
          data: { quantity: { decrement: salida.quantity } },
        });
        await tx.inventoryMovement.create({
          data: {
            organizationId: pedido.organizationId,
            branchId: pedido.branchId,
            productId: renglon.productId,
            lotId: salida.lotId,
            type: "ADJUSTMENT_OUT",
            quantity: -salida.quantity,
            actorId,
            occurredAt: ahora,
            referenceType: "CATALOG_ORDER",
            referenceId: pedido.id,
          },
        });
      }
    }
  }

  private async cortesNuevos(
    organizationId: string,
    datos: Pick<ConfiguracionCatalogo, "stockLowMax" | "stockMediumMax">,
  ) {
    const guardados = await this.prisma.catalogSettings.findUnique({
      where: { organizationId },
      select: { stockLowMax: true, stockMediumMax: true },
    });
    return cortesDeStock(
      datos.stockLowMax ??
        guardados?.stockLowMax ??
        CORTES_STOCK_INICIALES.bajoHasta,
      datos.stockMediumMax ??
        guardados?.stockMediumMax ??
        CORTES_STOCK_INICIALES.medioHasta,
    );
  }

  private serializarConfiguracion(
    valor: Prisma.CatalogSettingsGetPayload<object>,
  ) {
    return {
      slug: valor.slug,
      branchId: valor.branchId,
      published: valor.published,
      displayName: valor.displayName,
      requireLogin: valor.requireLogin,
      showPricesPublic: valor.showPricesPublic,
      showOutOfStock: valor.showOutOfStock,
      priceListId: valor.priceListId,
      pickupEnabled: valor.pickupEnabled,
      deliveryEnabled: valor.deliveryEnabled,
      deductStockOnDelivery: valor.deductStockOnDelivery,
      announcements: valor.announcements,
      announcementSpacing: valor.announcementSpacing,
      minimumOrderMinor: valor.minimumOrderMinor?.toString() ?? null,
      minimumOrderScope: valor.minimumOrderScope,
      showPrescription: valor.showPrescription,
      prescriptionDelivery: valor.prescriptionDelivery,
      productListEnabled: valor.productListEnabled,
      stockLevelsEnabled: valor.stockLevelsEnabled,
      stockLowMax: valor.stockLowMax,
      stockMediumMax: valor.stockMediumMax,
      selfSignupEnabled: valor.selfSignupEnabled,
      ...opcionesDelServidor(),
      chatEnabled: valor.chatEnabled,
      chatBubble: valor.chatBubble,
      chatGreeting: valor.chatGreeting,
      chatQuickReplies: valor.chatQuickReplies,
      chatHours: horarioGuardado(valor.chatHours),
      chatHolidays: feriadosGuardados(valor.chatHolidays),
      chatBotEnabled: valor.chatBotEnabled,
      chatBotMode: valor.chatBotMode,
      chatBotStaffSilenceMinutes: valor.chatBotStaffSilenceMinutes,
      chatRetentionDays: valor.chatRetentionDays,
      // Si el servidor tiene IA configurada (sólo se informa, no se elige acá).
      chatBotAi: configuracionIa() !== null,
      whatsappPhone: valor.whatsappPhone,
      updatedAt: valor.updatedAt.toISOString(),
    };
  }

  private serializarUsuario(
    usuario: Prisma.CatalogPortalUserGetPayload<{
      include: {
        customer: {
          select: {
            name: true;
            groupId: true;
            group: { select: { name: true; active: true } };
          };
        };
      };
    }>,
  ) {
    return {
      id: usuario.id,
      name: usuario.name,
      email: usuario.email,
      customerId: usuario.customerId,
      customerName: usuario.customer.name,
      // Grupo del cliente (SISTEMA-127); dado de baja, sin grupo.
      groupId: usuario.customer.group?.active ? usuario.customer.groupId : null,
      groupName: usuario.customer.group?.active
        ? usuario.customer.group.name
        : null,
      active: usuario.active,
      minimumOrderMinor: usuario.minimumOrderMinor?.toString() ?? null,
      lastLoginAt: usuario.lastLoginAt?.toISOString() ?? null,
      createdAt: usuario.createdAt.toISOString(),
      // Cómo se creó y si entra con Google (SISTEMA-172).
      signupSource: usuario.signupSource,
      google: usuario.googleSub !== null,
      tienePassword: usuario.passwordHash !== null,
    };
  }

  /** Público para reutilizarlo en los banners (SISTEMA-124). */
  async exigir(
    actorId: string,
    organizationId: string,
    alguno: readonly string[],
  ) {
    // Módulo aparte (SISTEMA-107): lo habilita el panel de plataforma.
    const organizacion = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { catalogEnabled: true },
    });
    if (!organizacion?.catalogEnabled)
      throw new ForbiddenException(
        "La tienda online no está habilitada para esta empresa.",
      );
    const membership = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      include: {
        roles: {
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
      },
    });
    if (
      !membership?.active ||
      !membership.roles.some(({ role }) =>
        role.permissions.some(({ permission }) =>
          alguno.includes(permission.code),
        ),
      )
    )
      throw new ForbiddenException(
        "No tenés permiso para esta operación. Pedíselo al dueño de la empresa.",
      );
  }

  /**
   * Sucursales activas asignadas al usuario (SISTEMA-173): ve los pedidos y
   * los mensajes del catálogo, y recibe sus avisos, sólo de ésas. Con
   * `filtro`, sólo esa (si es suya; si no, ninguna).
   */
  async sucursalesDelUsuario(
    actorId: string,
    organizationId: string,
    filtro?: string,
  ): Promise<string[]> {
    const [asignadas, deLaFarmacia, todas] = await Promise.all([
      this.prisma.userBranch.findMany({
        where: {
          userId: actorId,
          branch: { organizationId, active: true, deletedAt: null },
        },
        select: { branchId: true },
      }),
      this.prisma.branch.findMany({
        where: { organizationId, active: true, deletedAt: null },
        select: { id: true },
      }),
      this.tienePermiso(actorId, organizationId, PERMISO_TODAS_LAS_SUCURSALES),
    ]);
    return sucursalesQueVe({
      todas,
      deLaFarmacia: deLaFarmacia.map((b) => b.id),
      asignadas: asignadas.map((a) => a.branchId),
      actual: sucursalActual(),
      filtro,
    });
  }

  /** Si el usuario activo de la farmacia tiene ese permiso. */
  async tienePermiso(actorId: string, organizationId: string, codigo: string) {
    const miembro = await this.prisma.userOrganization.findFirst({
      where: {
        userId: actorId,
        organizationId,
        active: true,
        roles: {
          some: {
            role: { permissions: { some: { permission: { code: codigo } } } },
          },
        },
      },
      select: { id: true },
    });
    return miembro !== null;
  }
}

/** Campos del chat (DRO-39) que llegan; los que no llegan quedan como estaban. */
/**
 * Lo que el servidor tiene configurado para el registro (SISTEMA-172): sólo se
 * informa en Configuración, no se elige ahí.
 */
function opcionesDelServidor() {
  return {
    correoConfigurado: configuracionCorreo() !== null,
    googleConfigurado: googleClientId() !== null,
  };
}

function chatNuevo(datos: ConfiguracionCatalogo) {
  return {
    ...(datos.chatEnabled !== undefined
      ? { chatEnabled: datos.chatEnabled }
      : {}),
    ...(datos.chatBubble !== undefined
      ? { chatBubble: burbujaDelChat(datos.chatBubble) }
      : {}),
    ...(datos.chatGreeting !== undefined
      ? { chatGreeting: saludoDelChat(datos.chatGreeting) }
      : {}),
    ...(datos.chatQuickReplies !== undefined
      ? { chatQuickReplies: consultasDelChat(datos.chatQuickReplies) }
      : {}),
    ...(datos.chatHours !== undefined
      ? { chatHours: horarioDelChat(datos.chatHours) }
      : {}),
    ...(datos.chatHolidays !== undefined
      ? {
          chatHolidays: feriadosDelChat(
            datos.chatHolidays,
            momentoArgentino(new Date()).fecha,
          ),
        }
      : {}),
    ...(datos.chatBotEnabled !== undefined
      ? { chatBotEnabled: datos.chatBotEnabled }
      : {}),
    ...(datos.chatBotMode !== undefined
      ? { chatBotMode: modoDelAsistente(datos.chatBotMode) }
      : {}),
    ...(datos.chatBotStaffSilenceMinutes !== undefined
      ? {
          chatBotStaffSilenceMinutes: Math.min(
            1440,
            Math.max(0, Math.trunc(datos.chatBotStaffSilenceMinutes)),
          ),
        }
      : {}),
    ...(datos.chatRetentionDays !== undefined
      ? {
          chatRetentionDays: DIAS_DE_MENSAJES.includes(
            datos.chatRetentionDays ?? 0,
          )
            ? datos.chatRetentionDays
            : null,
        }
      : {}),
    ...(datos.whatsappPhone !== undefined
      ? { whatsappPhone: telefonoDeWhatsapp(datos.whatsappPhone) }
      : {}),
  };
}

function modoDelAsistente(modo: string): ModoAsistente {
  if (!MODOS_ASISTENTE.includes(modo as ModoAsistente))
    throw new BadRequestException(
      "Elegí cuándo contesta el asistente: fuera de horario o siempre.",
    );
  return modo as ModoAsistente;
}
