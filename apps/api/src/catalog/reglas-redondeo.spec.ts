import {
  conSubcategorias,
  precioRedondeado,
  problemaDeTramos,
  redondear,
  reglaDelProducto,
  type ProductoARedondear,
  type ReglaCargada,
  type TramoRedondeo,
} from "./reglas-redondeo";

const tramo = (cambios: Partial<TramoRedondeo> = {}): TramoRedondeo => ({
  hasta: null,
  paso: 10000,
  modo: "CERCANO",
  terminacion: 0,
  ...cambios,
});
const regla = (cambios: Partial<ReglaCargada> = {}): ReglaCargada => ({
  id: "r",
  organizationId: "o",
  nombre: "Regla",
  alcance: "TODO",
  redondea: true,
  tramos: [tramo()],
  conPvp: "NO",
  todasLasListas: true,
  productos: [],
  laboratorios: [],
  categorias: [],
  ...cambios,
});
const producto = (
  cambios: Partial<ProductoARedondear> = {},
): ProductoARedondear => ({
  id: "p",
  categoryId: "perfumeria",
  laboratoryId: "lab",
  externalReferenceSource: null,
  externalReferenceName: null,
  priceDivisor: null,
  ...cambios,
});
const pvp = {
  externalReferenceSource: "official",
  externalReferenceName: "IBUPROFENO",
};
const calculado = { general: true };

describe("redondear", () => {
  it("lleva $ 7.560 a $ 7.600 de $ 100 en $ 100", () => {
    expect(redondear(756000n, [tramo()])).toBe(760000n);
    expect(redondear(754999n, [tramo()])).toBe(750000n);
    // La mitad sube.
    expect(redondear(755000n, [tramo()])).toBe(760000n);
  });
  it("siempre para arriba o siempre para abajo", () => {
    expect(redondear(751000n, [tramo({ modo: "ARRIBA" })])).toBe(760000n);
    expect(redondear(759900n, [tramo({ modo: "ABAJO" })])).toBe(750000n);
    // Un precio que ya está redondeado no se mueve.
    for (const modo of ["CERCANO", "ARRIBA", "ABAJO"] as const)
      expect(redondear(760000n, [tramo({ modo })])).toBe(760000n);
  });
  it("termina como se pida: $ 90 o $ 99", () => {
    expect(redondear(756000n, [tramo({ terminacion: 9000 })])).toBe(759000n);
    expect(redondear(751000n, [tramo({ terminacion: 9900 })])).toBe(749900n);
    expect(
      redondear(751000n, [tramo({ terminacion: 9900, modo: "ARRIBA" })]),
    ).toBe(759900n);
  });
  it("usa el tramo del precio, con el tope incluido", () => {
    const tramos = [
      tramo({ hasta: 100000, paso: 1000 }),
      tramo({ hasta: 1000000, paso: 10000 }),
    ];
    expect(redondear(50400n, tramos)).toBe(50000n);
    expect(redondear(100000n, tramos)).toBe(100000n);
    expect(redondear(105100n, tramos)).toBe(110000n);
    // Por encima del último tope no se redondea.
    expect(redondear(1000001n, tramos)).toBe(1000001n);
  });
  it("nunca deja un precio en cero ni por encima del máximo", () => {
    expect(redondear(3000n, [tramo()])).toBe(3000n);
    expect(redondear(3000n, [tramo({ modo: "ABAJO" })])).toBe(3000n);
    expect(redondear(3000n, [tramo({ modo: "ARRIBA" })])).toBe(10000n);
    expect(redondear(0n, [tramo({ modo: "ARRIBA" })])).toBe(0n);
    expect(redondear(999999999999n, [tramo()])).toBe(999999999999n);
  });
});

describe("qué regla manda", () => {
  const todas = [
    regla({ id: "todo" }),
    regla({ id: "cat", alcance: "CATEGORIAS", categorias: ["perfumeria"] }),
    regla({ id: "lab", alcance: "LABORATORIOS", laboratorios: ["lab"] }),
    regla({ id: "prod", alcance: "PRODUCTOS", productos: ["p"] }),
  ];
  it("la más puntual: producto, laboratorio, categoría y todo", () => {
    const cual = (p: ProductoARedondear) => reglaDelProducto(todas, p)?.id;
    expect(cual(producto())).toBe("prod");
    expect(cual(producto({ id: "otro" }))).toBe("lab");
    expect(cual(producto({ id: "otro", laboratoryId: null }))).toBe("cat");
    expect(
      cual(producto({ id: null, laboratoryId: null, categoryId: null })),
    ).toBe("todo");
  });
  it("una excepción por producto le gana a la regla de su categoría", () => {
    const reglas = [
      regla({ alcance: "CATEGORIAS", categorias: ["perfumeria"] }),
      regla({ alcance: "PRODUCTOS", productos: ["p"], redondea: false }),
    ];
    expect(precioRedondeado(reglas, producto(), 756000n, calculado)).toBe(
      756000n,
    );
    expect(
      precioRedondeado(reglas, producto({ id: "x" }), 756000n, calculado),
    ).toBe(760000n);
  });
  it("las subcategorías heredan la más cercana", () => {
    const [a, b] = conSubcategorias(
      [
        regla({ id: "a", alcance: "CATEGORIAS", categorias: ["1"] }),
        regla({ id: "b", alcance: "CATEGORIAS", categorias: ["1.2"] }),
      ],
      [
        { id: "1", parentId: null },
        { id: "1.1", parentId: "1" },
        { id: "1.2", parentId: "1" },
        { id: "1.2.1", parentId: "1.2" },
        { id: "2", parentId: null },
      ],
    );
    expect(a!.categorias).toEqual(["1", "1.1"]);
    expect(b!.categorias).toEqual(["1.2", "1.2.1"]);
  });
  it("el PVP queda igual salvo que la regla lo incluya", () => {
    const caja = producto(pvp);
    const blister = producto({ ...pvp, priceDivisor: 3 });
    const precio = (conPvp: ReglaCargada["conPvp"], p: ProductoARedondear) =>
      precioRedondeado([regla({ conPvp })], p, 756000n, calculado);
    expect(precio("NO", caja)).toBe(756000n);
    expect(precio("NO", blister)).toBe(756000n);
    expect(precio("FRACCIONADOS", caja)).toBe(756000n);
    expect(precio("FRACCIONADOS", blister)).toBe(760000n);
    expect(precio("TODOS", caja)).toBe(760000n);
  });
  it("puede valer sólo para el Precio general", () => {
    const precio = (todasLasListas: boolean, general: boolean) =>
      precioRedondeado([regla({ todasLasListas })], producto(), 756000n, {
        general,
      });
    expect(precio(false, true)).toBe(760000n);
    expect(precio(false, false)).toBe(756000n);
    expect(precio(true, false)).toBe(760000n);
  });
});

describe("problemaDeTramos", () => {
  it("acepta tramos en orden y rechaza los que no cierran", () => {
    expect(problemaDeTramos([tramo({ hasta: 100000 }), tramo()])).toBeNull();
    expect(problemaDeTramos([])).toContain("al menos");
    expect(problemaDeTramos([tramo({ paso: 0 })])).toContain("mayor a $ 0");
    expect(problemaDeTramos([tramo({ terminacion: 10000 })])).toContain(
      "menor que el redondeo",
    );
    expect(problemaDeTramos([tramo(), tramo()])).toContain("último tramo");
    expect(
      problemaDeTramos([tramo({ hasta: 5000 }), tramo({ hasta: 5000 })]),
    ).toContain("menor a mayor");
  });
});
