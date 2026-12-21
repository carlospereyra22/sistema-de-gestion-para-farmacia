// Umbral visual compartido por catalogo, Ventas y notificaciones. Desde
// SISTEMA-178 es el predeterminado: cada sucursal define el mínimo de cada
// producto (lib/stock-minimos.ts).
export const LOW_STOCK_UNITS = 5;

export type StockLevel = "out" | "low" | "ok";

export function stockLevel(
  available: number,
  minimo: number = LOW_STOCK_UNITS,
): StockLevel {
  if (available <= 0) return "out";
  return available <= minimo ? "low" : "ok";
}
