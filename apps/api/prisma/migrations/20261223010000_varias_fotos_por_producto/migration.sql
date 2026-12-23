-- Varias fotos por producto (SISTEMA-184): la principal sigue en ProductImage y
-- acá van las demás, en orden.
CREATE TABLE "ProductoFoto" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductoFoto_pkey" PRIMARY KEY ("id"),
    -- Hasta 8 por producto contando la principal.
    CONSTRAINT "ProductoFoto_orden_check" CHECK ("orden" BETWEEN 1 AND 7)
);

-- CreateIndex
CREATE INDEX "ProductoFoto_organizationId_idx" ON "ProductoFoto"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductoFoto_productId_orden_key" ON "ProductoFoto"("productId", "orden");

-- AddForeignKey
ALTER TABLE "ProductoFoto" ADD CONSTRAINT "ProductoFoto_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION;
