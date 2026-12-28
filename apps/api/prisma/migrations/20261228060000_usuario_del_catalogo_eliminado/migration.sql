-- SISTEMA-216: eliminar un usuario del catálogo. La fila queda, sin acceso ni
-- datos de ingreso, porque sus pedidos y mensajes la nombran.
ALTER TABLE "CatalogPortalUser" ADD COLUMN "deletedAt" TIMESTAMPTZ(6);
