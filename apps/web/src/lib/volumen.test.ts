import { describe, expect, it } from "vitest";

import {
  filterInventoryOptions,
  type InventoryOption,
} from "./inventory-search";
import { stockAlerts } from "./workspace-alerts";
import type { CatalogProduct, StockLot } from "./api";
import { prepararInventario } from "./inventory-products";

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

describe("con 60.000 productos y 20.000 lotes (SISTEMA-180)", () => {
  // Sin internet Inventario arma y ordena todo en el navegador: con estos
  // datos tardaba 350 ms y congelaba la pantalla al abrirla.
  it("Inventario sin internet se arma rápido", () => {
    const productos = Array.from(
      { length: 60_000 },
      (_, i) =>
        ({
          id: `p${i}`,
          name: `Producto ${String(i).padStart(5, "0")}`,
          active: true,
          barcodes: [],
          saleUnit: "BOX",
        }) as unknown as CatalogProduct,
    );
    const dia = (i: number) =>
      new Date(Date.UTC(2027, 0, 1) + (i % 700) * 86_400_000).toISOString();
    const lotes = Array.from(
      { length: 20_000 },
      (_, i) =>
        ({
          id: `l${i}`,
          productId: `p${i * 3}`,
          productName: `Producto ${i * 3}`,
          number: `L${i}`,
          quantity: 1 + (i % 40),
          sellableQuantity: 1 + (i % 40),
          expiredQuantity: 0,
          expiryStatus: i % 10 === 0 ? "EXPIRING_SOON" : "AVAILABLE",
          expiresAt: dia(i),
          unitCostMinor: "100",
          metadataVersion: 0,
        }) as StockLot,
    );
    let filas = 0;
    const ms = medir(() => {
      filas = prepararInventario(productos, lotes, new Date("2026-12-01")).base
        .length;
    });
    expect(filas).toBe(60_000);
    console.log(`prepararInventario: ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(800);
  });
});
