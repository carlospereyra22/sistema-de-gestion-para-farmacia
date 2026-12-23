-- Reglas de redondeo de precios (SISTEMA-184), por empresa: para todo el
-- catálogo, categorías, laboratorios o productos. Sin reglas nada cambia, y
-- crear la migración no toca ningún precio. Son configuración, no historial.

-- CreateEnum
CREATE TYPE "AlcanceRedondeo" AS ENUM ('TODO', 'CATEGORIAS', 'LABORATORIOS', 'PRODUCTOS');

-- CreateEnum
CREATE TYPE "RedondeoConPvp" AS ENUM ('NO', 'FRACCIONADOS', 'TODOS');

-- CreateTable
CREATE TABLE "ReglaRedondeo" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "alcance" "AlcanceRedondeo" NOT NULL,
    "redondea" BOOLEAN NOT NULL DEFAULT true,
    "tramos" JSONB NOT NULL,
    "conPvp" "RedondeoConPvp" NOT NULL DEFAULT 'NO',
    "preciosEscritos" BOOLEAN NOT NULL DEFAULT true,
    "todasLasListas" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ReglaRedondeo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReglaRedondeoDestino" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "reglaId" UUID NOT NULL,
    "categoryId" UUID,
    "laboratoryId" UUID,
    "productId" UUID,

    CONSTRAINT "ReglaRedondeoDestino_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReglaRedondeo_organizationId_idx" ON "ReglaRedondeo"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "ReglaRedondeo_id_organizationId_key" ON "ReglaRedondeo"("id", "organizationId");

-- CreateIndex
CREATE INDEX "ReglaRedondeoDestino_reglaId_idx" ON "ReglaRedondeoDestino"("reglaId");

-- CreateIndex
CREATE UNIQUE INDEX "ReglaRedondeoDestino_organizationId_categoryId_key" ON "ReglaRedondeoDestino"("organizationId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "ReglaRedondeoDestino_organizationId_laboratoryId_key" ON "ReglaRedondeoDestino"("organizationId", "laboratoryId");

-- CreateIndex
CREATE UNIQUE INDEX "ReglaRedondeoDestino_organizationId_productId_key" ON "ReglaRedondeoDestino"("organizationId", "productId");

-- AddForeignKey
ALTER TABLE "ReglaRedondeo" ADD CONSTRAINT "ReglaRedondeo_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReglaRedondeoDestino" ADD CONSTRAINT "ReglaRedondeoDestino_reglaId_organizationId_fkey" FOREIGN KEY ("reglaId", "organizationId") REFERENCES "ReglaRedondeo"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReglaRedondeoDestino" ADD CONSTRAINT "ReglaRedondeoDestino_categoryId_organizationId_fkey" FOREIGN KEY ("categoryId", "organizationId") REFERENCES "Category"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ReglaRedondeoDestino" ADD CONSTRAINT "ReglaRedondeoDestino_laboratoryId_organizationId_fkey" FOREIGN KEY ("laboratoryId", "organizationId") REFERENCES "Laboratory"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "ReglaRedondeoDestino" ADD CONSTRAINT "ReglaRedondeoDestino_productId_organizationId_fkey" FOREIGN KEY ("productId", "organizationId") REFERENCES "Product"("id", "organizationId") ON DELETE CASCADE ON UPDATE NO ACTION;


-- Una sola regla para todo el catálogo por empresa.
CREATE UNIQUE INDEX "ReglaRedondeo_una_general_key" ON "ReglaRedondeo"("organizationId") WHERE "alcance" = 'TODO';

-- Cada destino es una sola cosa: una categoría, un laboratorio o un producto.
ALTER TABLE "ReglaRedondeoDestino" ADD CONSTRAINT "ReglaRedondeoDestino_un_destino_check"
  CHECK (num_nonnulls("categoryId", "laboratoryId", "productId") = 1);
