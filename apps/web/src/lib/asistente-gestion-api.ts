import type {
  ArchivoAlAsistenteGestion,
  EstadoAsistenteGestion,
  PedidoAlAsistenteGestion,
  RespuestaAsistenteGestion,
} from "@gestion/contracts";

import { apiFetch } from "./api-fetch";
import { apiBaseUrl } from "./api";

/**
 * Asistente con IA de la gestión (SISTEMA-135, de DRO-46). Sólo conversa y
 * arma borradores: cada operación se confirma con la API de su módulo.
 */
async function pedir<T>(
  token: string,
  ruta: string,
  fallback: string,
  opciones: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await apiFetch(`${apiBaseUrl}/${ruta}`, {
    method: opciones.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(opciones.body !== undefined
      ? { body: JSON.stringify(opciones.body) }
      : {}),
  });
  if (!response.ok) {
    const result = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    const mensaje = Array.isArray(result.message)
      ? result.message.join(", ")
      : result.message;
    throw new Error(mensaje || fallback);
  }
  return (await response.json()) as T;
}

const ruta = (organizationId: string) =>
  `organizations/${organizationId}/asistente-gestion`;

/**
 * Precio general de un producto con precio manual (SISTEMA-135): la misma
 * ruta con la que guarda el editor de Productos, sólo con el precio.
 */
export const cambiarPrecioGeneral = (
  token: string,
  organizationId: string,
  productId: string,
  priceMinor: number,
) =>
  pedir<unknown>(
    token,
    `organizations/${organizationId}/catalog/products/${productId}/details`,
    "No se pudo cambiar el precio.",
    { method: "PATCH", body: { priceMinor } },
  );

export const asistenteGestionApi = {
  estado: (token: string, organizationId: string) =>
    pedir<EstadoAsistenteGestion>(
      token,
      ruta(organizationId),
      "No se pudo ver el asistente.",
    ),
  cambiarActivo: (token: string, organizationId: string, activo: boolean) =>
    pedir<EstadoAsistenteGestion>(
      token,
      `${ruta(organizationId)}/activo`,
      "No se pudo cambiar el asistente.",
      { method: "PUT", body: { activo } },
    ),
  /** Lo que aprendió (sólo quien administra la farmacia). */
  aprendizaje: (token: string, organizationId: string) =>
    pedir<{
      respuestas: {
        id: string;
        question: string;
        answer: string;
        active: boolean;
        uses: number;
      }[];
      sinResponder: { id: string; question: string; createdAt: string }[];
    }>(
      token,
      `${ruta(organizationId)}/aprendizaje`,
      "No se pudo ver lo que aprendió el asistente.",
    ),
  ensenar: (
    token: string,
    organizationId: string,
    nueva: { question: string; answer: string; fromQuestionId?: string },
  ) =>
    pedir<{ id: string }>(
      token,
      `${ruta(organizationId)}/respuestas`,
      "No se pudo guardar la respuesta.",
      { method: "POST", body: nueva },
    ),
  cambiarRespuesta: (
    token: string,
    organizationId: string,
    id: string,
    cambio: { question?: string; answer?: string; active?: boolean },
  ) =>
    pedir<unknown>(
      token,
      `${ruta(organizationId)}/respuestas/${id}`,
      "No se pudo cambiar la respuesta.",
      { method: "PATCH", body: cambio },
    ),
  descartarPregunta: (token: string, organizationId: string, id: string) =>
    pedir<unknown>(
      token,
      `${ruta(organizationId)}/preguntas/${id}/descartar`,
      "No se pudo sacar la pregunta.",
      { method: "POST" },
    ),
  conversar: (
    token: string,
    organizationId: string,
    pedido: PedidoAlAsistenteGestion,
  ) =>
    pedir<RespuestaAsistenteGestion>(
      token,
      `${ruta(organizationId)}/mensajes`,
      "El asistente no pudo contestar. Probá de nuevo.",
      { method: "POST", body: pedido },
    ),
};

/**
 * Sube un archivo al asistente (PDF, Excel, CSV o TXT, hasta 10 MB): los
 * bytes van en el cuerpo y lo demás en la dirección, como en el chat del
 * catálogo.
 */
export async function subirArchivoAlAsistente(
  token: string,
  organizationId: string,
  archivo: Blob,
  datos: ArchivoAlAsistenteGestion,
): Promise<RespuestaAsistenteGestion> {
  const query = new URLSearchParams(
    Object.entries(datos).filter((par): par is [string, string] =>
      Boolean(par[1]),
    ),
  ).toString();
  const response = await apiFetch(
    `${apiBaseUrl}/${ruta(organizationId)}/archivos?${query}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/octet-stream",
      },
      body: archivo,
    },
  );
  if (!response.ok) {
    const result = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    const mensaje = Array.isArray(result.message)
      ? result.message.join(", ")
      : result.message;
    throw new Error(mensaje || "No se pudo leer el archivo.");
  }
  return (await response.json()) as RespuestaAsistenteGestion;
}

/** Lo que el asistente lee de un archivo (el servidor lo revisa igual). */
export const EXTENSIONES_DEL_ASISTENTE = ".pdf,.xlsx,.csv,.txt";
export const PESO_MAXIMO_DEL_ASISTENTE = 10 * 1024 * 1024;

/** Aviso entre pantallas: la droguería prendió o apagó el asistente. */
export const EVENTO_ASISTENTE_CAMBIO = "asistente-gestion-cambio";
