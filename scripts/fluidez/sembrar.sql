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
         'Shampoo','Crema','Jabón','Pañal','Protector solar','Vitamina C'])[1 + g % 12]
    || ' ' || (ARRAY['400','500','600','20','10','100','Plus','Forte','Max','Kids'])[1 + (g / 12) % 10]
    || ' ' || lpad(g::text, 6, '0'),
  (ARRAY['x 30 comp.','x 20 cáps.','x 100 ml','x 60 comp.','x 200 g'])[1 + g % 5],
  'Droga ' || (g % 900),
  (SELECT id FROM "Laboratory" WHERE "organizationId" = :'org' ORDER BY name OFFSET (g % 300) LIMIT 1),
  (SELECT id FROM "Category" WHERE "organizationId" = :'org' ORDER BY name OFFSET (g % 6) LIMIT 1),
  g % 2 = 0,
  now()
FROM generate_series(1, :productos) g;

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
  (random() * 50)::int, 50000, (now() + (random() * 700 - 60) * interval '1 day')::date
FROM (SELECT id FROM "Product" WHERE "organizationId" = :'org' ORDER BY random() LIMIT :lotes) p;

INSERT INTO "InventoryMovement" (id, "organizationId", "branchId", "productId", "lotId", type,
  quantity, "unitCostMinor")
SELECT gen_random_uuid(), "organizationId", "branchId", "productId", id, 'PURCHASE_RECEIPT',
  greatest(quantity, 1), 50000
FROM "ProductLot" WHERE "branchId" = :'sucursal';

INSERT INTO "Supplier" (id, "organizationId", name, "updatedAt")
SELECT gen_random_uuid(), :'org', 'Droguería ' || g, now() FROM generate_series(1, 40) g;

-- Clientes; uno de cada 500 repite el nombre de otro (como en la vida real).
INSERT INTO "Customer" (id, "organizationId", name, "creditEnabled", "updatedAt")
SELECT gen_random_uuid(), :'org', 'Cliente ' || lpad((g - (g % 500 = 0)::int)::text, 5, '0'),
  true, now()
FROM generate_series(1, :clientes) g;

ANALYZE;
