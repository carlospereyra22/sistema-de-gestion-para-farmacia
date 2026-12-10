-- SISTEMA-135: IA en farmacia, traída de la droguería (DRO-39 a DRO-47).
-- 1) Chat del catálogo: el cliente con usuario del portal le escribe a la
--    farmacia y la farmacia contesta desde Mensajes, con stickers, archivos,
--    horario, asistente automático y respuestas enseñadas.
-- 2) Asistente con IA de la gestión: habilitación en dos niveles y lo que la
--    farmacia le enseña.
-- Aditiva: tipo, columnas con valor por defecto, tablas e índices nuevos.

-- CreateEnum
CREATE TYPE "CatalogChatAuthor" AS ENUM ('CUSTOMER', 'STAFF', 'BOT');
-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "asistenteGestionActivo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "iaCatalogoEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "iaGestionEnabled" BOOLEAN NOT NULL DEFAULT false;
-- AlterTable
ALTER TABLE "CatalogSettings" ADD COLUMN     "chatBotEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "chatBotMode" VARCHAR(20) NOT NULL DEFAULT 'FUERA_DE_HORARIO',
ADD COLUMN     "chatBotStaffSilenceMinutes" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "chatBubble" VARCHAR(40) NOT NULL DEFAULT 'Chateá con nosotros',
ADD COLUMN     "chatEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "chatGreeting" VARCHAR(200) NOT NULL DEFAULT '¡Hola! ¿En qué te podemos ayudar?',
ADD COLUMN     "chatHolidays" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "chatHours" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "chatQuickReplies" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "whatsappPhone" VARCHAR(40);
-- CreateTable
CREATE TABLE "CatalogChat" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "lastMessageAt" TIMESTAMPTZ(6) NOT NULL,
    "lastMessagePreview" VARCHAR(120) NOT NULL,
    "lastAuthor" "CatalogChatAuthor" NOT NULL,
    "lastCustomerMessageAt" TIMESTAMPTZ(6),
    "lastStaffMessageAt" TIMESTAMPTZ(6),
    "staffReadAt" TIMESTAMPTZ(6),
    "customerReadAt" TIMESTAMPTZ(6),
    "botPausedAt" TIMESTAMPTZ(6),
    "customerTypingAt" TIMESTAMPTZ(6),
    "staffTypingAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "CatalogChat_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "CatalogChatMessage" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "chatId" UUID NOT NULL,
    "author" "CatalogChatAuthor" NOT NULL,
    "portalUserId" UUID,
    "userId" UUID,
    "authorName" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "stickerId" VARCHAR(60),
    "attachmentName" VARCHAR(160),
    "attachmentType" VARCHAR(120),
    "attachmentSize" INTEGER,
    "shortcuts" JSONB,
    "requestId" UUID NOT NULL,
    "botPendingAt" TIMESTAMPTZ(6),
    "botRequestedAt" TIMESTAMPTZ(6),
    "botUnanswered" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CatalogChatMessage_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "CatalogChatFile" (
    "messageId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "content" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CatalogChatFile_pkey" PRIMARY KEY ("messageId")
);
-- CreateTable
CREATE TABLE "CatalogChatAnswer" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "question" VARCHAR(300) NOT NULL,
    "answer" VARCHAR(1000) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "CatalogChatAnswer_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "CatalogSticker" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "title" VARCHAR(40) NOT NULL,
    "content" BYTEA NOT NULL,
    "mimeType" VARCHAR(20) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "CatalogSticker_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "AsistenteGestionRespuesta" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "question" VARCHAR(300) NOT NULL,
    "answer" VARCHAR(1000) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "AsistenteGestionRespuesta_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "AsistenteGestionPregunta" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "question" VARCHAR(1000) NOT NULL,
    "askedById" UUID,
    "resolvedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AsistenteGestionPregunta_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE INDEX "CatalogChat_organizationId_lastMessageAt_idx" ON "CatalogChat"("organizationId", "lastMessageAt");
-- CreateIndex
CREATE UNIQUE INDEX "CatalogChat_organizationId_customerId_key" ON "CatalogChat"("organizationId", "customerId");
-- CreateIndex
CREATE UNIQUE INDEX "CatalogChat_id_organizationId_key" ON "CatalogChat"("id", "organizationId");
-- CreateIndex
CREATE INDEX "CatalogChatMessage_botPendingAt_idx" ON "CatalogChatMessage"("botPendingAt");
-- CreateIndex
CREATE INDEX "CatalogChatMessage_organizationId_botUnanswered_idx" ON "CatalogChatMessage"("organizationId", "botUnanswered");
-- CreateIndex
CREATE INDEX "CatalogChatMessage_chatId_createdAt_idx" ON "CatalogChatMessage"("chatId", "createdAt");
-- CreateIndex
CREATE INDEX "CatalogChatMessage_portalUserId_createdAt_idx" ON "CatalogChatMessage"("portalUserId", "createdAt");
-- CreateIndex
CREATE INDEX "CatalogChatMessage_userId_idx" ON "CatalogChatMessage"("userId");
-- CreateIndex
CREATE UNIQUE INDEX "CatalogChatMessage_chatId_requestId_key" ON "CatalogChatMessage"("chatId", "requestId");
-- CreateIndex
CREATE INDEX "CatalogChatFile_organizationId_idx" ON "CatalogChatFile"("organizationId");
-- CreateIndex
CREATE INDEX "CatalogChatAnswer_organizationId_active_idx" ON "CatalogChatAnswer"("organizationId", "active");
-- CreateIndex
CREATE INDEX "CatalogSticker_organizationId_active_createdAt_idx" ON "CatalogSticker"("organizationId", "active", "createdAt");
-- CreateIndex
CREATE INDEX "AsistenteGestionRespuesta_organizationId_active_idx" ON "AsistenteGestionRespuesta"("organizationId", "active");
-- CreateIndex
CREATE INDEX "AsistenteGestionPregunta_organizationId_resolvedAt_idx" ON "AsistenteGestionPregunta"("organizationId", "resolvedAt");
-- AddForeignKey
ALTER TABLE "CatalogChat" ADD CONSTRAINT "CatalogChat_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogChat" ADD CONSTRAINT "CatalogChat_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogChatMessage" ADD CONSTRAINT "CatalogChatMessage_chatId_organizationId_fkey" FOREIGN KEY ("chatId", "organizationId") REFERENCES "CatalogChat"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogChatMessage" ADD CONSTRAINT "CatalogChatMessage_portalUserId_fkey" FOREIGN KEY ("portalUserId") REFERENCES "CatalogPortalUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogChatMessage" ADD CONSTRAINT "CatalogChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogChatFile" ADD CONSTRAINT "CatalogChatFile_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "CatalogChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogChatFile" ADD CONSTRAINT "CatalogChatFile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogChatAnswer" ADD CONSTRAINT "CatalogChatAnswer_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "CatalogSticker" ADD CONSTRAINT "CatalogSticker_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AsistenteGestionRespuesta" ADD CONSTRAINT "AsistenteGestionRespuesta_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "AsistenteGestionPregunta" ADD CONSTRAINT "AsistenteGestionPregunta_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Cada mensaje tiene su autor: del cliente, un usuario del portal; de la
-- farmacia, un usuario del sistema; del asistente, ninguno.
ALTER TABLE "CatalogChatMessage" ADD CONSTRAINT "CatalogChatMessage_autor_check" CHECK (
  ("author" = 'CUSTOMER' AND "portalUserId" IS NOT NULL AND "userId" IS NULL)
  OR ("author" = 'STAFF' AND "userId" IS NOT NULL AND "portalUserId" IS NULL)
  OR ("author" = 'BOT' AND "userId" IS NULL AND "portalUserId" IS NULL)
);

-- Los atajos son siempre una lista (o nada).
ALTER TABLE "CatalogChatMessage" ADD CONSTRAINT "CatalogChatMessage_shortcuts_check" CHECK (
  "shortcuts" IS NULL OR jsonb_typeof("shortcuts") = 'array'
);
