-- Todos los módulos que habilita la plataforma, para recorrer también esas
-- pantallas (`entorno.mjs --todo`). La IA y Mercado Pago quedan sin claves: no
-- llaman a nadie.
UPDATE "Organization" SET "catalogEnabled"=true, "preventaEnabled"=true, "pointsEnabled"=true,
  "juegosEnabled"=true, "iaCatalogoEnabled"=true, "iaGestionEnabled"=true, "asistenteGestionActivo"=true,
  "mercadoPagoEnabled"=true;
UPDATE "Organization" SET "unifiedOrders"=true WHERE rubro='PANALERA';

-- La farmacia, con puntos en marcha, un juego activo y clientes que ya tienen.
SELECT id AS org FROM "Organization" WHERE rubro='FARMACIA' ORDER BY "createdAt" LIMIT 1 \gset
UPDATE "CatalogSettings" SET "productListEnabled"=true WHERE "organizationId"=:'org';
INSERT INTO "PointsSettings"("organizationId","catalogActive","earnPercentBps","updatedAt")
VALUES(:'org',true,1000,now()) ON CONFLICT DO NOTHING;
INSERT INTO "CustomerPointsMovement"(id,"organizationId","customerId",type,points,remaining)
SELECT gen_random_uuid(),:'org',id,'EARN',500,500 FROM "Customer" WHERE "organizationId"=:'org' AND active;
INSERT INTO "JuegosConfiguracion"("organizationId","ticketsActivos","ticketCadaMinor","updatedAt")
VALUES(:'org',true,1000000,now()) ON CONFLICT DO NOTHING;
INSERT INTO "JuegoTicketMovimiento"(id,"organizationId","customerId",tipo,tickets)
SELECT gen_random_uuid(),:'org',id,'ADJUSTMENT',5 FROM "Customer" WHERE "organizationId"=:'org' AND active;
INSERT INTO "Juego"(id,"organizationId",tipo,nombre,descripcion,activo,"costoTickets","updatedAt")
SELECT gen_random_uuid(),:'org',v.tipo::"JuegoTipo",v.nombre,'Jugá y ganá descuentos.',true,1,now()
FROM (VALUES('RULETA','Ruleta de premios'),('RASPADITA','Raspadita del mes')) v(tipo,nombre);
INSERT INTO "JuegoPremio"(id,"juegoId",nombre,tipo,valor,peso,orden)
SELECT gen_random_uuid(),j.id,p.nombre,p.tipo::"JuegoPremioTipo",p.valor,p.peso,p.orden
FROM "Juego" j CROSS JOIN (VALUES
  ('10 % de descuento','DESCUENTO_PORCENTAJE',1000::bigint,3,0),
  ('Envío gratis','ENVIO_GRATIS',NULL,2,1),
  ('100 puntos','PUNTOS',100,3,2),
  ('Seguí participando','NADA',NULL,5,3)) p(nombre,tipo,valor,peso,orden)
WHERE j."organizationId"=:'org';
