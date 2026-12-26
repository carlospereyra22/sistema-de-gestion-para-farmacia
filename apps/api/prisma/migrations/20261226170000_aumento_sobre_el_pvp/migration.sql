-- Aumento propio sobre el PVP (SISTEMA-205): el precio que puso el comercio y el
-- PVP de ese momento. Cuando el PVP cambia, el precio se mueve en la misma
-- proporción. Se guardan los dos importes y no un porcentaje: así el precio
-- elegido queda exacto.
ALTER TABLE "Product"
  ADD COLUMN "aumentoPrecioMinor" BIGINT,
  ADD COLUMN "aumentoPvpMinor" BIGINT;

ALTER TABLE "Product" ADD CONSTRAINT "Product_aumento_sobre_pvp" CHECK (
  ("aumentoPrecioMinor" IS NULL AND "aumentoPvpMinor" IS NULL)
  OR ("aumentoPrecioMinor" BETWEEN 1 AND 999999999999
    AND "aumentoPvpMinor" BETWEEN 1 AND 999999999999
    AND "priceDivisor" IS NULL AND NOT "priceManual")
);

-- Fuera de la farmacia lo vinculado se vende por unidad (el envase entero) y la
-- actualización sólo miraba cajas: esos precios no se movían. Desde ahora siguen
-- al PVP. Si el precio es el de hoy o alguno que ya tuvo la referencia, nadie lo
-- cambió: va al PVP. Si no, lo puso el comercio y conserva su proporción.
UPDATE "Product" p
SET "aumentoPvpMinor" = p."externalReferencePriceMinor",
  "aumentoPrecioMinor" = CASE
    WHEN EXISTS (
      SELECT 1 FROM "AuditLog" a
      WHERE a."organizationId" = p."organizationId"
        AND a."entityType" = 'PRODUCT' AND a."entityId" = p.id
        AND a.action = 'EXTERNAL_REFERENCE_PRICE_UPDATED'
        AND a."before"->>'externalReferencePriceMinor' = pp."amountMinor"::text
    ) THEN p."externalReferencePriceMinor"
    ELSE pp."amountMinor"
  END
FROM "Organization" o, "PriceList" l, "ProductPrice" pp
WHERE o.id = p."organizationId"
  AND (o.rubro::text <> 'FARMACIA' OR 'MEDICAMENTOS' = ANY(o."modulosApagados"))
  AND l."organizationId" = o.id AND l.name = 'Precio general'
  AND pp."priceListId" = l.id AND pp."productId" = p.id
  AND p."saleUnit"::text = 'UNIT' AND p."priceDivisor" IS NULL AND NOT p."priceManual"
  AND COALESCE(p."externalReferenceSource", 'preciosderemedios') <> 'preciosderemedios'
  AND COALESCE(p."externalReferenceName", '') <> ''
  AND p."externalReferencePriceMinor" BETWEEN 1 AND 999999999999
  AND pp."amountMinor" BETWEEN 1 AND 999999999999;
