import { describe, expect, it } from "vitest";

import { parametrosDeBusqueda } from "./productos-api";
import { cambioDeEscritura } from "./use-productos-paginados";

describe("productos buscados en el servidor (SISTEMA-177)", () => {
  it("manda sólo los filtros con valor, la sucursal y la página", () => {
    const parametros = parametrosDeBusqueda(
      "b1",
      {
        texto: "  amoxi ",
        categoryId: "",
        stock: "low",
        conOferta: true,
        marca: undefined,
      },
      3,
      10,
    );
    expect(Object.fromEntries(parametros)).toEqual({
      branchId: "b1",
      texto: "amoxi",
      stock: "low",
      conOferta: "1",
      pagina: "3",
      porPagina: "10",
    });
  });

  it("espera sólo cuando cambia lo que se escribe", () => {
    expect(cambioDeEscritura(undefined, { texto: "a" })).toBe(false);
    expect(cambioDeEscritura({ texto: "a" }, { texto: "am" })).toBe(true);
    expect(cambioDeEscritura({ lote: "l" }, { lote: "l2" })).toBe(true);
    expect(
      cambioDeEscritura(
        { texto: "a", stock: "low" },
        { texto: "a", stock: "out" },
      ),
    ).toBe(false);
    expect(
      cambioDeEscritura(
        { texto: "a", stock: "low" },
        { texto: "ab", stock: "out" },
      ),
    ).toBe(false);
  });
});
