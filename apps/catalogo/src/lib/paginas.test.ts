import { describe, expect, it } from "vitest";

import {
  columnasDeGrilla,
  paginaEquivalente,
  paginasVisibles,
  productosPorPagina,
  totalDePaginas,
} from "./paginas";
import { COLUMNAS_PRODUCTOS } from "./diseno";

describe("paginador del catálogo", () => {
  it("con pocas páginas las muestra todas", () => {
    expect(paginasVisibles(1, 1)).toEqual([1]);
    expect(paginasVisibles(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("con muchas, la primera, la última y las vecinas", () => {
    expect(paginasVisibles(1, 12)).toEqual([1, 2, "…", 12]);
    expect(paginasVisibles(5, 12)).toEqual([1, "…", 4, 5, 6, "…", 12]);
    expect(paginasVisibles(12, 12)).toEqual([1, "…", 11, 12]);
  });

  it("no pone «…» para saltear una sola página", () => {
    expect(paginasVisibles(4, 12)).toEqual([1, 2, 3, 4, 5, "…", 12]);
  });

  it("cuenta las páginas", () => {
    expect(totalDePaginas(0, 40)).toBe(1);
    expect(totalDePaginas(475, 40)).toBe(12);
  });

  it("con cualquier tamaño de tarjeta y pantalla, la última fila queda completa (SISTEMA-187)", () => {
    for (const clases of Object.values(COLUMNAS_PRODUCTOS))
      for (const [, columnas] of clases.matchAll(/grid-cols-(\d+)/g)) {
        const cantidad = productosPorPagina(Number(columnas));
        expect(cantidad % Number(columnas)).toBe(0);
        // Lo que acepta la API.
        expect(cantidad).toBeGreaterThanOrEqual(60);
        expect(cantidad).toBeLessThanOrEqual(72);
      }
    expect(productosPorPagina(6)).toBe(60);
    expect(productosPorPagina(7)).toBe(63);
    // Sin medir todavía.
    expect(productosPorPagina(0)).toBe(60);
  });

  it("lee las columnas de la grilla dibujada", () => {
    expect(columnasDeGrilla("190.5px 190.5px 190.5px")).toBe(3);
    expect(columnasDeGrilla("none")).toBe(0);
    expect(columnasDeGrilla("")).toBe(0);
  });

  it("al cambiar las columnas sigue en los mismos productos", () => {
    expect(paginaEquivalente(1, 60, 63)).toBe(1);
    expect(paginaEquivalente(3, 60, 63)).toBe(2);
    expect(paginaEquivalente(3, 63, 60)).toBe(3);
  });
});
