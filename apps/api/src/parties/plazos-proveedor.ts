import { BadRequestException } from "@nestjs/common";
import type { PlazoDeProveedor, TipoDePlazo } from "@gestion/contracts";

// Plazo de pago de un proveedor según el producto (SISTEMA-204). El habitual
// del proveedor vale para todo; estos lo cambian para un producto, un
// laboratorio o una categoría. Manda el más puntual, en ese orden.

export const TIPOS_DE_PLAZO = ["PRODUCTO", "LABORATORIO", "CATEGORIA"] as const;
export const PLAZOS_MAXIMOS = 500;
/** Cuentas por pagar admite 36 vencimientos: los plazos y el habitual. */
export const DIAS_DISTINTOS_MAXIMOS = 35;

export type PlazoCargado = { tipo: TipoDePlazo; id: string; dias: number };

/** La columna de cada tipo. */
export const COLUMNA = {
  PRODUCTO: "productId",
  LABORATORIO: "laboratoryId",
  CATEGORIA: "categoryId",
} as const;

export function validarPlazos(
  plazos: readonly PlazoCargado[],
  proveedor: { accountEnabled: boolean; accountTermDays: number | null },
) {
  if (!plazos.length) return;
  if (!proveedor.accountEnabled || proveedor.accountTermDays === null)
    throw new BadRequestException(
      "Primero cargá el plazo habitual del proveedor: vale para lo que no tenga uno propio.",
    );
  if (new Set(plazos.map((p) => `${p.tipo}:${p.id}`)).size !== plazos.length)
    throw new BadRequestException("Hay un plazo repetido. Dejá uno solo.");
  if (new Set(plazos.map((p) => p.dias)).size > DIAS_DISTINTOS_MAXIMOS)
    throw new BadRequestException(
      `Usá hasta ${DIAS_DISTINTOS_MAXIMOS} plazos distintos por proveedor.`,
    );
}

/**
 * A cada plazo de categoría le suma las subcategorías que lo heredan: las que
 * no tienen uno propio más cerca. Así la PC lo resuelve sola, sin conexión.
 */
export function conSubcategorias(
  plazos: readonly PlazoDeProveedor[],
  categorias: readonly { id: string; parentId: string | null }[],
): PlazoDeProveedor[] {
  const propias = new Set(
    plazos.filter((p) => p.tipo === "CATEGORIA").map((p) => p.id),
  );
  if (!propias.size) return [...plazos];
  const padre = new Map(categorias.map((c) => [c.id, c.parentId]));
  const heredan = new Map<string, string[]>();
  for (const { id } of categorias) {
    const vistas = new Set<string>();
    let actual: string | null | undefined = id;
    while (actual && !propias.has(actual) && !vistas.has(actual)) {
      vistas.add(actual);
      actual = padre.get(actual);
    }
    if (actual && actual !== id && propias.has(actual))
      heredan.set(actual, [...(heredan.get(actual) ?? []), id]);
  }
  return plazos.map((p) =>
    p.tipo === "CATEGORIA" && heredan.has(p.id)
      ? { ...p, subcategorias: heredan.get(p.id) }
      : p,
  );
}
