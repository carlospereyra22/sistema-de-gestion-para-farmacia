import { renglonImpreso } from "./renglon-impreso";

describe("renglón del ticket con el precio cambiado (SISTEMA-184)", () => {
  const vendido = { quantity: 2, unitPriceMinor: 900n, discountMinor: 50n };

  it("una rebaja se muestra como descuento sobre el precio de lista", () => {
    expect(renglonImpreso({ ...vendido, listUnitPriceMinor: 1000n })).toEqual({
      unitPriceMinor: 1000n,
      discountMinor: 250n,
    });
  });

  it("un aumento no se informa: sólo el precio final", () => {
    expect(renglonImpreso({ ...vendido, listUnitPriceMinor: 800n })).toEqual({
      unitPriceMinor: 900n,
      discountMinor: 50n,
    });
  });

  it("sin precio de lista guardado queda como se vendió", () => {
    for (const listUnitPriceMinor of [null, undefined, 900n])
      expect(renglonImpreso({ ...vendido, listUnitPriceMinor })).toEqual({
        unitPriceMinor: 900n,
        discountMinor: 50n,
      });
  });
});
