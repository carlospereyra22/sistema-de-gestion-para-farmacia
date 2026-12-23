/**
 * Una lista del servidor se achicó y la página pedida ya no está: se anuló la
 * única venta de la última, se quitó el último producto de una lista. Devuelve
 * a cuál ir, o `undefined` si la pedida existe. Sin esto se veía «No hay…» con
 * páginas llenas antes (SISTEMA-194).
 */
export function paginaALaQueIr(
  pagina: number,
  total: number,
  porPagina: number,
): number | undefined {
  const ultima = Math.max(1, Math.ceil(total / porPagina));
  return pagina > ultima ? ultima : undefined;
}
