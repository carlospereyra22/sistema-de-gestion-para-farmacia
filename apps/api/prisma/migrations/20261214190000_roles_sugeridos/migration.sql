-- Roles sugeridos de entrada (SISTEMA-152, pedido del usuario): Cajero y Encargado
-- en cada farmacia que no los tenga. Las nuevas ya los traen desde el alta.
-- Mismos permisos que `rolesSugeridos` en organization-provisioning.ts.
INSERT INTO "Role" ("id","organizationId","code","name","description","updatedAt")
 SELECT gen_random_uuid(), o.id, r.code, r.name, r.description, CURRENT_TIMESTAMP
 FROM "Organization" o
 CROSS JOIN (VALUES
   ('CAJERO','Cajero','Vende y cobra en la caja, también a cuenta corriente. Sin descuentos, anulaciones, retiros de caja ni reportes.'),
   ('ENCARGADO','Encargado','Maneja la sucursal: ventas, caja, stock, compras, clientes y reportes de ventas. No ve ganancias ni crea usuarios.')
 ) AS r(code, name, description)
 WHERE NOT EXISTS (
   SELECT 1 FROM "Role" x WHERE x."organizationId" = o.id AND x.code = r.code
 );

INSERT INTO "RolePermission" ("roleId","permissionId")
 SELECT role.id, permission.id
 FROM "Role" role
 JOIN (VALUES
   ('CAJERO','SALE_READ'),('CAJERO','SALE_MANAGE'),('CAJERO','SALE_ACCOUNT'),
   ('CAJERO','CASH_READ'),('CAJERO','CASH_MANAGE'),('CAJERO','CATALOG_READ'),
   ('CAJERO','OFFER_READ'),('CAJERO','INVENTORY_READ'),('CAJERO','PARTY_READ'),
   ('CAJERO','ACCOUNT_READ'),('CAJERO','ACCOUNT_COLLECT'),
   ('ENCARGADO','SALE_READ'),('ENCARGADO','SALE_MANAGE'),('ENCARGADO','SALE_DISCOUNT'),
   ('ENCARGADO','SALE_PRICE_OVERRIDE'),('ENCARGADO','SALE_MANUAL_ITEM'),
   ('ENCARGADO','SALE_ACCOUNT'),('ENCARGADO','SALE_CANCEL'),('ENCARGADO','SALE_RETURN'),
   ('ENCARGADO','CASH_READ'),('ENCARGADO','CASH_MANAGE'),('ENCARGADO','CASH_MOVEMENT'),
   ('ENCARGADO','CASH_CONFIGURE'),('ENCARGADO','CATALOG_READ'),('ENCARGADO','CATALOG_MANAGE'),
   ('ENCARGADO','CATALOG_PRICE'),('ENCARGADO','COST_READ'),('ENCARGADO','OFFER_READ'),
   ('ENCARGADO','OFFER_MANAGE'),('ENCARGADO','INVENTORY_READ'),('ENCARGADO','INVENTORY_MANAGE'),
   ('ENCARGADO','INVENTORY_ADJUST'),('ENCARGADO','PURCHASE_READ'),('ENCARGADO','PURCHASE_MANAGE'),
   ('ENCARGADO','PURCHASE_RECEIVE'),('ENCARGADO','PAYABLE_READ'),('ENCARGADO','PAYABLE_MANAGE'),
   ('ENCARGADO','PARTY_READ'),('ENCARGADO','PARTY_MANAGE'),('ENCARGADO','SUPPLIER_MANAGE'),
   ('ENCARGADO','ACCOUNT_READ'),('ENCARGADO','ACCOUNT_MANAGE'),('ENCARGADO','ACCOUNT_COLLECT'),
   ('ENCARGADO','REPORT_READ'),('ENCARGADO','ORGANIZATION_READ')
 ) AS grant_list(role_code, permission_code) ON grant_list.role_code = role.code
 JOIN "Permission" permission ON permission.code = grant_list.permission_code
 -- Sólo los recién creados: un rol con ese código que ya existía no se toca.
 WHERE NOT EXISTS (SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = role.id)
 ON CONFLICT DO NOTHING;
