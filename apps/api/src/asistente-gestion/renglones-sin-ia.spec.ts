import { renglonesSinIa } from "./renglones-sin-ia";

describe("productos de un pedido leídos sin IA (DRO-46)", () => {
  it("el pedido de Farmacia Belgrano, todo pegado", () => {
    expect(
      renglonesSinIa(
        "10 actrones AGIOLAX env.x 100 g 5 y AGLIPTIN 50 mg comp.x 30\n50 mg comp.x 30 10",
      ),
    ).toEqual([
      { busqueda: "actrones", cantidad: 10 },
      { busqueda: "AGIOLAX env.x 100 g", cantidad: 5 },
      // El renglón que repite la presentación se une al producto.
      { busqueda: "AGLIPTIN 50 mg comp.x 30 50 mg comp.x 30", cantidad: 10 },
    ]);
  });

  it("un producto por renglón, con la presentación repetida", () => {
    expect(
      renglonesSinIa(
        "AGIOLAX env.x 100 g env.x 100 g 5\nActron 5\nAGUA DESTILADA a.x 100 × 5 ml a.x 100 × 5 ml 10",
      ),
    ).toEqual([
      { busqueda: "AGIOLAX env.x 100 g env.x 100 g", cantidad: 5 },
      { busqueda: "Actron", cantidad: 5 },
      {
        busqueda: "AGUA DESTILADA a.x 100 × 5 ml a.x 100 × 5 ml",
        cantidad: 10,
      },
    ]);
  });

  it("la cantidad de adelante y la dosis atrás", () => {
    expect(renglonesSinIa("10 ibuprofeno 400 y 5 amoxidal 500")).toEqual([
      { busqueda: "ibuprofeno 400", cantidad: 10 },
      { busqueda: "amoxidal 500", cantidad: 5 },
    ]);
  });

  it("nombres pegados del catálogo, cortados en renglones (Belgrano 2)", () => {
    expect(
      renglonesSinIa(
        "AGIOLAX env.x 100 g\nenv.x 100 g 5 3 AGLIPTIN 100 mg comp.x 30\n100 mg comp.x 30 y ASPIRINA 500 VENT-3 500mg blist.x10 ×10comp.\n500mg blist.x10 ×10comp. 3",
      ),
    ).toEqual([
      { busqueda: "AGIOLAX env.x 100 g env.x 100 g", cantidad: 5 },
      { busqueda: "AGLIPTIN 100 mg comp.x 30 100 mg comp.x 30", cantidad: 3 },
      {
        busqueda:
          "ASPIRINA 500 VENT-3 500mg blist.x10 ×10comp. 500mg blist.x10 ×10comp.",
        cantidad: 3,
      },
    ]);
  });

  it("sin cantidad va 1", () => {
    expect(renglonesSinIa("actron 600")).toEqual([
      { busqueda: "actron 600", cantidad: 1 },
    ]);
  });
});
