import { describe, expect, it } from "vitest";

import {
  filterInventoryOptions,
  type InventoryOption,
} from "./inventory-search";
import { stockAlerts } from "./workspace-alerts";

/**
 * Pruebas de volumen (SISTEMA-175): con 20.000 productos la campanita y el
 * buscador de Inventario trababan todo el navegador y las pruebas no lo
 * veían, porque usaban pocos productos. Si algo de esto vuelve a recorrer
 * listas enteras por cada producto, estas pruebas se pasan del tiempo.
 */
const PRODUCTOS = 20_000;

const medir = (tarea: () => void) => {
  const inicio = performance.now();
  tarea();
  return performance.now() - inicio;
};

describe("con 20.000 productos", () => {
  it("los avisos de stock se arman rápido y quedan agrupados", () => {
    const productos = Array.from({ length: PRODUCTOS }, (_, i) => ({
      id: `p${i}`,
      name: `Producto ${i}`,
      active: true,
    }));
    let avisos: ReturnType<typeof stockAlerts> = [];
    const ms = medir(() => {
      avisos = stockAlerts(productos, [], 5);
    });
    expect(avisos.length).toBeLessThanOrEqual(4);
    expect(ms).toBeLessThan(500);
  });

  it("el buscador de Inventario responde rápido letra por letra", () => {
    const opciones: InventoryOption[] = Array.from(
      { length: PRODUCTOS },
      (_, i) => ({
        value: `p${i}`,
        label: `Ibuprofeno ${i}`,
        detail: "",
        searchText: `Ibuprofeno ${i} 400 mg comprimidos Laboratorio Ejemplo`,
      }),
    );
    filterInventoryOptions(opciones, "ibu");
    const ms = medir(() => {
      for (const texto of ["ibup", "ibupr", "ibupro", "ibupro 4"])
        filterInventoryOptions(opciones, texto);
    });
    expect(ms).toBeLessThan(500);
  });
});
