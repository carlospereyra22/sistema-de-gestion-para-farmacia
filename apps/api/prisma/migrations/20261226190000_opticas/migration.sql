-- Rubro Óptica con sus recetas y trabajos (SISTEMA-206). Sólo agrega: las
-- empresas que ya existen no cambian.
ALTER TYPE "Rubro" ADD VALUE IF NOT EXISTS 'OPTICA';

CREATE TABLE "OpticaReceta" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "fecha" DATE NOT NULL,
  "uso" VARCHAR(16) NOT NULL,
  "medico" VARCHAR(120),
  "matricula" VARCHAR(40),
  "graduacion" JSONB NOT NULL,
  "notas" VARCHAR(1000),
  "renovarEl" DATE,
  "renovarAvisadaEn" TIMESTAMPTZ(6),
  "renovarDescartadaEn" TIMESTAMPTZ(6),
  "anuladaEn" TIMESTAMPTZ(6),
  "anuladaById" UUID,
  "anuladaMotivo" VARCHAR(300),
  "createdById" UUID NOT NULL,
  "createdByName" VARCHAR(160) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "OpticaReceta_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OpticaReceta_renovar_check" CHECK ("renovarEl" > "fecha"),
  CONSTRAINT "OpticaReceta_anulada_check" CHECK (
    ("anuladaEn" IS NULL AND "anuladaById" IS NULL AND "anuladaMotivo" IS NULL)
    OR ("anuladaEn" IS NOT NULL AND "anuladaById" IS NOT NULL AND "anuladaMotivo" IS NOT NULL)
  ),
  CONSTRAINT "OpticaReceta_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaReceta_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaReceta_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT,
  CONSTRAINT "OpticaReceta_anuladaById_fkey" FOREIGN KEY ("anuladaById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "OpticaReceta_id_organizationId_key" ON "OpticaReceta"("id", "organizationId");
CREATE INDEX "OpticaReceta_customerId_fecha_idx" ON "OpticaReceta"("customerId", "fecha");
CREATE INDEX "OpticaReceta_organizationId_fecha_idx" ON "OpticaReceta"("organizationId", "fecha");
CREATE INDEX "OpticaReceta_organizationId_renovarEl_idx" ON "OpticaReceta"("organizationId", "renovarEl");

CREATE TABLE "OpticaTrabajo" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "numero" INTEGER NOT NULL,
  "customerId" UUID NOT NULL,
  "recetaId" UUID,
  "tipo" VARCHAR(12) NOT NULL,
  "estado" VARCHAR(16) NOT NULL DEFAULT 'A_PEDIR',
  "prometidoPara" DATE,
  "tipoDeCristal" VARCHAR(60),
  "material" VARCHAR(60),
  "tratamientos" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "medidas" VARCHAR(60),
  "indicaciones" VARCHAR(1000),
  "notas" VARCHAR(1000),
  "laboratorioId" UUID,
  "costoMinor" BIGINT,
  "obraSocialId" UUID,
  "afiliado" VARCHAR(40),
  "autorizacion" VARCHAR(40),
  "coberturaMinor" BIGINT NOT NULL DEFAULT 0,
  "saleId" UUID,
  "coberturaSaleId" UUID,
  "enLaboratorioEn" TIMESTAMPTZ(6),
  "listoEn" TIMESTAMPTZ(6),
  "entregadoEn" TIMESTAMPTZ(6),
  "avisadoEn" TIMESTAMPTZ(6),
  "reponerEl" DATE,
  "reponerAvisadoEn" TIMESTAMPTZ(6),
  "reponerDescartadoEn" TIMESTAMPTZ(6),
  "anuladoEn" TIMESTAMPTZ(6),
  "anuladoById" UUID,
  "anuladoMotivo" VARCHAR(300),
  "createdById" UUID NOT NULL,
  "createdByName" VARCHAR(160) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "OpticaTrabajo_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OpticaTrabajo_numero_check" CHECK ("numero" > 0),
  CONSTRAINT "OpticaTrabajo_estado_check" CHECK ("estado" IN ('A_PEDIR', 'EN_LABORATORIO', 'LISTO', 'ENTREGADO', 'ANULADO')),
  CONSTRAINT "OpticaTrabajo_importes_check" CHECK ("costoMinor" >= 0 AND "coberturaMinor" >= 0),
  -- Sin obra social nadie cubre nada.
  CONSTRAINT "OpticaTrabajo_cobertura_check" CHECK ("coberturaMinor" = 0 OR "obraSocialId" IS NOT NULL),
  CONSTRAINT "OpticaTrabajo_anulado_check" CHECK (
    ("estado" <> 'ANULADO' AND "anuladoEn" IS NULL AND "anuladoById" IS NULL AND "anuladoMotivo" IS NULL)
    OR ("estado" = 'ANULADO' AND "anuladoEn" IS NOT NULL AND "anuladoById" IS NOT NULL AND "anuladoMotivo" IS NOT NULL)
  ),
  CONSTRAINT "OpticaTrabajo_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaTrabajo_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT,
  CONSTRAINT "OpticaTrabajo_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaTrabajo_obraSocialId_fkey" FOREIGN KEY ("obraSocialId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaTrabajo_laboratorioId_fkey" FOREIGN KEY ("laboratorioId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  -- La receta y su trabajo son siempre de la misma empresa.
  CONSTRAINT "OpticaTrabajo_recetaId_organizationId_fkey" FOREIGN KEY ("recetaId", "organizationId") REFERENCES "OpticaReceta"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaTrabajo_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaTrabajo_coberturaSaleId_fkey" FOREIGN KEY ("coberturaSaleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaTrabajo_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT,
  CONSTRAINT "OpticaTrabajo_anuladoById_fkey" FOREIGN KEY ("anuladoById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "OpticaTrabajo_id_organizationId_key" ON "OpticaTrabajo"("id", "organizationId");
CREATE UNIQUE INDEX "OpticaTrabajo_branchId_numero_key" ON "OpticaTrabajo"("branchId", "numero");
CREATE INDEX "OpticaTrabajo_branchId_estado_prometidoPara_idx" ON "OpticaTrabajo"("branchId", "estado", "prometidoPara");
CREATE INDEX "OpticaTrabajo_customerId_createdAt_idx" ON "OpticaTrabajo"("customerId", "createdAt");
CREATE INDEX "OpticaTrabajo_recetaId_idx" ON "OpticaTrabajo"("recetaId");
CREATE INDEX "OpticaTrabajo_saleId_idx" ON "OpticaTrabajo"("saleId");
CREATE INDEX "OpticaTrabajo_coberturaSaleId_idx" ON "OpticaTrabajo"("coberturaSaleId");
CREATE INDEX "OpticaTrabajo_organizationId_reponerEl_idx" ON "OpticaTrabajo"("organizationId", "reponerEl");

CREATE TABLE "OpticaTrabajoRenglon" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "trabajoId" UUID NOT NULL,
  "orden" INTEGER NOT NULL,
  "tipo" VARCHAR(12) NOT NULL,
  "productId" UUID,
  "descripcion" VARCHAR(120) NOT NULL,
  "cantidad" INTEGER NOT NULL,
  "precioMinor" BIGINT NOT NULL,
  CONSTRAINT "OpticaTrabajoRenglon_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OpticaTrabajoRenglon_cantidad_check" CHECK ("cantidad" > 0),
  CONSTRAINT "OpticaTrabajoRenglon_precio_check" CHECK ("precioMinor" >= 0),
  CONSTRAINT "OpticaTrabajoRenglon_trabajoId_organizationId_fkey" FOREIGN KEY ("trabajoId", "organizationId") REFERENCES "OpticaTrabajo"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaTrabajoRenglon_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "OpticaTrabajoRenglon_trabajoId_orden_key" ON "OpticaTrabajoRenglon"("trabajoId", "orden");
CREATE INDEX "OpticaTrabajoRenglon_productId_idx" ON "OpticaTrabajoRenglon"("productId");

-- El óptico técnico a cargo de cada sucursal: va en lo que se imprime.
CREATE TABLE "OpticaAjustes" (
  "branchId" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "tecnicoNombre" VARCHAR(120),
  "tecnicoMatricula" VARCHAR(40),
  "updatedById" UUID NOT NULL,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "OpticaAjustes_pkey" PRIMARY KEY ("branchId"),
  CONSTRAINT "OpticaAjustes_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT,
  CONSTRAINT "OpticaAjustes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "OpticaAjustes_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT
);

-- Ícono de anteojos para las categorías.
ALTER TABLE "Category" DROP CONSTRAINT "Category_icon_allowed";
ALTER TABLE "Category" ADD CONSTRAINT "Category_icon_allowed" CHECK ("icon" IN ('auto', 'tag', 'pill', 'sparkles', 'shield', 'bag', 'spray', 'heart', 'box', 'baby', 'thermometer', 'bandage', 'syringe', 'stethoscope', 'first-aid', 'oral-care', 'eye', 'glasses', 'ear', 'drops', 'scissors', 'sun', 'leaf', 'bottle', 'flask'));
