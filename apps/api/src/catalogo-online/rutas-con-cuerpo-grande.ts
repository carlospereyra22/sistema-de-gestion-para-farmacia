import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Rutas del chat del catálogo (DRO-39) que reciben más que los 100 KB de
 * siempre. Las lee `main.ts` antes que el lector general de Nest.
 */

/** Subir un sticker propio: PNG o WebP de hasta 150 KB en base64. */
export const RUTA_STICKERS =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/mensajes\/stickers$/i;

/** Mandar un archivo (los bytes tal cual, hasta 10 MB), de la farmacia o la droguería. */
export const RUTA_ARCHIVOS_CHAT =
  /^\/api\/v1\/(catalogo\/[a-z0-9-]{1,60}\/chat|organizations\/[0-9a-f-]{36}\/mensajes\/[0-9a-f-]{36})\/archivos$/i;

/** Subir un archivo al asistente de la gestión (DRO-46): los bytes, hasta 10 MB. */
export const RUTA_ARCHIVOS_ASISTENTE =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/asistente-gestion\/archivos$/i;

/** Foto de una factura de compra para leer con IA (SISTEMA-137): los bytes, hasta 10 MB. */
export const RUTA_FOTO_FACTURA =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/branches\/[0-9a-f-]{36}\/purchases\/leer-foto$/i;

/**
 * El lector del cuerpo, pero si se pasa del tope contesta 413 con un mensaje
 * en castellano (si no, el error llega como "error interno").
 */
export function conAvisoDePeso(
  lector: RequestHandler,
  mensaje: string,
): RequestHandler {
  return (request: Request, response: Response, next: NextFunction) =>
    lector(request, response, (error?: unknown) => {
      if (
        typeof error === "object" &&
        error !== null &&
        "type" in error &&
        error.type === "entity.too.large"
      ) {
        response
          .status(413)
          .json({ code: "Payload Too Large", message: mensaje });
        return;
      }
      next(error);
    });
}
