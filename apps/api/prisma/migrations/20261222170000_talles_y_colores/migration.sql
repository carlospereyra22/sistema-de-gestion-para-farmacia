-- Talles y colores (SISTEMA-184): un modelo («Body manga larga») agrupa sus
-- combinaciones, y cada combinación es un producto común. Los productos que ya
-- existen quedan sin modelo: nada cambia para ellos.

-- CreateTable
CREATE TABLE "ProductoModelo" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "huella" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ProductoModelo_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "modeloId" UUID,
ADD COLUMN "talle" VARCHAR(40),
ADD COLUMN "color" VARCHAR(40);

-- CreateIndex
CREATE INDEX "ProductoModelo_organizationId_idx" ON "ProductoModelo"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductoModelo_id_organizationId_key" ON "ProductoModelo"("id", "organizationId");

-- CreateIndex
CREATE INDEX "Product_modeloId_idx" ON "Product"("modeloId");

-- AddForeignKey
ALTER TABLE "ProductoModelo" ADD CONSTRAINT "ProductoModelo_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_modeloId_organizationId_fkey" FOREIGN KEY ("modeloId", "organizationId") REFERENCES "ProductoModelo"("id", "organizationId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- Una sola vez cada talle y color en el modelo, sin mirar mayúsculas.
CREATE UNIQUE INDEX "Product_combinacion_key" ON "Product"("modeloId", lower(coalesce("talle", '')), lower(coalesce("color", ''))) WHERE "modeloId" IS NOT NULL;

-- Con modelo lleva talle, color o los dos y no es medicamento; sin modelo, ninguno.
ALTER TABLE "Product" ADD CONSTRAINT "Product_combinacion_check"
  CHECK (CASE WHEN "modeloId" IS NULL THEN num_nonnulls("talle", "color") = 0
    ELSE num_nonnulls("talle", "color") > 0 AND NOT "isMedication" END);
