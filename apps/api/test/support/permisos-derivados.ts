import type { Prisma, PrismaClient } from "@prisma/client";

/**
 * Lo mismo que hace la migración `20261214180000_permisos_detallados` con los
 * roles que ya existían (SISTEMA-152): quien tiene un permiso amplio recibe los
 * detallados que salen de él. Para roles que los tests crean después.
 */
export function concederDerivados(
  db: Pick<PrismaClient | Prisma.TransactionClient, "$executeRaw">,
  roleId: string,
) {
  return db.$executeRaw`
    INSERT INTO "RolePermission" ("roleId","permissionId")
    SELECT existing."roleId", granted.id
    FROM "RolePermission" existing
    JOIN "Permission" source ON source.id = existing."permissionId"
    JOIN (VALUES
      ('SALE_MANAGE','SALE_DISCOUNT'), ('SALE_MANAGE','SALE_PRICE_OVERRIDE'),
      ('SALE_MANAGE','SALE_MANUAL_ITEM'), ('SALE_MANAGE','SALE_ACCOUNT'),
      ('SALE_MANAGE','SALE_CANCEL'), ('SALE_MANAGE','SALE_RETURN'),
      ('CASH_MANAGE','CASH_MOVEMENT'), ('CASH_MANAGE','CASH_CONFIGURE'),
      ('ACCOUNT_MANAGE','ACCOUNT_COLLECT'), ('INVENTORY_MANAGE','INVENTORY_ADJUST'),
      ('CATALOG_MANAGE','CATALOG_PRICE'), ('PARTY_MANAGE','SUPPLIER_MANAGE'),
      ('ORGANIZATION_MANAGE','CATALOGO_ONLINE_MANAGE'),
      ('ORGANIZATION_MANAGE','POINTS_MANAGE'),
      ('ORGANIZATION_MANAGE','MERCADO_PAGO_MANAGE'),
      ('ORGANIZATION_MANAGE','FISCAL_MANAGE')
    ) AS mapping(source_code, granted_code) ON mapping.source_code = source.code
    JOIN "Permission" granted ON granted.code = mapping.granted_code
    WHERE existing."roleId" = ${roleId}::uuid
    ON CONFLICT DO NOTHING`;
}
