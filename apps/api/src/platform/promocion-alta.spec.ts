import { leerPromocion } from "./promocion-alta";

describe("leerPromocion", () => {
  it("lee la promoción guardada", () => {
    expect(
      leerPromocion({
        trialDays: 15,
        discountPercent: 20,
        discountedCharges: 2,
      }),
    ).toEqual({ trialDays: 15, discountPercent: 20, discountedCharges: 2 });
  });

  it("sin fila usa la inicial: 30 días y 50% en el 2º mes", () => {
    expect(leerPromocion(null)).toEqual({
      trialDays: 30,
      discountPercent: 50,
      discountedCharges: 1,
    });
  });

  it("un campo inválido cae en el inicial sin tocar los demás", () => {
    expect(
      leerPromocion({
        trialDays: -3,
        discountPercent: 0,
        discountedCharges: 0,
      }),
    ).toEqual({ trialDays: 30, discountPercent: 0, discountedCharges: 0 });
  });
});
