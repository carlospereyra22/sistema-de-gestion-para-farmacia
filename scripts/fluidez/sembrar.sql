-- Datos de la prueba de fluidez (SISTEMA-180), en la empresa que crea el seed.
-- Sólo para la base temporal que arma scripts/probar-fluidez.mjs.
--   psql -v productos=60000 -v lotes=20000 -v clientes=3000 -f sembrar.sql
\set ON_ERROR_STOP on
SELECT o.id AS org, b.id AS sucursal
FROM "Organization" o JOIN "Branch" b ON b."organizationId" = o.id
ORDER BY o."createdAt", b."createdAt" LIMIT 1 \gset

INSERT INTO "PriceList" (id, "organizationId", name, "updatedAt")
SELECT gen_random_uuid(), :'org', 'Precio general', now()
WHERE NOT EXISTS (
  SELECT 1 FROM "PriceList" WHERE "organizationId" = :'org' AND name = 'Precio general');
SELECT id AS general FROM "PriceList"
WHERE "organizationId" = :'org' AND name = 'Precio general' \gset

INSERT INTO "Laboratory" (id, "organizationId", name, "updatedAt")
SELECT gen_random_uuid(), :'org', 'Laboratorio ' || g, now() FROM generate_series(1, 300) g;
INSERT INTO "Category" (id, "organizationId", name, "updatedAt")
SELECT gen_random_uuid(), :'org', c, now()
FROM unnest(ARRAY['Medicamentos','Perfumería','Dermocosmética','Bebés','Higiene','Accesorios']) c;

-- Nombres variados, para que buscar se parezca a una farmacia real.
INSERT INTO "Product" (id, "organizationId", name, presentation, "activeIngredient",
  "laboratoryId", "categoryId", "isMedication", "updatedAt")
SELECT gen_random_uuid(), :'org',
  (ARRAY['Ibuprofeno','Amoxicilina','Paracetamol','Diclofenac','Omeprazol','Loratadina',
         'Shampoo','Crema','Jabón','Pañal','Protector solar','Vitamina C'])[1 + (g - 1) % 12]
    || ' ' || (ARRAY['400','500','600','20','10','100','Plus','Forte','Max','Kids'])[1 + (g / 12) % 10]
    || ' ' || lpad(g::text, 6, '0'),
  (ARRAY['x 30 comp.','x 20 cáps.','x 100 ml','x 60 comp.','x 200 g'])[1 + g % 5],
  'Droga ' || (g % 900),
  (SELECT id FROM "Laboratory" WHERE "organizationId" = :'org' ORDER BY name OFFSET (g % 300) LIMIT 1),
  (SELECT id FROM "Category" WHERE "organizationId" = :'org' ORDER BY name OFFSET (g % 6) LIMIT 1),
  g % 2 = 0,
  now()
FROM generate_series(1, :productos) g;

-- JPEG de prueba de 2 x 2 para verificar la descarga y la decodificación.
INSERT INTO "ProductImage" ("productId", "organizationId", content, "updatedAt")
SELECT id, :'org', decode('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKAP/2Q==', 'base64'), now()
FROM "Product" WHERE "organizationId" = :'org' ORDER BY name, id LIMIT 3;

INSERT INTO "ProductBarcode" (id, "organizationId", "productId", code, "primary")
SELECT gen_random_uuid(), :'org', id, '779' || lpad((row_number() OVER ())::text, 10, '0'), true
FROM "Product" WHERE "organizationId" = :'org';

INSERT INTO "ProductPrice" ("productId", "priceListId", "amountMinor", "updatedAt")
SELECT id, :'general', 100000 + (random() * 900000)::int, now()
FROM "Product" WHERE "organizationId" = :'org'
ON CONFLICT DO NOTHING;

-- Lotes con stock variado: algunos en cero, otros vencidos o por vencer.
INSERT INTO "ProductLot" (id, "organizationId", "branchId", "productId", number, quantity,
  "unitCostMinor", "expiresAt")
SELECT gen_random_uuid(), :'org', :'sucursal', id, 'L-' || left(id::text, 6),
  CASE WHEN testigo THEN 20 ELSE (random() * 50)::int END, 50000,
  (now() + (CASE WHEN testigo THEN 365 ELSE random() * 700 - 60 END) * interval '1 day')::date
FROM (SELECT id, name = 'Ibuprofeno 400 000001' AS testigo FROM "Product"
      WHERE "organizationId" = :'org' ORDER BY testigo DESC, random() LIMIT :lotes) p;

INSERT INTO "InventoryMovement" (id, "organizationId", "branchId", "productId", "lotId", type,
  quantity, "unitCostMinor")
SELECT gen_random_uuid(), "organizationId", "branchId", "productId", id, 'PURCHASE_RECEIPT',
  greatest(quantity, 1), 50000
FROM "ProductLot" WHERE "branchId" = :'sucursal';

INSERT INTO "Supplier" (id, "organizationId", name, "updatedAt")
SELECT gen_random_uuid(), :'org', 'Droguería ' || g, now() FROM generate_series(1, 40) g;

-- Dos deudas independientes en la base descartable, con centavos y fechas distintas.
WITH deudas AS (
  INSERT INTO "SupplierPayableInvoice" (id, "organizationId", "branchId", "supplierId",
    "documentType", "pointOfSale", "documentNumber", "issuedOn", "amountMinor",
    reference, "operationId", "requestHash", "createdById", "createdByName")
  SELECT gen_random_uuid(), :'org', :'sucursal', s.id, 'OTRO', '', '', current_date,
    datos.importe, datos.referencia, gen_random_uuid(), 'fluidez', (SELECT id FROM "User" LIMIT 1), 'Prueba'
  FROM (VALUES ('Deuda Alfa', 150000), ('Deuda Beta', 396133)) AS datos(referencia, importe)
  CROSS JOIN (SELECT id FROM "Supplier" WHERE "organizationId" = :'org' ORDER BY name LIMIT 1) s
  RETURNING id, "amountMinor"
)
INSERT INTO "SupplierPayableDue" (id, "invoiceId", sequence, "dueOn", "amountMinor")
SELECT gen_random_uuid(), id, 1, current_date + CASE WHEN "amountMinor" = 150000 THEN 15 ELSE 30 END,
  "amountMinor" FROM deudas;

-- Clientes; uno de cada 500 repite el nombre de otro (como en la vida real).
INSERT INTO "Customer" (id, "organizationId", name, "creditEnabled", "updatedAt")
SELECT gen_random_uuid(), :'org', 'Cliente ' || lpad((g - (g % 500 = 0)::int)::text, 5, '0'),
  true, now()
FROM generate_series(1, :clientes) g;

-- Tres ofertas de prueba, sin descuentos aplicables a ventas.
INSERT INTO "Offer" (id, "organizationId", "createdById", name, type, channel,
  "startsAt", "updatedAt", "percentBps", "nthUnit", "buyQuantity", "payQuantity")
SELECT gen_random_uuid(), :'org', (SELECT id FROM "User" LIMIT 1), nombre,
  tipo::"OfferType", 'BOTH', now(), now(), porcentaje, unidad, lleva, paga
FROM (VALUES
  ('Segunda unidad en Perfumería', 'NTH_UNIT_PERCENT', 5000, 2, NULL, NULL),
  ('3x2 en Higiene', 'BUY_X_PAY_Y', NULL, NULL, 3, 2),
  ('Semana de la piel en Dermocosmética', 'PERCENT', 2000, NULL, NULL, NULL)
) AS datos(nombre, tipo, porcentaje, unidad, lleva, paga);

INSERT INTO "OfferTarget" (id, "offerId", "organizationId", kind, "categoryId")
SELECT gen_random_uuid(), o.id, o."organizationId", 'CATEGORY', c.id
FROM "Offer" o JOIN "Category" c ON c."organizationId" = o."organizationId"
WHERE o."organizationId" = :'org' AND o.name LIKE '% en ' || c.name;

ANALYZE;
