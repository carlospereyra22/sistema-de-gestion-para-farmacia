-- SISTEMA-151: link para el contador. El dueño genera un link (vale 7 días,
-- una sola vez) y elige si el contador sólo ve o también modifica Finanzas.
-- Se guarda la huella del código, nunca el código.
CREATE TABLE "InvitacionContador" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "acceso" VARCHAR(10) NOT NULL,
    "creadoPorId" UUID NOT NULL,
    "creadoPorNombre" VARCHAR(160) NOT NULL,
    "expiraAt" TIMESTAMPTZ(6) NOT NULL,
    "usadaAt" TIMESTAMPTZ(6),
    "usadaPorId" UUID,
    "revocadaAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitacionContador_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InvitacionContador_tokenHash_key" ON "InvitacionContador"("tokenHash");
CREATE INDEX "InvitacionContador_organizationId_idx" ON "InvitacionContador"("organizationId");

ALTER TABLE "InvitacionContador" ADD CONSTRAINT "InvitacionContador_acceso_check"
  CHECK ("acceso" IN ('VER', 'MODIFICAR'));
