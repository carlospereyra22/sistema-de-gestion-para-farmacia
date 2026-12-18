import { compraMinima, supplierProfile } from "./supplier-profile";

describe("supplier profile", () => {
  it("trims fields and clears optional values without inventing contacts", () => {
    expect(
      supplierProfile({
        name: " Ramona ",
        phone: " 381 444 ",
        email: " ",
        notes: " Martes ",
      }),
    ).toEqual({
      name: "Ramona",
      phone: "381 444",
      email: null,
      notes: "Martes",
    });
    expect(supplierProfile({})).toEqual({});
  });
  it("la compra mínima se guarda en centavos, se borra con nulo y sin el campo no cambia", () => {
    expect(compraMinima("15000000")).toBe(15000000n);
    expect(compraMinima(null)).toBeNull();
    expect(compraMinima(undefined)).toBeUndefined();
  });
  it.each(["0", "-5", "10,5", "", "1".repeat(15)])(
    "rechaza la compra mínima %p",
    (valor) => {
      expect(() => compraMinima(valor)).toThrow("compra mínima");
    },
  );
  it.each([
    { name: " " },
    { email: "invalid" },
    { phone: "1".repeat(61) },
    { notes: "x".repeat(1001) },
  ])("rejects invalid profile %p", (input) => {
    expect(() => supplierProfile(input)).toThrow();
  });
});
