/** Por qué está vacía la lista: sin haber buscado nada no es «esta búsqueda». */
export function motivoSinProductos({
  busqueda,
  conFiltro,
  soloConStock,
}: {
  busqueda: string;
  /** Categoría elegida o sólo genéricos. */
  conFiltro: boolean;
  soloConStock: boolean;
}) {
  if (busqueda.trim() || conFiltro)
    return "No hay productos para esta búsqueda.";
  return soloConStock
    ? "No hay productos con stock en esta sucursal."
    : "Todavía no hay productos cargados.";
}
