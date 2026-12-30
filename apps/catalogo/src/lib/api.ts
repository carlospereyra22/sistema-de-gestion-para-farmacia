import type { DisenoPublicoCatalogo } from "@gestion/contracts";
import type { ComprobanteParaImprimir } from "@gestion/documentos";
/**
 * Llamadas del catálogo online público (SISTEMA-107). Sólo las rutas
 * /catalogo/... de la API: el sitio del catálogo no llega a nada de la gestión.
 * El cliente se identifica con la cookie del portal (credentials: include).
 */

import type { MensajeChat } from "./chat";
import type { EjemploDeBanner } from "./ejemplos";
import { PRODUCTOS_POR_PAGINA } from "./paginas";
import {
  sucursalParaLaApi,
  type EleccionDeEntrega,
  type SucursalPublica,
} from "./sucursal";
import type {
  ClienteDeCuenta,
  EmisorDeCuenta,
  FotoRemito,
  Plantilla,
  ReciboParaImprimir,
} from "@gestion/documentos";

const base = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export type EstadoPedido =
  "RECEIVED" | "CONFIRMED" | "REJECTED" | "DELIVERED" | "CANCELLED";
export type Entrega = "PICKUP" | "DELIVERY";
/**
 * Cómo paga el pedido (SISTEMA-129). Online: tarjeta y Mercado Pago
 * (SISTEMA-179) y MODO (SISTEMA-225).
 */
export type FormaDePago =
  "CASH" | "TRANSFER" | "ACCOUNT" | "CARD" | "MERCADO_PAGO" | "MODO";

/** Estado del cobro online del pedido (SISTEMA-179), aparte del estado del pedido. */
export type EstadoDelPago =
  | "ESPERANDO_CONFIRMACION"
  | "ESPERANDO_PAGO"
  | "PAGADO"
  | "REVISAR"
  | "DEVUELTO"
  | "VENCIDO";

/** Un intento de cobro online, sin datos de la tarjeta. */
export type PagoOnline = {
  id: string;
  estado:
    | "CREANDO"
    | "PENDIENTE"
    | "VALIDANDO"
    | "PAGADO"
    | "RECHAZADO"
    | "CANCELADO"
    | "VENCIDO"
    | "DEVUELTO"
    | "REVISAR";
  tipo: "TARJETA" | "BILLETERA" | "MODO";
  proveedor: string;
  amountMinor: string;
  pagadoMinor: string | null;
  cuotas: number | null;
  sinInteres: boolean | null;
  marca: string | null;
  tipoDeTarjeta: string | null;
  detalle: string | null;
  /** Validación del banco (3DS) que hay que mostrar. */
  validarEn: string | null;
  /** Página de pago de la billetera o de MODO. */
  pagarEn: string | null;
  pagadoAt: string | null;
};

export type EstadoDelCobro = {
  orderId: string;
  paymentStatus: EstadoDelPago | null;
  totalMinor: string;
  venceAt: string | null;
  intento: PagoOnline | null;
  /** Lo que se va a cobrar (con puntos y descuentos que no dependen de la tarjeta). */
  aCobrarMinor?: string | null;
  /** Descuento de los puntos apartados. */
  puntosMinor?: string | null;
};

/** Un convenio evaluado para la compra (SISTEMA-179). */
export type BeneficioDePago = {
  id: string;
  entidad: string;
  tipo: "DESCUENTO_INMEDIATO" | "REINTEGRO" | "CUOTAS_SIN_INTERES";
  estado: "CONFIRMADO" | "POSIBLE" | "NO_APLICA";
  motivo: string | null;
  elegir: string | null;
  porcentajeBps: number | null;
  importeMinor: string;
  topeMinor: string | null;
  cuotas: number | null;
  condiciones: string[];
};

/** Formas de pago que la farmacia puede prender (SISTEMA-179). */
export type FormaDelCatalogo = Exclude<FormaDePago, "ACCOUNT">;

/** A dónde transferir (SISTEMA-179). */
export type DatosDeTransferencia = {
  cbu: string | null;
  alias: string | null;
  titular: string | null;
  cuit: string | null;
  banco: string | null;
  nota: string | null;
};

/** A qué cuenta transfirió: la foto guardada en el pedido (SISTEMA-179). */
export type CuentaTransferida = {
  banco: string | null;
  cbu: string | null;
  alias: string | null;
  titular: string;
  cuit: string;
};

/** Comprobante de transferencia adjunto a un pedido (SISTEMA-179). */
export type ComprobanteDePedido = {
  id: string;
  nombre: string;
  tipo: string;
  tamano: number;
  createdAt: string;
};

export type RenglonDePedido = {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: string;
  /** Descuento de ofertas del renglón. */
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
  /** Puntos apartados para usar al pagarlo (SISTEMA-129). */
  pointsReserved?: number;
  /** Cuánto paga descontando los puntos (SISTEMA-216). */
  pagoConPuntos?: {
    puntos: number;
    descuentoMinor: string;
    aCobrarMinor: string;
    usados: boolean;
  } | null;
  /** Cómo lo paga; null en los pedidos anteriores (SISTEMA-129). */
  paymentMethod?: FormaDePago | null;
  /** Cobro online (SISTEMA-179). */
  paymentStatus?: EstadoDelPago | null;
  pagoOnline?: PagoOnline | null;
  /** Sucursal del pedido (SISTEMA-173). */
  sucursal?: { nombre: string; direccion: string };
  /** La venta del pedido ya vendido: su comprobante y su factura (SISTEMA-129). */
  venta?: { saleId: string; factura: boolean } | null;
  /** «Pago recibido» de la transferencia (SISTEMA-179). */
  paymentConfirmedAt?: string | null;
  /** A qué cuenta transfirió, si ya se indicó (SISTEMA-179). */
  cuentaTransferida?: CuentaTransferida | null;
  /** Comprobantes de transferencia que adjuntó (SISTEMA-179). */
  comprobantes?: ComprobanteDePedido[];
  /** A qué cuentas transferir, mientras el pedido sigue sin cobrar (SISTEMA-179). */
  cuentasDeTransferencia?: DatosDeTransferencia[];
  items: RenglonDePedido[];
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

/** Lo que ofrece la pantalla de ingreso (SISTEMA-172). */
export type OpcionesDeRegistro = {
  /** La farmacia deja que cualquiera se cree un usuario. */
  abierto: boolean;
  /** Se puede registrar con correo y contraseña (hay correo para el link). */
  conCorreo: boolean;
  /** Se ofrece "Olvidé mi contraseña". */
  recuperar: boolean;
  /** ID de cliente de Google; null: sin botón de Google. */
  googleClientId: string | null;
};

export type PortadaCatalogo = {
  /** Registro de clientes y Google (SISTEMA-172); sin el dato, nada. */
  registro?: OpcionesDeRegistro;
  /** El negocio vende medicamentos (SISTEMA-178); sin el dato, sí. */
  conMedicamentos?: boolean;
  /** Para los banners de ejemplo del diseño (SISTEMA-194). */
  rubro?: string;
  /** Colores de la farmacia (SISTEMA-124); null = los de siempre. */
  paleta?: unknown;
  slug: string;
  name: string;
  organizationName: string;
  hasLogo: boolean;
  /** Cambia al reemplazar el logo: evita ver el anterior guardado (SISTEMA-125). */
  logoVersion?: string | null;
  requireLogin: boolean;
  showPrices: boolean;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  /** Los bajo receta se pueden enviar (SISTEMA-127); false: sólo retiro. */
  recetaConEnvio?: boolean;
  address: string;
  phone: string;
  /** Catálogo con varias sucursales (SISTEMA-173); sin el dato, una sola. */
  sucursales?: {
    modo: "UNICA" | "VARIAS";
    /** La sucursal que eligió el cliente (la que manda en el encabezado). */
    elegida: SucursalPublica | null;
    /** La que se le pidió en el encabezado (para saber si dejó de valer). */
    pedida?: string | null;
    cantidad: number;
    /** Lo último que eligió el cliente con sesión (en otro dispositivo). */
    guardada: EleccionDeEntrega | null;
  };
  user: {
    name: string;
    email: string;
    /** Tiene cuenta corriente: ve "Mi cuenta" (SISTEMA-124). */
    cuentaCorriente?: boolean;
    /** La farmacia tiene puntos en el catálogo (SISTEMA-129). */
    puntos?: boolean;
    /** Puede pagar sus pedidos a cuenta corriente (SISTEMA-129). */
    cuentaCorrienteHabilitada?: boolean;
  } | null;
  /** Hay ofertas vigentes: se muestra el apartado Ofertas. */
  hayOfertas: boolean;
  /**
   * Módulo Productos (SISTEMA-133): la lista y los favoritos. Apagado, no
   * aparece nada de eso.
   */
  productosHabilitado?: boolean;
  /**
   * Semáforo de stock (SISTEMA-133), con su propio interruptor: los productos
   * traen `stock` con el nivel.
   */
  semaforoHabilitado?: boolean;
  /** Hay algún juego activo: aparece el apartado Juegos (SISTEMA-132). */
  hayJuegos?: boolean;
  /**
   * La farmacia muestra también los productos sin stock: se ofrece el filtro
   * "Con stock" (SISTEMA-124).
   */
  showOutOfStock?: boolean;
  /** Se puede pedir más de lo que hay (SISTEMA-127); sin el dato, sí. */
  pedirSinStock?: boolean;
  /** Franjas de aviso arriba del catálogo, en cinta corrida (SISTEMA-124). */
  announcements?: string[];
  /** Espacio entre los avisos: COMPACT, NORMAL, WIDE o EXTRA. */
  announcementSpacing?: string;
  /** Pedido mínimo en centavos, sobre el total a pagar. Null: sin mínimo. */
  minimumOrderMinor?: string | null;
  /** A qué pedidos aplica el mínimo (SISTEMA-125): todos o sólo envío a domicilio. */
  minimumOrderScope?: "ALL" | "DELIVERY";
  /**
   * Formas de pago que acepta la farmacia (SISTEMA-179) y, con la sesión
   * iniciada, los datos para transferir.
   */
  formasDePago?: {
    disponibles: FormaDelCatalogo[];
    /** En qué entregas vale el efectivo (SISTEMA-182). */
    efectivo?: { envio: boolean; retiro: boolean };
    cuentas: DatosDeTransferencia[];
    /** Formulario de tarjeta (SISTEMA-179): clave pública, cuotas y tarjetas. */
    tarjeta?: {
      proveedor: string;
      clavePublica: string;
      maxCuotas: number | null;
      credito: boolean;
      debito: boolean;
    } | null;
  };
  /** Banners del carrusel, en orden (SISTEMA-124). */
  banners?: BannerCatalogo[];
  /**
   * Diseño propio de la farmacia (SISTEMA-139, "Opciones avanzadas"): la
   * página de inicio con secciones, el estilo y el encabezado. Null: el
   * catálogo de siempre.
   */
  diseno?: DisenoPublicoCatalogo | null;
  /**
   * Chat con la droguería (DRO-39); null: apagado. Sin sesión, la ventanita
   * pide ingresar y ofrece el WhatsApp, si hay.
   */
  chat?: {
    bubble: string;
    greeting: string;
    quickReplies: string[];
    whatsappPhone: string | null;
  } | null;
};

export type DestinoBanner = {
  tipo:
    | "OFFER"
    | "LABORATORY"
    | "CATEGORY"
    | "SEARCH"
    /** El apartado Ofertas completo: sin valor. */
    | "ALL_OFFERS"
    /** Uno o varios productos; uno solo abre su ficha. */
    | "PRODUCT";
  /** Texto de la búsqueda o el primer id; null en ALL_OFFERS. */
  valor: string | null;
  /** Todos los ids del destino (SISTEMA-125). */
  valores?: string[];
  /** Nombre del destino: "Bayer", "Solares", lo que se busca. */
  etiqueta: string;
};

export type BannerCatalogo = {
  id: string;
  title: string;
  version: string;
  /** Tiene imagen para celular (SISTEMA-140). */
  conCelular?: boolean;
  /** Sin imagen para celular, qué parte de la apaisada se ve (SISTEMA-140). */
  encuadreCelular?: "IZQUIERDA" | "CENTRO" | "DERECHA" | "ENTERA";
  /** Null: el banner no lleva a ningún lado. */
  destino: DestinoBanner | null;
  /** De ejemplo: se dibuja, no tiene imagen (SISTEMA-194). */
  ejemplo?: EjemploDeBanner;
};

/** Semáforo de stock (SISTEMA-133): el público ve el nivel, no las unidades. */
export type NivelStock = "SIN" | "BAJO" | "MEDIO" | "ALTO";

export type ProductoCatalogo = {
  id: string;
  name: string;
  brand: string | null;
  /** Laboratorio del producto (lista de Productos, SISTEMA-133). */
  laboratorio?: string | null;
  presentation: string | null;
  categoryId: string | null;
  hasImage: boolean;
  /** Cambia cuando cambia la foto: va en su dirección. */
  imageVersion: string | null;
  /** Las fotos que siguen a la principal, en orden (SISTEMA-184). */
  fotos?: string[];
  priceMinor: string | null;
  /**
   * El precio que se muestra (con la oferta, si vale desde 1) sin el IVA del
   * producto (SISTEMA-189). Sin el dato: el producto no tiene cargado su IVA.
   */
  sinImpuestosMinor?: string | null;
  inStock: boolean;
  /** Nivel del semáforo de stock, sólo con su interruptor prendido (SISTEMA-133). */
  stock?: NivelStock;
  /** Lo marcó como favorito quien inició sesión (SISTEMA-133). */
  favorito?: boolean;
  /** Unidades que hay, si no se puede pedir sin stock; null, sin tope (SISTEMA-127). */
  disponible?: number | null;
  /** Venta bajo receta (SISTEMA-127): se pide igual y se presenta al retirar. */
  receta?: boolean;
  /** Lo que escribió el negocio sobre el producto (SISTEMA-204). */
  descripcion?: string;
  /** Ficha del producto al ampliarlo (SISTEMA-127); sólo los datos cargados. */
  ficha?: {
    marca: string | null;
    laboratorio: string | null;
    categoria: string | null;
    concentracion: string | null;
    forma: string | null;
    droga: string | null;
    codigo: string | null;
    /** Si no tiene código de barras (SISTEMA-184). */
    codigoInterno?: string | null;
    talle?: string | null;
    color?: string | null;
  };
  /** Ofertas del catálogo que tocan al producto (SISTEMA-107). */
  ofertas: OfertaDelProducto[];
};

export type OfertaDelProducto = {
  id: string;
  /** Escalones completos: "x2 → 3% | x4 → 5%". */
  label: string;
  /** Para la píldora de la tarjeta: "-15%", "3x2", "Llevando 2: -5%". */
  corta: string;
  /** Precio de una unidad con la oferta (las que valen desde 1). */
  precioOfertaMinor?: string | null;
  /** Ofertas por cantidad: precio de cada unidad llevando `cantidad`. */
  porCantidad?: { cantidad: number; precioUnitarioMinor: string } | null;
  /** Escalonadas (SISTEMA-133): cada escalón con su descuento y precio por unidad. */
  escalones?: {
    cantidad: number;
    descuento: string;
    precioUnitarioMinor: string;
  }[];
  /** Hasta cuándo vale (SISTEMA-133); null, sin fecha de fin. */
  hasta?: string | null;
  /** Frases para el cliente: "Llevando 2 o más: 3% de descuento". */
  detalle: string[];
  /** Sólo las de toda la compra: desde cuánto y qué se lleva. */
  minimoMinor?: string;
  beneficio?: string;
};

/** Precios y ofertas del carrito, calculados por el servidor. */
export type Cotizacion = {
  items: {
    productId: string;
    quantity: number;
    unitPriceMinor: string;
    discountMinor: string;
    totalMinor: string;
    labels: string[];
    inStock: boolean;
  }[];
  noDisponibles: string[];
  /** Pedidos de más cuando no se puede pedir sin stock (SISTEMA-127). */
  faltaStock?: string[];
  sugerencias: {
    offerId: string;
    label: string;
    productIds: string[];
    faltan: number;
    mensaje: string;
    faltaMinor: string | null;
  }[];
  ofertasDeLaCompra: OfertaDelProducto[];
  aplicadas: {
    offerId: string;
    label: string;
    name: string;
    discountMinor: string;
  }[];
  ahorroMinor: string;
  totalMinor: string;
  /** Puntos del cliente (SISTEMA-129); null sin sesión o sin puntos. */
  puntos?: PuntosDelCarrito | null;
};

export type PuntosDelCarrito = {
  saldo: number;
  disponible: number;
  /** Lo máximo que puede usar en esta compra. */
  maximo: number;
  minimo: number;
  valorPuntoMinor: string;
  /** Cuántos puntos valen valorPuntoMinor ("5 puntos = $1"). */
  puntosPorValor?: number;
  /** Lo que descuenta el máximo. */
  maximoMinor?: string;
  /** Cuántos suma con esta compra. */
  aSumar: number;
  canje: { puntos: number; descuentoMinor: string } | null;
  error: string | null;
};

/** El catálogo pidió iniciar sesión (o la sesión venció). */
export class IngresoRequeridoError extends Error {}

const publico = (slug: string, ruta = "") =>
  `${base}/catalogo/${encodeURIComponent(slug)}${ruta}`;

/** Cuánto se espera al servidor; un archivo puede tardar más en subir. */
const ESPERA_MS = 30_000;
const ESPERA_ARCHIVO_MS = 120_000;
/** Las esperas antes de repetir una consulta que no salió. */
const REINTENTOS_MS = [1_000, 3_000];
/** Sin internet, cuánto se espera a que vuelva antes de avisar. */
const ESPERA_INTERNET_MS = 15_000;

/** Un rato, o hasta que vuelva internet si el teléfono sabe que no hay. */
const antesDeRepetir = (ms: number) =>
  new Promise<void>((listo) => {
    const sinInternet = navigator.onLine === false;
    const terminar = () => {
      clearTimeout(reloj);
      if (sinInternet) window.removeEventListener("online", terminar);
      listo();
    };
    const reloj = setTimeout(terminar, sinInternet ? ESPERA_INTERNET_MS : ms);
    if (sinInternet) window.addEventListener("online", terminar);
  });

/**
 * `fetch` con tope de espera y un mensaje que se entienda si se corta internet
 * (SISTEMA-216): el del navegador viene en inglés («Failed to fetch»). En un
 * corte corto las consultas se repiten solas; lo que se envía (un pedido, un
 * mensaje) nunca.
 */
async function conRed(url: string, init: RequestInit): Promise<Response> {
  const esperas = (init.method ?? "GET") === "GET" ? REINTENTOS_MS : [];
  for (let intento = 0; ; intento++) {
    try {
      return await fetch(url, {
        ...init,
        // Un teléfono viejo puede no tenerlo: ahí espera lo que espere la red.
        ...(typeof AbortSignal.timeout === "function"
          ? {
              signal: AbortSignal.timeout(
                init.body instanceof Blob ? ESPERA_ARCHIVO_MS : ESPERA_MS,
              ),
            }
          : {}),
      });
    } catch (causa) {
      const espera = esperas[intento];
      // Si venció el tope, ya se esperó bastante.
      if (espera === undefined || !(causa instanceof TypeError))
        throw new Error(
          "No hay conexión. Revisá tu internet y probá de nuevo.",
        );
      await antesDeRepetir(espera);
    }
  }
}

async function pedirPublico<T>(
  url: string,
  fallback: string,
  init?: RequestInit,
): Promise<T> {
  // La sucursal que eligió el cliente (SISTEMA-173): la API decide si vale.
  const sucursal = sucursalParaLaApi();
  const response = await conRed(url, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(sucursal ? { "X-Catalogo-Sucursal": sucursal } : {}),
      ...init?.headers,
    },
  });
  if (response.status === 401)
    throw new IngresoRequeridoError((await error(response, fallback)).message);
  if (!response.ok) throw await error(response, fallback);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const imagenDeProducto = (
  slug: string,
  productId: string,
  version?: string | null,
  /** Otra de sus fotos, en vez de la principal. */
  foto?: string,
) =>
  publico(
    slug,
    `/productos/${productId}/imagen${foto ? `?foto=${foto}` : version ? `?v=${encodeURIComponent(version)}` : ""}`,
  );
/** La versión cambia la dirección al reemplazar el logo (SISTEMA-125). */
export const logoDelCatalogo = (slug: string, version?: string | null) =>
  publico(slug, version ? `/logo?v=${encodeURIComponent(version)}` : "/logo");
/** Imagen del diseño propio (SISTEMA-139): no cambia, se guarda sin vencer. */
export const imagenDeDiseno = (slug: string, imageId: string) =>
  publico(slug, `/diseno/imagenes/${imageId}`);

/**
 * El borrador del diseño, para la vista previa del editor de la gestión
 * (SISTEMA-139). `codigo` lo da la gestión y vale dos horas.
 */
export const getVistaPreviaDiseno = (slug: string, codigo: string) =>
  pedirPublico<DisenoPublicoCatalogo>(
    publico(slug, `/diseno/vista-previa?codigo=${encodeURIComponent(codigo)}`),
    "No se pudo ver la vista previa del diseño.",
  );

export const imagenDeBanner = (
  slug: string,
  banner: BannerCatalogo,
  /** La imagen para celular (SISTEMA-140). */
  celular = false,
) =>
  publico(
    slug,
    `/banners/${banner.id}/imagen?v=${encodeURIComponent(banner.version)}${
      celular ? "&celu=1" : ""
    }`,
  );

/** Laboratorios con productos visibles (SISTEMA-124). */
export const getLaboratoriosCatalogo = (slug: string) =>
  pedirPublico<{ id: string; name: string; productos: number }[]>(
    publico(slug, "/laboratorios"),
    "No se pudieron ver los laboratorios.",
  );

/** Ofertas vigentes, para filtrar (SISTEMA-124). */
export const getOfertasCatalogo = (slug: string) =>
  pedirPublico<{ id: string; name: string }[]>(
    publico(slug, "/ofertas"),
    "No se pudieron ver las ofertas.",
  );

export const getPortada = (slug: string) =>
  pedirPublico<PortadaCatalogo>(
    publico(slug),
    "Este catálogo no está disponible.",
  );

export function getProductosCatalogo(
  slug: string,
  filtro: {
    q?: string;
    categoria?: string;
    pagina?: number;
    /** Para completar la última fila con las columnas de la pantalla (SISTEMA-187). */
    porPagina?: number;
    ids?: string[];
    soloOfertas?: boolean;
    /** Sólo lo que tiene stock (interruptor "Con stock"). */
    soloConStock?: boolean;
    /** Sólo los favoritos de quien inició sesión (SISTEMA-133). */
    soloFavoritos?: boolean;
    /** Sólo de estos laboratorios, separados por coma (SISTEMA-124). */
    laboratorio?: string;
    /** Sólo los productos de estas ofertas (SISTEMA-124). */
    oferta?: string;
    /** Sólo estos productos, separados por coma (banner, SISTEMA-125). */
    productos?: string;
  },
) {
  const params = new URLSearchParams();
  if (filtro.soloOfertas) params.set("ofertas", "1");
  if (filtro.laboratorio) params.set("laboratorio", filtro.laboratorio);
  if (filtro.oferta) params.set("oferta", filtro.oferta);
  if (filtro.productos) params.set("productos", filtro.productos);
  if (filtro.soloConStock) params.set("stock", "1");
  if (filtro.soloFavoritos) params.set("favoritos", "1");
  if (filtro.ids?.length) params.set("ids", filtro.ids.slice(0, 100).join(","));
  if (filtro.q?.trim()) params.set("q", filtro.q.trim());
  if (filtro.categoria) params.set("categoria", filtro.categoria);
  if (filtro.pagina && filtro.pagina > 1)
    params.set("pagina", String(filtro.pagina));
  if (filtro.porPagina && filtro.porPagina !== PRODUCTOS_POR_PAGINA)
    params.set("porPagina", String(filtro.porPagina));
  const query = params.toString();
  return pedirPublico<{
    total: number;
    pagina: number;
    porPagina: number;
    items: ProductoCatalogo[];
  }>(
    publico(slug, `/productos${query ? `?${query}` : ""}`),
    "No se pudieron ver los productos.",
  );
}

/** Marca o desmarca un producto como favorito (SISTEMA-133). */
export const marcarFavorito = (
  slug: string,
  productId: string,
  favorito: boolean,
) =>
  pedirPublico<{ productId: string; favorito: boolean }>(
    publico(slug, `/favoritos/${productId}`),
    "No se pudo guardar el favorito.",
    { method: favorito ? "PUT" : "DELETE" },
  );

export const getCategoriasCatalogo = (slug: string) =>
  pedirPublico<{ id: string; name: string }[]>(
    publico(slug, "/categorias"),
    "No se pudieron ver las categorías.",
  );

/** Dejar el mail para recibir novedades (SISTEMA-189). */
export const sumarseANovedades = (slug: string, mail: string) =>
  pedirPublico<{ ok: true }>(
    publico(slug, "/novedades"),
    "No se pudo guardar tu mail.",
    { method: "POST", body: JSON.stringify({ mail }) },
  );

/** Botón de arrepentimiento (SISTEMA-189): devuelve el código del trámite. */
export const pedirArrepentimiento = (
  slug: string,
  datos: {
    nombre: string;
    mail: string;
    telefono: string;
    pedido: string;
    detalle: string;
  },
) =>
  pedirPublico<{ codigo: string }>(
    publico(slug, "/arrepentimiento"),
    "No se pudo enviar el pedido.",
    { method: "POST", body: JSON.stringify(datos) },
  );

export const ingresarAlCatalogo = (
  slug: string,
  email: string,
  password: string,
) =>
  pedirPublico<PortadaCatalogo>(
    publico(slug, "/ingresar"),
    "No se pudo ingresar.",
    { method: "POST", body: JSON.stringify({ email, password }) },
  );

/** Registro con correo (SISTEMA-172): le llega el link para confirmarlo. */
export const registrarseEnElCatalogo = (
  slug: string,
  datos: { name: string; email: string; password: string },
) =>
  pedirPublico<{ email: string }>(
    publico(slug, "/registrarse"),
    "No se pudo crear el usuario.",
    { method: "POST", body: JSON.stringify(datos) },
  );

/** Abrió el link del correo: se crea el usuario y queda ingresado. */
export const confirmarRegistro = (slug: string, token: string) =>
  pedirPublico<PortadaCatalogo>(
    publico(slug, "/registro/confirmar"),
    "No se pudo confirmar el correo.",
    { method: "POST", body: JSON.stringify({ token }) },
  );

/** Ingreso o registro con el token del botón de Google (SISTEMA-172). */
export const ingresarConGoogle = (slug: string, credential: string) =>
  pedirPublico<PortadaCatalogo>(
    publico(slug, "/google"),
    "No se pudo ingresar con Google.",
    { method: "POST", body: JSON.stringify({ credential }) },
  );

/** "Olvidé mi contraseña" (SISTEMA-172). */
export const pedirRecuperacion = (slug: string, email: string) =>
  pedirPublico<{ email: string }>(
    publico(slug, "/recuperar"),
    "No se pudo mandar el correo.",
    { method: "POST", body: JSON.stringify({ email }) },
  );

/** Contraseña nueva con el link del correo; deja ingresado (SISTEMA-172). */
export const restablecerContrasena = (
  slug: string,
  token: string,
  password: string,
) =>
  pedirPublico<PortadaCatalogo>(
    publico(slug, "/restablecer"),
    "No se pudo cambiar la contraseña.",
    { method: "POST", body: JSON.stringify({ token, password }) },
  );

export const salirDelCatalogo = (slug: string) =>
  pedirPublico<void>(publico(slug, "/salir"), "No se pudo salir.", {
    method: "POST",
  });

export const getMisPedidos = (slug: string) =>
  pedirPublico<Pedido[]>(
    publico(slug, "/pedidos"),
    "No se pudieron ver tus pedidos.",
  );

export const getMiPedido = (slug: string, id: string) =>
  pedirPublico<Pedido>(
    publico(slug, `/pedidos/${id}`),
    "No se pudo ver el pedido.",
  );

export const enviarPedido = (
  slug: string,
  pedido: {
    requestId: string;
    items: { productId: string; quantity: number }[];
    delivery: Entrega;
    deliveryAddress?: string;
    notes?: string;
    expectedTotalMinor?: string;
    /** Puntos que aparta para este pedido (SISTEMA-129). */
    pointsToRedeem?: number;
    /** Cómo paga (SISTEMA-129). */
    paymentMethod?: FormaDePago;
    /** Punto de la dirección de entrega (SISTEMA-173). */
    deliveryLatitude?: number;
    deliveryLongitude?: number;
  },
) =>
  pedirPublico<Pedido>(
    publico(slug, "/pedidos"),
    "No se pudo enviar el pedido.",
    {
      method: "POST",
      body: JSON.stringify(pedido),
    },
  );

export const cancelarMiPedido = (slug: string, id: string) =>
  pedirPublico<Pedido>(
    publico(slug, `/pedidos/${id}/cancelar`),
    "No se pudo cancelar el pedido.",
    { method: "POST" },
  );

/** Otra forma de pago para un pedido que espera el pago online (SISTEMA-182). */
export const cambiarFormaDePagoDelPedido = (
  slug: string,
  id: string,
  paymentMethod: FormaDePago,
) =>
  pedirPublico<Pedido>(
    publico(slug, `/pedidos/${id}/forma-de-pago`),
    "No se pudo cambiar la forma de pago.",
    { method: "POST", body: JSON.stringify({ paymentMethod }) },
  );

/** Pagar con tarjeta (SISTEMA-179): sólo el token del formulario seguro. */
export const pagarConTarjeta = (
  slug: string,
  id: string,
  datos: {
    token: string;
    metodo: string;
    tipo: string;
    cuotas: number;
    email?: string;
    /** Lo que el cliente vio y aceptó pagar. */
    importeEsperadoMinor?: string;
    /** Documento del titular (SISTEMA-182): ayuda a que se apruebe. */
    documentoTipo?: string;
    documentoNumero?: string;
  },
) =>
  pedirPublico<EstadoDelCobro>(
    publico(slug, `/pedidos/${id}/pagar`),
    "No se pudo hacer el pago.",
    { method: "POST", body: JSON.stringify(datos) },
  );

/** Pagar en la página de Mercado Pago o de MODO: devuelve a dónde ir. */
export const pagarEnSuPagina = (
  slug: string,
  id: string,
  importeEsperadoMinor?: string,
) =>
  pedirPublico<EstadoDelCobro>(
    publico(slug, `/pedidos/${id}/pagar-billetera`),
    "No se pudo abrir la página de pago.",
    { method: "POST", body: JSON.stringify({ importeEsperadoMinor }) },
  );

export const estadoDelPago = (slug: string, id: string) =>
  pedirPublico<EstadoDelCobro>(
    publico(slug, `/pedidos/${id}/pago`),
    "No se pudo ver el estado del pago.",
  );

/** Convenios que podrían aplicar con lo que se sabe de la tarjeta. */
export const beneficiosDePago = (
  slug: string,
  datos: {
    canal: "TARJETA" | "MODO" | "BILLETERA_MP";
    orderId: string;
    marca?: string;
    tipo?: string;
    emisor?: string;
    cuotas?: number;
  },
) =>
  pedirPublico<{
    aplican: BeneficioDePago[];
    otros: BeneficioDePago[];
    aviso: string | null;
    /** Lo que se cobraría con esta tarjeta. */
    aCobrarMinor: string | null;
    descuentoMinor: string | null;
  }>(publico(slug, "/beneficios"), "No se pudieron ver los beneficios.", {
    method: "POST",
    body: JSON.stringify(datos),
  });

export const cotizarCarrito = (
  slug: string,
  items: { productId: string; quantity: number }[],
  /** Puntos que quiere usar (SISTEMA-129). */
  pointsToRedeem = 0,
) =>
  pedirPublico<Cotizacion>(
    publico(slug, "/cotizar"),
    "No se pudieron calcular los precios.",
    {
      method: "POST",
      body: JSON.stringify(
        pointsToRedeem ? { items, pointsToRedeem } : { items },
      ),
    },
  );

// --- Puntos (SISTEMA-129) ---------------------------------------------------------

export type MovimientoDePuntos = {
  id: string;
  type: "EARN" | "REDEEM" | "REVERSAL" | "EXPIRE" | "ADJUSTMENT";
  channel: "POS" | "CATALOG" | null;
  points: number;
  expiresAt: string | null;
  createdAt: string;
  pedidoNumero: number | null;
};

export type MisPuntos = {
  saldo: number;
  reservado: number;
  disponible: number;
  porVencer: { puntos: number; fecha: string } | null;
  valorPuntoMinor: string;
  puntosPorValor?: number;
  /** Cuánto valen los disponibles como descuento. */
  disponibleMinor?: string;
  forma:
    | { tipo: "PER_AMOUNT"; cadaMinor: string | null }
    | { tipo: "PERCENT"; porcentajeBps: number | null };
  minimo: number;
  vencenEnMeses: number | null;
  movimientos: MovimientoDePuntos[];
};

export const getMisPuntos = (slug: string) =>
  pedirPublico<MisPuntos>(
    publico(slug, "/puntos"),
    "No se pudieron ver tus puntos.",
  );

// --- Mi cuenta (SISTEMA-124) ------------------------------------------------------

export type EstadoComprobante = "VENCIDO" | "VENCE_PRONTO" | "AL_DIA";
export type TipoMovimiento =
  "REMITO" | "VENTA" | "COBRO" | "DEVOLUCION" | "AJUSTE";

/** Cuenta corriente del cliente en la farmacia. Importes en centavos. */
/** Qué documentos se pueden abrir de un comprobante (remito, factura). */
export type DocumentosDeComprobante = {
  saleId: string;
  remito: boolean;
  factura: boolean;
  /** Comprobante interno de la venta (SISTEMA-129). */
  interno?: boolean;
} | null;

export type MiCuenta = {
  /** Positivo: lo que debe; negativo: saldo a favor. */
  saldoMinor: string;
  porPagarMinor: string;
  vencidoMinor: string;
  comprobantesVencidos: number;
  /** Límite de crédito (null: sin límite). */
  limiteMinor: string | null;
  disponibleMinor: string | null;
  /** Plazo de pago en días (null: sin plazo; 0: contado). */
  plazoDias: number | null;
  ultimoPago: { fecha: string; importeMinor: string } | null;
  pendientes: {
    saleId: string;
    comprobante: string;
    factura: string | null;
    documentos: DocumentosDeComprobante;
    /** `id` sólo si el pedido lo hizo este usuario (se abre en Mis pedidos). */
    pedido: { numero: number; id: string | null } | null;
    fecha: string | null;
    /** AAAA-MM-DD. */
    vence: string | null;
    estado: EstadoComprobante;
    /** Días hasta el vencimiento (negativo: vencido hace tantos días). */
    dias: number | null;
    totalMinor: string;
    pagadoMinor: string;
    saldoMinor: string;
  }[];
  pagos: {
    id: string;
    fecha: string;
    recibo: string | null;
    importeMinor: string;
    /** Saldo de la cuenta después del pago. */
    saldoDespuesMinor: string | null;
    medios: { medio: string; importeMinor: string }[];
    aplicadoA: {
      comprobante: string;
      documentos: DocumentosDeComprobante;
      importeMinor: string;
    }[];
  }[];
  /** Del más nuevo al más viejo, con el saldo después de cada uno. */
  movimientos: {
    id: string;
    fecha: string;
    tipo: TipoMovimiento;
    concepto: string;
    comprobante: string;
    factura: string | null;
    documentos: DocumentosDeComprobante;
    /** Un pago abre su recibo. */
    reciboId: string | null;
    debeMinor: string | null;
    haberMinor: string | null;
    saldoMinor: string;
  }[];
  movimientosTotales: number;
};

export const getMiCuenta = (slug: string) =>
  pedirPublico<MiCuenta>(publico(slug, "/cuenta"), "No se pudo ver tu cuenta.");

export type TipoDeActividad = "COMPRA" | "PAGO" | "DEVOLUCION";

/**
 * "Todos mis movimientos" de Mi cuenta (SISTEMA-139): compras con cómo se
 * pagaron, pagos de la cuenta y devoluciones, tenga o no cuenta corriente.
 */
export type MiActividad = {
  movimientos: {
    id: string;
    fecha: string;
    tipo: TipoDeActividad;
    comprobante: string;
    /** Qué canceló un pago o qué corrige una nota. */
    referencia: string | null;
    pedido: { numero: number; id: string | null } | null;
    documentos: DocumentosDeComprobante;
    /** Un pago abre su recibo. */
    reciboId: string | null;
    formas: { forma: string; importeMinor: string; cuentaCorriente: boolean }[];
    importeMinor: string;
    /** Compra pagada toda en el momento. */
    contado: boolean;
  }[];
  /** Hay compras más viejas que no vinieron. */
  recortado: boolean;
  comprasTotales: number;
};

export const getMiActividad = (slug: string) =>
  pedirPublico<MiActividad>(
    publico(slug, "/cuenta/actividad"),
    "No se pudieron ver tus movimientos.",
  );

/** Factura de ARCA autorizada, con lo que guardó la farmacia al emitirla. */
export type FacturaDelPortal = {
  /** Una nota de débito es un cargo que se suma a una factura. */
  clase?: "FACTURA" | "NOTA_DEBITO";
  letra: "A" | "B" | "C";
  codigo: string;
  numero: string;
  fecha: string | null;
  /** Homologación: factura de prueba, sin validez fiscal. */
  prueba: boolean;
  emisor: {
    razonSocial: string | null;
    cuit: string | null;
    condicionIva: string | null;
    domicilio: string | null;
    ingresosBrutos: string | null;
    inicioActividades: string | null;
  };
  receptor: {
    nombre: string | null;
    documento: string | null;
    condicionIva: string | null;
    domicilio?: string | null;
  };
  renglones: {
    descripcion: string;
    cantidad: number;
    precioUnitarioMinor: string;
    descuentoMinor: string;
    importeMinor: string;
    /** Sólo en la A: «IVA 21 %». Los precios van sin IVA. */
    alicuota?: string | null;
  }[];
  subtotalMinor: string;
  descuentoMinor: string;
  totalMinor: string;
  iva?: ComprobanteParaImprimir["iva"];
  leyendas?: string[];
  cae: string;
  vencimientoCae: string | null;
  qrUrl: string | null;
  /** Nota de débito: el número de la factura a la que se suma. */
  asociado?: string | null;
};

export type ComprobanteDeCuenta = {
  remito: {
    foto: FotoRemito;
    anulado: boolean;
    motivoAnulacion: string | null;
  } | null;
  factura: FacturaDelPortal | null;
  /** Comprobante interno de la venta (SISTEMA-129). */
  interno?: ComprobanteParaImprimir | null;
  /** Nombre de la farmacia. */
  emisor: string;
  /** Plantilla del Comprobante A4: el documento se ve como el impreso (SISTEMA-124). */
  plantilla: Plantilla;
};

export const getMiComprobante = (slug: string, saleId: string) =>
  pedirPublico<ComprobanteDeCuenta>(
    publico(slug, `/cuenta/comprobantes/${saleId}`),
    "No se pudo ver el comprobante.",
  );

/** Recibo de un pago, con los datos del recibo impreso (SISTEMA-124). */
export type ReciboDeCuenta = {
  recibo: ReciboParaImprimir;
  emisor: EmisorDeCuenta;
  cliente: ClienteDeCuenta;
  plantilla: Plantilla;
};

export const getMiRecibo = (slug: string, movementId: string) =>
  pedirPublico<ReciboDeCuenta>(
    publico(slug, `/cuenta/recibos/${movementId}`),
    "No se pudo ver el recibo.",
  );

// --- Juegos (SISTEMA-132) ---------------------------------------------------

export type TipoDeJuego =
  "RULETA" | "RASPADITA" | "CAJAS" | "GACHAPON" | "HUEVO";
export type TipoDePremio =
  | "DESCUENTO_PORCENTAJE"
  | "DESCUENTO_MONTO"
  | "ENVIO_GRATIS"
  | "REGALO"
  | "PUNTOS"
  | "TICKETS"
  | "NADA";
export type EstadoJugada =
  "SIN_PREMIO" | "ACREDITADO" | "PENDIENTE" | "CANJEADO" | "VENCIDO";

export type JuegoPublico = {
  id: string;
  tipo: TipoDeJuego;
  nombre: string;
  descripcion: string;
  /** Null: no se juega con tickets (o con puntos). */
  costoTickets: number | null;
  costoPuntos: number | null;
  limiteDiario: number | null;
  jugadasHoy: number;
  premios: {
    id: string;
    nombre: string;
    /** Qué se lleva o las condiciones (puede estar vacío). */
    descripcion?: string;
    tipo: TipoDePremio;
    color: string | null;
    /** Probabilidad en centésimos de %. */
    probabilidadBps: number;
  }[];
};

export type Juegos = {
  ticketsActivos: boolean;
  ticketCadaMinor: string | null;
  /** Null sin sesión. */
  tickets: number | null;
  puntos: number | null;
  juegos: JuegoPublico[];
};

export type Jugada = {
  id: string;
  juego: string;
  pago: "TICKETS" | "PUNTOS";
  costo: number;
  premio: string;
  premioTipo: TipoDePremio;
  /** Qué se lleva o las condiciones del premio. */
  premioDescripcion?: string;
  premioDetalle: string;
  estado: EstadoJugada;
  codigo: string | null;
  venceEn: string | null;
  canjeadoEn: string | null;
  createdAt: string;
};

export type ResultadoDeJugada = {
  jugada: Jugada;
  premioId: string | null;
  tickets: number;
  puntos: number | null;
};

export const getJuegos = (slug: string) =>
  pedirPublico<Juegos>(
    publico(slug, "/juegos"),
    "No se pudieron ver los juegos.",
  );

export const getMisPremios = (slug: string) =>
  pedirPublico<Jugada[]>(
    publico(slug, "/juegos/premios"),
    "No se pudieron ver tus premios.",
  );

export const jugar = (
  slug: string,
  juegoId: string,
  datos: { requestId: string; pago: "TICKETS" | "PUNTOS" },
) =>
  pedirPublico<ResultadoDeJugada>(
    publico(slug, `/juegos/${juegoId}/jugar`),
    "No se pudo jugar. Volvé a intentarlo.",
    { method: "POST", body: JSON.stringify(datos) },
  );

/** Lo que devuelve el chat: los mensajes, cuántos no leyó y el aviso de horario. */
export type ChatDeLaFarmacia = {
  mensajes: MensajeChat[];
  sinLeer: number;
  fueraDeHorario: string | null;
  /** El asistente está armando la respuesta: van los puntitos (DRO-40). */
  asistenteEscribiendo?: boolean;
  /** Alguien de la farmacia está escribiendo. */
  equipoEscribiendo?: boolean;
  /** Con quién habla (SISTEMA-173): una conversación por sucursal. */
  sucursal?: { id: string; nombre: string } | null;
  /** Con varias sucursales y sin elegir: primero hay que elegir con cuál. */
  elegirSucursal?: boolean;
};

/** Avisa que el cliente está escribiendo; si falla, no pasa nada. */
export const avisarQueEscribo = (slug: string) =>
  pedirPublico<void>(publico(slug, "/chat/escribiendo"), "", {
    method: "POST",
  }).catch(() => undefined);

/**
 * Mensajes del chat (DRO-39). `desde`: sólo lo nuevo; `leer`: con la
 * ventanita abierta, marca leído lo de la farmacia.
 */
export const getChat = (
  slug: string,
  desde: string | undefined,
  leer: boolean,
) => {
  const query = new URLSearchParams();
  if (desde) query.set("desde", desde);
  if (leer) query.set("leer", "1");
  const texto = query.toString();
  return pedirPublico<ChatDeLaFarmacia>(
    publico(slug, `/chat${texto ? `?${texto}` : ""}`),
    "No se pudo ver el chat.",
  );
};

/** Manda un archivo: los bytes en el cuerpo, el nombre en la dirección. */
export const adjuntarEnChat = (
  slug: string,
  requestId: string,
  nombre: string,
  contenido: Blob,
) =>
  pedirPublico<MensajeChat>(
    publico(
      slug,
      `/chat/archivos?${new URLSearchParams({ requestId, nombre })}`,
    ),
    "No se pudo mandar el archivo.",
    {
      method: "POST",
      headers: {
        "Content-Type": contenido.type || "application/octet-stream",
      },
      body: contenido,
    },
  );

/**
 * Adjunta el comprobante de una transferencia (SISTEMA-179): los bytes en el
 * cuerpo, el nombre en la dirección.
 */
export const adjuntarComprobante = (
  slug: string,
  pedidoId: string,
  nombre: string,
  contenido: Blob,
) =>
  pedirPublico<Pedido>(
    publico(
      slug,
      `/pedidos/${pedidoId}/comprobantes?${new URLSearchParams({ nombre })}`,
    ),
    "No se pudo adjuntar el comprobante.",
    {
      method: "POST",
      headers: {
        "Content-Type": contenido.type || "application/octet-stream",
      },
      body: contenido,
    },
  );

/** Indica a cuál de las cuentas de la farmacia transfirió (SISTEMA-179). */
export const indicarCuentaTransferida = (
  slug: string,
  pedidoId: string,
  posicion: number,
) =>
  pedirPublico<Pedido>(
    publico(slug, `/pedidos/${pedidoId}/cuenta`),
    "No se pudo guardar la cuenta.",
    { method: "POST", body: JSON.stringify({ posicion }) },
  );

/** Dirección de un comprobante propio (con la cookie de la farmacia). */
export const archivoDeComprobante = (
  slug: string,
  pedidoId: string,
  comprobanteId: string,
) => publico(slug, `/pedidos/${pedidoId}/comprobantes/${comprobanteId}`);

/** Dirección de un archivo del chat (con la cookie de la farmacia). */
export const archivoDelChat = (slug: string, messageId: string) =>
  publico(slug, `/chat/archivos/${messageId}`);

/** Sticker para el selector; la versión cambia la dirección de la imagen. */
export type StickerDelCatalogo = { id: string; title: string; version: string };

export const getStickers = (slug: string) =>
  pedirPublico<StickerDelCatalogo[]>(
    publico(slug, "/stickers"),
    "No se pudieron ver los stickers.",
  );

export const imagenDeSticker = (
  slug: string,
  stickerId: string,
  version?: string | null,
) =>
  publico(
    slug,
    `/stickers/${encodeURIComponent(stickerId)}/imagen${version ? `?v=${encodeURIComponent(version)}` : ""}`,
  );

export const escribirEnChat = (
  slug: string,
  mensaje:
    | { requestId: string; body: string }
    | { requestId: string; stickerId: string },
) =>
  pedirPublico<MensajeChat>(
    publico(slug, "/chat"),
    "No se pudo enviar el mensaje.",
    { method: "POST", body: JSON.stringify(mensaje) },
  );

// ── Varias sucursales (SISTEMA-173) ───────────────────────────────────────

/** Las sucursales del catálogo, de la más cercana a la más lejana al punto. */
export const getSucursalesCatalogo = (
  slug: string,
  punto?: { latitud: number; longitud: number } | null,
) =>
  pedirPublico<{ modo: "UNICA" | "VARIAS"; sucursales: SucursalPublica[] }>(
    publico(
      slug,
      punto
        ? `/sucursales?lat=${punto.latitud}&lng=${punto.longitud}`
        : "/sucursales",
    ),
    "No se pudieron ver las sucursales.",
  );

export type DireccionEncontrada = {
  texto: string;
  latitud: number;
  longitud: number;
};

/** Busca una dirección escrita para ubicarla en el mapa. */
export const buscarDirecciones = (slug: string, texto: string) =>
  pedirPublico<{ direcciones: DireccionEncontrada[] }>(
    publico(slug, `/direcciones?q=${encodeURIComponent(texto)}`),
    "No se pudo buscar la dirección.",
  ).then((r) => r.direcciones);

/** La dirección de un punto del mapa (se completa sola); null si no hay. */
export const direccionDelPunto = (
  slug: string,
  punto: { latitud: number; longitud: number },
) =>
  pedirPublico<{ direccion: string | null }>(
    publico(
      slug,
      `/direcciones/punto?lat=${punto.latitud}&lng=${punto.longitud}`,
    ),
    "No se pudo saber la dirección de ese punto.",
  )
    .then((r) => r.direccion)
    .catch(() => null);

/** Guarda lo que eligió el cliente con sesión (lo encuentra en otro dispositivo). */
export const guardarMiUbicacion = (
  slug: string,
  eleccion: EleccionDeEntrega | null,
) =>
  pedirPublico<{ ok: boolean }>(
    publico(slug, "/mi-ubicacion"),
    "No se pudo guardar la sucursal elegida.",
    {
      method: "PUT",
      body: JSON.stringify({
        sucursalId: eleccion?.sucursalId ?? null,
        entrega: eleccion?.entrega ?? null,
        direccion: eleccion?.direccion ?? null,
        latitud: eleccion?.latitud ?? null,
        longitud: eleccion?.longitud ?? null,
      }),
    },
  );
