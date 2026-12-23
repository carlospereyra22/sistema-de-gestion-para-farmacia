import { apiFetch } from "./api-fetch";
import type { AdjuntoDelChat } from "./archivos-chat";

/**
 * Mensajes del chat del catálogo (DRO-39): la bandeja de la droguería y cada
 * conversación con una farmacia.
 */

const base = import.meta.env.VITE_API_URL ?? "http://localhost:3020/api/v1";

/** BOT: el asistente automático de la droguería. */
export type AutorMensaje = "CUSTOMER" | "STAFF" | "BOT";

export type MensajeChat = {
  id: string;
  author: AutorMensaje;
  /** Quien escribió: el usuario del portal o la persona de la droguería. */
  authorName: string;
  /** Con sticker, `body` es su nombre (para la bandeja y los avisos). */
  body: string;
  stickerId?: string | null;
  /** Archivo adjunto; `body` es su nombre. */
  attachment?: AdjuntoDelChat | null;
  /**
   * Los botones de atajo que le dejó el asistente a la farmacia (DRO-39): un
   * remito o una factura, una búsqueda, la ficha de un producto, un pedido...
   * En la gestión sólo se muestra qué recibió.
   */
  shortcuts?: { tipo: string; etiqueta: string }[];
  createdAt: string;
};

/** Mensaje nuevo: texto o un sticker. */
export type MensajeNuevo =
  | { requestId: string; body: string }
  | { requestId: string; stickerId: string };

/** Sticker del set de la droguería (`propio: false`) o subido por ella. */
export type StickerDeLaGestion = {
  id: string;
  title: string;
  propio: boolean;
  /** Los quitados no se ofrecen, pero se siguen viendo en los mensajes viejos. */
  active: boolean;
  dataUrl: string;
};

export type ChatEnBandeja = {
  id: string;
  customerId: string;
  customerName: string;
  /** Sucursal con la que habla el cliente (SISTEMA-173). */
  branchId?: string;
  branchName?: string;
  lastMessageAt: string;
  lastMessagePreview: string;
  lastAuthor: AutorMensaje;
  sinLeer: number;
  /** La farmacia leyó la última respuesta. */
  leidoPorLaFarmacia: boolean;
  /** La empresa tiene la IA del catálogo (una API anterior no lo dice). */
  asistente?: boolean;
};

export type Conversacion = {
  id: string;
  customerId: string;
  customerName: string;
  branchId?: string;
  branchName?: string;
  leidoPorLaFarmaciaHasta: string | null;
  /** La farmacia está escribiendo (DRO-40). */
  farmaciaEscribiendo?: boolean;
  mensajes: MensajeChat[];
};

export type ResumenSinLeer = {
  chats: number;
  mensajes: number;
  ultimo: {
    chatId: string;
    customerName: string;
    branchName?: string;
    preview: string;
    at: string;
  } | null;
};

/** Lo que aprendió el asistente del chat y lo que no supo contestar. */
export type RespuestaDelAsistente = {
  id: string;
  question: string;
  answer: string;
  active: boolean;
  uses: number;
  updatedAt: string;
};

export type PreguntaSinRespuesta = {
  id: string;
  chatId: string;
  customerName: string;
  body: string;
  createdAt: string;
};

export type AprendizajeDelAsistente = {
  /** El servidor tiene IA configurada para entender mejor las preguntas. */
  iaConfigurada: boolean;
  respuestas: RespuestaDelAsistente[];
  sinResponder: PreguntaSinRespuesta[];
};

/** Error con el código de la respuesta: 403 es "sin permiso". */
export class ErrorDeMensajes extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function mensajeDeError(response: Response, fallback: string) {
  try {
    const result = (await response.json()) as { message?: string | string[] };
    return Array.isArray(result.message)
      ? result.message.join(", ")
      : (result.message ?? fallback);
  } catch {
    return fallback;
  }
}

async function pedir<T>(
  token: string,
  url: string,
  fallback: string,
  init?: RequestInit,
): Promise<T> {
  const response = await apiFetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) {
    let mensaje = fallback;
    try {
      const result = (await response.json()) as { message?: string | string[] };
      mensaje = Array.isArray(result.message)
        ? result.message.join(", ")
        : (result.message ?? fallback);
    } catch {
      // Se queda el texto general.
    }
    throw new ErrorDeMensajes(mensaje, response.status);
  }
  return (await response.json()) as T;
}

const ruta = (organizationId: string, resto = "") =>
  `${base}/organizations/${organizationId}/mensajes${resto}`;

/** Cada cuánto se avisa, como mucho, que se está escribiendo (DRO-40). */
export const AVISO_ESCRIBIENDO_MS = 3_000;

/** Si toca avisar que se está escribiendo: hay texto y pasó el tiempo. */
export const tocaAvisar = (texto: string, ultimoAviso: number, ahora: number) =>
  texto.trim().length > 0 && ahora - ultimoAviso >= AVISO_ESCRIBIENDO_MS;

export const mensajesApi = {
  /** Avisa que está escribiendo: la farmacia ve los puntitos (DRO-40). */
  escribiendo: async (
    token: string,
    organizationId: string,
    chatId: string,
  ) => {
    try {
      await apiFetch(ruta(organizationId, `/${chatId}/escribiendo`), {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Es sólo un aviso: si falla, no pasa nada.
    }
  },
  bandeja: (token: string, organizationId: string, sucursal?: string) =>
    pedir<ChatEnBandeja[]>(
      token,
      sucursal
        ? `${ruta(organizationId)}?sucursal=${encodeURIComponent(sucursal)}`
        : ruta(organizationId),
      "No se pudieron ver los mensajes.",
    ),
  sinLeer: (token: string, organizationId: string) =>
    pedir<ResumenSinLeer>(
      token,
      ruta(organizationId, "/sin-leer"),
      "No se pudieron ver los mensajes sin leer.",
    ),
  /** `desde`: sólo lo nuevo; `leer`: marca leído lo de la farmacia. */
  conversacion: (
    token: string,
    organizationId: string,
    chatId: string,
    desde: string | undefined,
    leer: boolean,
  ) => {
    const query = new URLSearchParams();
    if (desde) query.set("desde", desde);
    if (leer) query.set("leer", "1");
    const texto = query.toString();
    return pedir<Conversacion>(
      token,
      ruta(organizationId, `/${chatId}${texto ? `?${texto}` : ""}`),
      "No se pudo ver la conversación.",
    );
  },
  responder: (
    token: string,
    organizationId: string,
    chatId: string,
    mensaje: MensajeNuevo,
  ) =>
    pedir<MensajeChat>(
      token,
      ruta(organizationId, `/${chatId}`),
      "No se pudo enviar el mensaje.",
      { method: "POST", body: JSON.stringify(mensaje) },
    ),
  /** Manda un archivo: los bytes en el cuerpo, el nombre en la dirección. */
  adjuntar: async (
    token: string,
    organizationId: string,
    chatId: string,
    requestId: string,
    nombre: string,
    contenido: Blob,
  ) => {
    const query = new URLSearchParams({ requestId, nombre });
    const response = await apiFetch(
      ruta(organizationId, `/${chatId}/archivos?${query}`),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": contenido.type || "application/octet-stream",
        },
        body: contenido,
      },
    );
    if (!response.ok)
      throw new ErrorDeMensajes(
        await mensajeDeError(response, "No se pudo mandar el archivo."),
        response.status,
      );
    return (await response.json()) as MensajeChat;
  },
  /** El archivo de un mensaje (con la sesión: un <img> no la manda). */
  archivo: async (
    token: string,
    organizationId: string,
    chatId: string,
    messageId: string,
  ) => {
    const response = await apiFetch(
      ruta(organizationId, `/${chatId}/archivos/${messageId}`),
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!response.ok)
      throw new ErrorDeMensajes(
        await mensajeDeError(response, "No se pudo bajar el archivo."),
        response.status,
      );
    return response.blob();
  },
  stickers: (token: string, organizationId: string) =>
    pedir<StickerDeLaGestion[]>(
      token,
      ruta(organizationId, "/stickers"),
      "No se pudieron ver los stickers.",
    ),
  /** `image`: PNG o WebP en data URL, ya achicado. */
  subirSticker: (
    token: string,
    organizationId: string,
    sticker: { image: string; title: string },
  ) =>
    pedir<{ id: string; title: string; active: boolean }>(
      token,
      ruta(organizationId, "/stickers"),
      "No se pudo subir el sticker.",
      { method: "POST", body: JSON.stringify(sticker) },
    ),
  cambiarSticker: (
    token: string,
    organizationId: string,
    stickerId: string,
    cambio: { title?: string; active?: boolean },
  ) =>
    pedir<{ id: string; title: string; active: boolean }>(
      token,
      ruta(organizationId, `/stickers/${stickerId}`),
      "No se pudo cambiar el sticker.",
      { method: "PATCH", body: JSON.stringify(cambio) },
    ),
  asistente: (token: string, organizationId: string) =>
    pedir<AprendizajeDelAsistente>(
      token,
      ruta(organizationId, "/asistente"),
      "No se pudo ver lo que aprendió el asistente.",
    ),
  /** `fromMessageId`: la pregunta sin respuesta de la que sale. */
  ensenar: (
    token: string,
    organizationId: string,
    respuesta: { question: string; answer: string; fromMessageId?: string },
  ) =>
    pedir<{ id: string }>(
      token,
      ruta(organizationId, "/asistente/respuestas"),
      "No se pudo guardar la respuesta.",
      { method: "POST", body: JSON.stringify(respuesta) },
    ),
  cambiarRespuesta: (
    token: string,
    organizationId: string,
    answerId: string,
    cambio: { question?: string; answer?: string; active?: boolean },
  ) =>
    pedir<{ id: string }>(
      token,
      ruta(organizationId, `/asistente/respuestas/${answerId}`),
      "No se pudo cambiar la respuesta.",
      { method: "PATCH", body: JSON.stringify(cambio) },
    ),
  /**
   * Que el asistente conteste (botón de la gestión): las conversaciones
   * elegidas, o todas las que esperan respuesta si no se pasa ninguna.
   */
  pedirAlAsistente: (
    token: string,
    organizationId: string,
    chatIds?: string[],
  ) =>
    pedir<{ enCola: number }>(
      token,
      ruta(organizationId, "/asistente/contestar"),
      "No se le pudo pedir al asistente que conteste.",
      { method: "POST", body: JSON.stringify(chatIds ? { chatIds } : {}) },
    ),
  descartarPregunta: (
    token: string,
    organizationId: string,
    messageId: string,
  ) =>
    pedir<{ id: string }>(
      token,
      ruta(organizationId, `/asistente/sin-responder/${messageId}/descartar`),
      "No se pudo sacar la pregunta.",
      { method: "POST" },
    ),
};
