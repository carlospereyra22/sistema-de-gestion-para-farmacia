-- Sólo lectura (SISTEMA-205): qué precios van a cambiar con la primera
-- actualización del PVP, en lo vinculado por unidad fuera de la farmacia.
-- Correr ANTES de la migración 20261226170000. Misma regla que la migración.
SELECT o.name AS empresa, p.name AS producto,
  pp."amountMinor" / 100.0 AS precio_hoy,
  p."externalReferencePriceMinor" / 100.0 AS pvp_hoy,
  CASE WHEN a.id IS NOT NULL OR pp."amountMinor" = p."externalReferencePriceMinor"
    THEN p."externalReferencePriceMinor" ELSE pp."amountMinor" END / 100.0 AS precio_nuevo,
  CASE WHEN pp."amountMinor" = p."externalReferencePriceMinor" THEN 'Igual: desde ahora sigue al PVP'
    WHEN a.id IS NOT NULL THEN 'Había quedado viejo: pasa al PVP'
    ELSE 'Lo puso el comercio: queda igual y sigue al PVP en proporción' END AS que_pasa
FROM "Product" p
JOIN "Organization" o ON o.id = p."organizationId"
JOIN "PriceList" l ON l."organizationId" = o.id AND l.name = 'Precio general'
JOIN "ProductPrice" pp ON pp."priceListId" = l.id AND pp."productId" = p.id
LEFT JOIN LATERAL (
  SELECT a.id FROM "AuditLog" a
  WHERE a."organizationId" = p."organizationId" AND a."entityType" = 'PRODUCT'
    AND a."entityId" = p.id AND a.action = 'EXTERNAL_REFERENCE_PRICE_UPDATED'
    AND a."before"->>'externalReferencePriceMinor' = pp."amountMinor"::text
  LIMIT 1) a ON true
WHERE (o.rubro::text <> 'FARMACIA' OR 'MEDICAMENTOS' = ANY(o."modulosApagados"))
  AND p."saleUnit"::text = 'UNIT' AND p."priceDivisor" IS NULL AND NOT p."priceManual"
  AND COALESCE(p."externalReferenceSource", 'preciosderemedios') <> 'preciosderemedios'
  AND COALESCE(p."externalReferenceName", '') <> ''
  AND p."externalReferencePriceMinor" BETWEEN 1 AND 999999999999
  AND pp."amountMinor" BETWEEN 1 AND 999999999999
ORDER BY que_pasa, empresa, producto;
