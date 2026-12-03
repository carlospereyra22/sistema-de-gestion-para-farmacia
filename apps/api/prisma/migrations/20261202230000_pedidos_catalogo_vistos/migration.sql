-- Pedidos del catálogo sin ver (SISTEMA-132): hasta cuándo vio cada usuario la
-- lista; lo que llegó después es el numerito del menú. Aditiva.

-- CreateTable
CREATE TABLE "CatalogPedidosVistos" (
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "seenUntil" TIMESTAMPTZ(6) NOT NULL,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CatalogPedidosVistos_pkey" PRIMARY KEY ("organizationId","userId")
);

-- CreateIndex
CREATE INDEX "CatalogPedidosVistos_userId_idx" ON "CatalogPedidosVistos"("userId");

-- AddForeignKey
ALTER TABLE "CatalogPedidosVistos" ADD CONSTRAINT "CatalogPedidosVistos_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatalogPedidosVistos" ADD CONSTRAINT "CatalogPedidosVistos_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

