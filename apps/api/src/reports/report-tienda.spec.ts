import {
  gananciaDeTienda,
  talleDePanal,
  variantesDe,
  ventaPorFamilia,
  ventaPorVariante,
  type ProductoDeTienda,
} from "./report-tienda";

const producto = (
  id: string,
  name: string,
  datos: Partial<ProductoDeTienda> = {},
): ProductoDeTienda => ({
  id,
  name,
  talle: null,
  color: null,
  category: "Pañales para bebé",
  familyId: "pan",
  family: "Pañales",
  ...datos,
});

describe("familias, talles y colores (SISTEMA-201)", () => {
  it.each([
    ["Pampers Supersec XG x 48", "XG"],
    ["Huggies Natural Care XXG x52", "XXG"],
    ["Babysec Ultra x40 M", "M"],
    ["Pampers Recién Nacido x 36", "RN"],
    ["Pañal RN+ x 30", "RN+"],
    ["Plenitud Protect G/XG x 8", "G/XG"],
    ["Pañal Estrella g x 10", "G"],
    ["Óleo calcáreo 500 G", null],
    ["Pampers Premium Care", null],
  ])("lee el talle de «%s»", (nombre, talle) => {
    expect(talleDePanal(nombre)).toBe(talle);
  });

  it("el talle del nombre vale sólo en pañales; en el resto, el cargado", () => {
    expect(variantesDe(producto("1", "Pampers G x 20"))).toEqual([
      { group: "DIAPER", value: "G" },
    ]);
    expect(
      variantesDe(
        producto("2", "Plenitud M x 8", { category: "Pañales para adultos" }),
      ),
    ).toEqual([{ group: "ADULT_DIAPER", value: "M" }]);
    const ropa = { category: "Ropa de bebé", family: "Ropa de bebé" };
    expect(variantesDe(producto("3", "Body M", ropa))).toEqual([]);
    expect(
      variantesDe(
        producto("4", "Body", { ...ropa, talle: "1", color: "Rosa" }),
      ),
    ).toEqual([
      { group: "SIZE", value: "1" },
      { group: "COLOR", value: "Rosa" },
    ]);
  });

  const productos = new Map(
    [
      producto("a", "Pampers G x 20"),
      producto("b", "Huggies G x 30"),
      producto("c", "Huggies M x 30"),
    ].map((p) => [p.id, p]),
  );

  it("suma el talle entre marcas y lo compara", () => {
    const [grupo, ...otros] = ventaPorVariante(
      productos,
      [
        { productId: "a", units: 6, amount: 600n },
        { productId: "b", units: 3, amount: 400n },
        { productId: "c", units: 1, amount: 100n },
      ],
      [{ productId: "a", units: 6, amount: 600n }],
    );
    expect(otros).toEqual([]);
    expect(grupo).toMatchObject({
      id: "DIAPER",
      rows: [
        {
          name: "G",
          units: 9,
          amountMinor: "1000",
          sharePct: 90,
          previousUnits: 6,
          changePct: 50,
        },
        { name: "M", units: 1, previousUnits: 0 },
      ],
    });
  });

  it("ganancia por familia y por talle", () => {
    const { families, variants } = gananciaDeTienda(
      productos,
      new Map([
        ["a", { netSales: 1000n, cost: 800n, units: 5 }],
        ["c", { netSales: 500n, cost: 200n, units: 2 }],
      ]),
    );
    expect(families).toMatchObject([
      { id: "pan", name: "Pañales", profitMinor: "500", units: 7 },
    ]);
    expect(variants[0]?.rows.map((row) => [row.name, row.marginPct])).toEqual([
      ["M", 60],
      ["G", 20],
    ]);
  });

  it("de cada familia, cuántos tickets llevan algo más", () => {
    const base = { units: 1, ticketTotal: 3000n };
    expect(
      ventaPorFamilia(
        [
          {
            ...base,
            id: "none",
            name: null,
            amount: 100n,
            tickets: 1,
            withOthers: 0,
          },
          {
            ...base,
            id: "pan",
            name: "Pañales",
            amount: 900n,
            tickets: 4,
            withOthers: 3,
          },
        ],
        null,
      ),
    ).toMatchObject([
      {
        name: "Pañales",
        sharePct: 90,
        withOthersPct: 75,
        averageTicketMinor: "750",
        changePct: null,
      },
      { id: null, name: "Sin categoría" },
    ]);
  });
});
