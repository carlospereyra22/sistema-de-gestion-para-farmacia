-- Sólo para la base temporal de probar-fluidez, después de sembrar.sql.
SELECT id AS operador FROM "User" WHERE email = 'duenio@fluidez.local' \gset
SELECT id AS cliente FROM "Customer" WHERE "organizationId" = :'org' ORDER BY name LIMIT 1 \gset
SELECT id AS proveedor FROM "Supplier" WHERE "organizationId" = :'org' ORDER BY name LIMIT 1 \gset
SELECT "productId" AS producto, id AS lote FROM "ProductLot" WHERE "branchId" = :'sucursal' AND quantity > 0 LIMIT 1 \gset
UPDATE "Organization" SET "catalogEnabled"=true, "preventaEnabled"=true, "unifiedOrders"=:'unificados' WHERE id=:'org';
INSERT INTO "Branch"(id,"organizationId",code,name,"updatedAt")
VALUES(gen_random_uuid(),:'org','DEST','Sucursal Sur',now()) RETURNING id AS destino \gset
INSERT INTO "Transfer"(id,"organizationId","sourceBranchId","destinationBranchId",status,"updatedAt")
VALUES(gen_random_uuid(),:'org',:'sucursal',:'destino','PREPARED',now()) RETURNING id AS envio \gset
INSERT INTO "TransferItem"(id,"transferId","productId","lotId",quantity) VALUES(gen_random_uuid(),:'envio',:'producto',:'lote',1);
INSERT INTO "Transfer"(id,"organizationId","sourceBranchId","destinationBranchId",status,"updatedAt")
VALUES(gen_random_uuid(),:'org',:'sucursal',:'destino','DRAFT',now()) RETURNING id AS envio \gset
INSERT INTO "TransferItem"(id,"transferId","productId","lotId",quantity) VALUES(gen_random_uuid(),:'envio',:'producto',:'lote',1);
INSERT INTO "Purchase"(id,"organizationId","branchId","supplierId",reference)
VALUES(gen_random_uuid(),:'org',:'sucursal',:'proveedor','Compra Central') RETURNING id AS compra \gset
INSERT INTO "PurchaseItem"(id,"purchaseId","productId","orderedQuantity","unitCostMinor")
VALUES(gen_random_uuid(),:'compra',:'producto',5,45000);
INSERT INTO "CustomerAccountMovement"(id,"organizationId","branchId","customerId",type,"amountMinor","actorId",note)
VALUES(gen_random_uuid(),:'org',:'sucursal',:'cliente','DEBIT',785020,:'operador','Saldo de prueba');
INSERT INTO "CashRegister"(id,"branchId",name) VALUES(gen_random_uuid(),:'sucursal','Caja mostrador') RETURNING id AS caja \gset
INSERT INTO "CashSession"(id,"cashRegisterId","openedById","openingAmountMinor")
VALUES(gen_random_uuid(),:'caja',:'operador',800000) RETURNING id AS turno \gset
INSERT INTO "CashMovement"(id,"cashSessionId",type,"amountMinor",reason,"actorId")
VALUES(gen_random_uuid(),:'turno','IN',35000,'Ingreso de prueba',:'operador');
INSERT INTO "CatalogSettings"("organizationId",slug,"branchId","displayName","updatedAt")
VALUES(:'org','prueba-central',:'sucursal','Farmacia de prueba',now());
INSERT INTO "CatalogPortalUser"(id,"organizationId","customerId",name,email,"updatedAt")
VALUES(gen_random_uuid(),:'org',:'cliente','Cliente del portal','portal@fluidez.local',now()) RETURNING id AS portal \gset
INSERT INTO "CatalogOrder"(id,"organizationId","branchId",number,"customerId","portalUserId",delivery,"priceListId","totalMinor","requestId","requestHash","updatedAt")
VALUES(gen_random_uuid(),:'org',:'sucursal',71,:'cliente',:'portal','PICKUP',:'general',245000,gen_random_uuid(),'fluidez',now()) RETURNING id AS web \gset
INSERT INTO "CatalogOrderItem"(id,"orderId","productId","productName",quantity,"unitPriceMinor","totalMinor")
VALUES(gen_random_uuid(),:'web',:'producto','Producto del portal',1,245000,245000);
INSERT INTO "PreventaSeller"(id,"organizationId","userId","updatedAt")
VALUES(gen_random_uuid(),:'org',:'operador',now());
INSERT INTO "PreventaOrder"(id,"organizationId","branchId",number,"customerId","sellerId","priceListId","totalMinor","requestId","requestHash","updatedAt")
VALUES(gen_random_uuid(),:'org',:'sucursal',72,:'cliente',:'operador',:'general',335000,gen_random_uuid(),'fluidez',now()) RETURNING id AS pedido \gset
INSERT INTO "PreventaOrderItem"(id,"orderId","productId","productName",quantity,"listUnitPriceMinor","unitPriceMinor","totalMinor")
VALUES(gen_random_uuid(),:'pedido',:'producto','Producto de preventa',1,335000,335000,335000);
-- La variante unificada prueba una empresa que todavía no activó Finanzas.
\if :unificados
\else
INSERT INTO "FinanzasConfig"("organizationId","tesoreriaDesde","ultimoAsiento","updatedAt") VALUES(:'org',now(),1,now());
INSERT INTO "CuentaTesoreria"(id,"organizationId",tipo,nombre,"updatedAt") VALUES(gen_random_uuid(),:'org','BANCO','Banco Central',now()) RETURNING id AS banco \gset
INSERT INTO "MovimientoTesoreria"(id,"organizationId","branchId","cuentaId",fecha,"importeMinor",tipo,descripcion,"origenTipo","origenId")
VALUES(gen_random_uuid(),:'org',:'sucursal',:'banco',now(),829000,'INGRESO','Ingreso banco','MANUAL',gen_random_uuid());
INSERT INTO "CuentaContable"(id,"organizationId",codigo,nombre,tipo,imputable) VALUES(gen_random_uuid(),:'org','9.1','Activo de prueba','ACTIVO',true) RETURNING id AS debe \gset
INSERT INTO "CuentaContable"(id,"organizationId",codigo,nombre,tipo,imputable) VALUES(gen_random_uuid(),:'org','9.2','Aporte de prueba','PATRIMONIO',true) RETURNING id AS haber \gset
INSERT INTO "AsientoContable"(id,"organizationId",numero,fecha,descripcion,"origenTipo","branchId","totalMinor")
VALUES(gen_random_uuid(),:'org',1,current_date,'Asiento inicial','MANUAL',:'sucursal',829000) RETURNING id AS asiento \gset
INSERT INTO "AsientoLinea"(id,"asientoId","cuentaId",orden,"debeMinor","haberMinor")
VALUES(gen_random_uuid(),:'asiento',:'debe',1,829000,0),(gen_random_uuid(),:'asiento',:'haber',2,0,829000);

\endif
INSERT INTO "CatalogChat"(id,"organizationId","branchId","customerId","lastMessageAt","lastMessagePreview","lastAuthor","updatedAt")
VALUES(gen_random_uuid(),:'org',:'sucursal',:'cliente',now(),'Consulta de prueba','CUSTOMER',now());
INSERT INTO "DistributionDispatch"(id,"organizationId","branchId","requestId","payloadHash",destination,reason,"actorId")
VALUES(gen_random_uuid(),:'org',:'sucursal',gen_random_uuid(),'prueba','Destino Central','Salida de prueba',:'operador') RETURNING id AS salida \gset
INSERT INTO "DistributionDispatchItem"(id,"dispatchId","productId","lotId","productName","lotNumber",quantity)
VALUES(gen_random_uuid(),:'salida',:'producto',:'lote','Producto de prueba','ABC',1);
