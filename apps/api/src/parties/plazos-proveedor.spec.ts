import { conSubcategorias, validarPlazos } from "./plazos-proveedor";

const conPlazo = { accountEnabled: true, accountTermDays: 30 };

describe("plazos por producto de un proveedor (SISTEMA-204)", () => {
  it("piden el plazo habitual, que vale para el resto", () => {
    const uno = [{ tipo: "PRODUCTO" as const, id: "a", dias: 60 }];
    expect(() => validarPlazos(uno, conPlazo)).not.toThrow();
    expect(() =>
      validarPlazos(uno, { accountEnabled: true, accountTermDays: null }),
    ).toThrow("plazo habitual");
    expect(() =>
      validarPlazos(uno, { accountEnabled: false, accountTermDays: null }),
    ).toThrow("plazo habitual");
  });

  it("sin plazos se puede guardar siempre: es quitarlos", () => {
    expect(() =>
      validarPlazos([], { accountEnabled: false, accountTermDays: null }),
    ).not.toThrow();
  });

  it("no acepta repetidos ni más vencimientos de los que entran en una deuda", () => {
    expect(() =>
      validarPlazos(
        [
          { tipo: "CATEGORIA", id: "a", dias: 60 },
          { tipo: "CATEGORIA", id: "a", dias: 15 },
        ],
        conPlazo,
      ),
    ).toThrow("repetido");
    const distintos = Array.from({ length: 36 }, (_, i) => ({
      tipo: "PRODUCTO" as const,
      id: String(i),
      dias: i,
    }));
    expect(() => validarPlazos(distintos, conPlazo)).toThrow("35 plazos");
  });

  it("una subcategoría hereda el plazo más cercano hacia arriba", () => {
    const plazo = (id: string, dias: number) => ({
      tipo: "CATEGORIA" as const,
      id,
      nombre: id,
      dias,
    });
    const categorias = [
      { id: "raiz", parentId: null },
      { id: "hija", parentId: "raiz" },
      { id: "nieta", parentId: "hija" },
      { id: "otra", parentId: "raiz" },
      { id: "suelta", parentId: null },
    ];
    const [raiz, hija] = conSubcategorias(
      [plazo("raiz", 60), plazo("hija", 15)],
      categorias,
    );
    expect(raiz?.subcategorias).toEqual(["otra"]);
    expect(hija?.subcategorias).toEqual(["nieta"]);
  });
});
