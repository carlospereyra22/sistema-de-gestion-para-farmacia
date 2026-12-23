import { precioSinIva } from "./precio-sin-iva";

describe("precio sin impuestos nacionales (SISTEMA-189)", () => {
  it("saca el IVA que el precio ya trae adentro", () => {
    expect(precioSinIva(121_000n, "IVA_21")).toBe(100_000n);
    expect(precioSinIva(110_500n, "IVA_10_5")).toBe(100_000n);
    expect(precioSinIva(100_000n, "EXENTO")).toBe(100_000n);
    // $1.000 / 1,21 = $826,446… → $826,45
    expect(precioSinIva(100_000n, "IVA_21")).toBe(82_645n);
  });

  it("sin la alícuota cargada no adivina", () => {
    expect(precioSinIva(100_000n, null)).toBeNull();
  });
});
