import { describe, expect, it } from "vitest";

import { cortaParaTarjeta } from "./oferta-corta";

describe("píldora corta de la tarjeta (SISTEMA-133)", () => {
  it("las ofertas por cantidad entran en una línea", () => {
    expect(cortaParaTarjeta("Llevando 12: -10%")).toBe("x12: -10%");
    expect(cortaParaTarjeta("Llevando 2: -5%")).toBe("x2: -5%");
  });

  it("las demás quedan como vienen", () => {
    expect(cortaParaTarjeta("-15%")).toBe("-15%");
    expect(cortaParaTarjeta("3x2")).toBe("3x2");
    expect(cortaParaTarjeta("Llevando 6 pagás 5")).toBe("Llevando 6 pagás 5");
  });
});
