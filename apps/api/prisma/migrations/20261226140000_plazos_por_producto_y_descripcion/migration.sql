-- Plazo de pago de un proveedor según el producto, el laboratorio o la
-- categoría (SISTEMA-204). Sólo agrega: sin renglones, todo sigue con el plazo
-- habitual del proveedor.
CREATE TABLE "PlazoProveedor" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "supplierId" UUID NOT NULL,
  "productId" UUID,
  "laboratoryId" UUID,
  "categoryId" UUID,
  "dias" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlazoProveedor_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlazoProveedor_dias_check" CHECK ("dias" BETWEEN 0 AND 3650),
  -- Uno solo: un producto, un laboratorio o una categoría.
  CONSTRAINT "PlazoProveedor_destino_check" CHECK (num_nonnulls("productId", "laboratoryId", "categoryId") = 1),
  CONSTRAINT "PlazoProveedor_supplierId_organizationId_fkey" FOREIGN KEY ("supplierId", "organizationId") REFERENCES "Supplier"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "PlazoProveedor_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "PlazoProveedor_laboratoryId_organizationId_fkey" FOREIGN KEY ("laboratoryId", "organizationId") REFERENCES "Laboratory"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "PlazoProveedor_categoryId_organizationId_fkey" FOREIGN KEY ("categoryId", "organizationId") REFERENCES "Category"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE UNIQUE INDEX "PlazoProveedor_supplierId_productId_key" ON "PlazoProveedor"("supplierId", "productId");
CREATE UNIQUE INDEX "PlazoProveedor_supplierId_laboratoryId_key" ON "PlazoProveedor"("supplierId", "laboratoryId");
CREATE UNIQUE INDEX "PlazoProveedor_supplierId_categoryId_key" ON "PlazoProveedor"("supplierId", "categoryId");
CREATE INDEX "PlazoProveedor_organizationId_idx" ON "PlazoProveedor"("organizationId");

-- Descripción del producto para el catálogo online (SISTEMA-204). Va aparte de
-- "description", que tiene notas internas y no se publica.
ALTER TABLE "Product" ADD COLUMN "descripcionCatalogo" VARCHAR(2000);
