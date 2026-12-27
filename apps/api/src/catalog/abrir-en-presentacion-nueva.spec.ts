import {
  huellaAperturaNueva,
  precioDeOrigen,
  recargoCombinado,
  unidadesDelEnvase,
} from "./abrir-en-presentacion-nueva";

const pedido = {
  requestId: "00000000-0000-4000-8000-000000000001",
  lotId: "00000000-0000-4000-8000-000000000002",
  boxes: 1,
  factor: 2,
  name: "Actron",
  presentation: "blíster x 10",
  saleUnit: "BLISTER" as const,
  markupBps: 1000,
};

describe("abrir cajas en una presentación nueva (SISTEMA-137)", () => {
  it("la huella no depende del requestId ni de espacios de más", () => {
    expect(
      huellaAperturaNueva({
        ...pedido,
        requestId: "otro",
        name: "  Actron ",
        presentation: "blíster x 10 ",
      }),
    ).toBe(huellaAperturaNueva(pedido));
  });

  it("otros datos dan otra huella", () => {
    const base = huellaAperturaNueva(pedido);
    expect(huellaAperturaNueva({ ...pedido, boxes: 2 })).not.toBe(base);
    expect(huellaAperturaNueva({ ...pedido, markupBps: 0 })).not.toBe(base);
    expect(huellaAperturaNueva({ ...pedido, saleUnit: "UNIT" })).not.toBe(base);
  });

  it.each([
    [{ boxes: 0 }, "cuántas cajas"],
    [{ factor: 1 }, "entre 2 y 1000"],
    [{ factor: 2.5 }, "entre 2 y 1000"],
    [{ name: " " }, "nombre"],
    [{ markupBps: -1 }, "recargo"],
    [{ markupBps: 1.5 }, "recargo"],
  ])("rechaza %p", (cambio, mensaje) => {
    expect(() => huellaAperturaNueva({ ...pedido, ...cambio })).toThrow(
      mensaje,
    );
  });
});

describe("de qué sale el precio de lo que se abre (SISTEMA-137)", () => {
  it("una caja con aumento sobre el PVP lo pasa a lo que se abre (SISTEMA-205)", () => {
    const caja = {
      priceManual: false,
      externalReferenceSource: "official",
      externalReferenceName: "X",
      externalReferencePriceMinor: 100_000n,
      priceDivisor: null,
      priceMarkupBps: 0,
      priceBaseMinor: null,
      aumentoPrecioMinor: 110_000n,
      aumentoPvpMinor: 100_000n,
    };
    expect(precioDeOrigen(caja, 110_000n)).toEqual({
      conReferencia: true,
      base: 100_000n,
      divisor: 1,
      markupBps: 1000,
    });
    // Más barata que el PVP: se reparte el precio de hoy.
    expect(
      precioDeOrigen({ ...caja, aumentoPrecioMinor: 90_000n }, 90_000n),
    ).toEqual({
      conReferencia: false,
      base: 90_000n,
      divisor: 1,
      markupBps: 0,
    });
  });

  const sinNada = {
    priceManual: false,
    externalReferenceSource: null,
    externalReferenceName: null,
    externalReferencePriceMinor: null,
    priceDivisor: null,
    priceMarkupBps: 0,
    priceBaseMinor: null,
    aumentoPrecioMinor: null,
    aumentoPvpMinor: null,
  };
  const caja = {
    ...sinNada,
    externalReferenceSource: "official",
    externalReferenceName: "SERTAL COMPUESTO VL",
    externalReferencePriceMinor: 1_930_300n,
  };
  it("una caja con precio automático reparte su referencia", () => {
    expect(precioDeOrigen(caja, 1_930_300n)).toEqual({
      conReferencia: true,
      base: 1_930_300n,
      divisor: 1,
      markupBps: 0,
    });
  });
  it("un blíster fraccionado se abre sobre la referencia de la caja", () => {
    const blister = { ...caja, priceDivisor: 2, priceMarkupBps: 1000 };
    expect(precioDeOrigen(blister, 1_061_665n)).toEqual({
      conReferencia: true,
      base: 1_930_300n,
      divisor: 2,
      markupBps: 1000,
    });
  });
  it("con precio a mano o sin referencia, la base es el precio de hoy", () => {
    expect(precioDeOrigen({ ...caja, priceManual: true }, 2_000_000n)).toEqual({
      conReferencia: false,
      base: 2_000_000n,
      divisor: 1,
      markupBps: 0,
    });
    expect(precioDeOrigen(sinNada, 800_000n).base).toBe(800_000n);
    // Fraccionado con base a mano: sigue esa base.
    expect(
      precioDeOrigen(
        { ...sinNada, priceDivisor: 2, priceBaseMinor: 800_000n },
        400_000n,
      ),
    ).toEqual({
      conReferencia: false,
      base: 800_000n,
      divisor: 2,
      markupBps: 0,
    });
  });
  it("junta los recargos", () => {
    expect(recargoCombinado(1000, 500)).toBe(1550);
    expect(recargoCombinado(1000, 0)).toBe(1000);
    expect(recargoCombinado(0, 0)).toBe(0);
  });
});

it("sólo se abre lo que dice cuántas unidades trae (SISTEMA-137)", () => {
  expect(unidadesDelEnvase("cáps.gelat.blanda x 20", "ACTRON")).toBe(20);
  expect(unidadesDelEnvase(null, "Ibuprofeno x 30")).toBe(30);
  expect(unidadesDelEnvase("blíster x 10", "SERTAL")).toBe(10);
  expect(unidadesDelEnvase("500 ml", "Acondicionador Tresemme x500ml")).toBe(
    null,
  );
  expect(unidadesDelEnvase("fco. 120 ml", "Jarabe")).toBe(null);
  // Una medida no son unidades (SISTEMA-211).
  for (const medida of [
    "susp.oral x 100 ml",
    "0.3% gel x 30 g",
    "labial x 3.5 g",
    "aer.x 200 dosis",
    "crema x 50 gr",
  ])
    expect(unidadesDelEnvase(medida, "ACTRON PEDIATRICO 4%")).toBe(null);
  expect(unidadesDelEnvase("a.beb.x 10 x 5 ml")).toBe(10);
});
