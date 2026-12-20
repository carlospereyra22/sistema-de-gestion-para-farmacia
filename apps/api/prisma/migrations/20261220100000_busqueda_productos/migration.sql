-- SISTEMA-177: la gestión con 500.000 productos por farmacia.
--
-- 1. Búsqueda por texto en la base: cada producto guarda su texto normalizado
--    (nombre, marca, laboratorio, droga, concentración, presentación y códigos,
--    sin acentos y en minúsculas) y un índice de trigramas junto con la
--    organización, así una farmacia no recorre las coincidencias de otra.
-- 2. Versiones del catálogo por parte sin recorrer el catálogo: cada sentencia
--    que cambia productos, códigos, fotos, precios, estados en la sucursal o lotes
--    agrega una fila por parte tocada en "CatalogoCambio". Sólo se inserta: las
--    ventas (Serializable) nunca actualizan una fila compartida.
--
-- pg_trgm, unaccent y btree_gin son extensiones "trusted": las crea el dueño de
-- la base, sin superusuario. Van siempre en public: los tests corren en esquemas
-- aislados que se borran con CASCADE y no se pueden llevar la extensión.

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS btree_gin WITH SCHEMA public;

-- Normalización de la búsqueda: la misma que hace la web (NFD sin marcas y en
-- minúsculas). IMMUTABLE con el diccionario nombrado, para poder indexarla.
CREATE FUNCTION texto_busqueda(texto text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT lower(public.unaccent('public.unaccent'::regdictionary, texto)) $$;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "textoBusqueda" TEXT;

-- CreateTable
CREATE TABLE "CatalogoCambio" (
    "id" BIGSERIAL NOT NULL,
    "organizationId" UUID NOT NULL,
    "ambito" VARCHAR(60) NOT NULL,
    "parte" CHAR(2) NOT NULL,
    "creadoEn" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogoCambio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CatalogoCambio_organizationId_ambito_parte_id_idx" ON "CatalogoCambio"("organizationId", "ambito", "parte", "id" DESC);

-- Texto buscable de un producto.
CREATE FUNCTION texto_busqueda_producto(
  producto uuid, nombre text, marca text, laboratorio uuid, droga text,
  concentracion text, presentacion text
) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT texto_busqueda(concat_ws(' ',
    nombre, marca,
    (SELECT l.name FROM "Laboratory" l WHERE l.id = laboratorio),
    droga, concentracion, presentacion,
    (SELECT string_agg(b.code, ' ' ORDER BY b.code) FROM "ProductBarcode" b WHERE b."productId" = producto)))
$$;

CREATE FUNCTION producto_texto_busqueda() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."textoBusqueda" := texto_busqueda_producto(NEW.id, NEW.name, NEW.brand,
    NEW."laboratoryId", NEW."activeIngredient", NEW.concentration, NEW.presentation);
  RETURN NEW;
END $$;

CREATE TRIGGER "Product_texto_busqueda"
  BEFORE INSERT OR UPDATE OF name, brand, "laboratoryId", "activeIngredient", concentration, presentation
  ON "Product" FOR EACH ROW EXECUTE FUNCTION producto_texto_busqueda();

-- Códigos: se recalcula el texto de los productos tocados, una vez por sentencia.
CREATE FUNCTION codigos_texto_busqueda() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE "Product" p SET "textoBusqueda" = texto_busqueda_producto(p.id, p.name, p.brand,
      p."laboratoryId", p."activeIngredient", p.concentration, p.presentation)
    WHERE p.id IN (SELECT DISTINCT "productId" FROM nuevas);
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE "Product" p SET "textoBusqueda" = texto_busqueda_producto(p.id, p.name, p.brand,
      p."laboratoryId", p."activeIngredient", p.concentration, p.presentation)
    WHERE p.id IN (SELECT "productId" FROM nuevas UNION SELECT "productId" FROM viejas);
  ELSE
    UPDATE "Product" p SET "textoBusqueda" = texto_busqueda_producto(p.id, p.name, p.brand,
      p."laboratoryId", p."activeIngredient", p.concentration, p.presentation)
    WHERE p.id IN (SELECT DISTINCT "productId" FROM viejas);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER "ProductBarcode_texto_alta" AFTER INSERT ON "ProductBarcode"
  REFERENCING NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION codigos_texto_busqueda();
CREATE TRIGGER "ProductBarcode_texto_cambio" AFTER UPDATE ON "ProductBarcode"
  REFERENCING NEW TABLE AS nuevas OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION codigos_texto_busqueda();
CREATE TRIGGER "ProductBarcode_texto_baja" AFTER DELETE ON "ProductBarcode"
  REFERENCING OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION codigos_texto_busqueda();

-- Laboratorio renombrado: el texto de sus productos.
CREATE FUNCTION laboratorio_texto_busqueda() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Product" p SET "textoBusqueda" = texto_busqueda_producto(p.id, p.name, p.brand,
    p."laboratoryId", p."activeIngredient", p.concentration, p.presentation)
  WHERE p."laboratoryId" IN (
    SELECT n.id FROM nuevas n JOIN viejas v ON v.id = n.id WHERE n.name IS DISTINCT FROM v.name);
  RETURN NULL;
END $$;

CREATE TRIGGER "Laboratory_texto_busqueda" AFTER UPDATE ON "Laboratory"
  REFERENCING NEW TABLE AS nuevas OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION laboratorio_texto_busqueda();

-- Versiones por parte. La parte son los dos primeros caracteres del id del
-- producto, como en el catálogo por partes (SISTEMA-74).
CREATE FUNCTION cambio_catalogo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  columna text := CASE WHEN TG_TABLE_NAME = 'Product' THEN 'id' ELSE 'productId' END;
  ambito text := CASE
    WHEN TG_TABLE_NAME IN ('ProductBranchState', 'ProductLot') THEN '''sucursal:'' || t."branchId"'
    WHEN TG_TABLE_NAME = 'ProductPrice' THEN '''lista:'' || t."priceListId"'
    ELSE '''producto''' END;
  organizacion text := CASE
    WHEN TG_TABLE_NAME = 'ProductPrice'
      THEN '(SELECT l."organizationId" FROM "PriceList" l WHERE l.id = t."priceListId")'
    ELSE 't."organizationId"' END;
  origen text := CASE TG_OP
    WHEN 'INSERT' THEN 'nuevas'
    WHEN 'DELETE' THEN 'viejas'
    ELSE '(SELECT * FROM nuevas UNION ALL SELECT * FROM viejas)' END;
BEGIN
  EXECUTE format(
    'INSERT INTO "CatalogoCambio" ("organizationId", ambito, parte)
     SELECT DISTINCT %s, %s, left(t.%I::text, 2) FROM %s t',
    organizacion, ambito, columna, origen);
  RETURN NULL;
END $$;

DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['Product', 'ProductBarcode', 'ProductImage', 'ProductPrice', 'ProductBranchState', 'ProductLot'] LOOP
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT ON %I REFERENCING NEW TABLE AS nuevas FOR EACH STATEMENT EXECUTE FUNCTION cambio_catalogo()', tabla || '_cambio_alta', tabla);
    EXECUTE format('CREATE TRIGGER %I AFTER UPDATE ON %I REFERENCING NEW TABLE AS nuevas OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION cambio_catalogo()', tabla || '_cambio_edicion', tabla);
    EXECUTE format('CREATE TRIGGER %I AFTER DELETE ON %I REFERENCING OLD TABLE AS viejas FOR EACH STATEMENT EXECUTE FUNCTION cambio_catalogo()', tabla || '_cambio_baja', tabla);
  END LOOP;
END $$;

-- Relleno del texto de los productos que ya existen.
UPDATE "Product" p SET "textoBusqueda" = texto_busqueda_producto(p.id, p.name, p.brand,
  p."laboratoryId", p."activeIngredient", p.concentration, p.presentation);

-- Índice de búsqueda: organización y texto en el mismo GIN (btree_gin).
CREATE INDEX "Product_organizationId_textoBusqueda_idx" ON "Product"
  USING gin ("organizationId", "textoBusqueda" public.gin_trgm_ops);
