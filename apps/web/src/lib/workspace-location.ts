import { reportSearchKeys } from "./report-view";

const pages = {
  inicio: "Inicio",
  productos: "Productos",
  categorias: "Categorías y laboratorios",
  precios: "Listas de precios",
  ofertas: "Ofertas",
  catalogo: "Tienda online",
  preventa: "Preventa",
  pedidos: "Pedidos",
  inventario: "Inventario",
  ventas: "Ventas",
  caja: "Caja",
  clientes: "Clientes",
  mascotas: "Mascotas",
  trabajos: "Trabajos",
  cuentas: "Cuentas corrientes",
  pagar: "Cuentas por pagar",
  proveedores: "Proveedores",
  compras: "Compras",
  transferencias: "Transferencias",
  tesoreria: "Tesorería",
  contabilidad: "Contabilidad",
  reportes: "Reportes",
  administracion: "Administración",
  organizacion: "Organización",
} as const;
export type WorkspaceView = (typeof pages)[keyof typeof pages];
export type AdministrationTab = "users" | "roles";
export type OrganizationTab =
  | "general"
  | "branches"
  | "tickets"
  | "fiscal"
  | "mercadopago"
  | "modo"
  | "payway"
  | "stock"
  | "redondeo";

/** Pestañas de Organización con dirección propia («general» no la lleva). */
const PESTANAS_DE_ORGANIZACION: readonly (string | null | undefined)[] = [
  "branches",
  "tickets",
  "fiscal",
  "mercadopago",
  "modo",
  "payway",
  "stock",
  "redondeo",
] satisfies OrganizationTab[];

export function readWorkspaceLocation(params: URLSearchParams) {
  const page = params.get("pagina");
  let view: WorkspaceView =
    Object.entries(pages).find(([slug]) => slug === page)?.[1] ?? "Inicio";
  const tab = params.get("seccion");
  if (view === "Administración" && tab === "branches") view = "Organización";
  return {
    view,
    administrationTab: (view === "Administración" && tab === "roles"
      ? tab
      : "users") as AdministrationTab,
    organizationTab: (view === "Organización" &&
    PESTANAS_DE_ORGANIZACION.includes(tab)
      ? tab
      : "general") as OrganizationTab,
    salesScreen: (view === "Ventas" && tab === "history"
      ? "history"
      : "pos") as "history" | "pos",
  };
}

/**
 * La dirección con la que se dejó una pantalla (la pestaña y los filtros de
 * Reportes, la pestaña de Organización), para volver a ella (SISTEMA-194).
 */
export function comoSeDejo(
  destino: URLSearchParams,
  anterior: URLSearchParams | undefined,
) {
  if (!anterior || anterior.get("pagina") !== destino.get("pagina"))
    return destino;
  for (const clave of ["seccion", ...reportSearchKeys]) {
    const valor = anterior.get(clave);
    if (valor === null) destino.delete(clave);
    else destino.set(clave, valor);
  }
  return destino;
}

export function workspaceLocation(
  params: URLSearchParams,
  view: WorkspaceView,
  tab?: AdministrationTab | OrganizationTab | "pos" | "history",
) {
  const next = new URLSearchParams(params);
  const slug =
    Object.entries(pages).find(([, name]) => name === view)?.[0] ?? "inicio";
  if (slug === "inicio") next.delete("pagina");
  else next.set("pagina", slug);
  next.delete("seccion");
  // Los filtros de Reportes no se arrastran a otras pantallas.
  for (const key of reportSearchKeys) next.delete(key);
  if (
    tab &&
    ((view === "Administración" && tab === "roles") ||
      (view === "Organización" && PESTANAS_DE_ORGANIZACION.includes(tab)) ||
      (view === "Ventas" && tab === "history"))
  )
    next.set("seccion", tab);
  return next;
}
