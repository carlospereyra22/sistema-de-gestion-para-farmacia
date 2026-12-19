/**
 * Precios de Remedios (SISTEMA-165): el sitio rechaza la lectura automática y
 * desde el 17/12/2026 entrega filas inventadas. No se consulta más. Las fichas
 * y los vínculos se conservan con su último precio, que no se vuelve a aplicar:
 * así no pisa el que cargue la farmacia. Pasan a otra fuente si el padrón o
 * AlfaBeta las traen.
 */
export const FUENTE_SIN_ACTUALIZACION = "preciosderemedios";
