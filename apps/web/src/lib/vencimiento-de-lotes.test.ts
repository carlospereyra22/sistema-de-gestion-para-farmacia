import { describe, expect, it } from "vitest";

import { withStockAvailability } from "./stock-availability";

// La misma regla que `stockAvailability` de la API (SISTEMA-215).
describe("un lote vale hasta terminar el día que dice el envase", () => {
  it.each([
    ["2026-12-28T02:59:00Z", 5],
    ["2026-12-28T12:00:00Z", 5],
    ["2026-12-29T02:59:00Z", 5],
    ["2026-12-29T03:00:00Z", 0],
  ])("vence el 28/12 y son las %s", (ahora, vendible) => {
    const lote = { quantity: 5, expiresAt: "2026-12-28T00:00:00.000Z" };
    expect(
      withStockAvailability(lote, Date.parse(ahora)).sellableQuantity,
    ).toBe(vendible);
  });
});
