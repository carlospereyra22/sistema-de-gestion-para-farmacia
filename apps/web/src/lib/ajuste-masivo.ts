// Ajuste masivo de precios hecho por la base (SISTEMA-175). La pantalla ya no
// manda un renglón por producto: manda el alcance (los filtros de la lista y,
// si se eligieron algunos, cuáles) y el servidor cambia todos los precios de
// una vez. Así anda igual con 60.000 o con 500.000 productos.

/** Tope de productos elegidos (o sacados) que acepta el servidor. */
export const TOPE_ELEGIDOS = 5000;

export type FiltrosDeLaLista = {
  q?: string;
  categoryId?: string;
  laboratoryId?: string;
  tipoPrecio?: "CON_PVP" | "SIN_PVP";
};

export type AlcanceDelAjuste = FiltrosDeLaLista & {
  soloIds?: string[];
  excluirIds?: string[];
};

export type VistaPreviaDelAjuste = {
  cantidad: number;
  cambian: number;
  pasanAMano: number;
  /** Con PVP: lo siguen con el % que les queda. Una API anterior no lo manda. */
  siguenAlPvp?: number;
  fueraDeRango: number;
  problema: string | null;
  listaActualizada: string;
  ejemplos: {
    productId: string;
    name: string;
    expectedMinor: string;
    amountMinor: string;
  }[];
};

/** Saca los filtros vacíos (el servidor no los quiere en blanco). */
export function filtrosDeLaLista(filtros: {
  q: string;
  categoryId: string;
  laboratoryId: string;
  tipoPrecio: "" | "CON_PVP" | "SIN_PVP";
}): FiltrosDeLaLista {
  const q = filtros.q.trim();
  return {
    ...(q ? { q } : {}),
    ...(filtros.categoryId ? { categoryId: filtros.categoryId } : {}),
    ...(filtros.laboratoryId ? { laboratoryId: filtros.laboratoryId } : {}),
    ...(filtros.tipoPrecio ? { tipoPrecio: filtros.tipoPrecio } : {}),
  };
}

/**
 * Qué se ajusta: sin selección, o con todos los filtrados elegidos, el filtro
 * entero; con algunos elegidos, esos (o "todos menos" los que se sacaron, si
 * son menos). `null` si son demasiados para mandar uno por uno.
 */
export function alcanceDelAjuste(
  filtros: FiltrosDeLaLista,
  filtrados: readonly string[],
  elegidos: ReadonlySet<string>,
): AlcanceDelAjuste | null {
  if (!elegidos.size) return filtros;
  const soloIds = filtrados.filter((id) => elegidos.has(id));
  if (!soloIds.length || soloIds.length === filtrados.length) return filtros;
  const excluirIds = filtrados.filter((id) => !elegidos.has(id));
  if (excluirIds.length < soloIds.length && excluirIds.length <= TOPE_ELEGIDOS)
    return { ...filtros, excluirIds };
  if (soloIds.length <= TOPE_ELEGIDOS) return { ...filtros, soloIds };
  return null;
}
