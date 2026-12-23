import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

export function decodeProductImage(value: string): Buffer {
  return decodificarJpeg(value, {
    que: "La foto",
    maxKb: 60,
    maxLargo: 82000,
    maxAncho: 1024,
    maxAlto: 1024,
  });
}

/**
 * Valida una imagen JPEG en data URL (base64) y devuelve sus bytes: largo del
 * texto, firma del archivo y medidas. Lo usan las fotos de producto, el logo
 * y los banners del catálogo online (SISTEMA-124), cada uno con sus límites.
 */
export function decodificarJpeg(
  value: string,
  limites: {
    /** Sujeto de los mensajes: "La foto", "La imagen". */
    que: string;
    maxKb: number;
    /** Largo máximo del data URL (el base64 ocupa 4/3 de los bytes). */
    maxLargo: number;
    maxAncho: number;
    maxAlto: number;
  },
): Buffer {
  const { que, maxKb, maxLargo, maxAncho, maxAlto } = limites;
  if (value.length > maxLargo)
    throw new BadRequestException(
      `${que} supera el tamaño permitido (${maxKb} KB).`,
    );
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match)
    throw new BadRequestException(`${que} debe ser una imagen JPEG válida.`);
  const bytes = Buffer.from(match[1]!, "base64");
  if (
    bytes.length > maxKb * 1024 ||
    bytes.length < 4 ||
    bytes.toString("base64") !== match[1] ||
    bytes.readUInt16BE(0) !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    throw new BadRequestException(
      `${que} no es válida o supera el tamaño permitido (${maxKb} KB).`,
    );
  let offset = 2;
  let dimensions = false;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda) {
      if (dimensions) return bytes;
      break;
    }
    if (offset + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) break;
    if (marker === 0xc0 || marker === 0xc2) {
      if (length < 8) break;
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      if (!height || !width || width > maxAncho || height > maxAlto)
        throw new BadRequestException(
          `${que} debe medir como máximo ${maxAncho} × ${maxAlto} píxeles.`,
        );
      dimensions = true;
    }
    offset += length;
  }
  throw new BadRequestException(
    "No se pudo reconocer la imagen. Probá con otra foto.",
  );
}

export async function saveProductImage(
  tx: Prisma.TransactionClient,
  organizationId: string,
  productId: string,
  actorId: string,
  content: Buffer | null | undefined,
) {
  if (content === undefined) return;
  // Al quitar la principal, la que sigue ocupa su lugar (SISTEMA-184).
  const siguiente =
    content === null
      ? await tx.productoFoto.findFirst({
          where: { productId, organizationId },
          orderBy: { orden: "asc" },
          select: { id: true, content: true },
        })
      : null;
  if (siguiente) await tx.productoFoto.delete({ where: { id: siguiente.id } });
  const principal = content ?? siguiente?.content;
  if (!principal)
    await tx.productImage.deleteMany({ where: { productId, organizationId } });
  else {
    const bytes = new Uint8Array(principal);
    await tx.productImage.upsert({
      where: { productId },
      create: { productId, organizationId, content: bytes },
      update: { content: bytes },
    });
  }
  await tx.auditLog.create({
    data: {
      organizationId,
      actorId,
      entityType: "PRODUCT",
      entityId: productId,
      action:
        content === null ? "PRODUCT_IMAGE_REMOVED" : "PRODUCT_IMAGE_SAVED",
    },
  });
}
