-- Registro de clientes en el catálogo con correo y Google (SISTEMA-172).

-- AlterTable
-- Prendido de entrada, también en los catálogos que ya existen (decisión del usuario).
ALTER TABLE "CatalogSettings" ADD COLUMN     "selfSignupEnabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "CatalogPortalUser" ADD COLUMN     "googleSub" VARCHAR(255),
ADD COLUMN     "signupSource" VARCHAR(10) NOT NULL DEFAULT 'PHARMACY',
ALTER COLUMN "passwordHash" DROP NOT NULL;

-- CreateTable
CREATE TABLE "CatalogPortalSignup" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogPortalSignup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogPortalToken" (
    "id" UUID NOT NULL,
    "portalUserId" UUID NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "usedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogPortalToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CatalogPortalSignup_tokenHash_idx" ON "CatalogPortalSignup"("tokenHash");

-- CreateIndex
CREATE INDEX "CatalogPortalSignup_expiresAt_idx" ON "CatalogPortalSignup"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogPortalSignup_organizationId_email_key" ON "CatalogPortalSignup"("organizationId", "email");

-- CreateIndex
CREATE INDEX "CatalogPortalToken_tokenHash_idx" ON "CatalogPortalToken"("tokenHash");

-- CreateIndex
CREATE INDEX "CatalogPortalToken_portalUserId_idx" ON "CatalogPortalToken"("portalUserId");

-- CreateIndex
CREATE INDEX "CatalogPortalToken_expiresAt_idx" ON "CatalogPortalToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogPortalUser_organizationId_googleSub_key" ON "CatalogPortalUser"("organizationId", "googleSub");

-- AddForeignKey
ALTER TABLE "CatalogPortalToken" ADD CONSTRAINT "CatalogPortalToken_portalUserId_fkey" FOREIGN KEY ("portalUserId") REFERENCES "CatalogPortalUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Sólo los orígenes conocidos.
ALTER TABLE "CatalogPortalUser" ADD CONSTRAINT "CatalogPortalUser_signupSource_check" CHECK ("signupSource" IN ('PHARMACY', 'EMAIL', 'GOOGLE'));
