import { describe, expect, it } from "vitest";
import {
  alcanceDelAjuste,
  conAlcance,
  filtrosDeLaLista,
  filtrosQueSiguen,
  sinLosSacados,
  sonSueltos,
  TOPE_ELEGIDOS,
  vistaSinElProducto,
} from "./ajuste-masivo";

describe("alcance del ajuste masivo (SISTEMA-175)", () => {
  const filtros = filtrosDeLaLista({
    q: "  ibu ",
    categoryId: "",
    laboratoryId: "lab",
    tipoPrecio: "",
  });

  it("saca los filtros vacíos", () => {
    expect(filtros).toEqual({ q: "ibu", laboratoryId: "lab" });
  });

  it("sin selección o con todos elegidos manda sólo el filtro", () => {
    const ids = ["a", "b", "c"];
    expect(alcanceDelAjuste(filtros, ids, new Set())).toEqual(filtros);
    expect(alcanceDelAjuste(filtros, ids, new Set(ids))).toEqual(filtros);
  });

  it("con algunos elegidos manda esos, o los que se sacaron si son menos", () => {
    const ids = ["a", "b", "c", "d"];
    expect(alcanceDelAjuste(filtros, ids, new Set(["a"]))).toEqual({
      ...filtros,
      soloIds: ["a"],
    });
    expect(alcanceDelAjuste(filtros, ids, new Set(["a", "b", "c"]))).toEqual({
      ...filtros,
      excluirIds: ["d"],
    });
  });

  it("con 60.000 filtrados y uno sacado no manda 59.999 ids", () => {
    const ids = Array.from({ length: 60000 }, (_, i) => `p${i}`);
    const elegidos = new Set(ids.slice(1));
    expect(alcanceDelAjuste(filtros, ids, elegidos)).toEqual({
      ...filtros,
      excluirIds: ["p0"],
    });
  });

  it("si son demasiados para mandar uno por uno, avisa", () => {
    const ids = Array.from({ length: TOPE_ELEGIDOS * 4 }, (_, i) => `p${i}`);
    const mitad = new Set(ids.slice(0, TOPE_ELEGIDOS * 2));
    expect(alcanceDelAjuste(filtros, ids, mitad)).toBeNull();
  });
});

describe("elegir a qué productos va el ajuste (SISTEMA-209)", () => {
  it("suma categoría, laboratorio y genéricos, y saca lo que queda vacío", () => {
    const conCategoria = conAlcance({ q: "ibu" }, { categoryId: "cat" });
    expect(conCategoria).toEqual({ q: "ibu", categoryId: "cat" });
    const conTodo = conAlcance(conCategoria, {
      laboratoryId: "lab",
      generico: true,
    });
    expect(conTodo).toEqual({
      q: "ibu",
      categoryId: "cat",
      laboratoryId: "lab",
      generico: true,
    });
    expect(
      conAlcance(conTodo, {
        q: "",
        categoryId: "",
        laboratoryId: "",
        generico: false,
      }),
    ).toEqual({});
  });

  it("muestra los filtros de la lista que también cuentan", () => {
    expect(filtrosQueSiguen({ categoryId: "cat", generico: true })).toEqual([]);
    expect(filtrosQueSiguen({ q: "ibu", tipoPrecio: "SIN_PVP" })).toEqual([
      { clave: "q", texto: "«ibu»" },
      { clave: "tipoPrecio", texto: "Sin PVP" },
    ]);
  });

  it("con productos sueltos no se elige por categoría", () => {
    expect(sonSueltos({ categoryId: "cat" })).toBe(false);
    expect(sonSueltos({ soloIds: ["a"] })).toBe(true);
    expect(sonSueltos({ excluirIds: ["a"] })).toBe(true);
  });
});

describe("sacar productos con la cruz (SISTEMA-221)", () => {
  it("los saca del filtro, de los elegidos y de los que ya estaban afuera", () => {
    expect(sinLosSacados({ q: "ibu" }, [])).toEqual({ q: "ibu" });
    expect(sinLosSacados({ q: "ibu" }, ["a"])).toEqual({
      q: "ibu",
      excluirIds: ["a"],
    });
    expect(sinLosSacados({ excluirIds: ["a"] }, ["a", "b"])).toEqual({
      excluirIds: ["a", "b"],
    });
    // Aunque se saquen todos los elegidos nunca queda «todo el catálogo».
    expect(sinLosSacados({ soloIds: ["a"] }, ["a"])).toEqual({
      soloIds: ["a"],
      excluirIds: ["a"],
    });
  });

  it("descuenta el renglón enseguida", () => {
    const vista = {
      cantidad: 3,
      cambian: 2,
      pasanAMano: 0,
      fueraDeRango: 0,
      problema: null,
      listaActualizada: "",
      ejemplos: [
        { productId: "a", name: "A", expectedMinor: "100", amountMinor: "110" },
        { productId: "b", name: "B", expectedMinor: "0", amountMinor: "0" },
      ],
    };
    expect(vistaSinElProducto(vista, "a")).toMatchObject({
      cantidad: 2,
      cambian: 1,
      ejemplos: [{ productId: "b" }],
    });
    expect(vistaSinElProducto(vista, "b")).toMatchObject({
      cantidad: 2,
      cambian: 2,
    });
    expect(vistaSinElProducto(vista, "z")).toBe(vista);
  });
});
