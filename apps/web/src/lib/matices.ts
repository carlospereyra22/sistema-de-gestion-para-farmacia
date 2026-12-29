import type { WorkspaceView } from "./workspace-location";

/**
 * Matices del modo oscuro (SISTEMA-224): el color de acento de cada módulo, de
 * cada indicador y de cada gráfico. El color de la empresa queda para las
 * acciones y lo elegido; el matiz dice de qué se trata.
 *
 * En la pantalla se ponen con `data-matiz="violeta"`: lo de adentro lo toma de
 * `--matiz` (src/tema.css). En modo claro no hacen nada. Ver docs/MODO_OSCURO.md.
 */
export const MATICES = [
  "marca",
  "cielo",
  "cian",
  "azul",
  "indigo",
  "violeta",
  "fucsia",
  "rosa",
  "naranja",
  "ambar",
  "esmeralda",
] as const;
export type Matiz = (typeof MATICES)[number];

/** Vecinos en el menú, bien distintos entre sí. */
export const MATIZ_DE_VISTA: Partial<Record<WorkspaceView, Matiz>> = {
  Inicio: "cielo",
  Ventas: "marca",
  Pedidos: "naranja",
  "Tienda online": "violeta",
  Preventa: "ambar",
  Productos: "azul",
  "Categorías y laboratorios": "fucsia",
  "Listas de precios": "esmeralda",
  Ofertas: "naranja",
  Inventario: "cian",
  Caja: "ambar",
  Compras: "azul",
  Transferencias: "fucsia",
  Reportes: "violeta",
  Clientes: "cielo",
  Mascotas: "naranja",
  Trabajos: "indigo",
  "Cuentas corrientes": "ambar",
  "Cuentas por pagar": "rosa",
  Proveedores: "indigo",
  Tesorería: "esmeralda",
  Contabilidad: "esmeralda",
  Administración: "cielo",
  Organización: "violeta",
};

export const matizDeVista = (vista: WorkspaceView): Matiz =>
  MATIZ_DE_VISTA[vista] ?? "marca";

/** Cada medio de pago con su color, el mismo que en Caja (modo oscuro). */
export const matizDePago: Record<string, Matiz> = {
  CASH: "esmeralda",
  CARD: "azul",
  TRANSFER: "violeta",
  ACCOUNT: "ambar",
  MERCADO_PAGO: "cielo",
};

/** Las tarjetas de una fila, cuando ninguna pide un color propio. */
const DE_LA_FILA: readonly Matiz[] = ["marca", "violeta", "azul", "ambar"];
export const matizPorOrden = (orden: number): Matiz =>
  DE_LA_FILA[orden % DE_LA_FILA.length]!;

/** Una lista de cosas distintas (un dato, una sección): cada una con el suyo. */
const DE_UNA_LISTA: readonly Matiz[] = [
  "azul",
  "violeta",
  "ambar",
  "esmeralda",
  "cielo",
  "naranja",
  "fucsia",
  "cian",
];
export const matizDeLista = (indice: number): Matiz =>
  DE_UNA_LISTA[indice % DE_UNA_LISTA.length]!;

/** Las categorías de siempre, con el color de su ícono en Categorías. */
const POR_NOMBRE: readonly [RegExp, Matiz][] = [
  [/medicament/, "violeta"],
  [/venta libre/, "cian"],
  [/dermo|piel/, "cielo"],
  [/higiene/, "esmeralda"],
  [/perfum|fragancia/, "ambar"],
  [/suplement/, "indigo"],
  [/accesorio/, "rosa"],
  [/bebe|panal/, "azul"],
  [/maquillaje|cosmet/, "fucsia"],
];
const DE_CATEGORIAS = MATICES.filter((matiz) => matiz !== "marca");

/** Siempre el mismo color para la misma categoría, en cualquier rubro. */
export function matizDeCategoria(nombre: string): Matiz {
  const clave = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const conocida = POR_NOMBRE.find(([forma]) => forma.test(clave));
  if (conocida) return conocida[1];
  let suma = 0;
  for (const letra of clave) suma = (suma * 31 + letra.charCodeAt(0)) >>> 0;
  return DE_CATEGORIAS[suma % DE_CATEGORIAS.length]!;
}
