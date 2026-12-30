import { cambiarPermiso } from "./permisos-en-cascada";
import {
  ArrowLeftRight,
  BadgePercent,
  BookOpen,
  Boxes,
  Building2,
  ChartNoAxesCombined,
  ClipboardList,
  ContactRound,
  LayoutDashboard,
  Landmark,
  NotebookTabs,
  Package,
  ReceiptText,
  Route,
  Shapes,
  ShoppingCart,
  Tags,
  Truck,
  UsersRound,
  Wallet,
  ShieldCheck,
  Store,
  Gift,
  Dices,
  QrCode,
  Bot,
} from "lucide-react";
import type { ComponentType } from "react";

type PermissionOption = { code: string; label: string };

/** Módulos que la plataforma prende por farmacia (SISTEMA-152). */
export type ModuloDeFarmacia =
  | "catalog"
  | "preventa"
  | "points"
  | "juegos"
  | "mercadoPago"
  | "modo"
  | "payway"
  | "iaGestion";
export type ModulosDeLaFarmacia = Partial<Record<ModuloDeFarmacia, boolean>>;

type PermissionModule = {
  title: string;
  icon: ComponentType<{ className?: string; size?: number }>;
  permissions: readonly PermissionOption[];
  description?: string;
  /** Sólo aparece si la farmacia tiene este módulo (o alguno de estos). */
  modulo?: ModuloDeFarmacia | readonly ModuloDeFarmacia[];
};

/**
 * Qué deja hacer cada permiso, en el orden del menú (SISTEMA-152). Un mismo
 * permiso puede aparecer en varias secciones: el editor avisa "También habilita".
 * Es lo que pide la API; la web sólo lo muestra.
 */
const permissionModules: readonly PermissionModule[] = [
  {
    title: "Inicio",
    icon: LayoutDashboard,
    permissions: [],
    description:
      "Lo ven todos. Los números del negocio (ventas del día, caja, deudas) sólo aparecen con Ver reportes.",
  },
  {
    title: "Ventas",
    icon: ShoppingCart,
    permissions: [
      { code: "SALE_READ", label: "Ver ventas e historial" },
      { code: "SALE_MANAGE", label: "Vender y cobrar" },
      { code: "SALE_DISCOUNT", label: "Hacer descuentos" },
      {
        code: "SALE_PRICE_OVERRIDE",
        label: "Cambiar el precio de un producto",
      },
      { code: "SALE_MANUAL_ITEM", label: "Vender conceptos manuales" },
      { code: "SALE_ACCOUNT", label: "Vender a cuenta corriente (fiado)" },
      { code: "SALE_CANCEL", label: "Anular ventas" },
      { code: "SALE_RETURN", label: "Devoluciones y notas de crédito" },
    ],
    description:
      "Las ofertas se aplican solas: no hace falta permiso. Una venta hecha sin conexión nunca se rechaza.",
  },
  {
    title: "Caja",
    icon: Wallet,
    permissions: [
      { code: "CASH_READ", label: "Ver caja y movimientos" },
      { code: "CASH_MANAGE", label: "Abrir y cerrar la caja" },
      { code: "CASH_MOVEMENT", label: "Ingresos y retiros de caja" },
      { code: "CASH_CONFIGURE", label: "Crear y configurar cajas" },
    ],
  },
  {
    title: "Productos",
    icon: Package,
    permissions: [
      { code: "CATALOG_READ", label: "Ver y buscar productos" },
      { code: "CATALOG_MANAGE", label: "Crear y editar productos" },
      { code: "CATALOG_PRICE", label: "Cambiar precios" },
      { code: "COST_READ", label: "Ver costos de productos" },
    ],
  },
  {
    title: "Categorías y laboratorios",
    icon: Shapes,
    permissions: [
      {
        code: "CATALOG_MANAGE",
        label: "Administrar categorías y laboratorios",
      },
    ],
  },
  {
    title: "Listas de precios",
    icon: Tags,
    permissions: [
      { code: "CATALOG_PRICE", label: "Crear listas y cambiar precios" },
    ],
  },
  {
    title: "Ofertas",
    icon: BadgePercent,
    permissions: [
      { code: "OFFER_READ", label: "Ver ofertas y sus ventas" },
      {
        code: "OFFER_MANAGE",
        label: "Crear, editar, pausar y finalizar ofertas",
      },
    ],
  },
  {
    title: "Tienda online",
    icon: Store,
    modulo: "catalog",
    permissions: [
      { code: "SALE_READ", label: "Ver los pedidos de la tienda" },
      {
        code: "SALE_MANAGE",
        label: "Aceptar y entregar pedidos, y contestar mensajes",
      },
      {
        code: "CATALOGO_ONLINE_MANAGE",
        label: "Configurar la tienda: diseño, banners, usuarios y chat",
      },
      {
        code: "CATALOGO_TODAS_SUCURSALES",
        label:
          "Ver pedidos y mensajes de todas las sucursales (sin esto, sólo los de la sucursal en la que trabaja)",
      },
    ],
  },
  {
    title: "Preventa",
    icon: Route,
    modulo: "preventa",
    permissions: [
      { code: "PREVENTA_SELL", label: "Tomar pedidos (preventista)" },
      { code: "PREVENTA_DELIVER", label: "Repartir y cobrar pedidos" },
      {
        code: "PREVENTA_MANAGE",
        label: "Ver todo, configurar, asignar reparto y pagar comisiones",
      },
    ],
    description: "Cada uno ve sus pedidos; administrar ve todos.",
  },
  {
    title: "Puntos de clientes",
    icon: Gift,
    modulo: "points",
    permissions: [
      { code: "SALE_MANAGE", label: "Sumar y canjear puntos al vender" },
      { code: "POINTS_MANAGE", label: "Configurar y ajustar puntos" },
    ],
  },
  {
    title: "Juegos",
    icon: Dices,
    modulo: "juegos",
    permissions: [
      { code: "SALE_MANAGE", label: "Canjear premios en el local" },
      { code: "CATALOGO_ONLINE_MANAGE", label: "Configurar los juegos" },
    ],
  },
  {
    title: "Medios de cobro",
    icon: QrCode,
    modulo: ["mercadoPago", "modo", "payway"],
    description: "Las cuentas de Mercado Pago, MODO y Payway de la empresa.",
    permissions: [
      { code: "SALE_MANAGE", label: "Cobrar con QR de Mercado Pago" },
      {
        code: "MERCADO_PAGO_MANAGE",
        label: "Conectar las cuentas de la empresa",
      },
    ],
  },
  {
    title: "Inventario",
    icon: Boxes,
    permissions: [
      { code: "INVENTORY_READ", label: "Ver y buscar stock y lotes" },
      {
        code: "INVENTORY_MANAGE",
        label: "Recibir mercadería, abrir cajas y devolver a proveedores",
      },
      { code: "INVENTORY_ADJUST", label: "Ajustar stock y editar lotes" },
      { code: "COST_READ", label: "Ver costos de productos" },
    ],
  },
  {
    title: "Compras",
    icon: ClipboardList,
    permissions: [
      { code: "PURCHASE_READ", label: "Ver compras y sus costos" },
      { code: "PURCHASE_MANAGE", label: "Crear y editar compras" },
      { code: "PURCHASE_RECEIVE", label: "Recibir mercadería" },
    ],
  },
  {
    title: "Transferencias",
    icon: ArrowLeftRight,
    permissions: [
      {
        code: "INVENTORY_MANAGE",
        label: "Preparar, recibir y cancelar transferencias",
      },
    ],
  },
  {
    title: "Reportes",
    icon: ChartNoAxesCombined,
    permissions: [
      {
        code: "REPORT_READ",
        label: "Ver reportes y los números del negocio en Inicio",
      },
      { code: "REPORT_PROFIT_READ", label: "Ver costos y ganancias" },
      { code: "REPORT_EXPORT", label: "Exportar reportes" },
    ],
  },
  {
    title: "Clientes",
    icon: ContactRound,
    permissions: [
      { code: "PARTY_READ", label: "Ver y buscar clientes" },
      { code: "PARTY_MANAGE", label: "Crear y editar clientes" },
    ],
  },
  {
    title: "Cuentas corrientes",
    icon: NotebookTabs,
    permissions: [
      { code: "ACCOUNT_READ", label: "Ver cuentas corrientes" },
      { code: "ACCOUNT_COLLECT", label: "Cobrar cuentas corrientes" },
      {
        code: "ACCOUNT_MANAGE",
        label: "Configurar crédito y ajustar deudas",
      },
    ],
  },
  {
    title: "Cuentas por pagar",
    icon: ReceiptText,
    permissions: [
      { code: "PAYABLE_READ", label: "Ver cuentas por pagar" },
      { code: "PAYABLE_MANAGE", label: "Cargar facturas de proveedores" },
      { code: "PAYABLE_PAY", label: "Registrar pagos a proveedores" },
    ],
  },
  {
    title: "Tesorería",
    icon: Landmark,
    permissions: [
      { code: "TREASURY_READ", label: "Ver cuentas, movimientos y cierres" },
      {
        code: "TREASURY_MANAGE",
        label: "Registrar movimientos, transferencias y ajustes",
      },
    ],
  },
  {
    title: "Contabilidad",
    icon: BookOpen,
    permissions: [
      {
        code: "ACCOUNTING_READ",
        label: "Ver libro diario, sumas y saldos y plan",
      },
      {
        code: "ACCOUNTING_MANAGE",
        label: "Generar y cargar asientos, editar el plan y cerrar períodos",
      },
    ],
  },
  {
    title: "Proveedores",
    icon: Truck,
    permissions: [
      { code: "PARTY_READ", label: "Ver y buscar proveedores" },
      { code: "SUPPLIER_MANAGE", label: "Crear y editar proveedores" },
    ],
  },
  {
    title: "Asistente con IA",
    icon: Bot,
    modulo: "iaGestion",
    permissions: [],
    description:
      "No tiene permiso propio: cada uno le puede pedir sólo lo que ya puede hacer con sus permisos, y siempre confirma antes.",
  },
  {
    title: "Usuarios",
    icon: UsersRound,
    permissions: [
      { code: "USER_READ", label: "Ver usuarios" },
      { code: "USER_MANAGE", label: "Crear y administrar usuarios" },
    ],
  },
  {
    title: "Roles y permisos",
    icon: ShieldCheck,
    permissions: [
      { code: "ROLE_READ", label: "Ver roles y permisos" },
      { code: "ROLE_MANAGE", label: "Crear y administrar roles" },
    ],
  },
  {
    title: "Organización y sucursales",
    icon: Building2,
    permissions: [
      { code: "ORGANIZATION_READ", label: "Ver organización y sucursales" },
      {
        code: "ORGANIZATION_MANAGE",
        label: "Sucursales, impresoras, encabezados y documentos",
      },
      { code: "FISCAL_MANAGE", label: "Configurar la facturación con ARCA" },
    ],
  },
];

/** Las secciones que la farmacia usa: sin el módulo prendido, no aparecen. */
export function seccionesDisponibles(
  modulos?: ModulosDeLaFarmacia,
): readonly PermissionModule[] {
  if (!modulos) return permissionModules;
  return permissionModules.filter(
    ({ modulo }) =>
      !modulo || [modulo].flat().some((uno) => modulos[uno] === true),
  );
}

/** Permisos distintos que se pueden asignar en esta farmacia. */
export function codigosDisponibles(modulos?: ModulosDeLaFarmacia): string[] {
  return [
    ...new Set(
      seccionesDisponibles(modulos).flatMap((module) =>
        module.permissions.map(({ code }) => code),
      ),
    ),
  ];
}

export const modulesByCode = new Map<string, string[]>();
for (const module of permissionModules) {
  for (const permission of module.permissions) {
    modulesByCode.set(permission.code, [
      ...(modulesByCode.get(permission.code) ?? []),
      module.title,
    ]);
  }
}

export const rolePermissionModules = permissionModules;

const sharedPermissionLabels: Record<string, string> = {
  CATALOG_MANAGE: "Administrar productos, categorías y laboratorios",
  CATALOG_PRICE: "Cambiar precios y listas de precios",
  SALE_MANAGE: "Vender y cobrar",
  SALE_READ: "Ver ventas y pedidos",
  CATALOGO_ONLINE_MANAGE: "Configurar la tienda online y los juegos",
  PARTY_READ: "Ver clientes y proveedores",
  PARTY_MANAGE: "Crear y editar clientes",
  INVENTORY_MANAGE: "Gestionar inventario y transferencias",
  COST_READ: "Ver costos de productos",
};

export function rolePermissionLabel(code: string): string {
  return (
    sharedPermissionLabels[code] ??
    permissionModules
      .flatMap((module) => module.permissions)
      .find((permission) => permission.code === code)?.label ??
    code
  );
}

/**
 * Marca o saca un permiso con lo que lo acompaña (SISTEMA-163): al marcarlo,
 * lo que necesita; al sacarlo, lo que dependía de él.
 */
export function toggleRolePermission(
  current: readonly string[],
  code: string,
  enabled: boolean,
): string[] {
  return cambiarPermiso(current, code, enabled).codigos;
}

/** Permisos distintos que se pueden asignar (un mismo código puede estar en varios módulos). */
export const rolePermissionCodes: readonly string[] = [
  ...new Set(
    permissionModules.flatMap((module) =>
      module.permissions.map(({ code }) => code),
    ),
  ),
];

export function countRolePermissions(codes: readonly string[]): number {
  const selected = new Set(codes);
  return rolePermissionCodes.filter((code) => selected.has(code)).length;
}

/** Módulos que el rol puede usar: los que tienen al menos un permiso elegido. */
export function roleModuleTitles(
  codes: readonly string[],
  modulos?: ModulosDeLaFarmacia,
): string[] {
  const selected = new Set(codes);
  return seccionesDisponibles(modulos)
    .filter((module) =>
      module.permissions.some(({ code }) => selected.has(code)),
    )
    .map(({ title }) => title);
}

/** Sugiere un código a partir del nombre: "Cajero turno tarde" -> CAJERO_TURNO_TARDE. */
export function suggestedRoleCode(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^[^A-Z]+/, "")
    .replace(/_+$/, "")
    .slice(0, 32);
}
