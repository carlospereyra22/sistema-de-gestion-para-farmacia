-- Datos del empleado y usuario para entrar (SISTEMA-152): documento, nombre,
-- apellido y usuario. Opcionales: las cuentas que ya existen siguen entrando
-- con el correo.
ALTER TABLE "User"
  ADD COLUMN "username" TEXT,
  ADD COLUMN "firstName" TEXT,
  ADD COLUMN "lastName" TEXT,
  ADD COLUMN "documentNumber" TEXT;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- Minúsculas, sin espacios ni arroba: así nunca se confunde con un correo.
ALTER TABLE "User"
  ADD CONSTRAINT "User_username_check" CHECK ("username" IS NULL OR "username" ~ '^[a-z0-9._-]{3,40}$');
