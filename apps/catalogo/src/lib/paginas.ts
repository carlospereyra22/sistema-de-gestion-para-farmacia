/**
 * Números que muestra el paginador: siempre la primera, la última y las vecinas
 * de la actual; los saltos van como "…". Ej.: 1 … 4 5 6 … 12.
 */
export function paginasVisibles(
  actual: number,
  total: number,
  vecinas = 1,
): (number | "…")[] {
  if (total <= 1) return [1];
  const numeros = new Set<number>([1, total]);
  for (let p = actual - vecinas; p <= actual + vecinas; p++)
    if (p >= 1 && p <= total) numeros.add(p);
  const ordenados = [...numeros].sort((a, b) => a - b);
  const salida: (number | "…")[] = [];
  for (const [i, p] of ordenados.entries()) {
    const anterior = ordenados[i - 1];
    if (anterior !== undefined && p - anterior === 2) salida.push(anterior + 1);
    else if (anterior !== undefined && p - anterior > 2) salida.push("…");
    salida.push(p);
  }
  return salida;
}

export const totalDePaginas = (productos: number, porPagina: number) =>
  Math.max(1, Math.ceil(productos / porPagina));

/** Productos por página de siempre: completa filas de 1 a 6 columnas. */
export const PRODUCTOS_POR_PAGINA = 60;

/** Columnas de una grilla según su `grid-template-columns` ya calculado. */
export const columnasDeGrilla = (plantilla: string) =>
  plantilla.split(" ").filter((ancho) => ancho.endsWith("px")).length;

/**
 * Productos por página para que la última fila quede completa: el primer
 * múltiplo de las columnas desde 60 (con 7 columnas, 63; SISTEMA-187).
 */
export const productosPorPagina = (columnas: number) =>
  columnas > 0
    ? Math.ceil(PRODUCTOS_POR_PAGINA / columnas) * columnas
    : PRODUCTOS_POR_PAGINA;

/** Página donde queda, con otra cantidad, el primer producto que se veía. */
export const paginaEquivalente = (
  pagina: number,
  anterior: number,
  nueva: number,
) => Math.floor(((pagina - 1) * anterior) / nueva) + 1;
