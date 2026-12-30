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
  /** Sólo genéricos (SISTEMA-209): se elige en la ventana del ajuste. */
  generico?: boolean;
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

/** El alcance con lo que se eligió; lo vacío o apagado no se manda. */
export function conAlcance(
  alcance: AlcanceDelAjuste,
  cambios: {
    q?: string;
    categoryId?: string;
    laboratoryId?: string;
    tipoPrecio?: string;
    generico?: boolean;
  },
): AlcanceDelAjuste {
  return Object.fromEntries(
    Object.entries({ ...alcance, ...cambios }).filter(([, valor]) => valor),
  );
}

/**
 * El alcance sin los que se sacaron con la cruz en la vista previa
 * (SISTEMA-221). Van aparte de `soloIds`: una lista vacía sería «todos».
 */
export function sinLosSacados(
  alcance: AlcanceDelAjuste,
  sacados: readonly string[],
): AlcanceDelAjuste {
  if (!sacados.length) return alcance;
  return {
    ...alcance,
    excluirIds: [...new Set([...(alcance.excluirIds ?? []), ...sacados])],
  };
}

/** Saca el renglón enseguida; las cuentas exactas llegan del servidor. */
export function vistaSinElProducto(
  vista: VistaPreviaDelAjuste,
  productId: string,
): VistaPreviaDelAjuste {
  const fila = vista.ejemplos.find((e) => e.productId === productId);
  if (!fila) return vista;
  return {
    ...vista,
    cantidad: vista.cantidad - 1,
    cambian: vista.cambian - (fila.amountMinor === fila.expectedMinor ? 0 : 1),
    ejemplos: vista.ejemplos.filter((e) => e !== fila),
  };
}

/** Productos sueltos (tildados o el de una fila): no se elige por categoría. */
export const sonSueltos = (alcance: AlcanceDelAjuste) =>
  Boolean(alcance.soloIds?.length || alcance.excluirIds?.length);

/**
 * Filtros de la lista que no están en la ventana del ajuste pero también
 * cuentan: se muestran para que nadie crea que ajustó una categoría entera
 * cuando había una búsqueda escrita (SISTEMA-209).
 */
export function filtrosQueSiguen(alcance: AlcanceDelAjuste) {
  return [
    ...(alcance.q ? [{ clave: "q" as const, texto: `«${alcance.q}»` }] : []),
    ...(alcance.tipoPrecio
      ? [
          {
            clave: "tipoPrecio" as const,
            texto: alcance.tipoPrecio === "CON_PVP" ? "Con PVP" : "Sin PVP",
          },
        ]
      : []),
  ];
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
