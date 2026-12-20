-- Chat del catálogo (SISTEMA-173): los catálogos nuevos arrancan borrando los
-- mensajes de más de 7 días (pedido del usuario). Los que ya existían
-- conservan lo que eligieron (también "Nunca"): no se borra nada de nadie.
ALTER TABLE "CatalogSettings" ALTER COLUMN "chatRetentionDays" SET DEFAULT 7;
