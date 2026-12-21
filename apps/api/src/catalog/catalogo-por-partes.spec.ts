import {
  parteDe,
  partesPedidas,
  rangoDeParte,
  versionesDelCatalogo,
} from "./catalogo-por-partes";
import {
  AMBITO_PRODUCTO,
  TODAS_LAS_PARTES,
  ambitoDeLista,
  type VersionesPorAmbito,
} from "./catalogo-cambios";

describe("catálogo por partes", () => {
  it("la parte son los dos primeros caracteres del id", () => {
    expect(parteDe("AB12cd34-0000-4000-8000-000000000000")).toBe("ab");
  });

  it("el rango de una parte cubre todos sus ids", () => {
    const rango = rangoDeParte("7f");
    const id = "7f9a1b2c-3d4e-4f50-8a6b-7c8d9e0f1a2b";
    expect(id >= rango.gte && id <= rango.lte).toBe(true);
    expect("80000000-0000-0000-0000-000000000000" > rango.lte).toBe(true);
    expect(() => rangoDeParte("zz")).toThrow();
  });

  it("lee las partes pedidas sin repetidos y rechaza las inválidas", () => {
    expect(partesPedidas("0a, 1f,0a")).toEqual(["0a", "1f"]);
    expect(() => partesPedidas("0a,xyz")).toThrow();
    expect(() => partesPedidas("")).toThrow();
  });

  it("la versión sale de los cambios y cambia sólo en la parte que cambió (SISTEMA-180)", () => {
    const cambios = (
      producto: Record<string, string>,
      general: Record<string, string> = {},
    ): VersionesPorAmbito =>
      new Map([
        [AMBITO_PRODUCTO, producto],
        [ambitoDeLista("general"), general],
      ]);
    const antes = versionesDelCatalogo(
      cambios({ "0a": "10", "1f": "11" }),
      "general",
      [],
      "general|suc",
    );
    // Las 256 partes, como la ficha.
    expect(Object.keys(antes).sort()).toEqual([...TODAS_LAS_PARTES].sort());
    // Cambia un producto, un precio general o un estado de la sucursal.
    const producto = versionesDelCatalogo(
      cambios({ "0a": "12", "1f": "11" }),
      "general",
      [],
      "general|suc",
    );
    expect(producto["0a"]).not.toBe(antes["0a"]);
    expect(producto["1f"]).toBe(antes["1f"]);
    const precio = versionesDelCatalogo(
      cambios({ "0a": "10", "1f": "11" }, { "1f": "13" }),
      "general",
      [],
      "general|suc",
    );
    expect(precio["1f"]).not.toBe(antes["1f"]);
    expect(precio["0a"]).toBe(antes["0a"]);
    const estado = versionesDelCatalogo(
      cambios({ "0a": "10", "1f": "11" }),
      "general",
      [{ parte: "0a", huella: "e1" }],
      "general|suc",
    );
    expect(estado["0a"]).not.toBe(antes["0a"]);
    // Otra lista de precio general u otra sucursal cambia todas.
    const otra = versionesDelCatalogo(
      cambios({ "0a": "10", "1f": "11" }),
      "general",
      [],
      "otra|suc",
    );
    expect(otra["1f"]).not.toBe(antes["1f"]);
  });
});
