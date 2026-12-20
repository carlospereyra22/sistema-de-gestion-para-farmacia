/**
 * Stock bajo: hasta estas unidades vendibles. Es el mismo umbral que usa la
 * web (`apps/web/src/lib/stock-level.ts`) en Productos, Ventas y la campanita;
 * desde SISTEMA-177 los filtros y conteos los hace el servidor.
 */
export const LOW_STOCK_UNITS = 5;
