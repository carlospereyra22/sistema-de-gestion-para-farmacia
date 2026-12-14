-- Permisos detallados (SISTEMA-152). Sólo datos: no cambia el esquema.
-- Acciones que hasta ahora venían dentro de un permiso amplio pasan a tener el suyo.
-- Para que nadie pierda nada, cada rol que hoy tiene el permiso amplio recibe los
-- nuevos que salen de él; después el dueño saca los que no quiera.
INSERT INTO "Permission" ("id","code","description") VALUES
 (gen_random_uuid(),'SALE_DISCOUNT','Hacer descuentos al vender'),
 (gen_random_uuid(),'SALE_PRICE_OVERRIDE','Cambiar el precio al vender'),
 (gen_random_uuid(),'SALE_MANUAL_ITEM','Vender conceptos manuales'),
 (gen_random_uuid(),'SALE_ACCOUNT','Vender a cuenta corriente'),
 (gen_random_uuid(),'SALE_CANCEL','Anular ventas'),
 (gen_random_uuid(),'SALE_RETURN','Devoluciones y notas de crédito'),
 (gen_random_uuid(),'CASH_MOVEMENT','Ingresos y retiros de caja'),
 (gen_random_uuid(),'CASH_CONFIGURE','Crear y configurar cajas'),
 (gen_random_uuid(),'ACCOUNT_COLLECT','Cobrar cuentas corrientes'),
 (gen_random_uuid(),'INVENTORY_ADJUST','Ajustar stock y editar lotes'),
 (gen_random_uuid(),'CATALOG_PRICE','Cambiar precios y listas de precios'),
 (gen_random_uuid(),'SUPPLIER_MANAGE','Crear y editar proveedores'),
 (gen_random_uuid(),'CATALOGO_ONLINE_MANAGE','Configurar el catálogo online'),
 (gen_random_uuid(),'POINTS_MANAGE','Configurar y ajustar puntos de clientes'),
 (gen_random_uuid(),'MERCADO_PAGO_MANAGE','Conectar Mercado Pago'),
 (gen_random_uuid(),'FISCAL_MANAGE','Configurar la facturación con ARCA')
 ON CONFLICT ("code") DO NOTHING;

INSERT INTO "RolePermission" ("roleId","permissionId")
 SELECT existing."roleId", granted.id
 FROM "RolePermission" existing
 JOIN "Permission" source ON source.id = existing."permissionId"
 JOIN (VALUES
   ('SALE_MANAGE','SALE_DISCOUNT'),
   ('SALE_MANAGE','SALE_PRICE_OVERRIDE'),
   ('SALE_MANAGE','SALE_MANUAL_ITEM'),
   ('SALE_MANAGE','SALE_ACCOUNT'),
   ('SALE_MANAGE','SALE_CANCEL'),
   ('SALE_MANAGE','SALE_RETURN'),
   ('CASH_MANAGE','CASH_MOVEMENT'),
   ('CASH_MANAGE','CASH_CONFIGURE'),
   ('ACCOUNT_MANAGE','ACCOUNT_COLLECT'),
   ('INVENTORY_MANAGE','INVENTORY_ADJUST'),
   ('CATALOG_MANAGE','CATALOG_PRICE'),
   ('PARTY_MANAGE','SUPPLIER_MANAGE'),
   ('ORGANIZATION_MANAGE','CATALOGO_ONLINE_MANAGE'),
   ('ORGANIZATION_MANAGE','POINTS_MANAGE'),
   ('ORGANIZATION_MANAGE','MERCADO_PAGO_MANAGE'),
   ('ORGANIZATION_MANAGE','FISCAL_MANAGE')
 ) AS mapping(source_code, granted_code) ON mapping.source_code = source.code
 JOIN "Permission" granted ON granted.code = mapping.granted_code
 ON CONFLICT DO NOTHING;

-- Nombres de los roles de siempre en castellano, sólo si nadie los cambió.
UPDATE "Role" SET "name" = 'Dueño' WHERE "code" = 'OWNER' AND "name" = 'Owner';
UPDATE "Role" SET "name" = 'Administrador' WHERE "code" = 'ADMIN' AND "name" = 'Administrator';
UPDATE "Role" SET "name" = 'Usuario' WHERE "code" = 'USER' AND "name" = 'User';
UPDATE "Role" SET "description" = 'Dueño de la farmacia: tiene siempre todos los permisos.'
 WHERE "code" = 'OWNER' AND "description" IS NULL;
UPDATE "Role" SET "description" = 'Administra todo el sistema, igual que el dueño.'
 WHERE "code" = 'ADMIN' AND "description" IS NULL;
UPDATE "Role" SET "description" = 'Mostrador: vende y opera la caja.'
 WHERE "code" = 'EMPLEADO' AND "description" IS NULL;
UPDATE "Role" SET "description" = 'Sin permisos: para armar un rol a mano.'
 WHERE "code" = 'USER' AND "description" IS NULL;
