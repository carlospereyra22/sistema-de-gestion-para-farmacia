import { createHash, randomUUID } from "node:crypto";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";

// This is a private Code 128 identifier, never an EAN/GTIN assigned by GS1.
export function internalBarcodeCode(organizationId: string, productId: string) {
  const hash = createHash("sha256")
    .update(`internal-barcode-v1:${organizationId}:${productId}`)
    .digest("hex");
  return `SG${(BigInt(`0x${hash.slice(0, 16)}`) % 1000000000000n).toString().padStart(12, "0")}`;
}

/**
 * El código que va a tener un producto, para verlo e imprimirlo antes de
 * guardar (SISTEMA-164). No escribe nada: si el producto no se guarda, no queda
 * nada que borrar. En un alta propone también el id, porque el código sale de él.
 */
export async function proponerCodigoInterno(
  db: Pick<Prisma.TransactionClient, "product" | "productBarcode">,
  organizationId: string,
  productId?: string,
) {
  if (
    productId &&
    !(await db.product.findFirst({
      where: { id: productId, organizationId, active: true },
      select: { id: true },
    }))
  )
    throw new NotFoundException("Producto no disponible.");
  // En un alta, si el código ya es de otro producto se prueba con otro id.
  for (let intento = 0; intento < (productId ? 1 : 5); intento++) {
    const id = productId ?? randomUUID();
    const code = internalBarcodeCode(organizationId, id);
    const existente = await db.productBarcode.findUnique({
      where: { organizationId_code: { organizationId, code } },
    });
    if (!existente || existente.productId === productId)
      return { productId: id, code };
  }
  throw new ConflictException(
    "No se pudo asignar un código interno único. Contactá al administrador.",
  );
}

/** Lo mismo para muchos productos nuevos juntos: talles y colores (SISTEMA-184). */
export async function proponerCodigosInternos(
  db: Pick<Prisma.TransactionClient, "productBarcode">,
  organizationId: string,
  cantidad: number,
) {
  const propuestas = new Map<string, string>();
  for (let intento = 0; intento < 5; intento++) {
    while (propuestas.size < cantidad) {
      const id = randomUUID();
      propuestas.set(internalBarcodeCode(organizationId, id), id);
    }
    const usados = await db.productBarcode.findMany({
      where: { organizationId, code: { in: [...propuestas.keys()] } },
      select: { code: true },
    });
    if (!usados.length)
      return [...propuestas].map(([code, productId]) => ({ productId, code }));
    for (const { code } of usados) propuestas.delete(code);
  }
  throw new ConflictException(
    "No se pudieron asignar los códigos internos. Contactá al administrador.",
  );
}

export async function internalBarcode(
  tx: Prisma.TransactionClient,
  actorId: string,
  organizationId: string,
  productId: string,
  create: boolean,
) {
  // Serializes with product editing and with concurrent creation/retries.
  await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId}::uuid AND "organizationId" = ${organizationId}::uuid FOR UPDATE`;
  const product = await tx.product.findFirst({
    where: { id: productId, organizationId, active: true },
    select: { name: true, saleUnit: true },
  });
  if (!product) throw new NotFoundException("Producto no disponible.");
  const code = internalBarcodeCode(organizationId, productId);
  const existing = await tx.productBarcode.findUnique({
    where: { organizationId_code: { organizationId, code } },
  });
  if (existing && existing.productId !== productId)
    throw new ConflictException(
      "No se pudo asignar un código interno único. Contactá al administrador.",
    );
  if (!existing && create) {
    await tx.productBarcode.create({
      data: {
        organizationId,
        productId,
        code,
        primary: false,
        kind: "INTERNAL",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        organizationId,
        entityType: "PRODUCT",
        entityId: productId,
        action: "PRODUCT_INTERNAL_BARCODE_CREATED",
        after: { code },
      },
    });
  }
  return { ...product, code: existing || create ? code : null };
}
