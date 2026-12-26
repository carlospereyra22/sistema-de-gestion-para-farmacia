import {
  categoriaIgual,
  numeroDeLote,
  parteEnComun,
  precioDelPvp,
  pvpAlEntrar,
} from "./producto-en-destino";

const conPvp = {
  externalReferenceSource: "official",
  externalReferenceName: "IBUPIRAC",
  externalReferencePresentation: "600 mg x 20 comp.",
  externalReferenceBarcode: "7790001000019",
  externalReferencePriceMinor: 1_000_000n,
  saleUnit: "BOX" as const,
  priceDivisor: null,
  priceMarkupBps: 0,
  aumentoPrecioMinor: null as bigint | null,
  aumentoPvpMinor: null as bigint | null,
};
const sinPvp = {
  ...conPvp,
  externalReferenceSource: null,
  externalReferenceName: null,
  externalReferencePresentation: null,
  externalReferenceBarcode: null,
  externalReferencePriceMinor: null,
};
type Destino = Parameters<typeof pvpAlEntrar>[1];
const deAca = (cambios: Partial<Destino> = {}): Destino => ({
  externalReferenceSource: null,
  externalReferenceName: null,
  externalReferencePresentation: null,
  priceManual: false,
  priceDivisor: null,
  aumentoPvpMinor: null,
  saleUnit: "UNIT",
  modeloId: null,
  barcodes: [],
  ...cambios,
});

describe("el PVP al entrar en otra empresa (SISTEMA-203)", () => {
  it("por caja toma el PVP y fraccionado lo divide con su recargo", () => {
    expect(precioDelPvp(conPvp)).toBe(1_000_000n);
    expect(
      precioDelPvp({
        ...conPvp,
        saleUnit: "BLISTER",
        priceDivisor: 2,
        priceMarkupBps: 1000,
      }),
    ).toBe(550_000n);
  });

  it("lleva el aumento sobre el PVP de quien envía, también por unidad (SISTEMA-205)", () => {
    expect(
      precioDelPvp({
        ...conPvp,
        saleUnit: "UNIT",
        aumentoPrecioMinor: 1_100_000n,
        aumentoPvpMinor: 1_000_000n,
      }),
    ).toBe(1_100_000n);
  });

  it("no da precio por unidad sin fraccionar, sin vínculo ni de una fuente que no se actualiza", () => {
    expect(precioDelPvp({ ...conPvp, saleUnit: "UNIT" })).toBeNull();
    expect(precioDelPvp({ ...conPvp, saleUnit: "BLISTER" })).toBeNull();
    expect(precioDelPvp(sinPvp)).toBeNull();
    expect(
      precioDelPvp({ ...conPvp, externalReferencePriceMinor: null }),
    ).toBeNull();
    expect(
      precioDelPvp({
        ...conPvp,
        externalReferenceSource: "preciosderemedios",
      }),
    ).toBeNull();
  });

  it("lo que llega sin PVP no toca el precio de acá", () => {
    expect(pvpAlEntrar(sinPvp, deAca())).toEqual({
      estado: "SIN_PVP",
      precioMinor: null,
      motivo: null,
    });
  });

  it("si acá no lo sigue, lo ofrece con el precio que quedaría", () => {
    expect(pvpAlEntrar(conPvp, deAca())).toEqual({
      estado: "SE_PUEDE",
      precioMinor: "1000000",
      motivo: null,
    });
  });

  it("si acá ya lo sigue, sólo entra el stock", () => {
    expect(
      pvpAlEntrar(
        conPvp,
        deAca({
          externalReferenceSource: "official",
          externalReferenceName: "IBUPIRAC",
          externalReferencePresentation: "600 mg x 20 comp.",
          saleUnit: "BOX",
        }),
      ).estado,
    ).toBe("YA_LO_SIGUE");
  });

  it("respeta el precio puesto a mano", () => {
    expect(pvpAlEntrar(conPvp, deAca({ priceManual: true })).estado).toBe(
      "A_MANO",
    );
  });

  it("no vincula una prenda, otra presentación ni otro código de barras", () => {
    const motivo = (destino: Destino) => {
      const pvp = pvpAlEntrar(conPvp, destino);
      expect(pvp.estado).toBe("NO_PUEDE");
      return pvp.motivo;
    };
    expect(motivo(deAca({ modeloId: "modelo" }))).toMatch(/talle y color/);
    expect(
      motivo(
        deAca({
          externalReferenceSource: "official",
          externalReferenceName: "IBUPIRAC",
          externalReferencePresentation: "400 mg x 10 comp.",
        }),
      ),
    ).toMatch(/otra presentación/);
    expect(
      motivo(deAca({ barcodes: [{ code: "7790001000026", kind: "PACKAGE" }] })),
    ).toMatch(/código de barras/);
  });

  it("vincula si el código es el mismo aunque esté escrito con ceros", () => {
    expect(
      pvpAlEntrar(
        conPvp,
        deAca({ barcodes: [{ code: "07790001000019", kind: "PACKAGE" }] }),
      ).estado,
    ).toBe("SE_PUEDE");
  });

  it("uno vinculado a una fuente que no se actualiza puede pasar al PVP", () => {
    expect(
      pvpAlEntrar(
        conPvp,
        deAca({
          externalReferenceSource: "preciosderemedios",
          externalReferenceName: "OTRO NOMBRE",
          saleUnit: "BOX",
        }),
      ).estado,
    ).toBe("SE_PUEDE");
  });
});

describe("los que se llaman parecido", () => {
  it("cuenta las palabras enteras, en singular o en plural y sin acentos", () => {
    expect(
      parteEnComun(
        "Pañales Pampers Confort Sec XG x 48",
        "pañal pampers confort sec xg 48 u 7500435000001",
      ),
    ).toBe(1);
    expect(parteEnComun("Leche Sancor Bebé 1", "leches sancor bebe 1")).toBe(1);
    expect(parteEnComun("Chupete anatómico", "Chupete común")).toBe(0.5);
  });

  it("un pedazo de otra palabra o de un código de barras no cuenta", () => {
    // Pasó con el catálogo de una pañalera: ofrecía mantitas para un algodón.
    expect(
      parteEnComun(
        "Algabo Algodón Premium x 150 gr",
        "mantita algodoncito premium x 20 algodoncito x 20 2900000472150",
      ),
    ).toBe(0.25);
  });

  it("lo que tiene cualquier nombre no suma", () => {
    expect(
      parteEnComun("Talco para bebé con aloe", "crema para manos con aloe"),
    ).toBeCloseTo(1 / 3);
    expect(parteEnComun("x 20", "ibupirac x 20")).toBe(0);
  });
});

describe("categoría y lote al entrar", () => {
  const categorias = [
    { id: "suelta", name: "Pañales", parent: null },
    { id: "bebes", name: "pañales", parent: { name: "Bebés" } },
    { id: "otra", name: "Higiene", parent: null },
  ];
  it("busca la que se llama igual y prefiere la de la misma rama", () => {
    expect(categoriaIgual({ name: "Panales", parent: null }, categorias)).toBe(
      "suelta",
    );
    expect(
      categoriaIgual(
        { name: "Pañales", parent: { name: "bebes" } },
        categorias,
      ),
    ).toBe("bebes");
    // Está en otra rama: igual sirve la que se llama así.
    expect(
      categoriaIgual(
        { name: "Higiene", parent: { name: "Hogar" } },
        categorias,
      ),
    ).toBe("otra");
  });
  it("sin una igual, o sin categoría, la elige la persona", () => {
    expect(
      categoriaIgual({ name: "Analgésicos", parent: null }, categorias),
    ).toBeNull();
    expect(categoriaIgual(null, categorias)).toBeNull();
  });
  it("el lote interno no se muestra como un número", () => {
    expect(numeroDeLote("Sin lote")).toBeNull();
    expect(numeroDeLote("Sin lote 3")).toBeNull();
    expect(numeroDeLote("L-203")).toBe("L-203");
  });
});
