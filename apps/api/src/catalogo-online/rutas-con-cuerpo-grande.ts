import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Rutas del chat del catálogo (DRO-39) que reciben más que los 100 KB de
 * siempre. Las lee `main.ts` antes que el lector general de Nest.
 */

/**
 * Cambios de precios de una lista (SISTEMA-175): el ajuste masivo manda cada
 * producto con su precio, hasta 2.000 (unos 200 KB). Con los 100 KB de siempre
 * una farmacia con 1.235 productos no podía guardarlo ("request entity too
 * large", visto en preproducción). También la vista previa y la cola de lo
 * hecho sin conexión, que lleva los mismos cambios.
 */
export const RUTA_CAMBIOS_DE_PRECIOS =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/(catalog\/price-lists\/[0-9a-f-]{36}\/(changes|preview|ajuste(\/vista-previa)?)|branches\/[0-9a-f-]{36}\/catalog\/offline(\/firmada)?)$/i;

/**
 * Fotos de un producto (SISTEMA-184): hasta 8 de 60 KB en base64, unos 640 KB.
 * También el alta y la edición de talles y colores: hasta 120 combinaciones y
 * la foto principal en el mismo pedido.
 */
export const RUTA_FOTOS_PRODUCTO =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/catalog\/(products\/[0-9a-f-]{36}\/fotos|modelos(\/[0-9a-f-]{36})?)$/i;

/**
 * Todo lo que manda la gestión con la sesión iniciada: hasta 1 MB (SISTEMA-216).
 * Con los 100 KB de siempre, una compra de cientos de renglones o elegir miles de
 * productos del catálogo daba error. Lo público sigue en 100 KB.
 */
export const RUTA_DE_LA_GESTION = /^\/api\/v1\/organizations\/[0-9a-f-]{36}\//i;

/** Subir un sticker propio: PNG o WebP de hasta 150 KB en base64. */
export const RUTA_STICKERS =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/mensajes\/stickers$/i;

/** Mandar un archivo (los bytes tal cual, hasta 10 MB), de la farmacia o la droguería. */
export const RUTA_ARCHIVOS_CHAT =
  /^\/api\/v1\/(catalogo\/[a-z0-9-]{1,60}\/chat|organizations\/[0-9a-f-]{36}\/mensajes\/[0-9a-f-]{36})\/archivos$/i;

/** Comprobante de transferencia de un pedido del catálogo (SISTEMA-179): los bytes, hasta 10 MB. */
export const RUTA_COMPROBANTES_PEDIDO =
  /^\/api\/v1\/catalogo\/[a-z0-9-]{1,60}\/pedidos\/[0-9a-f-]{36}\/comprobantes$/i;

/** Subir un archivo al asistente de la gestión (DRO-46): los bytes, hasta 10 MB. */
export const RUTA_ARCHIVOS_ASISTENTE =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/asistente-gestion\/archivos$/i;

/** Foto de una factura de compra para leer con IA (SISTEMA-137): los bytes, hasta 10 MB. */
export const RUTA_FOTO_FACTURA =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/branches\/[0-9a-f-]{36}\/purchases\/leer-foto$/i;

/** Constancia de la autorización en ARCA (SISTEMA-207): los bytes, hasta 10 MB. */
export const RUTA_CONSTANCIA_ARCA =
  /^\/api\/v1\/organizations\/[0-9a-f-]{36}\/vinculo-arca\/constancias$/i;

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
