-- Historial para que cada listado tenga varias páginas (SISTEMA-194). Sólo para
-- la base temporal de probar-titileos, después de sembrar.sql y
-- datos-visuales.sql: usa las variables que dejan esos dos archivos.

INSERT INTO "Sale"(id,"organizationId","branchId","customerId",status,"totalMinor","createdAt","completedAt")
SELECT gen_random_uuid(),:'org',:'sucursal',
  CASE WHEN g % 3 = 0 THEN (SELECT id FROM "Customer" WHERE "organizationId"=:'org' ORDER BY name OFFSET g % 12 LIMIT 1) END,
  (CASE WHEN g % 17 = 0 THEN 'CANCELLED' ELSE 'COMPLETED' END)::"SaleStatus",
  150000 + g * 1300, now() - g * interval '7 hours', now() - g * interval '7 hours'
FROM generate_series(1,120) g;
INSERT INTO "SaleItem"(id,"saleId","productId","lotId",quantity,"unitPriceMinor","createdAt")
SELECT gen_random_uuid(),s.id,l."productId",l.id,1,s."totalMinor",s."createdAt"
FROM (SELECT *,row_number() OVER (ORDER BY id) n FROM "Sale" WHERE "organizationId"=:'org') s
JOIN (SELECT *,row_number() OVER (ORDER BY id) n FROM "ProductLot" WHERE "branchId"=:'sucursal' AND quantity>0) l
  ON l.n = 1 + s.n % 40;
INSERT INTO "SalePayment"(id,"saleId",method,"amountMinor","cashSessionId","createdAt")
SELECT gen_random_uuid(),id,(ARRAY['CASH','CARD','TRANSFER'])[1 + (row_number() OVER ())::int % 3]::"PaymentMethod","totalMinor",:'turno',"createdAt"
FROM "Sale" WHERE "organizationId"=:'org';

INSERT INTO "CashSession"(id,"cashRegisterId","openedById","openedAt","closedAt","openingAmountMinor","closingAmountMinor")
SELECT gen_random_uuid(),:'caja',:'operador',now() - g * interval '1 day' - interval '9 hours',now() - g * interval '1 day',500000,500000 + g * 1000
FROM generate_series(1,25) g;
INSERT INTO "CashMovement"(id,"cashSessionId",type,"amountMinor",reason,"actorId","createdAt")
SELECT gen_random_uuid(),:'turno',(CASE WHEN g % 2 = 0 THEN 'IN' ELSE 'OUT' END)::"CashMovementType",1000 * g,'Movimiento ' || g,:'operador',now() - g * interval '20 minutes'
FROM generate_series(1,24) g;

INSERT INTO "Purchase"(id,"organizationId","branchId","supplierId",reference,status,"createdAt","orderedAt")
SELECT gen_random_uuid(),:'org',:'sucursal',
  (SELECT id FROM "Supplier" WHERE "organizationId"=:'org' ORDER BY name OFFSET g % 20 LIMIT 1),
  'Pedido ' || lpad(g::text,3,'0'),(ARRAY['DRAFT','ORDERED','CANCELLED'])[1 + g % 3]::"PurchaseStatus",
  now() - g * interval '30 hours',now() - g * interval '29 hours'
FROM generate_series(1,34) g;
INSERT INTO "PurchaseItem"(id,"purchaseId","productId","orderedQuantity","unitCostMinor")
SELECT gen_random_uuid(),p.id,pr.id,3 + pr.n,45000
FROM "Purchase" p CROSS JOIN (SELECT id,row_number() OVER (ORDER BY name) n FROM "Product" WHERE "organizationId"=:'org' ORDER BY name LIMIT 3) pr
WHERE p."organizationId"=:'org' AND p.reference LIKE 'Pedido %';

WITH deudas AS (
  INSERT INTO "SupplierPayableInvoice"(id,"organizationId","branchId","supplierId","documentType","pointOfSale","documentNumber","issuedOn","amountMinor",reference,"operationId","requestHash","createdById","createdByName")
  SELECT gen_random_uuid(),:'org',:'sucursal',(SELECT id FROM "Supplier" WHERE "organizationId"=:'org' ORDER BY name OFFSET 2 + g % 20 LIMIT 1),
    'OTRO','','',current_date - g,100000 + g * 1000,'Factura ' || lpad(g::text,3,'0'),gen_random_uuid(),'fluidez',:'operador','Prueba'
  FROM generate_series(1,32) g RETURNING id,"amountMinor","issuedOn")
INSERT INTO "SupplierPayableDue"(id,"invoiceId",sequence,"dueOn","amountMinor")
SELECT gen_random_uuid(),id,1,"issuedOn" + 30,"amountMinor" FROM deudas;

INSERT INTO "CustomerAccountMovement"(id,"organizationId","branchId","customerId",type,"amountMinor","actorId",note,"createdAt")
SELECT gen_random_uuid(),:'org',:'sucursal',(SELECT id FROM "Customer" WHERE "organizationId"=:'org' ORDER BY name OFFSET 1 + g % 18 LIMIT 1),
  (CASE WHEN g % 5 = 0 THEN 'CREDIT' ELSE 'DEBIT' END)::"CustomerAccountMovementType",50000 + g * 700,:'operador','Movimiento ' || g,now() - g * interval '11 hours'
FROM generate_series(1,90) g;

INSERT INTO "Transfer"(id,"organizationId","sourceBranchId","destinationBranchId",status,"createdAt","updatedAt")
SELECT gen_random_uuid(),:'org',:'sucursal',:'destino',(ARRAY['DRAFT','PREPARED','CANCELLED'])[1 + g % 3]::"TransferStatus",now() - g * interval '1 day',now()
FROM generate_series(1,26) g;
INSERT INTO "TransferItem"(id,"transferId","productId","lotId",quantity)
SELECT gen_random_uuid(),t.id,:'producto',:'lote',1 FROM "Transfer" t
WHERE t."organizationId"=:'org' AND NOT EXISTS (SELECT 1 FROM "TransferItem" i WHERE i."transferId"=t.id);

INSERT INTO "CatalogOrder"(id,"organizationId","branchId",number,"customerId","portalUserId",delivery,"priceListId","totalMinor","requestId","requestHash",status,"createdAt","updatedAt")
SELECT gen_random_uuid(),:'org',:'sucursal',100 + g,:'cliente',:'portal','PICKUP',:'general',200000 + g * 100,gen_random_uuid(),'fluidez',
  (ARRAY['RECEIVED','CONFIRMED','DELIVERED','REJECTED'])[1 + g % 4]::"CatalogOrderStatus",now() - g * interval '9 hours',now()
FROM generate_series(1,34) g;
INSERT INTO "CatalogOrderItem"(id,"orderId","productId","productName",quantity,"unitPriceMinor","totalMinor")
SELECT gen_random_uuid(),o.id,:'producto','Producto del portal',1,o."totalMinor",o."totalMinor" FROM "CatalogOrder" o
WHERE o."organizationId"=:'org' AND NOT EXISTS (SELECT 1 FROM "CatalogOrderItem" i WHERE i."orderId"=o.id);
UPDATE "CatalogSettings" SET "lastOrderNumber"=200, published=true, "chatEnabled"=true, "deliveryEnabled"=true,
  "cashEnabled"=true, "transferEnabled"=true, "showOutOfStock"=true, announcements=ARRAY['Envíos a toda la ciudad','3 cuotas sin interés']
WHERE "organizationId"=:'org';

INSERT INTO "PreventaOrder"(id,"organizationId","branchId",number,"customerId","sellerId","priceListId","totalMinor","requestId","requestHash",status,"createdAt","updatedAt")
SELECT gen_random_uuid(),:'org',:'sucursal',300 + g,(SELECT id FROM "Customer" WHERE "organizationId"=:'org' ORDER BY name OFFSET g % 15 LIMIT 1),
  :'operador',:'general',300000 + g * 100,gen_random_uuid(),'fluidez',(ARRAY['PENDING','IN_DELIVERY','CANCELLED'])[1 + g % 3]::"PreventaOrderStatus",now() - g * interval '8 hours',now()
FROM generate_series(1,34) g;
INSERT INTO "PreventaOrderItem"(id,"orderId","productId","productName",quantity,"listUnitPriceMinor","unitPriceMinor","totalMinor")
SELECT gen_random_uuid(),o.id,:'producto','Producto de preventa',1,o."totalMinor",o."totalMinor",o."totalMinor" FROM "PreventaOrder" o
WHERE o."organizationId"=:'org' AND NOT EXISTS (SELECT 1 FROM "PreventaOrderItem" i WHERE i."orderId"=o.id);

INSERT INTO "MovimientoTesoreria"(id,"organizationId","branchId","cuentaId",fecha,"importeMinor",tipo,descripcion,"origenTipo","origenId")
SELECT gen_random_uuid(),:'org',:'sucursal',:'banco',now() - g * interval '1 day',10000 + g,'INGRESO','Ingreso ' || g,'MANUAL',gen_random_uuid()
FROM generate_series(1,40) g;

INSERT INTO "User"(id,email,"firstName","lastName","passwordHash","updatedAt")
SELECT gen_random_uuid(),'empleado' || g || '@fluidez.local','Empleado',g::text,'x',now() FROM generate_series(1,24) g;
INSERT INTO "UserOrganization"(id,"userId","organizationId","displayName","updatedAt")
SELECT gen_random_uuid(),id,:'org','Empleado ' || "lastName",now() FROM "User" WHERE email LIKE 'empleado%@fluidez.local';
INSERT INTO "UserOrganizationRole"("membershipId","roleId")
SELECT m.id,(SELECT id FROM "Role" WHERE "organizationId"=:'org' AND code='USER') FROM "UserOrganization" m
JOIN "User" u ON u.id=m."userId" WHERE u.email LIKE 'empleado%@fluidez.local';
INSERT INTO "UserBranch"("userId","branchId") SELECT id,:'sucursal' FROM "User" WHERE email LIKE 'empleado%@fluidez.local';
INSERT INTO "UserBranch"("userId","branchId") SELECT :'operador',:'destino' ON CONFLICT DO NOTHING;

INSERT INTO "CatalogChat"(id,"organizationId","branchId","customerId","lastMessageAt","lastMessagePreview","lastAuthor","updatedAt")
SELECT gen_random_uuid(),:'org',:'sucursal',id,now() - n * interval '40 minutes','¿Tienen stock? ' || n,'CUSTOMER',now()
FROM (SELECT id,row_number() OVER (ORDER BY name) n FROM "Customer" WHERE "organizationId"=:'org' ORDER BY name OFFSET 1 LIMIT 22) c;
INSERT INTO "CatalogChatMessage"(id,"organizationId","chatId",author,"portalUserId","userId","authorName",body,"requestId","createdAt")
SELECT gen_random_uuid(),:'org',c.id,(CASE WHEN g % 2 = 0 THEN 'STAFF' ELSE 'CUSTOMER' END)::"CatalogChatAuthor",
  CASE WHEN g % 2 = 1 THEN :'portal'::uuid END,CASE WHEN g % 2 = 0 THEN :'operador'::uuid END,'Persona','Mensaje de prueba número ' || g,gen_random_uuid(),c."lastMessageAt" - (30 - g) * interval '1 minute'
FROM "CatalogChat" c CROSS JOIN generate_series(1,30) g WHERE c."organizationId"=:'org';

INSERT INTO "CustomerFollowUp"(id,"organizationId","customerId","productId","everyDays","startsOn","createdById","createdByName","updatedAt")
SELECT gen_random_uuid(),:'org',id,:'producto',30,current_date - 25 - n::int,:'operador','Prueba',now()
FROM (SELECT id,row_number() OVER (ORDER BY name) n FROM "Customer" WHERE "organizationId"=:'org' ORDER BY name LIMIT 24) c;

INSERT INTO "Offer"(id,"organizationId","createdById",name,type,channel,status,"startsAt","updatedAt","percentBps")
SELECT gen_random_uuid(),:'org',:'operador','Descuento ' || lpad(g::text,2,'0'),'PERCENT','BOTH',
  (ARRAY['PUBLISHED','PAUSED','DRAFT'])[1 + g % 3]::"OfferStatus",now() - interval '1 day',now(),1000 + g * 50
FROM generate_series(1,24) g;
INSERT INTO "OfferTarget"(id,"offerId","organizationId",kind,"productId")
SELECT gen_random_uuid(),o.id,:'org','PRODUCT',p.id
FROM (SELECT id,row_number() OVER (ORDER BY name) n FROM "Offer" WHERE "organizationId"=:'org' AND name LIKE 'Descuento %') o
JOIN (SELECT id,row_number() OVER (ORDER BY name) n FROM "Product" WHERE "organizationId"=:'org') p ON p.n = o.n * 3;

INSERT INTO "AuditLog"(id,"organizationId","branchId","actorId","entityType",action,"createdAt")
SELECT gen_random_uuid(),:'org',:'sucursal',:'operador','Product','PRODUCT_UPDATED',now() - g * interval '1 hour' FROM generate_series(1,60) g;
ANALYZE;
