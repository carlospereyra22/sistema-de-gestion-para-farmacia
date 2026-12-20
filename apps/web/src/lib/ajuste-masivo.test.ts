import { describe, expect, it } from "vitest";
import {
  alcanceDelAjuste,
  filtrosDeLaLista,
  TOPE_ELEGIDOS,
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
