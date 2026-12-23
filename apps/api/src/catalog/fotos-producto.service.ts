import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";
import { CatalogService } from "./catalog.service";
import { decodeProductImage, saveProductImage } from "./product-image";

/** Contando la principal. Todas nuevas y juntas entran en un pedido de 1 MB. */
export const FOTOS_MAXIMAS = 8;
/** La foto que ya usan listas, Ventas y catálogo: la primera. */
export const PRINCIPAL = "principal";

/** Una que ya está (id) o una nueva (imageDataUrl), en el orden elegido. */
export type FotoElegida = { id?: string; imageDataUrl?: string };

const comoDataUrl = (content: Uint8Array) =>
  `data:image/jpeg;base64,${Buffer.from(content).toString("base64")}`;

/** Varias fotos por producto (SISTEMA-184). Ver docs/PRODUCTS.md. */
@Injectable()
export class FotosProductoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
  ) {}

  async ver(actorId: string, organizationId: string, productId: string) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_READ",
    );
    const producto = await this.prisma.product.findFirst({
      where: { id: productId, organizationId },
      select: {
        image: { select: { content: true } },
        masFotos: {
          select: { id: true, content: true },
          orderBy: { orden: "asc" },
        },
      },
    });
    if (!producto) throw new NotFoundException("Producto no disponible.");
    return [
      ...(producto.image ? [{ id: PRINCIPAL, ...producto.image }] : []),
      ...producto.masFotos,
    ].map(({ id, content }) => ({ id, dataUrl: comoDataUrl(content) }));
  }

  /** Deja exactamente estas fotos y en este orden; la primera es la principal. */
  async guardar(
    actorId: string,
    organizationId: string,
    productId: string,
    elegidas: readonly FotoElegida[],
  ) {
    await this.catalog.assertPermission(
      actorId,
      organizationId,
      "CATALOG_MANAGE",
    );
    if (elegidas.length > FOTOS_MAXIMAS)
      throw new BadRequestException(
        `Un producto puede tener hasta ${FOTOS_MAXIMAS} fotos.`,
      );
    const ids = elegidas.flatMap(({ id }) => (id ? [id] : []));
    if (
      new Set(ids).size !== ids.length ||
      elegidas.some((f) => Boolean(f.id) === Boolean(f.imageDataUrl))
    )
      throw new BadRequestException("Revisá las fotos del producto.");
    const nuevas = elegidas.map(({ imageDataUrl }) =>
      imageDataUrl ? decodeProductImage(imageDataUrl) : undefined,
    );
    await this.prisma.$transaction(async (tx) => {
      // Dos PCs cambiando las fotos del mismo producto van de a una.
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
      const producto = await tx.product.findFirst({
        where: { id: productId, organizationId },
        select: {
          image: { select: { content: true } },
          masFotos: { select: { id: true, content: true } },
        },
      });
      if (!producto) throw new NotFoundException("Producto no disponible.");
      const guardadas = new Map<string, Uint8Array>(
        producto.masFotos.map((f) => [f.id, f.content]),
      );
      if (producto.image) guardadas.set(PRINCIPAL, producto.image.content);
      const fotos = elegidas.map(({ id }, i) => {
        const content = id ? guardadas.get(id) : nuevas[i];
        if (!content)
          throw new ConflictException(
            "Las fotos cambiaron en otra PC. Cerrá, volvé a abrirlas y probá de nuevo.",
          );
        // Una foto conserva su id: así el navegador no la vuelve a pedir.
        return { id: id === PRINCIPAL ? undefined : id, content };
      });
      // Primero las demás: al quitar la principal no queda ninguna para subir.
      await tx.productoFoto.deleteMany({ where: { productId } });
      if (elegidas[0]?.id !== PRINCIPAL)
        await saveProductImage(
          tx,
          organizationId,
          productId,
          actorId,
          fotos[0] ? Buffer.from(fotos[0].content) : null,
        );
      if (fotos.length > 1)
        await tx.productoFoto.createMany({
          data: fotos.slice(1).map(({ id, content }, i) => ({
            ...(id ? { id } : {}),
            organizationId,
            productId,
            orden: i + 1,
            content: new Uint8Array(content),
          })),
        });
      // La copia sin conexión de las PCs se entera por la fecha del producto.
      await tx.product.update({
        where: { id: productId },
        data: { updatedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorId,
          entityType: "PRODUCT",
          entityId: productId,
          action: "PRODUCT_PHOTOS_SAVED",
          before: { fotos: guardadas.size },
          after: { fotos: fotos.length },
        },
      });
    });
    return { fotos: elegidas.length };
  }
}
