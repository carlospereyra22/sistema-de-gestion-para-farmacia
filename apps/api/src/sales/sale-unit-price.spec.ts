import { recargoPorUnidad, saleUnitPrice } from "./sale-unit-price";
describe("special unit price", () => {
  it("preserves list prices unless an explicit discount was requested", () => {
    expect(saleUnitPrice(405500n, undefined)).toBe(405500n);
    expect(saleUnitPrice(405500n, 400000, "405500")).toBe(400000n);
    expect(saleUnitPrice(405500n, 405500, "405500")).toBe(405500n);
    expect(saleUnitPrice(405500n, 0, "405500")).toBe(0n);
  });
  it("acepta un precio por encima de la lista (SISTEMA-184)", () => {
    expect(saleUnitPrice(405500n, 450000, "405500")).toBe(450000n);
  });
  it("el aumento general por unidad no puede ser negativo ni con decimales", () => {
    expect(recargoPorUnidad(undefined)).toBe(0n);
    expect(recargoPorUnidad(150)).toBe(150n);
    for (const malo of [-1, 1.5, NaN])
      expect(() => recargoPorUnidad(malo)).toThrow("aumento");
  });
  it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid overrides: %s",
    (value) => {
      expect(() => saleUnitPrice(405500n, value, "405500")).toThrow();
    },
  );
  it("requires the current authoritative list price", () => {
    expect(() => saleUnitPrice(405500n, 400000)).toThrow("precio cambió");
    expect(() => saleUnitPrice(405500n, 400000, "400000")).toThrow(
      "precio cambió",
    );
  });
});
