import { apiFetch } from "./api-fetch";
import type {
  Convenio,
  ConvenioParaGuardar,
  TipoDeConvenio,
} from "./catalogo-convenios";
import type { PedidoQueLlego } from "./pedidos-catalogo-sin-ver";
import type { EstadoPagoPedido, PagoOnline } from "./cobro-online";
import type { ReservaDelCatalogo } from "./reservas-catalogo";
import type {
  BaseDisenoCatalogo,
  ContactoDelCatalogo,
  DisenoCatalogo,
  DisenoGuardado,
  TipoDeContacto,
} from "@gestion/contracts";
import type { FacturaDelPedido } from "@gestion/contracts";

/**
 * Catálogo online (SISTEMA-107): llamadas de la gestión (con la sesión de la
 * farmacia) y del catálogo público (con la cookie del portal).
 */

const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export type EstadoPedido =
  "RECEIVED" | "CONFIRMED" | "REJECTED" | "DELIVERED" | "CANCELLED";
export type DecisionPedido = "confirmar" | "rechazar" | "entregar";
export type Entrega = "PICKUP" | "DELIVERY";

export type ConfiguracionCatalogo = {
  exists: boolean;
  slug: string;
  branchId: string;
  published: boolean;
  displayName: string;
  requireLogin: boolean;
  /** Cualquiera se puede crear un usuario, con correo o Google (SISTEMA-172). */
  selfSignupEnabled: boolean;
  /** El servidor tiene SMTP para los correos del registro (sólo se informa). */
  correoConfigurado?: boolean;
  /** El servidor tiene el ID de cliente de Google (sólo se informa). */
  googleConfigurado?: boolean;
  showPricesPublic: boolean;
  /** Publicar los medicamentos bajo receta (SISTEMA-127). */
  showPrescription: boolean;
  /** Los bajo receta se pueden enviar; si no, sólo retiro (SISTEMA-127). */
  prescriptionDelivery: boolean;
  /** Módulo Productos del catálogo (SISTEMA-133): lista y favoritos. */
  productListEnabled: boolean;
  /** Semáforo de stock, con su propio interruptor (SISTEMA-133). */
  stockLevelsEnabled: boolean;
  /**
   * Semáforo de stock del catálogo (SISTEMA-133): hasta cuántas unidades el
   * cliente ve "Bajo" y hasta cuántas "Medio"; más, "Alto".
   */
  stockLowMax: number;
  stockMediumMax: number;
  showOutOfStock: boolean;
  priceListId: string | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  deductStockOnDelivery: boolean;
  /** Se puede pedir más de lo que hay (SISTEMA-127): el ajuste de la preventa. */
  allowOutOfStock: boolean;
  /** Franjas de aviso arriba del catálogo, en cinta corrida (SISTEMA-124). */
  announcements: string[];
  /** Espacio entre los avisos de la cinta (SISTEMA-124). */
  announcementSpacing: SeparacionAvisos;
  /** Pedido mínimo en centavos, sobre el total a pagar; null, sin mínimo. */
  minimumOrderMinor: string | null;
  /** A qué pedidos aplica el mínimo (SISTEMA-125): todos o sólo envío a domicilio. */
  minimumOrderScope: AlcanceMinimo;
  /**
   * Chat del catálogo (SISTEMA-135): el cliente con usuario escribe desde el
   * catálogo y la farmacia contesta desde Mensajes.
   */
  chatEnabled: boolean;
  chatBubble: string;
  chatGreeting: string;
  /** Hasta 4 consultas rápidas. */
  chatQuickReplies: string[];
  /** Horario de atención; vacío, sin horario. */
  chatHours: FranjaHorario[];
  /** Días especiales que carga la farmacia (cerrado o con horario especial). */
  chatHolidays: DiaEspecial[];
  /** Asistente automático del chat: prendido y cuándo contesta. */
  chatBotEnabled: boolean;
  chatBotMode: ModoAsistente;
  /** Con "siempre": minutos que se calla si escribe el equipo; 0 = no se calla. */
  chatBotStaffSilenceMinutes: number;
  /** Días que se guardan los mensajes del chat; null = nunca (SISTEMA-137). */
  chatRetentionDays: number | null;
  /** El servidor tiene IA para entender mejor (sólo se informa). */
  chatBotAi: boolean;
  /**
   * El superadmin habilitó la IA del catálogo: sin eso el asistente no
   * contesta aunque esté prendido. Sólo se informa.
   */
  chatBotHabilitado?: boolean;
  /** WhatsApp con código de país: link secundario en la ventanita. */
  whatsappPhone: string | null;
  updatedAt: string | null;
};

/** Cuándo contesta el asistente del chat. */
export type ModoAsistente = "FUERA_DE_HORARIO" | "SIEMPRE";

/** Una franja del horario del chat: día (0 = domingo) y horas "HH:MM". */
export type FranjaHorario = { day: number; from: string; to: string };

/** Cómo se atiende un día especial. */
export type ModoFeriado = "cerrado" | "especial";
export type DiaEspecial = {
  /** "YYYY-MM-DD". */
  date: string;
  /** Motivo opcional ("Inventario"); vacío, sin motivo. */
  name: string;
  mode: ModoFeriado;
  /** Con horario especial, una o dos franjas. */
  hours: { from: string; to: string }[];
};

/** ALL: todo pedido; DELIVERY: sólo envío a domicilio (el retiro no tiene mínimo). */
export type AlcanceMinimo = "ALL" | "DELIVERY";

/**
 * Lo que se manda al guardar la configuración. Los avisos son opcionales:
 * sin el campo, la API no los cambia (los maneja la pestaña Vitrina).
 */
export type ConfiguracionParaGuardar = Omit<
  ConfiguracionCatalogo,
  | "exists"
  | "updatedAt"
  | "announcements"
  | "announcementSpacing"
  | "minimumOrderMinor"
  | "minimumOrderScope"
  | "productListEnabled"
  | "stockLevelsEnabled"
  | "stockLowMax"
  | "stockMediumMax"
  | "chatEnabled"
  | "chatBubble"
  | "chatGreeting"
  | "chatQuickReplies"
  | "chatHours"
  | "chatHolidays"
  | "chatBotEnabled"
  | "chatBotMode"
  | "chatBotStaffSilenceMinutes"
  | "chatRetentionDays"
  | "chatBotAi"
  | "chatBotHabilitado"
  | "whatsappPhone"
  | "correoConfigurado"
  | "googleConfigurado"
  | "selfSignupEnabled"
> & {
  /** Sin el campo, el registro desde el catálogo no cambia (SISTEMA-172). */
  selfSignupEnabled?: boolean;
  announcements?: string[];
  announcementSpacing?: SeparacionAvisos;
  /** Sin el campo, el pedido mínimo no cambia. */
  minimumOrderMinor?: string | null;
  minimumOrderScope?: AlcanceMinimo;
  /** Sin los campos, la lista de Productos y el semáforo no cambian (SISTEMA-133). */
  productListEnabled?: boolean;
  stockLevelsEnabled?: boolean;
  /** Sin los campos, el chat no cambia. */
  chatEnabled?: boolean;
  chatBubble?: string;
  chatGreeting?: string;
  chatQuickReplies?: string[];
  chatHours?: FranjaHorario[];
  chatHolidays?: DiaEspecial[];
  chatBotEnabled?: boolean;
  chatBotMode?: ModoAsistente;
  chatBotStaffSilenceMinutes?: number;
  chatRetentionDays?: number | null;
  whatsappPhone?: string | null;
  stockLowMax?: number;
  stockMediumMax?: number;
};

/** Espacio entre las franjas de aviso de la cinta (SISTEMA-124). */
export type SeparacionAvisos = "COMPACT" | "NORMAL" | "WIDE" | "EXTRA";

/** A dónde lleva un banner del catálogo al tocarlo (SISTEMA-124). */
export type TipoDestinoBanner =
  | "OFFER"
  | "LABORATORY"
  | "CATEGORY"
  | "SEARCH"
  /** El apartado Ofertas completo: sin valor. */
  | "ALL_OFFERS"
  /** Uno o varios productos; uno solo abre su ficha. */
  | "PRODUCT";

export type BannerCatalogo = {
  id: string;
  position: number;
  title: string;
  linkType: TipoDestinoBanner | null;
  linkValue: string | null;
  /** Uno o varios ids del destino (SISTEMA-125). */
  linkValues: string[];
  /** Grupos de clientes que lo ven; vacío, todos (SISTEMA-127). */
  customerGroupIds: string[];
  version: string;
  updatedAt: string;
  /** Data URL JPEG (sólo al listar). */
  image?: string;
  /** Imagen para celular (SISTEMA-140), data URL (sólo al listar); null, no tiene. */
  mobileImage?: string | null;
  hasMobileImage?: boolean;
  /** Sin imagen para celular, qué parte se ve (SISTEMA-140). */
  mobileFit?: EncuadreCelular;
};

/** Qué parte de la apaisada se ve en el celular si no hay imagen para celular. */
export type EncuadreCelular = "IZQUIERDA" | "CENTRO" | "DERECHA" | "ENTERA";

export type DatosBanner = {
  title: string;
  linkType: TipoDestinoBanner | null;
  linkValue: string | null;
  linkValues: string[];
  /** Grupos de clientes que lo ven; vacío, todos (SISTEMA-127). */
  customerGroupIds: string[];
  /** Data URL JPEG; al cambiar, sólo si se reemplaza. */
  image?: string;
  /**
   * Imagen para celular (SISTEMA-140). Sin el campo no cambia; null la quita.
   */
  mobileImage?: string | null;
  mobileFit?: EncuadreCelular;
};

export type UsuarioPortal = {
  id: string;
  name: string;
  email: string;
  customerId: string;
  customerName: string;
  /** Grupo del cliente (SISTEMA-127); null, sin grupo. */
  groupId: string | null;
  groupName: string | null;
  active: boolean;
  /** Mínimo propio en centavos; null, el de la farmacia (SISTEMA-125). */
  minimumOrderMinor: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  /** Cómo se creó (SISTEMA-172): la farmacia, se registró con correo o con Google. */
  signupSource?: "PHARMACY" | "EMAIL" | "GOOGLE";
  /** Tiene una cuenta de Google vinculada. */
  google?: boolean;
  /** Tiene contraseña; sin ella entra sólo con Google. */
  tienePassword?: boolean;
};

export type RenglonDePedido = {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: string;
  /** Descuento de ofertas del catálogo. */
  discountMinor: string;
  totalMinor: string;
};

export type Pedido = {
  id: string;
  number: number;
  status: EstadoPedido;
  delivery: Entrega;
  deliveryAddress: string | null;
  notes: string | null;
  decisionNote: string | null;
  totalMinor: string;
  ahorroMinor: string;
  createdAt: string;
  decidedAt: string | null;
  deliveredAt: string | null;
  stockDeducted: boolean;
  /** Puntos que el cliente apartó (SISTEMA-129); se usan al venderlo. */
  pointsReserved?: number;
  /** Cuánto se cobra descontando los puntos (SISTEMA-216). */
  pagoConPuntos?: {
    puntos: number;
    descuentoMinor: string;
    aCobrarMinor: string;
    usados: boolean;
  } | null;
  /**
   * Cómo paga el cliente (SISTEMA-129). Con forma de pago, entregarlo
   * registra la venta; null en los pedidos anteriores.
   */
  paymentMethod?: FormaDelCatalogo | "ACCOUNT" | null;
  /** «Pago recibido» de la transferencia (SISTEMA-179). */
  paymentConfirmedAt?: string | null;
  /** Cobro online (SISTEMA-179): estado aparte del estado del pedido. */
  paymentStatus?: EstadoPagoPedido | null;
  pagoOnline?: PagoOnline | null;
  /** A qué cuenta transfirió: la indicó el cliente o la farmacia (SISTEMA-179). */
  cuentaTransferida?: CuentaTransferida | null;
  /** Comprobantes de transferencia que adjuntó el cliente (SISTEMA-179). */
  comprobantes?: ComprobanteDePedido[];
  items: RenglonDePedido[];
};

/** Foto de la cuenta a la que transfirió el cliente (SISTEMA-179). */
export type CuentaTransferida = {
  banco: string | null;
  cbu: string | null;
  alias: string | null;
  titular: string;
  cuit: string;
};

/** Comprobante de transferencia de un pedido (SISTEMA-179). */
export type ComprobanteDePedido = {
  id: string;
  nombre: string;
  tipo: string;
  tamano: number;
  createdAt: string;
};

export type PedidoDeLaFarmacia = Pedido & {
  customerId: string;
  customerName: string;
  branchId?: string;
  branchName: string;
  /** Punto de la entrega (SISTEMA-173), para "Ver en el mapa". */
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
};

async function error(response: Response, fallback: string): Promise<Error> {
  try {
    const result = (await response.json()) as { message?: string | string[] };
    return new Error(
      Array.isArray(result.message)
        ? result.message.join(", ")
        : (result.message ?? fallback),
    );
  } catch {
    return new Error(fallback);
  }
}

const conToken = (token: string): HeadersInit => ({
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
});

const gestion = (organizationId: string, ruta: string) =>
  `${base}/organizations/${organizationId}/catalogo-online/${ruta}`;

export async function getConfiguracionCatalogo(
  token: string,
  organizationId: string,
): Promise<ConfiguracionCatalogo> {
  const response = await apiFetch(gestion(organizationId, "configuracion"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(
      response,
      "No se pudo ver la configuración de la tienda.",
    );
  return (await response.json()) as ConfiguracionCatalogo;
}

export async function guardarConfiguracionCatalogo(
  token: string,
  organizationId: string,
  datos: ConfiguracionParaGuardar,
): Promise<ConfiguracionCatalogo> {
  const response = await apiFetch(gestion(organizationId, "configuracion"), {
    method: "PUT",
    headers: conToken(token),
    body: JSON.stringify(datos),
  });
  if (!response.ok)
    throw await error(response, "No se pudo guardar la configuración.");
  return (await response.json()) as ConfiguracionCatalogo;
}

/**
 * Productos del catálogo (SISTEMA-163): de entrada se muestra todo y la
 * farmacia saca productos sueltos, categorías enteras y laboratorios enteros.
 */
export type ProductosOcultosCatalogo = {
  /** Sin configuración guardada todavía no se puede ocultar nada. */
  configurado: boolean;
  hideOpenedBoxUnits: boolean;
  /** Productos activos que salen de abrir una caja (SISTEMA-103). */
  blisteres: number;
  productos: { id: string; name: string; presentation: string | null }[];
  categorias: { id: string; name: string }[];
  laboratorios: { id: string; name: string }[];
  /** Categorías que quedan afuera contando las subcategorías. */
  categoriasOcultas: number;
};

export type ProductosOcultosParaGuardar = {
  productIds: string[];
  categoryIds: string[];
  laboratoryIds: string[];
  hideOpenedBoxUnits: boolean;
};

export async function getProductosOcultosCatalogo(
  token: string,
  organizationId: string,
): Promise<ProductosOcultosCatalogo> {
  const response = await apiFetch(
    gestion(organizationId, "productos-ocultos"),
    { headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(
      response,
      "No se pudo ver qué productos muestra la tienda.",
    );
  return (await response.json()) as ProductosOcultosCatalogo;
}

/** Un producto para elegir si se oculta (buscado en el servidor). */
export type ProductoParaOcultar = {
  id: string;
  name: string;
  presentation: string | null;
  brand: string | null;
  barcodes: { code: string }[];
  category: { id: string; name: string } | null;
  laboratory: { id: string; name: string } | null;
  image: { updatedAt: string } | null;
  /** Sale de abrir una caja (el blíster de una caja x100). */
  esBlister: boolean;
};

export type BusquedaParaOcultar = {
  texto?: string;
  /** La categoría elegida con sus subcategorías. */
  categoryIds?: string[];
  laboratoryId?: string;
  soloOcultos?: boolean;
  conConteos?: boolean;
  limite?: number;
  /** Lo elegido sin guardar (categorías con sus subcategorías). */
  ocultos: ProductosOcultosParaGuardar;
};

export type PaginaParaOcultar = {
  productos: ProductoParaOcultar[];
  total: number;
  conteos?: {
    categorias: Record<string, number>;
    laboratorios: Record<string, number>;
  };
};

/**
 * Una página para elegir qué ocultar (SISTEMA-180): busca, filtra y cuenta el
 * servidor, así el diálogo no baja el catálogo entero.
 */
export async function buscarParaOcultarCatalogo(
  token: string,
  organizationId: string,
  busqueda: BusquedaParaOcultar,
  signal?: AbortSignal,
): Promise<PaginaParaOcultar> {
  const response = await apiFetch(
    gestion(organizationId, "productos-ocultos/buscar"),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify(busqueda),
      signal,
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudieron buscar los productos.");
  return (await response.json()) as PaginaParaOcultar;
}

export async function guardarProductosOcultosCatalogo(
  token: string,
  organizationId: string,
  datos: ProductosOcultosParaGuardar,
): Promise<ProductosOcultosCatalogo> {
  const response = await apiFetch(
    gestion(organizationId, "productos-ocultos"),
    { method: "PUT", headers: conToken(token), body: JSON.stringify(datos) },
  );
  if (!response.ok)
    throw await error(
      response,
      "No se pudo guardar qué productos muestra la tienda.",
    );
  return (await response.json()) as ProductosOcultosCatalogo;
}

/**
 * Sucursales del catálogo (SISTEMA-173): una para todo (como siempre) o
 * varias, cada una con su ubicación, retiro, envío y radio.
 */
export type ModoSucursales = "UNICA" | "VARIAS";

export type SucursalDelCatalogo = {
  branchId: string;
  nombre: string;
  direccion: string;
  ciudad: string;
  provincia: string;
  telefono: string;
  latitud: number | null;
  longitud: number | null;
  enabled: boolean;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  /** Radio de envío en km; null = sin límite. */
  deliveryRadiusKm: number | null;
};

export type SucursalesDelCatalogo = {
  modo: ModoSucursales;
  principalId: string | null;
  sucursales: SucursalDelCatalogo[];
};

export type DireccionEncontrada = {
  texto: string;
  latitud: number;
  longitud: number;
};

export async function getSucursalesCatalogo(
  token: string,
  organizationId: string,
): Promise<SucursalesDelCatalogo> {
  const response = await apiFetch(gestion(organizationId, "sucursales"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(
      response,
      "No se pudieron ver las sucursales de la tienda.",
    );
  return (await response.json()) as SucursalesDelCatalogo;
}

export async function guardarSucursalesCatalogo(
  token: string,
  organizationId: string,
  datos: {
    modo: ModoSucursales;
    sucursales: (Omit<
      SucursalDelCatalogo,
      "nombre" | "direccion" | "ciudad" | "provincia" | "telefono"
    > & {
      /** Datos de la sucursal; sin el dato, no cambian. */
      datos?: Pick<
        SucursalDelCatalogo,
        "nombre" | "direccion" | "ciudad" | "provincia" | "telefono"
      >;
    })[];
  },
): Promise<SucursalesDelCatalogo> {
  const response = await apiFetch(gestion(organizationId, "sucursales"), {
    method: "PUT",
    headers: conToken(token),
    body: JSON.stringify(datos),
  });
  if (!response.ok)
    throw await error(
      response,
      "No se pudieron guardar las sucursales de la tienda.",
    );
  return (await response.json()) as SucursalesDelCatalogo;
}

/** La dirección del punto tocado en el mapa (SISTEMA-173); null si no hay. */
export async function direccionDelPuntoCatalogo(
  token: string,
  organizationId: string,
  punto: { latitud: number; longitud: number },
): Promise<string | null> {
  const response = await apiFetch(
    gestion(
      organizationId,
      `direcciones/punto?lat=${punto.latitud}&lng=${punto.longitud}`,
    ),
    { headers: conToken(token) },
  );
  if (!response.ok) return null;
  return ((await response.json()) as { direccion: string | null }).direccion;
}

/** Busca una dirección para ubicar la sucursal en el mapa (SISTEMA-173). */
export async function buscarDireccionCatalogo(
  token: string,
  organizationId: string,
  texto: string,
): Promise<DireccionEncontrada[]> {
  const response = await apiFetch(
    gestion(organizationId, `direcciones?q=${encodeURIComponent(texto)}`),
    { headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(response, "No se pudo buscar la dirección.");
  return ((await response.json()) as { direcciones: DireccionEncontrada[] })
    .direcciones;
}

/** Logo del catálogo (SISTEMA-125): el propio y el de la farmacia, en data URL. */
export type LogosCatalogo = {
  propio: string | null;
  deLaFarmacia: string | null;
};

export async function getLogoCatalogo(
  token: string,
  organizationId: string,
): Promise<LogosCatalogo> {
  const response = await apiFetch(gestion(organizationId, "logo"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudo ver el logo de la tienda.");
  return (await response.json()) as LogosCatalogo;
}

/** Elegir el logo propio; null vuelve al de la farmacia. */
export async function guardarLogoCatalogo(
  token: string,
  organizationId: string,
  dataUrl: string | null,
): Promise<LogosCatalogo> {
  const response = await apiFetch(gestion(organizationId, "logo"), {
    method: "PUT",
    headers: conToken(token),
    body: JSON.stringify({ dataUrl }),
  });
  if (!response.ok)
    throw await error(response, "No se pudo guardar el logo de la tienda.");
  return (await response.json()) as LogosCatalogo;
}

/** Banners del catálogo con su imagen (SISTEMA-124). */
export async function getBannersCatalogo(
  token: string,
  organizationId: string,
): Promise<BannerCatalogo[]> {
  const response = await apiFetch(gestion(organizationId, "banners"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron ver los banners.");
  return (await response.json()) as BannerCatalogo[];
}

export async function crearBannerCatalogo(
  token: string,
  organizationId: string,
  datos: DatosBanner & { image: string },
): Promise<BannerCatalogo> {
  const response = await apiFetch(gestion(organizationId, "banners"), {
    method: "POST",
    headers: conToken(token),
    body: JSON.stringify(datos),
  });
  if (!response.ok)
    throw await error(response, "No se pudo agregar el banner.");
  return (await response.json()) as BannerCatalogo;
}

export async function cambiarBannerCatalogo(
  token: string,
  organizationId: string,
  id: string,
  datos: DatosBanner & { expectedUpdatedAt: string },
): Promise<BannerCatalogo> {
  const response = await apiFetch(gestion(organizationId, `banners/${id}`), {
    method: "PUT",
    headers: conToken(token),
    body: JSON.stringify(datos),
  });
  if (!response.ok)
    throw await error(response, "No se pudo guardar el banner.");
  return (await response.json()) as BannerCatalogo;
}

export async function borrarBannerCatalogo(
  token: string,
  organizationId: string,
  id: string,
): Promise<void> {
  const response = await apiFetch(gestion(organizationId, `banners/${id}`), {
    method: "DELETE",
    headers: conToken(token),
  });
  if (!response.ok) throw await error(response, "No se pudo borrar el banner.");
}

export async function ordenarBannersCatalogo(
  token: string,
  organizationId: string,
  ids: string[],
): Promise<BannerCatalogo[]> {
  const response = await apiFetch(gestion(organizationId, "banners/orden"), {
    method: "PUT",
    headers: conToken(token),
    body: JSON.stringify({ ids }),
  });
  if (!response.ok)
    throw await error(response, "No se pudo cambiar el orden de los banners.");
  return (await response.json()) as BannerCatalogo[];
}

export async function getUsuariosPortal(
  token: string,
  organizationId: string,
): Promise<UsuarioPortal[]> {
  const response = await apiFetch(gestion(organizationId, "usuarios"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron ver los usuarios del portal.");
  return (await response.json()) as UsuarioPortal[];
}

export async function crearUsuarioPortal(
  token: string,
  organizationId: string,
  datos: { customerId: string; name: string; email: string; password: string },
): Promise<UsuarioPortal> {
  const response = await apiFetch(gestion(organizationId, "usuarios"), {
    method: "POST",
    headers: conToken(token),
    body: JSON.stringify(datos),
  });
  if (!response.ok) throw await error(response, "No se pudo crear el usuario.");
  return (await response.json()) as UsuarioPortal;
}

export async function cambiarUsuarioPortal(
  token: string,
  organizationId: string,
  userId: string,
  cambio: {
    name?: string;
    active?: boolean;
    password?: string;
    /** Vacío o null: el de la farmacia. */
    minimumOrderMinor?: string | null;
  },
): Promise<UsuarioPortal> {
  const response = await apiFetch(
    gestion(organizationId, `usuarios/${userId}`),
    { method: "PATCH", headers: conToken(token), body: JSON.stringify(cambio) },
  );
  if (!response.ok)
    throw await error(response, "No se pudo cambiar el usuario.");
  return (await response.json()) as UsuarioPortal;
}

/** Pierde el acceso y sale de la lista; sus pedidos y su cliente quedan. */
export async function eliminarUsuarioPortal(
  token: string,
  organizationId: string,
  userId: string,
): Promise<void> {
  const response = await apiFetch(
    gestion(organizationId, `usuarios/${userId}`),
    { method: "DELETE", headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(response, "No se pudo eliminar el usuario.");
}

export const PEDIDOS_POR_PAGINA = 10;

export type PaginaDePedidos = {
  /** Cuántos hay con ese filtro, en todas las páginas (SISTEMA-211). */
  total: number;
  recibidos: number;
  descuentaStock: boolean;
  items: PedidoDeLaFarmacia[];
};

export async function getPedidosCatalogo(
  token: string,
  organizationId: string,
  filtro: {
    estado?: EstadoPedido;
    /** Sólo una de sus sucursales (SISTEMA-173). */
    sucursal?: string;
    pagina?: number;
    /** Uno solo, esté en la página que esté: «Ver pedido». */
    pedido?: string;
  },
): Promise<PaginaDePedidos> {
  const response = await apiFetch(
    gestion(
      organizationId,
      `pedidos?${new URLSearchParams({
        ...(filtro.estado ? { estado: filtro.estado } : {}),
        ...(filtro.sucursal ? { sucursal: filtro.sucursal } : {}),
        ...(filtro.pedido ? { pedido: filtro.pedido } : {}),
        pagina: String(filtro.pagina ?? 1),
        porPagina: String(PEDIDOS_POR_PAGINA),
      }).toString()}`,
    ),
    { headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(response, "No se pudieron ver los pedidos.");
  return (await response.json()) as PaginaDePedidos;
}

/** Numerito del menú: pedidos que llegaron sin ver (SISTEMA-132). */
export async function getPedidosSinVer(
  token: string,
  organizationId: string,
): Promise<{
  cantidad: number;
  vistosHasta: string;
  ultimos: PedidoQueLlego[];
}> {
  const response = await apiFetch(gestion(organizationId, "pedidos/sin-ver"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron ver los pedidos nuevos.");
  return (await response.json()) as {
    cantidad: number;
    vistosHasta: string;
    ultimos: PedidoQueLlego[];
  };
}

/** Abrir la lista marca los pedidos como vistos (SISTEMA-132). */
export async function marcarPedidosVistos(
  token: string,
  organizationId: string,
): Promise<{ anterior: string | null; vistosHasta: string }> {
  const response = await apiFetch(gestion(organizationId, "pedidos/vistos"), {
    method: "POST",
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron marcar los pedidos vistos.");
  return (await response.json()) as {
    anterior: string | null;
    vistosHasta: string;
  };
}

/**
 * Lo que acompaña a la decisión: el motivo del rechazo o, al entregar, la factura
 * y la caja en la que está trabajando este equipo.
 */
export type DatosDeLaDecision = {
  nota?: string;
  factura?: FacturaDelPedido;
  cashRegisterId?: string;
};

export async function decidirPedido(
  token: string,
  organizationId: string,
  pedido: Pick<Pedido, "id" | "status">,
  accion: DecisionPedido,
  { nota: note, factura, cashRegisterId }: DatosDeLaDecision = {},
): Promise<PedidoDeLaFarmacia> {
  const response = await apiFetch(
    gestion(organizationId, `pedidos/${pedido.id}/${accion}`),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({
        expectedStatus: pedido.status,
        note,
        factura,
        cashRegisterId,
      }),
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudo actualizar el pedido.");
  return (await response.json()) as PedidoDeLaFarmacia;
}

/** «Pago recibido» de un pedido por transferencia (SISTEMA-179). */
export async function marcarPagoRecibido(
  token: string,
  organizationId: string,
  pedido: Pick<Pedido, "id" | "status">,
  /** En qué cuenta llegó (su lugar en la lista), si la farmacia la elige. */
  posicion?: number,
): Promise<PedidoDeLaFarmacia> {
  const response = await apiFetch(
    gestion(organizationId, `pedidos/${pedido.id}/pago-recibido`),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({
        expectedStatus: pedido.status,
        ...(posicion !== undefined ? { posicion } : {}),
      }),
    },
  );
  if (!response.ok) throw await error(response, "No se pudo marcar el pago.");
  return (await response.json()) as PedidoDeLaFarmacia;
}

/** Cobro online que requiere revisión (SISTEMA-182): lo guardado y lo que dice hoy el procesador. */
export type RevisionDeCobro = {
  proveedor: string;
  cuenta: string;
  amountMinor: string;
  pagadoMinor: string | null;
  detalle: string | null;
  operacion: string | null;
  /** Lo que contestó el procesador recién; null si no contestó. */
  ahora: {
    estado: string | null;
    pagadoMinor: string | null;
    coincide: boolean;
  } | null;
};

export async function getRevisionDeCobro(
  token: string,
  organizationId: string,
  pedidoId: string,
): Promise<RevisionDeCobro> {
  const response = await apiFetch(
    gestion(organizationId, `pedidos/${pedidoId}/revision`),
    { headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(response, "No se pudo consultar el cobro.");
  return (await response.json()) as RevisionDeCobro;
}

/** «Resolver revisión» (SISTEMA-182): si se cobró o no, según la cuenta. */
export async function resolverRevisionDeCobro(
  token: string,
  organizationId: string,
  pedidoId: string,
  resultado: "COBRADO" | "NO_COBRADO",
): Promise<PedidoDeLaFarmacia> {
  const response = await apiFetch(
    gestion(organizationId, `pedidos/${pedidoId}/revision`),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({ resultado }),
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudo resolver la revisión.");
  return (await response.json()) as PedidoDeLaFarmacia;
}

/** Las cuentas para transferir, para elegir en cuál llegó un pago (SISTEMA-179). */
export async function getCuentasParaPedidos(
  token: string,
  organizationId: string,
): Promise<DatosDeTransferencia[]> {
  const response = await apiFetch(
    gestion(organizationId, "pedidos/cuentas-de-transferencia"),
    { headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(response, "No se pudieron ver las cuentas.");
  return (await response.json()) as DatosDeTransferencia[];
}

/** El comprobante de una transferencia (con la sesión: un enlace no la manda). */
export async function bajarComprobante(
  token: string,
  organizationId: string,
  pedidoId: string,
  comprobanteId: string,
): Promise<Blob> {
  const response = await apiFetch(
    gestion(
      organizationId,
      `pedidos/${pedidoId}/comprobantes/${comprobanteId}`,
    ),
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok)
    throw await error(response, "No se pudo abrir el comprobante.");
  return response.blob();
}

// --- Formas de pago del catálogo (SISTEMA-179) -----------------------------------

/** MODO llega sólo si la plataforma la habilitó para la empresa (SISTEMA-225). */
export type FormaDelCatalogo =
  "CASH" | "TRANSFER" | "CARD" | "MERCADO_PAGO" | "MODO";

export type DatosDeTransferencia = {
  cbu: string | null;
  alias: string | null;
  titular: string | null;
  cuit: string | null;
  banco: string | null;
  nota: string | null;
};

export type FormasDePagoCatalogo = {
  /** Sin configuración guardada todavía no se pueden elegir. */
  configurado: boolean;
  publicado: boolean;
  formas: {
    forma: FormaDelCatalogo;
    prendida: boolean;
    /** Se ofrece hoy en el catálogo. */
    disponible: boolean;
    /** Prendida pero sin ofrecer: por qué. */
    motivo: string | null;
  }[];
  disponibles: FormaDelCatalogo[];
  /** Cuentas para transferir, en orden (una o varias). */
  cuentas: DatosDeTransferencia[];
  proveedorTarjeta: string;
  mercadoPago: {
    habilitado: boolean;
    conectada: boolean;
    conClavePublica: boolean;
    enCatalogo: boolean;
  };
  /** Conexiones de cobro online con su estado y lo que falta (SISTEMA-179). */
  proveedores: ProveedorDeCobro[];
  cuotas: {
    /** Tope de cuotas; null = las que cotice el proveedor. */
    maximo: number | null;
    credito: boolean;
    debito: boolean;
    /** Lo que tenía activo el proveedor la última vez que se verificó. */
    verificacion: VerificacionDeCuotas | null;
  };
  /** En qué entregas vale el efectivo (SISTEMA-182). */
  efectivo: { envio: boolean; retiro: boolean };
};

export type ProveedorDeCobro = {
  proveedor: "MERCADO_PAGO" | "PAYWAY" | "MODO";
  conectada: boolean;
  verificada: boolean;
  habilitada: boolean;
  cuenta: string | null;
  motivo: string | null;
  capacidades: {
    tarjeta: boolean;
    paginaPropia: boolean;
    validacionDelBanco: boolean;
    consultaDeCuotas: boolean;
    devolucionParcial: boolean;
  };
};

export type VerificacionDeCuotas = {
  at: string;
  proveedor: string;
  marcas: {
    marca: string;
    tipo: string | null;
    planes: {
      cuotas: number;
      sinInteres: boolean;
      emisores: number;
      cft: string | null;
      tea: string | null;
    }[];
  }[];
};

export type FormasDePagoParaGuardar = {
  cashEnabled: boolean;
  /** En qué entregas vale el efectivo (SISTEMA-182). */
  cashDeliveryEnabled: boolean;
  cashPickupEnabled: boolean;
  transferEnabled: boolean;
  cardEnabled: boolean;
  mercadoPagoEnabled: boolean;
  /** Sin mandar, queda como estaba (SISTEMA-225). */
  modoEnabled?: boolean;
  /** Cuotas y financiación (SISTEMA-179). */
  cardMaxInstallments: number | null;
  cardCreditEnabled: boolean;
  cardDebitEnabled: boolean;
  cuentas: DatosDeTransferencia[];
};

export async function getFormasDePagoCatalogo(
  token: string,
  organizationId: string,
): Promise<FormasDePagoCatalogo> {
  const response = await apiFetch(gestion(organizationId, "formas-de-pago"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron ver las formas de pago.");
  return (await response.json()) as FormasDePagoCatalogo;
}

export async function guardarFormasDePagoCatalogo(
  token: string,
  organizationId: string,
  datos: FormasDePagoParaGuardar,
): Promise<FormasDePagoCatalogo> {
  const response = await apiFetch(gestion(organizationId, "formas-de-pago"), {
    method: "PUT",
    headers: conToken(token),
    body: JSON.stringify(datos),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron guardar las formas de pago.");
  return (await response.json()) as FormasDePagoCatalogo;
}

/** «Verificar configuración» de cuotas contra el proveedor (SISTEMA-179). */
export async function verificarCuotasCatalogo(
  token: string,
  organizationId: string,
): Promise<FormasDePagoCatalogo> {
  const response = await apiFetch(
    gestion(organizationId, "formas-de-pago/verificar-cuotas"),
    { method: "POST", headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(
      response,
      "No se pudo verificar la configuración de cuotas.",
    );
  return (await response.json()) as FormasDePagoCatalogo;
}

/** Convenios y beneficios de pago (SISTEMA-179). */
export async function getConveniosCatalogo(
  token: string,
  organizationId: string,
): Promise<{ convenios: Convenio[] }> {
  const response = await apiFetch(gestion(organizationId, "convenios"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron ver los convenios.");
  return (await response.json()) as { convenios: Convenio[] };
}

export async function guardarConvenioCatalogo(
  token: string,
  organizationId: string,
  datos: ConvenioParaGuardar,
  id?: string,
): Promise<Convenio> {
  const response = await apiFetch(
    gestion(organizationId, id ? `convenios/${id}` : "convenios"),
    {
      method: id ? "PUT" : "POST",
      headers: conToken(token),
      body: JSON.stringify(datos),
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudo guardar el convenio.");
  return (await response.json()) as Convenio;
}

export async function cambiarEstadoConvenio(
  token: string,
  organizationId: string,
  id: string,
  estado: Convenio["status"],
  confirmo = false,
): Promise<Convenio> {
  const response = await apiFetch(
    gestion(organizationId, `convenios/${id}/estado`),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({ estado, confirmo }),
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudo cambiar el estado del convenio.");
  return (await response.json()) as Convenio;
}

export type BeneficioEvaluado = {
  id: string;
  entidad: string;
  tipo: TipoDeConvenio;
  estado: "CONFIRMADO" | "POSIBLE" | "NO_APLICA";
  motivo: string | null;
  elegir: string | null;
  importeMinor: string;
  condiciones: string[];
};

export async function vistaPreviaConvenios(
  token: string,
  organizationId: string,
  datos: {
    canal: Convenio["channel"];
    marca?: string;
    tipo?: string;
    emisor?: string;
    totalMinor: string;
    incluirId?: string;
  },
): Promise<{ aplican: BeneficioEvaluado[]; otros: BeneficioEvaluado[] }> {
  const response = await apiFetch(
    gestion(organizationId, "convenios/vista-previa"),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify(datos),
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudo armar la vista previa.");
  return (await response.json()) as {
    aplican: BeneficioEvaluado[];
    otros: BeneficioEvaluado[];
  };
}

/**
 * Unidades apartadas por pedidos del catálogo pagados online en una sucursal
 * (SISTEMA-179), para avisar en Ventas antes de venderlas.
 */
export async function reservasDelCatalogo(
  token: string,
  organizationId: string,
  branchId: string,
  productIds: readonly string[],
): Promise<ReservaDelCatalogo[]> {
  const parametros = new URLSearchParams({
    branchId,
    productIds: productIds.join(","),
  });
  const response = await apiFetch(
    gestion(organizationId, `reservas?${parametros}`),
    { headers: conToken(token) },
  );
  if (!response.ok) return [];
  return ((await response.json()) as { reservas: ReservaDelCatalogo[] })
    .reservas;
}

/** Lo que dejan los clientes en el pie del catálogo (SISTEMA-189). */
export type ResumenDeContactos = {
  enUso: boolean;
  novedades: number;
  arrepentimientos: number;
  /** Arrepentimientos sin atender. */
  pendientes: number;
};

async function deContactos<T>(
  token: string,
  organizationId: string,
  ruta: string,
  aviso: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await apiFetch(gestion(organizationId, `contactos${ruta}`), {
    ...init,
    headers: conToken(token),
  });
  if (!response.ok) throw await error(response, aviso);
  return (await response.json()) as T;
}

export const getResumenDeContactos = (token: string, organizationId: string) =>
  deContactos<ResumenDeContactos>(
    token,
    organizationId,
    "/resumen",
    "No se pudieron ver los contactos.",
  );

export const getContactosDelCatalogo = (
  token: string,
  organizationId: string,
  tipo: TipoDeContacto,
  pagina: number,
) =>
  deContactos<{
    total: number;
    pagina: number;
    porPagina: number;
    items: ContactoDelCatalogo[];
  }>(
    token,
    organizationId,
    `?tipo=${tipo}&pagina=${pagina}`,
    "No se pudieron ver los contactos.",
  );

export const getMailsDeNovedades = (token: string, organizationId: string) =>
  deContactos<{ mail: string; fecha: string }[]>(
    token,
    organizationId,
    "/mails",
    "No se pudieron descargar los mails.",
  );

export const marcarContactoAtendido = (
  token: string,
  organizationId: string,
  id: string,
  atendido: boolean,
) =>
  deContactos<ContactoDelCatalogo>(
    token,
    organizationId,
    `/${id}`,
    "No se pudo guardar.",
    { method: "PATCH", body: JSON.stringify({ atendido }) },
  );

/** Grupo de clientes (SISTEMA-127). */
export type GrupoDeClientes = { id: string; name: string; clientes: number };

export async function getGruposDeClientes(
  token: string,
  organizationId: string,
): Promise<GrupoDeClientes[]> {
  const response = await apiFetch(gestion(organizationId, "grupos"), {
    headers: conToken(token),
  });
  if (!response.ok)
    throw await error(response, "No se pudieron ver los grupos de clientes.");
  return (await response.json()) as GrupoDeClientes[];
}

export async function crearGrupoDeClientes(
  token: string,
  organizationId: string,
  name: string,
): Promise<GrupoDeClientes> {
  const response = await apiFetch(gestion(organizationId, "grupos"), {
    method: "POST",
    headers: conToken(token),
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw await error(response, "No se pudo crear el grupo.");
  return (await response.json()) as GrupoDeClientes;
}

export async function renombrarGrupoDeClientes(
  token: string,
  organizationId: string,
  groupId: string,
  name: string,
): Promise<GrupoDeClientes> {
  const response = await apiFetch(
    gestion(organizationId, `grupos/${groupId}`),
    {
      method: "PATCH",
      headers: conToken(token),
      body: JSON.stringify({ name }),
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudo cambiar el nombre del grupo.");
  return (await response.json()) as GrupoDeClientes;
}

export async function borrarGrupoDeClientes(
  token: string,
  organizationId: string,
  groupId: string,
): Promise<void> {
  const response = await apiFetch(
    gestion(organizationId, `grupos/${groupId}`),
    { method: "DELETE", headers: conToken(token) },
  );
  if (!response.ok)
    throw await error(response, "No se pudo dar de baja el grupo.");
}

/** El grupo de un cliente; null lo deja sin grupo (SISTEMA-127). */
export async function asignarGrupoDeCliente(
  token: string,
  organizationId: string,
  customerId: string,
  groupId: string | null,
): Promise<void> {
  const response = await apiFetch(
    gestion(organizationId, `clientes/${customerId}/grupo`),
    {
      method: "PUT",
      headers: conToken(token),
      body: JSON.stringify({ groupId }),
    },
  );
  if (!response.ok)
    throw await error(response, "No se pudo cambiar el grupo del cliente.");
}

/**
 * Diseño propio del catálogo (SISTEMA-139, "Opciones avanzadas"): el
 * borrador que se edita, si está publicado y si está en uso.
 */
export type EstadoDisenoCatalogo = {
  borrador: DisenoCatalogo;
  /** El catálogo muestra el diseño (si no, el de siempre). */
  activo: boolean;
  publicado: boolean;
  publicadoEn: string | null;
  /** Lo que se leyó: guardar con otra da 409 (otra persona lo cambió). */
  version: string | null;
  cambiosSinPublicar: boolean;
  /** Diseño al que lleva "Volver al de siempre" (SISTEMA-140). */
  basePredeterminada: BaseDisenoCatalogo;
};

/** Otra persona (u otra pestaña) cambió el diseño mientras se editaba. */
export class DisenoCambiadoError extends Error {}

async function pedirDiseno<T>(
  url: string,
  init: RequestInit,
  fallback: string,
): Promise<T> {
  const response = await apiFetch(url, init);
  if (response.status === 409)
    throw new DisenoCambiadoError(
      (await error(response, fallback)).message ||
        "Alguien más cambió el diseño. Volvé a abrirlo.",
    );
  if (!response.ok) throw await error(response, fallback);
  return (await response.json()) as T;
}

export const getDisenoCatalogo = (token: string, organizationId: string) =>
  pedirDiseno<EstadoDisenoCatalogo>(
    gestion(organizationId, "diseno"),
    { headers: conToken(token) },
    "No se pudo ver el diseño de la tienda.",
  );

export const guardarDisenoCatalogo = (
  token: string,
  organizationId: string,
  diseno: DisenoCatalogo,
  version: string | null,
) =>
  pedirDiseno<{ version: string }>(
    gestion(organizationId, "diseno"),
    {
      method: "PUT",
      headers: conToken(token),
      body: JSON.stringify({ diseno, version }),
    },
    "No se pudo guardar el diseño.",
  );

export const publicarDisenoCatalogo = (
  token: string,
  organizationId: string,
  version: string,
) =>
  pedirDiseno<{ version: string; publicadoEn: string }>(
    gestion(organizationId, "diseno/publicar"),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({ version }),
    },
    "No se pudo publicar el diseño.",
  );

export const desactivarDisenoCatalogo = (
  token: string,
  organizationId: string,
) =>
  pedirDiseno<{ activo: false; version?: string }>(
    gestion(organizationId, "diseno/desactivar"),
    { method: "POST", headers: conToken(token) },
    "No se pudo volver a la tienda de siempre.",
  );

/** Marca el diseño al que lleva "Volver al de siempre" (SISTEMA-140). */
export const elegirBasePredeterminada = (
  token: string,
  organizationId: string,
  base: BaseDisenoCatalogo,
) =>
  pedirDiseno<{ basePredeterminada: BaseDisenoCatalogo; version: string }>(
    gestion(organizationId, "diseno/base-predeterminada"),
    {
      method: "PUT",
      headers: conToken(token),
      body: JSON.stringify({ base }),
    },
    "No se pudo marcar el diseño predeterminado.",
  );

export const subirImagenDiseno = (
  token: string,
  organizationId: string,
  dataUrl: string,
) =>
  pedirDiseno<{ id: string }>(
    gestion(organizationId, "diseno/imagenes"),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({ dataUrl }),
    },
    "No se pudo subir la imagen.",
  );

/** Código para ver el borrador en el catálogo (vale dos horas). */
export const vistaPreviaDiseno = (token: string, organizationId: string) =>
  pedirDiseno<{ codigo: string; vence: string }>(
    gestion(organizationId, "diseno/vista-previa"),
    { method: "POST", headers: conToken(token) },
    "No se pudo abrir la vista previa.",
  );

/** Imagen del diseño, como la ve el catálogo (es pública). */
// --- Mis diseños (SISTEMA-139): hasta 5 copias con nombre del borrador ----------

export const getDisenosGuardados = (token: string, organizationId: string) =>
  pedirDiseno<DisenoGuardado[]>(
    gestion(organizationId, "diseno/guardados"),
    { headers: conToken(token) },
    "No se pudieron ver tus diseños guardados.",
  );

/** Guarda una copia de lo que está guardado ahora en el borrador. */
export const guardarDisenoComo = (
  token: string,
  organizationId: string,
  nombre: string,
) =>
  pedirDiseno<DisenoGuardado>(
    gestion(organizationId, "diseno/guardados"),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({ nombre }),
    },
    "No se pudo guardar el diseño.",
  );

/** Renombra y, con `reemplazar`, le pone lo que hay ahora en el borrador. */
export const cambiarDisenoGuardado = (
  token: string,
  organizationId: string,
  id: string,
  datos: { nombre?: string; reemplazar?: boolean },
) =>
  pedirDiseno<DisenoGuardado>(
    gestion(organizationId, `diseno/guardados/${id}`),
    {
      method: "PATCH",
      headers: conToken(token),
      body: JSON.stringify(datos),
    },
    "No se pudo cambiar el diseño guardado.",
  );

/** Pone el diseño guardado en el borrador (no lo publica). */
export const usarDisenoGuardado = (
  token: string,
  organizationId: string,
  id: string,
  version: string | null,
) =>
  pedirDiseno<{ borrador: DisenoCatalogo; version: string }>(
    gestion(organizationId, `diseno/guardados/${id}/usar`),
    {
      method: "POST",
      headers: conToken(token),
      body: JSON.stringify({ version }),
    },
    "No se pudo usar el diseño guardado.",
  );

export const borrarDisenoGuardado = (
  token: string,
  organizationId: string,
  id: string,
) =>
  pedirDiseno<{ borrado: true }>(
    gestion(organizationId, `diseno/guardados/${id}`),
    { method: "DELETE", headers: conToken(token) },
    "No se pudo borrar el diseño guardado.",
  );

export const imagenDelDiseno = (slug: string, imageId: string) =>
  `${base}/catalogo/${encodeURIComponent(slug)}/diseno/imagenes/${imageId}`;
