/**
 * Chat del catálogo (DRO-39): la farmacia con usuario le escribe a la
 * droguería y la droguería contesta desde la gestión. Lógica pura de la
 * ventanita.
 */

import type { AdjuntoDelChat } from "./archivos-chat";
import { agregarAlCarrito, type RenglonCarrito } from "./carrito";

/** BOT: el asistente automático de la farmacia (SISTEMA-135). */
export type AutorMensaje = "CUSTOMER" | "STAFF" | "BOT";

export type MensajeChat = {
  id: string;
  author: AutorMensaje;
  authorName: string;
  /** Con sticker, `body` es su nombre (para la bandeja y los avisos). */
  body: string;
  stickerId?: string | null;
  /** Archivo adjunto; `body` es su nombre. */
  attachment?: AdjuntoDelChat | null;
  /** Botones de atajo que dejó el asistente debajo de su mensaje. */
  shortcuts?: Atajo[];
  createdAt: string;
};

/**
 * Un botón del asistente que lleva directo a lo que buscaba la farmacia
 * (DRO-39). Lo arma la API, sólo con ids y búsquedas reales.
 */
export type Atajo =
  | {
      tipo: "documento";
      saleId: string;
      /** La factura de ARCA o el comprobante interno de la compra (SISTEMA-135). */
      documento: "factura" | "interno";
      /** "Factura B 00003-00000012" o "Comprobante interno de tu compra del 5/12". */
      etiqueta: string;
    }
  | { tipo: "busqueda"; q: string; etiqueta: string }
  | { tipo: "producto"; productId: string; etiqueta: string }
  | { tipo: "ofertas"; q?: string; etiqueta: string }
  | { tipo: "pedido"; orderId: string; etiqueta: string }
  | { tipo: "pedidos"; etiqueta: string }
  | { tipo: "cuenta"; seccion: "cuenta" | "todos"; etiqueta: string }
  | { tipo: "carrito"; etiqueta: string }
  /**
   * Suma estos productos al carrito (DRO-40): el pedido que la farmacia le
   * escribió al asistente. Sólo cuando ella lo toca.
   */
  | { tipo: "agregar"; renglones: RenglonDelChat[]; etiqueta: string };

/** Un producto del botón «Agregar al carrito» del asistente. */
export type RenglonDelChat = {
  productId: string;
  cantidad: number;
  name: string;
  presentation: string | null;
  priceMinor: string | null;
  hasImage: boolean;
  imageVersion: string | null;
};

/**
 * El carrito con lo que dejó listo el asistente: suma las cantidades a lo
 * que ya tenía (el precio que vale lo calcula la API al cotizar).
 */
export function conLoDelChat(
  carrito: readonly RenglonCarrito[],
  renglones: readonly RenglonDelChat[],
): RenglonCarrito[] {
  return renglones.reduce<RenglonCarrito[]>(
    (actual, r) =>
      agregarAlCarrito(
        actual,
        {
          productId: r.productId,
          name: r.name,
          presentation: r.presentation,
          priceMinor: r.priceMinor,
          hasImage: r.hasImage,
          imageVersion: r.imageVersion,
        },
        r.cantidad,
      ),
    [...carrito],
  );
}

const conBusqueda = (ruta: string, params: Record<string, string>) => {
  const query = new URLSearchParams(params).toString();
  return query ? `${ruta}?${query}` : ruta;
};

/**
 * A dónde lleva cada atajo dentro del catálogo. `conCatalogo`: si el inicio
 * tiene el catálogo con filtros; con un diseño propio que no lo pone, la
 * búsqueda va a /buscar (en el inicio no la leería nadie).
 */
export function rutaDelAtajo(slug: string, atajo: Atajo, conCatalogo: boolean) {
  const base = `/${slug}`;
  const id = (valor: string) => encodeURIComponent(valor);
  switch (atajo.tipo) {
    case "documento":
      // La hoja del comprobante en Mi cuenta: ahí se imprime o se guarda en PDF.
      return `${base}/cuenta/comprobante/${id(atajo.saleId)}?doc=${atajo.documento}`;
    case "busqueda":
      return conBusqueda(conCatalogo ? base : `${base}/buscar`, { q: atajo.q });
    case "producto":
      // La ficha del producto, desde donde se agrega al carrito.
      return conBusqueda(base, { ver: atajo.productId });
    case "ofertas":
      return conBusqueda(`${base}/ofertas`, atajo.q ? { q: atajo.q } : {});
    case "pedido":
      return `${base}/pedidos/${id(atajo.orderId)}`;
    case "pedidos":
      return `${base}/pedidos`;
    case "cuenta":
      return atajo.seccion === "todos"
        ? `${base}/cuenta?seccion=todos`
        : `${base}/cuenta`;
    case "carrito":
    case "agregar":
      return `${base}/carrito`;
  }
}

/** Un mensaje propio que todavía no confirmó el servidor. */
export type MensajePendiente = {
  requestId: string;
  /** Con sticker, su nombre. */
  body: string;
  stickerId?: string;
  /** Archivo listo para mandar (se guarda para poder reintentar). */
  archivo?: { contenido: Blob; nombre: string };
  /** Cuándo se mandó: muestra la hora desde el principio. */
  desde: string;
  fallo: boolean;
};

/** Junta lo que llegó con lo que ya había, sin repetir y en orden. */
export function unirMensajes(
  actuales: readonly MensajeChat[],
  nuevos: readonly MensajeChat[],
): MensajeChat[] {
  const porId = new Map(actuales.map((m) => [m.id, m]));
  for (const mensaje of nuevos) porId.set(mensaje.id, mensaje);
  return [...porId.values()].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

/** Desde dónde pedir lo nuevo: el último mensaje que se tiene. */
export const ultimoMomento = (mensajes: readonly MensajeChat[]) =>
  mensajes.at(-1)?.createdAt;

const ZONA = "America/Argentina/Buenos_Aires";

/** Hora del mensaje: "14:05". */
export const horaDelMensaje = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: ZONA,
  }).format(new Date(iso));

const diaCivil = (fecha: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(fecha);

/** Separador de día: "Hoy", "Ayer" o "lun 7 dic". */
export function diaDelMensaje(iso: string, ahora = new Date()) {
  const dia = diaCivil(new Date(iso));
  if (dia === diaCivil(ahora)) return "Hoy";
  if (dia === diaCivil(new Date(ahora.getTime() - 86_400_000))) return "Ayer";
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: ZONA,
  })
    .format(new Date(iso))
    .replace(/\./g, "");
}

/** Dígitos para wa.me ("+54 9 376 412-3456" → "5493764123456"); null si no sirve. */
export function enlaceDeWhatsapp(telefono: string | null | undefined) {
  if (!telefono?.trim().startsWith("+")) return null;
  const digitos = telefono.replace(/[\s()+.-]/g, "");
  return /^[1-9]\d{6,14}$/.test(digitos) ? `https://wa.me/${digitos}` : null;
}

/**
 * Altura del botón según lo que hay abajo: en el celular, la barra de
 * navegación; en las páginas de productos con algo en el carrito, la tarjeta
 * del carrito (más alta con la barra del pedido mínimo). El botón va siempre
 * arriba de las dos, así no tapa el botón de ver el carrito.
 */
export function alturaDelBoton(
  conNavegacion: boolean,
  tarjetaCarrito: "NINGUNA" | "SIMPLE" | "CON_MINIMO",
): string {
  const celular = !conNavegacion
    ? "bottom-[calc(1rem+env(safe-area-inset-bottom))]"
    : tarjetaCarrito === "CON_MINIMO"
      ? "bottom-[calc(12rem+env(safe-area-inset-bottom))]"
      : tarjetaCarrito === "SIMPLE"
        ? "bottom-[calc(9.25rem+env(safe-area-inset-bottom))]"
        : "bottom-[calc(4.75rem+env(safe-area-inset-bottom))]";
  // Hasta 1536 px la tarjeta del carrito es más baja (barra-carrito.tsx).
  const escritorio =
    tarjetaCarrito === "CON_MINIMO"
      ? "md:bottom-[7.25rem] 2xl:bottom-[8.5rem]"
      : tarjetaCarrito === "SIMPLE"
        ? "md:bottom-[4.75rem] 2xl:bottom-[5.75rem]"
        : "md:bottom-6";
  return `${celular} ${escritorio}`;
}

/** Cada cuánto se consulta: seguido con la ventanita abierta, de a ratos cerrada. */
export const CONSULTA_ABIERTO_MS = 4_000;
export const CONSULTA_CERRADO_MS = 30_000;
/** Mientras el asistente escribe, más seguido: la respuesta aparece enseguida. */
export const CONSULTA_ESCRIBIENDO_MS = 1_500;
/** Cada cuánto se avisa, como mucho, que se está escribiendo (DRO-40). */
export const AVISO_ESCRIBIENDO_MS = 3_000;

/**
 * Si toca avisar que se está escribiendo: hay texto y pasó el tiempo desde el
 * último aviso.
 */
export const tocaAvisar = (texto: string, ultimoAviso: number, ahora: number) =>
  texto.trim().length > 0 && ahora - ultimoAviso >= AVISO_ESCRIBIENDO_MS;
/** La burbuja aparece a los 2 segundos de entrar y se va sola a los 8. */
export const BURBUJA_APARECE_MS = 2_000;
export const BURBUJA_DURA_MS = 8_000;
