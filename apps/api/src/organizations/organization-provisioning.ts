import type { Rubro } from "@gestion/contracts";
import type { Prisma } from "@prisma/client";

import { apagadosDelRubro } from "./modulos";

/** Catálogo único de permisos: lo usan el bootstrap, el seed y el alta de farmacias. */
export const organizationPermissions = [
  ["USER_READ", "Read users"],
  ["USER_MANAGE", "Manage users"],
  ["ROLE_READ", "Read roles"],
  ["ROLE_MANAGE", "Manage roles"],
  ["ORGANIZATION_READ", "Read organization settings"],
  ["ORGANIZATION_MANAGE", "Manage branches"],
  ["CATALOG_READ", "Read catalog"],
  ["CATALOG_MANAGE", "Manage catalog"],
  ["PARTY_READ", "Read customers and suppliers"],
  ["PARTY_MANAGE", "Manage customers and suppliers"],
  ["ACCOUNT_READ", "Read customer current accounts"],
  ["ACCOUNT_MANAGE", "Manage customer current accounts"],
  ["INVENTORY_READ", "Read inventory"],
  ["INVENTORY_MANAGE", "Receive and adjust inventory"],
  ["COST_READ", "Ver costos de los productos"],
  ["OFFER_READ", "Ver ofertas"],
  ["OFFER_MANAGE", "Crear y editar ofertas"],
  ["SALE_READ", "Read sales"],
  ["SALE_MANAGE", "Complete sales"],
  ["CASH_READ", "Read cash registers and sessions"],
  ["CASH_MANAGE", "Manage cash registers and sessions"],
  ["PURCHASE_READ", "Read purchases"],
  ["PURCHASE_MANAGE", "Crear y editar compras"],
  ["PURCHASE_RECEIVE", "Recibir mercaderia"],
  ["PAYABLE_READ", "Consultar facturas y vencimientos de proveedores"],
  ["PAYABLE_MANAGE", "Registrar facturas de proveedores"],
  ["PAYABLE_PAY", "Registrar pagos a proveedores"],
  ["REPORT_READ", "Read operational reports"],
  ["REPORT_PROFIT_READ", "Ver costos y ganancias en reportes"],
  ["REPORT_EXPORT", "Exportar reportes"],
  ["PREVENTA_SELL", "Tomar pedidos de preventa"],
  ["PREVENTA_DELIVER", "Repartir pedidos de preventa"],
  ["PREVENTA_MANAGE", "Administrar la preventa"],
  // Permisos detallados (SISTEMA-152): acciones que antes iban dentro de uno amplio.
  ["SALE_DISCOUNT", "Hacer descuentos al vender"],
  ["SALE_PRICE_OVERRIDE", "Cambiar el precio al vender"],
  ["SALE_MANUAL_ITEM", "Vender conceptos manuales"],
  ["SALE_ACCOUNT", "Vender a cuenta corriente"],
  ["SALE_CANCEL", "Anular ventas"],
  ["SALE_RETURN", "Devoluciones y notas de crédito"],
  ["CASH_MOVEMENT", "Ingresos y retiros de caja"],
  ["CASH_CONFIGURE", "Crear y configurar cajas"],
  ["ACCOUNT_COLLECT", "Cobrar cuentas corrientes"],
  ["INVENTORY_ADJUST", "Ajustar stock y editar lotes"],
  ["CATALOG_PRICE", "Cambiar precios y listas de precios"],
  ["SUPPLIER_MANAGE", "Crear y editar proveedores"],
  ["CATALOGO_ONLINE_MANAGE", "Configurar la tienda online"],
  // Varias sucursales (SISTEMA-173): sin él, cada uno ve sólo su sucursal.
  [
    "CATALOGO_TODAS_SUCURSALES",
    "Ver pedidos y mensajes de la tienda de todas las sucursales",
  ],
  ["POINTS_MANAGE", "Configurar y ajustar puntos de clientes"],
  ["MERCADO_PAGO_MANAGE", "Conectar medios de cobro"],
  ["FISCAL_MANAGE", "Configurar la facturación con ARCA"],
  // Finanzas (SISTEMA-151).
  ["TREASURY_READ", "Ver Tesorería: cuentas, movimientos y cierres"],
  [
    "TREASURY_MANAGE",
    "Operar Tesorería: cuentas, transferencias, ajustes y retiros",
  ],
  [
    "ACCOUNTING_READ",
    "Ver Contabilidad: libro diario, sumas y saldos y plan de cuentas",
  ],
  [
    "ACCOUNTING_MANAGE",
    "Operar Contabilidad: asientos, plan de cuentas y cierre de períodos",
  ],
] as const;

const initialRoles = [
  ["OWNER", "Dueño", "Dueño de la empresa: tiene siempre todos los permisos."],
  ["ADMIN", "Administrador", "Administra todo el sistema, igual que el dueño."],
  ["EMPLEADO", "Empleado", "Mostrador: vende y opera la caja."],
  ["USER", "Usuario", "Sin permisos: para armar un rol a mano."],
] as const;

/** Lo mínimo para atender el mostrador; el dueño suma el resto desde Administración. */
export const employeePermissions: readonly string[] = [
  "SALE_READ",
  "SALE_MANAGE",
  "CASH_READ",
  "CASH_MANAGE",
  "CATALOG_READ",
  "OFFER_READ",
  "INVENTORY_READ",
  "PARTY_READ",
  "ACCOUNT_READ",
];

export type OrganizationGraphInput = {
  organizationName: string;
  branchName: string;
  ownerEmail: string;
  ownerPasswordHash: string;
  /** El alta desde el panel usa una clave temporal que el dueño debe cambiar. */
  ownerMustChangePassword?: boolean;
  /**
   * Dueño que ya tiene cuenta (SISTEMA-178): entra a esta empresa además de las
   * suyas, con su misma clave. Quien llama ya verificó que se puede usar.
   */
  ownerUserId?: string;
  rubro?: Rubro;
  /** El arranque de producción crea sólo lo mínimo, sin Cajero ni Encargado. */
  sinRolesSugeridos?: boolean;
};

/**
 * Crea una farmacia con su sucursal principal, roles, permisos y dueño.
 * Quien la llama decide si el alta corresponde, abre la transacción y audita.
 */
export async function provisionOrganizationGraph(
  tx: Prisma.TransactionClient,
  input: OrganizationGraphInput,
) {
  const organization = await tx.organization.create({
    data: {
      name: input.organizationName,
      rubro: input.rubro ?? "FARMACIA",
      modulosApagados: apagadosDelRubro(input.rubro ?? "FARMACIA"),
    },
  });
  const branch = await tx.branch.create({
    data: {
      organizationId: organization.id,
      name: input.branchName,
      code: "PRINCIPAL",
    },
  });
  const roles = [];
  for (const [code, name, description] of initialRoles) {
    roles.push(
      await tx.role.create({
        data: { organizationId: organization.id, code, name, description },
      }),
    );
  }
  for (const [code, description] of organizationPermissions) {
    const permission = await tx.permission.upsert({
      where: { code },
      update: {},
      create: { code, description },
    });
    for (const role of roles.filter(
      ({ code: roleCode }) =>
        roleCode === "OWNER" ||
        roleCode === "ADMIN" ||
        (roleCode === "EMPLEADO" && employeePermissions.includes(code)),
    )) {
      await tx.rolePermission.create({
        data: { roleId: role.id, permissionId: permission.id },
      });
    }
  }
  const ownerRole = roles.find((role) => role.code === "OWNER");
  if (!ownerRole) throw new Error("Owner role missing");
  const owner = input.ownerUserId
    ? await tx.user.findUniqueOrThrow({ where: { id: input.ownerUserId } })
    : await tx.user.create({
        data: {
          email: input.ownerEmail,
          passwordHash: input.ownerPasswordHash,
          mustChangePassword: input.ownerMustChangePassword ?? false,
        },
      });
  const membership = await tx.userOrganization.create({
    data: { userId: owner.id, organizationId: organization.id },
  });
  await tx.userBranch.create({
    data: { userId: owner.id, branchId: branch.id },
  });
  await tx.userOrganizationRole.create({
    data: { membershipId: membership.id, roleId: ownerRole.id },
  });
  // Cajero y Encargado listos de entrada (SISTEMA-152).
  if (!input.sinRolesSugeridos) await crearRolesSugeridos(tx, organization.id);
  return { organization, branch, owner };
}

type RolArmado = {
  readonly code: string;
  readonly name: string;
  readonly description: string;
  readonly permissions: readonly string[];
};

/**
 * Roles sugeridos (SISTEMA-152, pedido del usuario): cada uno con lo justo para su
 * puesto. Ninguno ve reportes salvo el Encargado, y sin ganancias.
 */
export const rolesSugeridos: readonly RolArmado[] = [
  {
    code: "CAJERO",
    name: "Cajero",
    description:
      "Vende y cobra en la caja, también a cuenta corriente. Sin descuentos, anulaciones, retiros de caja ni reportes.",
    permissions: [
      "SALE_READ",
      "SALE_MANAGE",
      "SALE_ACCOUNT",
      "CASH_READ",
      "CASH_MANAGE",
      "CATALOG_READ",
      "OFFER_READ",
      "INVENTORY_READ",
      "PARTY_READ",
      "ACCOUNT_READ",
      "ACCOUNT_COLLECT",
    ],
  },
  {
    code: "ENCARGADO",
    name: "Encargado",
    description:
      "Maneja la sucursal: ventas, caja, stock, compras, clientes y reportes de ventas. No ve ganancias ni crea usuarios.",
    permissions: [
      "SALE_READ",
      "SALE_MANAGE",
      "SALE_DISCOUNT",
      "SALE_PRICE_OVERRIDE",
      "SALE_MANUAL_ITEM",
      "SALE_ACCOUNT",
      "SALE_CANCEL",
      "SALE_RETURN",
      "CASH_READ",
      "CASH_MANAGE",
      "CASH_MOVEMENT",
      "CASH_CONFIGURE",
      "CATALOG_READ",
      "CATALOG_MANAGE",
      "CATALOG_PRICE",
      "COST_READ",
      "OFFER_READ",
      "OFFER_MANAGE",
      "INVENTORY_READ",
      "INVENTORY_MANAGE",
      "INVENTORY_ADJUST",
      "PURCHASE_READ",
      "PURCHASE_MANAGE",
      "PURCHASE_RECEIVE",
      "PAYABLE_READ",
      "PAYABLE_MANAGE",
      "PARTY_READ",
      "PARTY_MANAGE",
      "SUPPLIER_MANAGE",
      "ACCOUNT_READ",
      "ACCOUNT_MANAGE",
      "ACCOUNT_COLLECT",
      "REPORT_READ",
      "ORGANIZATION_READ",
    ],
  },
];

/** Crea los roles que falten de la lista. Devuelve los códigos creados. */
async function crearRoles(
  tx: Prisma.TransactionClient,
  organizationId: string,
  lista: readonly RolArmado[],
): Promise<string[]> {
  const creados: string[] = [];
  for (const rol of lista) {
    const existente = await tx.role.findUnique({
      where: { organizationId_code: { organizationId, code: rol.code } },
      select: { id: true },
    });
    if (existente) continue;
    const permisos = await tx.permission.findMany({
      where: { code: { in: [...rol.permissions] } },
      select: { id: true },
    });
    await tx.role.create({
      data: {
        organizationId,
        code: rol.code,
        name: rol.name,
        description: rol.description,
        permissions: {
          create: permisos.map(({ id }) => ({ permissionId: id })),
        },
      },
    });
    creados.push(rol.code);
  }
  return creados;
}

/** Crea Cajero y Encargado si la farmacia no los tiene. */
export function crearRolesSugeridos(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string[]> {
  return crearRoles(tx, organizationId, rolesSugeridos);
}

/**
 * Roles de la preventa (SISTEMA-108). Se crean al habilitar el módulo, si la
 * farmacia todavía no tiene uno con ese código; el dueño los puede cambiar
 * desde Administración. El preventista consulta productos, ofertas, clientes y
 * sus saldos; el repartidor sólo ve lo que tiene que entregar.
 */
export const rolesPreventa = [
  {
    code: "PREVENTISTA",
    name: "Preventista",
    description: "Toma pedidos en la calle desde el celular.",
    permissions: [
      "PREVENTA_SELL",
      "CATALOG_READ",
      "OFFER_READ",
      "PARTY_READ",
      "ACCOUNT_READ",
    ],
  },
  {
    code: "REPARTIDOR",
    name: "Repartidor",
    description: "Entrega los pedidos de preventa y registra lo que cobró.",
    permissions: ["PREVENTA_DELIVER", "PARTY_READ"],
  },
] as const;

/** Crea los roles de preventa que falten. Devuelve los códigos creados. */
export function crearRolesPreventa(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<string[]> {
  return crearRoles(tx, organizationId, rolesPreventa);
}
