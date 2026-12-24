-- Rubro Veterinaria con sus mascotas e historia clínica (SISTEMA-202). Sólo
-- agrega: las empresas que ya existen no cambian.
ALTER TYPE "Rubro" ADD VALUE IF NOT EXISTS 'VETERINARIA';

CREATE TABLE "Mascota" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "especie" VARCHAR(12) NOT NULL,
  "raza" VARCHAR(80),
  "sexo" VARCHAR(8),
  "castrada" BOOLEAN,
  "nacimiento" DATE,
  "color" VARCHAR(80),
  "microchip" VARCHAR(32),
  "alergias" VARCHAR(500),
  "notas" VARCHAR(1000),
  "fallecidaOn" DATE,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdById" UUID NOT NULL,
  "createdByName" VARCHAR(160) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "Mascota_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Mascota_sexo_check" CHECK ("sexo" IN ('MACHO', 'HEMBRA')),
  CONSTRAINT "Mascota_fechas_check" CHECK ("fallecidaOn" >= "nacimiento"),
  CONSTRAINT "Mascota_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Mascota_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Mascota_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "Mascota_id_organizationId_key" ON "Mascota"("id", "organizationId");
CREATE INDEX "Mascota_organizationId_name_idx" ON "Mascota"("organizationId", "name");
CREATE INDEX "Mascota_customerId_idx" ON "Mascota"("customerId");

CREATE TABLE "MascotaAtencion" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "mascotaId" UUID NOT NULL,
  "tipo" VARCHAR(16) NOT NULL,
  "fecha" DATE NOT NULL,
  "titulo" VARCHAR(120) NOT NULL,
  "detalle" VARCHAR(4000),
  "indicaciones" VARCHAR(2000),
  "pesoGramos" INTEGER,
  "temperaturaDecimas" INTEGER,
  "lote" VARCHAR(60),
  "profesional" VARCHAR(120),
  "proximaFecha" DATE,
  "proximaCumplidaPorId" UUID,
  "proximaDescartadaEn" TIMESTAMPTZ(6),
  "avisadaEn" TIMESTAMPTZ(6),
  "anuladaEn" TIMESTAMPTZ(6),
  "anuladaById" UUID,
  "anuladaMotivo" VARCHAR(300),
  "createdById" UUID NOT NULL,
  "createdByName" VARCHAR(160) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "MascotaAtencion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MascotaAtencion_peso_check" CHECK ("pesoGramos" > 0),
  CONSTRAINT "MascotaAtencion_proxima_check" CHECK ("proximaFecha" > "fecha"),
  CONSTRAINT "MascotaAtencion_anulada_check" CHECK (
    ("anuladaEn" IS NULL AND "anuladaById" IS NULL AND "anuladaMotivo" IS NULL)
    OR ("anuladaEn" IS NOT NULL AND "anuladaById" IS NOT NULL AND "anuladaMotivo" IS NOT NULL)
  ),
  -- La historia y su mascota son siempre de la misma empresa.
  CONSTRAINT "MascotaAtencion_mascotaId_organizationId_fkey" FOREIGN KEY ("mascotaId", "organizationId") REFERENCES "Mascota"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MascotaAtencion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT,
  CONSTRAINT "MascotaAtencion_anuladaById_fkey" FOREIGN KEY ("anuladaById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE INDEX "MascotaAtencion_mascotaId_fecha_idx" ON "MascotaAtencion"("mascotaId", "fecha");
CREATE INDEX "MascotaAtencion_organizationId_proximaFecha_idx" ON "MascotaAtencion"("organizationId", "proximaFecha");

-- La agenda de cada sucursal. La hora es la de Argentina, como se la dice al dueño.
CREATE TABLE "MascotaTurno" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "branchId" UUID NOT NULL,
  "mascotaId" UUID NOT NULL,
  "fecha" DATE NOT NULL,
  "hora" VARCHAR(5) NOT NULL,
  "minutos" INTEGER NOT NULL,
  "tipo" VARCHAR(16) NOT NULL,
  "motivo" VARCHAR(120) NOT NULL,
  "profesional" VARCHAR(120),
  "notas" VARCHAR(500),
  "estado" VARCHAR(12) NOT NULL DEFAULT 'PENDIENTE',
  "avisadoEn" TIMESTAMPTZ(6),
  "atencionId" UUID,
  "createdById" UUID NOT NULL,
  "createdByName" VARCHAR(160) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "MascotaTurno_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MascotaTurno_hora_check" CHECK ("hora" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT "MascotaTurno_minutos_check" CHECK ("minutos" BETWEEN 5 AND 480),
  CONSTRAINT "MascotaTurno_estado_check" CHECK ("estado" IN ('PENDIENTE', 'CONFIRMADO', 'ESPERA', 'ATENDIDO', 'AUSENTE', 'CANCELADO')),
  CONSTRAINT "MascotaTurno_mascotaId_organizationId_fkey" FOREIGN KEY ("mascotaId", "organizationId") REFERENCES "Mascota"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MascotaTurno_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT,
  CONSTRAINT "MascotaTurno_atencionId_fkey" FOREIGN KEY ("atencionId") REFERENCES "MascotaAtencion"("id") ON DELETE RESTRICT,
  CONSTRAINT "MascotaTurno_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE INDEX "MascotaTurno_branchId_fecha_idx" ON "MascotaTurno"("branchId", "fecha");
CREATE INDEX "MascotaTurno_mascotaId_fecha_idx" ON "MascotaTurno"("mascotaId", "fecha");
CREATE INDEX "MascotaTurno_organizationId_fecha_idx" ON "MascotaTurno"("organizationId", "fecha");
