import { stockAvailability, valeDesde } from "./stock-availability";

describe("Stock availability", () => {
  const now = new Date("2026-09-09T01:00:00Z");
  it("preserves physical expired stock but excludes it from sale", () => {
    const lot = { quantity: 2, expiresAt: new Date("2026-08-25T00:00:00Z") };
    expect(stockAvailability(lot, now)).toEqual({
      sellableQuantity: 0,
      expiredQuantity: 2,
      expiryStatus: "EXPIRED",
    });
    expect(lot.quantity).toBe(2);
  });
  it("allows undated and future stock", () => {
    expect(stockAvailability({ quantity: 3, expiresAt: null }, now)).toEqual({
      sellableQuantity: 3,
      expiredQuantity: 0,
      expiryStatus: "AVAILABLE",
    });
    expect(
      stockAvailability({ quantity: 4, expiresAt: new Date("2027-01-01") }, now)
        .sellableQuantity,
    ).toBe(4);
  });
  it("warns about approaching expiration without blocking sales", () => {
    expect(
      stockAvailability(
        { quantity: 1, expiresAt: new Date("2026-10-01") },
        now,
      ),
    ).toEqual({
      sellableQuantity: 1,
      expiredQuantity: 0,
      expiryStatus: "EXPIRING_SOON",
    });
  });
  // SISTEMA-215: en Ventas vencía a las 21 del día anterior y en Preventa no.
  it.each([
    ["a las 23:59 del día anterior", "2026-12-28T02:59:00Z", 5],
    ["a la mañana del mismo día", "2026-12-28T12:00:00Z", 5],
    ["a las 23:59 del mismo día", "2026-12-29T02:59:00Z", 5],
    ["al empezar el día siguiente", "2026-12-29T03:00:00Z", 0],
  ])("un lote que vence el 28/12, %s", (_, ahora, vendible) => {
    const lote = { quantity: 5, expiresAt: new Date("2026-12-28") };
    expect(stockAvailability(lote, new Date(ahora)).sellableQuantity).toBe(
      vendible,
    );
    expect(lote.expiresAt >= valeDesde(new Date(ahora))).toBe(vendible > 0);
  });
  it("excludes expired lots from mixed availability", () => {
    const lots = [
      { quantity: 2, expiresAt: new Date("2026-08-25") },
      { quantity: 3, expiresAt: null },
    ];
    expect(
      lots.reduce(
        (sum, lot) => sum + stockAvailability(lot, now).sellableQuantity,
        0,
      ),
    ).toBe(3);
  });
});
