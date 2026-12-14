-- Finanzas (SISTEMA-151): Tesorería y Contabilidad. Aditiva: tablas nuevas y
-- una columna opcional en los pagos a proveedores. Ver docs/FINANZAS.md.

-- AlterTable
ALTER TABLE "SupplierPayablePayment" ADD COLUMN     "cuentaTesoreriaId" UUID;

-- CreateTable
CREATE TABLE "FinanzasConfig" (
    "organizationId" UUID NOT NULL,
    "tesoreriaDesde" TIMESTAMPTZ(6) NOT NULL,
    "ultimoAsiento" INTEGER NOT NULL DEFAULT 0,
    "mesCierreEjercicio" INTEGER NOT NULL DEFAULT 12,
    "condicionFiscal" VARCHAR(25) NOT NULL DEFAULT 'MONOTRIBUTO',
    "categoriaMonotributo" VARCHAR(1),
    "alicuotaIibbBp" INTEGER,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "FinanzasConfig_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "CuentaTesoreria" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "tipo" VARCHAR(12) NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "detalle" VARCHAR(160),
    "branchId" UUID,
    "cashRegisterId" UUID,
    "rol" VARCHAR(20),
    "cuentaContableId" UUID,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CuentaTesoreria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperacionTesoreria" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "requestHash" VARCHAR(64) NOT NULL,
    "tipo" VARCHAR(20) NOT NULL,
    "fecha" TIMESTAMPTZ(6) NOT NULL,
    "descripcion" VARCHAR(300) NOT NULL,
    "contraparte" VARCHAR(160),
    "importeMinor" BIGINT NOT NULL,
    "comisionMinor" BIGINT NOT NULL DEFAULT 0,
    "retencionesMinor" BIGINT NOT NULL DEFAULT 0,
    "cuentaContableId" UUID,
    "retiroSesionId" UUID,
    "actorId" UUID NOT NULL,
    "actorNombre" VARCHAR(160) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperacionTesoreria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovimientoTesoreria" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "branchId" UUID,
    "cuentaId" UUID NOT NULL,
    "fecha" TIMESTAMPTZ(6) NOT NULL,
    "importeMinor" BIGINT NOT NULL,
    "tipo" VARCHAR(24) NOT NULL,
    "descripcion" VARCHAR(300) NOT NULL,
    "contraparte" VARCHAR(160),
    "origenTipo" VARCHAR(24) NOT NULL,
    "origenId" UUID NOT NULL,
    "clave" VARCHAR(40) NOT NULL DEFAULT '',
    "operacionId" UUID,
    "conciliado" BOOLEAN NOT NULL DEFAULT false,
    "conciliadoAt" TIMESTAMPTZ(6),
    "conciliadoPorId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimientoTesoreria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CuentaContable" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "codigo" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "tipo" VARCHAR(12) NOT NULL,
    "imputable" BOOLEAN NOT NULL,
    "padreId" UUID,
    "sistema" VARCHAR(30),
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CuentaContable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsientoContable" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "descripcion" VARCHAR(300) NOT NULL,
    "origenTipo" VARCHAR(30) NOT NULL,
    "origenId" UUID,
    "branchId" UUID,
    "totalMinor" BIGINT NOT NULL,
    "requestId" UUID,
    "actorId" UUID,
    "actorNombre" VARCHAR(160),
    "revierteId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AsientoContable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsientoLinea" (
    "id" UUID NOT NULL,
    "asientoId" UUID NOT NULL,
    "cuentaId" UUID NOT NULL,
    "debeMinor" BIGINT NOT NULL DEFAULT 0,
    "haberMinor" BIGINT NOT NULL DEFAULT 0,
    "detalle" VARCHAR(160),
    "orden" INTEGER NOT NULL,

    CONSTRAINT "AsientoLinea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodoContable" (
    "organizationId" UUID NOT NULL,
    "periodo" VARCHAR(7) NOT NULL,
    "cerradoAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradoPorId" UUID NOT NULL,
    "cerradoPorNombre" VARCHAR(160) NOT NULL,

    CONSTRAINT "PeriodoContable_pkey" PRIMARY KEY ("organizationId","periodo")
);

-- CreateTable
CREATE TABLE "CategoriaMonotributo" (
    "organizationId" UUID NOT NULL,
    "categoria" VARCHAR(1) NOT NULL,
    "topeMinor" BIGINT NOT NULL,
    "cuotaMinor" BIGINT NOT NULL,
    "vigenteDesde" DATE NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CategoriaMonotributo_pkey" PRIMARY KEY ("organizationId","categoria")
);

-- CreateTable
CREATE TABLE "IvaCompra" (
    "invoiceId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "netoGravadoMinor" BIGINT NOT NULL,
    "ivaMinor" BIGINT NOT NULL,
    "percepcionIvaMinor" BIGINT NOT NULL DEFAULT 0,
    "percepcionIibbMinor" BIGINT NOT NULL DEFAULT 0,
    "noGravadoMinor" BIGINT NOT NULL DEFAULT 0,
    "actorId" UUID NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "IvaCompra_pkey" PRIMARY KEY ("invoiceId")
);

-- CreateIndex
CREATE INDEX "IvaCompra_organizationId_idx" ON "IvaCompra"("organizationId");

-- AddForeignKey
ALTER TABLE "IvaCompra" ADD CONSTRAINT "IvaCompra_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "SupplierPayableInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "EjercicioContable" (
    "organizationId" UUID NOT NULL,
    "anio" INTEGER NOT NULL,
    "desde" DATE NOT NULL,
    "hasta" DATE NOT NULL,
    "asientoCierreId" UUID,
    "cerradoAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerradoPorId" UUID NOT NULL,
    "cerradoPorNombre" VARCHAR(160) NOT NULL,

    CONSTRAINT "EjercicioContable_pkey" PRIMARY KEY ("organizationId","anio")
);

-- CreateIndex
CREATE UNIQUE INDEX "EjercicioContable_asientoCierreId_key" ON "EjercicioContable"("asientoCierreId");

-- CreateIndex
CREATE UNIQUE INDEX "CuentaTesoreria_cashRegisterId_key" ON "CuentaTesoreria"("cashRegisterId");

-- CreateIndex
CREATE INDEX "CuentaTesoreria_organizationId_idx" ON "CuentaTesoreria"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CuentaTesoreria_organizationId_rol_key" ON "CuentaTesoreria"("organizationId", "rol");

-- CreateIndex
CREATE UNIQUE INDEX "CuentaTesoreria_id_organizationId_key" ON "CuentaTesoreria"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "OperacionTesoreria_retiroSesionId_key" ON "OperacionTesoreria"("retiroSesionId");

-- CreateIndex
CREATE INDEX "OperacionTesoreria_organizationId_fecha_idx" ON "OperacionTesoreria"("organizationId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "OperacionTesoreria_organizationId_requestId_key" ON "OperacionTesoreria"("organizationId", "requestId");

-- CreateIndex
CREATE INDEX "MovimientoTesoreria_organizationId_cuentaId_fecha_idx" ON "MovimientoTesoreria"("organizationId", "cuentaId", "fecha");

-- CreateIndex
CREATE INDEX "MovimientoTesoreria_organizationId_fecha_idx" ON "MovimientoTesoreria"("organizationId", "fecha");

-- CreateIndex
CREATE INDEX "MovimientoTesoreria_operacionId_idx" ON "MovimientoTesoreria"("operacionId");

-- CreateIndex
CREATE UNIQUE INDEX "MovimientoTesoreria_organizationId_origenTipo_origenId_clav_key" ON "MovimientoTesoreria"("organizationId", "origenTipo", "origenId", "clave");

-- CreateIndex
CREATE INDEX "CuentaContable_organizationId_idx" ON "CuentaContable"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "CuentaContable_organizationId_codigo_key" ON "CuentaContable"("organizationId", "codigo");

-- CreateIndex
CREATE UNIQUE INDEX "CuentaContable_organizationId_sistema_key" ON "CuentaContable"("organizationId", "sistema");

-- CreateIndex
CREATE UNIQUE INDEX "AsientoContable_revierteId_key" ON "AsientoContable"("revierteId");

-- CreateIndex
CREATE INDEX "AsientoContable_organizationId_fecha_idx" ON "AsientoContable"("organizationId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "AsientoContable_organizationId_numero_key" ON "AsientoContable"("organizationId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "AsientoContable_organizationId_origenTipo_origenId_key" ON "AsientoContable"("organizationId", "origenTipo", "origenId");

-- CreateIndex
CREATE UNIQUE INDEX "AsientoContable_organizationId_requestId_key" ON "AsientoContable"("organizationId", "requestId");

-- CreateIndex
CREATE INDEX "AsientoLinea_asientoId_idx" ON "AsientoLinea"("asientoId");

-- CreateIndex
CREATE INDEX "AsientoLinea_cuentaId_idx" ON "AsientoLinea"("cuentaId");

-- AddForeignKey
ALTER TABLE "SupplierPayablePayment" ADD CONSTRAINT "SupplierPayablePayment_cuentaTesoreriaId_fkey" FOREIGN KEY ("cuentaTesoreriaId") REFERENCES "CuentaTesoreria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuentaTesoreria" ADD CONSTRAINT "CuentaTesoreria_cuentaContableId_fkey" FOREIGN KEY ("cuentaContableId") REFERENCES "CuentaContable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoTesoreria" ADD CONSTRAINT "MovimientoTesoreria_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaTesoreria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovimientoTesoreria" ADD CONSTRAINT "MovimientoTesoreria_operacionId_fkey" FOREIGN KEY ("operacionId") REFERENCES "OperacionTesoreria"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuentaContable" ADD CONSTRAINT "CuentaContable_padreId_fkey" FOREIGN KEY ("padreId") REFERENCES "CuentaContable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsientoLinea" ADD CONSTRAINT "AsientoLinea_asientoId_fkey" FOREIGN KEY ("asientoId") REFERENCES "AsientoContable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsientoLinea" ADD CONSTRAINT "AsientoLinea_cuentaId_fkey" FOREIGN KEY ("cuentaId") REFERENCES "CuentaContable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas que Prisma no expresa.
ALTER TABLE "MovimientoTesoreria" ADD CONSTRAINT "MovimientoTesoreria_importe_check" CHECK ("importeMinor" <> 0);
ALTER TABLE "OperacionTesoreria" ADD CONSTRAINT "OperacionTesoreria_importes_check"
  CHECK ("importeMinor" >= 0 AND "comisionMinor" >= 0 AND "retencionesMinor" >= 0);
ALTER TABLE "AsientoLinea" ADD CONSTRAINT "AsientoLinea_debe_haber_check"
  CHECK ("debeMinor" >= 0 AND "haberMinor" >= 0 AND (("debeMinor" > 0) <> ("haberMinor" > 0)));
ALTER TABLE "CuentaTesoreria" ADD CONSTRAINT "CuentaTesoreria_tipo_check"
  CHECK ("tipo" IN ('CAJA','BANCO','BILLETERA','TARJETAS','OTRA'));
ALTER TABLE "CuentaContable" ADD CONSTRAINT "CuentaContable_tipo_check"
  CHECK ("tipo" IN ('ACTIVO','PASIVO','PATRIMONIO','INGRESO','GASTO'));
ALTER TABLE "PeriodoContable" ADD CONSTRAINT "PeriodoContable_periodo_check"
  CHECK ("periodo" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

ALTER TABLE "FinanzasConfig" ADD CONSTRAINT "FinanzasConfig_mesCierre_check"
  CHECK ("mesCierreEjercicio" BETWEEN 1 AND 12);
ALTER TABLE "EjercicioContable" ADD CONSTRAINT "EjercicioContable_rango_check"
  CHECK ("anio" BETWEEN 2000 AND 2999 AND "desde" < "hasta");

ALTER TABLE "FinanzasConfig" ADD CONSTRAINT "FinanzasConfig_fiscal_check"
  CHECK ("condicionFiscal" IN ('MONOTRIBUTO','RESPONSABLE_INSCRIPTO')
    AND ("categoriaMonotributo" IS NULL OR "categoriaMonotributo" IN ('A','B','C','D','E','F','G','H','I','J','K'))
    AND ("alicuotaIibbBp" IS NULL OR "alicuotaIibbBp" BETWEEN 0 AND 10000));
ALTER TABLE "CategoriaMonotributo" ADD CONSTRAINT "CategoriaMonotributo_check"
  CHECK ("categoria" IN ('A','B','C','D','E','F','G','H','I','J','K') AND "topeMinor" > 0 AND "cuotaMinor" >= 0);
ALTER TABLE "IvaCompra" ADD CONSTRAINT "IvaCompra_importes_check"
  CHECK ("netoGravadoMinor" >= 0 AND "ivaMinor" >= 0 AND "percepcionIvaMinor" >= 0
    AND "percepcionIibbMinor" >= 0 AND "noGravadoMinor" >= 0);

-- Permisos nuevos: los tienen el dueño y el administrador de cada farmacia.
INSERT INTO "Permission" ("id","code","description") VALUES
  (gen_random_uuid(),'TREASURY_READ','Ver Tesorería: cuentas, movimientos y cierres'),
  (gen_random_uuid(),'TREASURY_MANAGE','Operar Tesorería: cuentas, transferencias, ajustes y retiros'),
  (gen_random_uuid(),'ACCOUNTING_READ','Ver Contabilidad: libro diario, sumas y saldos y plan de cuentas'),
  (gen_random_uuid(),'ACCOUNTING_MANAGE','Operar Contabilidad: asientos, plan de cuentas y cierre de períodos')
ON CONFLICT ("code") DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionId")
 SELECT r.id,p.id FROM "Role" r CROSS JOIN "Permission" p
 WHERE r.code IN ('OWNER','ADMIN')
   AND p.code IN ('TREASURY_READ','TREASURY_MANAGE','ACCOUNTING_READ','ACCOUNTING_MANAGE')
 ON CONFLICT DO NOTHING;
