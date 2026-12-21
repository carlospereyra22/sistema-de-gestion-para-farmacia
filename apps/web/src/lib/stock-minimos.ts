import { createContext, useContext } from "react";
import { LOW_STOCK_UNITS } from "./stock-level";
import type { ConfiguracionDeMinimos } from "./stock-minimos-api";

/**
 * Mínimo para volver a pedir de cada producto (SISTEMA-178), con la regla del
 * servidor (`apps/api/src/inventory/stock-minimo.ts`): el del producto; si no,
 * el de su laboratorio; si no, el de su categoría o la más cercana hacia
 * arriba (el servidor ya las manda resueltas); si no, el general de la
 * sucursal; si no, 5. Lo usan los colores de cada fila y, sin conexión, los
 * conteos y filtros que hace la PC.
 */
export type ProductoConMinimo = {
  id: string;
  laboratory?: { id: string } | null;
  category?: { id: string } | null;
};
export type MinimoDe = (producto: ProductoConMinimo | undefined) => number;

export const minimoFijo: MinimoDe = () => LOW_STOCK_UNITS;

export function crearMinimoDe(
  config: ConfiguracionDeMinimos | undefined,
): MinimoDe {
  if (!config) return minimoFijo;
  const general = config.general ?? config.predeterminado;
  if (!config.reglas.length) return () => general;
  const porTipo = (tipo: string) =>
    new Map(
      config.reglas
        .filter((regla) => regla.tipo === tipo)
        .map((regla) => [regla.destinoId, regla.minimo]),
    );
  const productos = porTipo("PRODUCTO");
  const laboratorios = porTipo("LABORATORIO");
  const categorias = new Map(Object.entries(config.categorias ?? {}));
  return (producto) => {
    if (!producto) return general;
    return (
      productos.get(producto.id) ??
      (producto.laboratory
        ? laboratorios.get(producto.laboratory.id)
        : undefined) ??
      (producto.category ? categorias.get(producto.category.id) : undefined) ??
      general
    );
  };
}

/** El mínimo de la sucursal en la que se trabaja (lo provee la gestión). */
export const MinimosDeStockContext = createContext<MinimoDe>(minimoFijo);
export const useMinimoDe = () => useContext(MinimosDeStockContext);

/** Tope del servidor para un mínimo (unidades). */
export const MINIMO_MAXIMO = 100_000;

/** Un mínimo escrito: número entero de 0 a 100.000, o undefined si no vale. */
export function leerMinimo(texto: string): number | undefined {
  const limpio = texto.trim();
  if (!/^\d+$/.test(limpio)) return undefined;
  const valor = Number(limpio);
  return valor <= MINIMO_MAXIMO ? valor : undefined;
}

/** Suma una regla; si ese producto, laboratorio o categoría ya tenía, la reemplaza. */
export function conRegla<T extends { tipo: string; destinoId: string }>(
  reglas: readonly T[],
  nueva: T,
): T[] {
  const resto = reglas.filter(
    (regla) => regla.tipo !== nueva.tipo || regla.destinoId !== nueva.destinoId,
  );
  return [nueva, ...resto];
}
