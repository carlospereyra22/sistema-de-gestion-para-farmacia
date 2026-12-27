-- Precios para revisar sin ver (SISTEMA-209): qué vio cada usuario en la
-- pestaña Para revisar; lo que falta ver es el numerito del menú. Aditiva.

-- CreateTable
CREATE TABLE "PreciosRevisarVistos" (
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "seenUntil" TIMESTAMPTZ(6) NOT NULL,
    "sinActualizarVistos" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PreciosRevisarVistos_pkey" PRIMARY KEY ("organizationId","userId")
);

-- CreateIndex
CREATE INDEX "PreciosRevisarVistos_userId_idx" ON "PreciosRevisarVistos"("userId");

-- AddForeignKey
ALTER TABLE "PreciosRevisarVistos" ADD CONSTRAINT "PreciosRevisarVistos_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreciosRevisarVistos" ADD CONSTRAINT "PreciosRevisarVistos_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
