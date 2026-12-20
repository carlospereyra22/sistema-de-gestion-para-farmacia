-- Varias sucursales del catálogo (SISTEMA-173): permiso para ver los pedidos y
-- los mensajes del catálogo de todas las sucursales. Sin él, cada empleado ve
-- sólo la sucursal en la que está trabajando. Sólo datos: no cambia el esquema.
INSERT INTO "Permission" ("id","code","description") VALUES
 (gen_random_uuid(),'CATALOGO_TODAS_SUCURSALES','Ver pedidos y mensajes del catálogo de todas las sucursales')
 ON CONFLICT ("code") DO NOTHING;

-- Lo tienen de entrada el Dueño y el Administrador de cada farmacia; el dueño
-- se lo puede dar a otros roles desde Roles.
INSERT INTO "RolePermission" ("roleId","permissionId")
 SELECT r.id, p.id
 FROM "Role" r
 JOIN "Permission" p ON p.code = 'CATALOGO_TODAS_SUCURSALES'
 WHERE r.code IN ('OWNER', 'ADMIN')
 ON CONFLICT DO NOTHING;
