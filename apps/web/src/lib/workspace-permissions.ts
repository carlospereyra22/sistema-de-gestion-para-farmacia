import type { AdministrationTab, WorkspaceView } from "./workspace-location";

/**
 * Permiso que habilita cada pantalla: alcanza con tener uno. Son los mismos que pide la API
 * al cargarla, así nadie ve una pantalla que después le responde que no tiene permiso.
 * Categorías y Listas de precios son para administrar: el mostrador ve precios al vender.
 */
const viewPermissions: Partial<Record<WorkspaceView, readonly string[]>> = {
  Ventas: ["SALE_READ"],
  Productos: ["CATALOG_READ"],
  "Categorías y laboratorios": ["CATALOG_MANAGE"],
  "Listas de precios": ["CATALOG_PRICE"],
  Ofertas: ["OFFER_READ"],
  "Catálogo online": ["SALE_READ", "CATALOGO_ONLINE_MANAGE"],
  Preventa: ["PREVENTA_SELL", "PREVENTA_DELIVER", "PREVENTA_MANAGE"],
  // Pedidos del catálogo y de preventa juntos (SISTEMA-119): ver alguno, o
  // configurar el catálogo, que con la vista unida está adentro.
  Pedidos: [
    "SALE_READ",
    "CATALOGO_ONLINE_MANAGE",
    "PREVENTA_SELL",
    "PREVENTA_DELIVER",
    "PREVENTA_MANAGE",
  ],
  Inventario: ["INVENTORY_READ"],
  Caja: ["CASH_READ"],
  Compras: ["PURCHASE_READ", "PURCHASE_RECEIVE"],
  Transferencias: ["INVENTORY_MANAGE"],
  // Finanzas (SISTEMA-151): ver alcanza para entrar; operar, para registrar.
  Tesorería: ["TREASURY_READ", "TREASURY_MANAGE"],
  Contabilidad: ["ACCOUNTING_READ", "ACCOUNTING_MANAGE"],
  Reportes: ["REPORT_READ"],
  Clientes: ["PARTY_READ"],
  // Las mascotas son de los clientes (SISTEMA-202).
  Mascotas: ["PARTY_READ"],
  // Las recetas y los trabajos de una óptica, también (SISTEMA-206).
  Trabajos: ["PARTY_READ"],
  "Cuentas corrientes": ["ACCOUNT_READ"],
  "Cuentas por pagar": ["PAYABLE_READ"],
  Proveedores: ["PARTY_READ"],
  Administración: ["USER_READ", "ROLE_READ"],
  Organización: ["ORGANIZATION_READ"],
};

const administrationPermissions: Record<AdministrationTab, string> = {
  users: "USER_READ",
  roles: "ROLE_READ",
};

/** Permisos de Finanzas: los únicos que tiene el contador (SISTEMA-151). */
const PERMISOS_FINANZAS = [
  "TREASURY_READ",
  "TREASURY_MANAGE",
  "ACCOUNTING_READ",
  "ACCOUNTING_MANAGE",
];

/**
 * Quien sólo tiene permisos de Finanzas (el contador) no ve Inicio: entra
 * directo a Contabilidad o Tesorería y el menú muestra sólo eso.
 */
export const soloFinanzas = (permissionCodes: readonly string[]) =>
  permissionCodes.length > 0 &&
  permissionCodes.every((code) => PERMISOS_FINANZAS.includes(code));

export function canOpenView(
  view: WorkspaceView,
  permissionCodes: readonly string[],
): boolean {
  if (view === "Inicio") return !soloFinanzas(permissionCodes);
  const required = viewPermissions[view];
  return !required || required.some((code) => permissionCodes.includes(code));
}

export const canOpenAdministrationTab = (
  tab: AdministrationTab,
  permissionCodes: readonly string[],
) => permissionCodes.includes(administrationPermissions[tab]);
