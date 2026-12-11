-- SISTEMA-137 (de DRO-48 de la drogueria): cada cuántos días se borran los mensajes del chat del catálogo.
-- Null = nunca (como hasta ahora).
ALTER TABLE "CatalogSettings" ADD COLUMN "chatRetentionDays" INTEGER;
