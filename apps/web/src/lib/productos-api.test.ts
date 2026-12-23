import { describe, expect, it } from "vitest";

import { parametrosDeBusqueda } from "./productos-api";
import { cambioDeEscritura, filtrosDeLaClave } from "./use-productos-paginados";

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

describe("filtrosDeLaClave (SISTEMA-194)", () => {
  it("dice con qué filtros se contestó lo que se ve", () => {
    const filtros = { lote: "ibup", stock: "out" as const };
    expect(
      filtrosDeLaClave(JSON.stringify([filtros, 1, 10, "sucursal", true, ""])),
    ).toEqual(filtros);
  });

  it("sin respuesta todavía no inventa filtros", () => {
    expect(filtrosDeLaClave("")).toBeNull();
  });
});
