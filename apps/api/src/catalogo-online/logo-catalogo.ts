import { BadRequestException } from "@nestjs/common";

import { decodeProductImage } from "../catalog/product-image";
import { readTicketHeader } from "../organizations/ticket-header";
import { imagenDeDiseno } from "./catalogo-diseno";

/** Peso máximo del logo, igual que la foto de un producto. */
export const LOGO_MAXIMO_BYTES = 60 * 1024;

export type ImagenDeLogo = { contenido: Buffer; tipo: string };

/**
 * Tipo de imagen según sus primeros bytes. El logo se guarda sin su tipo: los
 * de antes son todos JPEG y desde SISTEMA-189 también puede haber PNG o WebP.
 */
export function tipoDeImagen(bytes: Uint8Array): string {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49) return "image/webp";
  return "image/jpeg";
}

/** Logo que elige la farmacia: JPEG, o PNG y WebP con su transparencia. */
export function decodificarLogo(dataUrl: string): Buffer {
  if (dataUrl.trim().startsWith("data:image/jpeg"))
    return decodeProductImage(dataUrl);
  const { contenido } = imagenDeDiseno(dataUrl);
  if (contenido.length > LOGO_MAXIMO_BYTES)
    throw new BadRequestException(
      "El logo es muy pesado: elegí una imagen más chica.",
    );
  return contenido;
}

export const logoComoDataUrl = (bytes: Uint8Array) =>
  `data:${tipoDeImagen(bytes)};base64,${Buffer.from(bytes).toString("base64")}`;

/**
 * El logo de Organización → Datos generales: el mismo de la cabecera y la
 * pestaña de la gestión, con su transparencia (SISTEMA-189).
 */
export function logoDeLaGestion(ticketHeader: unknown): Buffer | null {
  const imagen = readTicketHeader({ name: "", ticketHeader }).logoImage;
  return imagen
    ? Buffer.from(imagen.slice(imagen.indexOf(",") + 1), "base64")
    : null;
}
