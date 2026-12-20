/**
 * Ajuste masivo de precios en lotes (SISTEMA-175, pedido del usuario: "que no
 * tenga tope, procesamiento por lotes"). Una farmacia puede tener 10.000
 * productos o más: se mandan de a 1.000, uno detrás de otro, en vez de un
 * pedido enorme que la API rechaza.
 */

/** Productos por pedido: unos 100 KB, lejos del tope de la API. */
export const PRODUCTOS_POR_LOTE = 1000;

/** La lista partida en lotes de `tamano`, en el mismo orden. */
export function enLotes<T>(lista: readonly T[], tamano = PRODUCTOS_POR_LOTE) {
  const lotes: T[][] = [];
  for (let i = 0; i < lista.length; i += tamano)
    lotes.push(lista.slice(i, i + tamano));
  return lotes;
}

/**
 * La clave de reintento de cada lote, sacada de la del guardado: siempre la
 * misma para el mismo lote, así reintentar no guarda dos veces (la API
 * contesta "ya estaba" a los lotes que ya llegaron). Cambia los últimos 4
 * dígitos del UUID: sigue siendo un UUID válido.
 */
export function claveDelLote(base: string, indice: number): string {
  if (indice === 0) return base;
  return base.slice(0, -4) + (indice % 0x10000).toString(16).padStart(4, "0");
}
