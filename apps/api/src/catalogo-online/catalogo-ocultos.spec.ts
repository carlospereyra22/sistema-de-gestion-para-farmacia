import { sinOcultos, sinOcultosSql } from "./catalogo-ocultos";

describe("productos ocultos del catálogo (SISTEMA-163)", () => {
  it("sin nada oculto no agrega condiciones", () => {
    expect(sinOcultos({})).toEqual([]);
    expect(
      sinOcultos({
        hiddenProductIds: [],
        hiddenCategoryIds: [],
        hiddenLaboratoryIds: [],
        hideOpenedBoxUnits: false,
      }),
    ).toEqual([]);
    expect(sinOcultosSql({}).sql).toBe("");
  });

  it("saca productos, categorías y laboratorios, y deja los que no tienen", () => {
    expect(
      sinOcultos({
        hiddenProductIds: ["p1"],
        hiddenCategoryIds: ["c1"],
        hiddenLaboratoryIds: ["l1"],
      }),
    ).toEqual([
      { id: { notIn: ["p1"] } },
      { OR: [{ categoryId: null }, { categoryId: { notIn: ["c1"] } }] },
      { OR: [{ laboratoryId: null }, { laboratoryId: { notIn: ["l1"] } }] },
    ]);
  });

  it("oculta lo que sale de abrir una caja", () => {
    expect(sinOcultos({ hideOpenedBoxUnits: true })).toEqual([
      { splitSources: { none: {} } },
    ]);
    expect(sinOcultosSql({ hideOpenedBoxUnits: true }).sql).toContain(
      `caja."splitTargetProductId" = p.id`,
    );
  });

  it("en SQL pasa los ids como parámetros, no en el texto", () => {
    const consulta = sinOcultosSql({
      hiddenProductIds: ["p1"],
      hiddenCategoryIds: ["c1"],
      hiddenLaboratoryIds: ["l1"],
    });
    expect(consulta.sql).not.toContain("p1");
    expect(consulta.values).toEqual([["p1"], ["c1"], ["l1"]]);
  });
});
