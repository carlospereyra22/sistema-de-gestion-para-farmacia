-- SISTEMA-216: el diseño Tienda no tenía cómo ir al Catálogo desde el menú de la
-- cuenta. Se suma sólo donde ese menú quedó como venía armado: lo que eligió
-- cada empresa no se toca.
UPDATE "CatalogDesign"
SET "draft" = jsonb_set("draft", '{encabezado,enMenuCuenta}', '["CATALOGO","PRODUCTOS","JUEGOS"]')
WHERE "draft" #> '{encabezado,enMenuCuenta}' = '["PRODUCTOS","JUEGOS"]'::jsonb;

UPDATE "CatalogDesign"
SET "published" = jsonb_set("published", '{encabezado,enMenuCuenta}', '["CATALOGO","PRODUCTOS","JUEGOS"]')
WHERE "published" #> '{encabezado,enMenuCuenta}' = '["PRODUCTOS","JUEGOS"]'::jsonb;

UPDATE "CatalogSavedDesign"
SET "document" = jsonb_set("document", '{encabezado,enMenuCuenta}', '["CATALOGO","PRODUCTOS","JUEGOS"]')
WHERE "document" #> '{encabezado,enMenuCuenta}' = '["PRODUCTOS","JUEGOS"]'::jsonb;
