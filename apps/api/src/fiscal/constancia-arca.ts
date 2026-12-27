import { BadRequestException, StreamableFile } from "@nestjs/common";
import type { ConstanciaArca } from "@gestion/contracts";
import type { Prisma } from "@prisma/client";
import type { Response } from "express";
import {
  archivoDelChat,
  disposicionDeArchivo,
} from "../catalogo-online/catalogo-chat-archivos";

// Constancia de la autorización en ARCA (formulario F3283/E): una foto o el PDF
// que baja de la página. La sube la empresa y la mira la plataforma al aprobar.

const TIPOS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/** Suficiente para corregir; evita que se use para guardar cualquier cosa. */
export const CONSTANCIAS_MAXIMAS = 10;

/** Revisa que sea de verdad una foto o un PDF de hasta 10 MB. */
export function leerConstancia(nombre: string, contenido: Buffer) {
  const archivo = archivoDelChat(nombre, contenido);
  if (!TIPOS.includes(archivo.tipo))
    throw new BadRequestException(
      "Subí la constancia como PDF o como foto (JPG, PNG o WebP).",
    );
  return {
    fileName: archivo.nombre,
    mimeType: archivo.tipo,
    sizeBytes: archivo.tamano,
    content: new Uint8Array(contenido),
  };
}

/** Lo que se muestra de una constancia; los bytes se piden aparte. */
export const DATOS_DE_CONSTANCIA = {
  id: true,
  fileName: true,
  cuit: true,
  sizeBytes: true,
  createdAt: true,
} as const satisfies Prisma.FiscalLinkReceiptSelect;

export const constanciaDe = (
  recibo: Prisma.FiscalLinkReceiptGetPayload<{
    select: typeof DATOS_DE_CONSTANCIA;
  }>,
): ConstanciaArca => ({
  id: recibo.id,
  nombre: recibo.fileName,
  cuit: recibo.cuit,
  tamano: recibo.sizeBytes,
  fecha: recibo.createdAt.toISOString(),
});

export const ARCHIVO_DE_CONSTANCIA = {
  fileName: true,
  mimeType: true,
  content: true,
} as const satisfies Prisma.FiscalLinkReceiptSelect;

/** Manda el archivo sin que el navegador pueda ejecutar nada de adentro. */
export function enviarConstancia(
  recibo: Prisma.FiscalLinkReceiptGetPayload<{
    select: typeof ARCHIVO_DE_CONSTANCIA;
  }>,
  response: Response,
) {
  response.setHeader(
    "Content-Disposition",
    disposicionDeArchivo(recibo.fileName, recibo.mimeType),
  );
  response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Cache-Control", "private, no-store");
  return new StreamableFile(recibo.content, { type: recibo.mimeType });
}
