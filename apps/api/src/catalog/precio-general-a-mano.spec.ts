import { precioQueQuedaAMano } from "./precio-general-a-mano";

const base = {
  externalReferenceSource: null,
  externalReferenceName: null,
  priceManual: false,
  priceDivisor: null,
};

describe("precio general cambiado desde Listas (SISTEMA-161)", () => {
  it("un producto con margen no cambia de tipo", () => {
    expect(precioQueQuedaAMano(base)).toBe(false);
  });
  it("un vinculado al PVP o un fraccionado queda a mano", () => {
    expect(
      precioQueQuedaAMano({
        ...base,
        externalReferenceSource: "official",
        externalReferenceName: "IBUPROFENO",
      }),
    ).toBe(true);
    expect(precioQueQuedaAMano({ ...base, priceDivisor: 10 })).toBe(true);
  });
  it("si ya estaba a mano no se vuelve a marcar", () => {
    expect(
      precioQueQuedaAMano({
        ...base,
        externalReferenceSource: "official",
        externalReferenceName: "IBUPROFENO",
        priceManual: true,
      }),
    ).toBe(false);
  });
});
