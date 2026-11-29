import { describe, expect, it } from "vitest";

import {
  arbolDeCategorias,
  buscarCategorias,
  contieneCategoria,
  filtrosDeDestino,
  hayFiltros,
  leerFiltros,
  paramsDeFiltros,
  SIN_FILTROS,
} from "./filtros";

const ID = "6fa3c8e5-7692-4bc8-b6da-8de8f09c2b9b";

describe("filtros del catálogo", () => {
  it("lee de la dirección sólo lo válido", () => {
    expect(
      leerFiltros(
        new URLSearchParams(`q=%20agua%20&laboratorio=${ID}&oferta=no-es-id`),
      ),
    ).toEqual({ ...SIN_FILTROS, q: "agua", laboratorio: ID });
  });

  it("escribe en la dirección sólo los filtros con algo", () => {
    expect(
      paramsDeFiltros({ ...SIN_FILTROS, categoria: ID, q: " " }).toString(),
    ).toBe(`categoria=${ID}`);
    expect(hayFiltros(SIN_FILTROS)).toBe(false);
    expect(hayFiltros({ ...SIN_FILTROS, oferta: ID })).toBe(true);
  });

  it("cada destino de banner arma su filtro", () => {
    expect(filtrosDeDestino({ tipo: "LABORATORY", valor: ID })).toEqual({
      ...SIN_FILTROS,
      laboratorio: ID,
    });
    expect(filtrosDeDestino({ tipo: "SEARCH", valor: "solar" }).q).toBe(
      "solar",
    );
    // Todas las ofertas y un producto solo no arman filtro: los abre la página.
    expect(filtrosDeDestino({ tipo: "ALL_OFFERS", valor: null })).toEqual(
      SIN_FILTROS,
    );
    expect(filtrosDeDestino({ tipo: "PRODUCT", valor: ID })).toEqual(
      SIN_FILTROS,
    );
  });

  it("arma el árbol de categorías desde sus rutas", () => {
    const arbol = arbolDeCategorias([
      { id: "c3", name: "Dermocosmética › Solares" },
      { id: "c1", name: "Bebés" },
      { id: "c4", name: "Dermocosmética › Antiacné" },
      { id: "c5", name: "Maquillaje › Ojos › Sombras" },
    ]);
    expect(arbol.map((n) => [n.nombre, n.id])).toEqual([
      ["Bebés", "c1"],
      ["Dermocosmética", ""],
      ["Maquillaje", ""],
    ]);
    expect(arbol[1]!.hijos.map((n) => n.nombre)).toEqual([
      "Antiacné",
      "Solares",
    ]);
    expect(contieneCategoria(arbol[2]!, "c5")).toBe(true);
    expect(contieneCategoria(arbol[1]!, "c5")).toBe(false);
  });
});

describe("buscador de categorías (SISTEMA-124)", () => {
  const categorias = [
    { id: "1", name: "Dermocosmética › Solares" },
    { id: "2", name: "Dermocosmética" },
    { id: "3", name: "Bebés › Pañales" },
  ];

  it("busca sin tildes ni mayúsculas en la ruta completa", () => {
    expect(
      buscarCategorias(categorias, " dermocosmetica ").map((c) => c.id),
    ).toEqual(["2", "1"]);
    expect(buscarCategorias(categorias, "PAÑAL").map((c) => c.id)).toEqual([
      "3",
    ]);
  });

  it("sin texto no devuelve nada (se muestra el árbol)", () => {
    expect(buscarCategorias(categorias, "  ")).toEqual([]);
    expect(buscarCategorias(categorias, "zzz")).toEqual([]);
  });
});
