import { describe, expect, it } from "vitest";

import {
  arbolDeCategorias,
  buscarCategorias,
  contieneCategoria,
  filtrosDeDestino,
  hayFiltros,
  idsDe,
  incluye,
  leerFiltros,
  nombresDe,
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
    // Todas las ofertas no arma filtro: la abre la página.
    expect(filtrosDeDestino({ tipo: "ALL_OFFERS", valor: null })).toEqual(
      SIN_FILTROS,
    );
  });

  it("un banner con varios destinos filtra por todos (SISTEMA-125)", () => {
    const OTRO = "0d9f6c2e-8a51-4b1f-9e2a-3c4d5e6f7a8b";
    expect(
      filtrosDeDestino({ tipo: "LABORATORY", valor: ID, valores: [ID, OTRO] }),
    ).toEqual({ ...SIN_FILTROS, laboratorio: `${ID},${OTRO}` });
    expect(
      filtrosDeDestino({ tipo: "PRODUCT", valor: ID, valores: [ID, OTRO] }),
    ).toEqual({ ...SIN_FILTROS, productos: `${ID},${OTRO}` });
    // La dirección acepta la lista y descarta lo que no es un id.
    const leidos = leerFiltros(
      new URLSearchParams(
        `laboratorio=${ID},basura,${OTRO},${ID}&productos=${OTRO}`,
      ),
    );
    expect(leidos.laboratorio).toBe(`${ID},${OTRO}`);
    expect(leidos.productos).toBe(OTRO);
    expect(incluye(leidos.laboratorio, OTRO)).toBe(true);
    expect(idsDe("")).toEqual([]);
    const labs = [
      { id: ID, name: "Bayer" },
      { id: OTRO, name: "Roemmers" },
    ];
    expect(nombresDe(labs, `${ID},${OTRO}`)).toBe("Bayer y Roemmers");
    expect(nombresDe(labs, "")).toBeNull();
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
