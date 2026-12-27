import { describe, expect, it } from "vitest";
import { contadorParaRevisar } from "./contador-para-revisar";

describe("numerito de Para revisar (SISTEMA-209)", () => {
  it("lo que falta ver manda; ya visto, queda cuántos hay", () => {
    expect(contadorParaRevisar({ total: 5, sinVer: 2 })).toEqual({
      texto: "2",
      nuevo: true,
    });
    expect(contadorParaRevisar({ total: 5, sinVer: 0 })).toEqual({
      texto: "5",
      nuevo: false,
    });
  });

  it("sin nada para revisar no hay número, y llega hasta 99+", () => {
    expect(contadorParaRevisar({ total: 0, sinVer: 0 })).toBeNull();
    expect(contadorParaRevisar(undefined)).toBeNull();
    expect(contadorParaRevisar({ total: 300, sinVer: 120 })?.texto).toBe("99+");
  });
});
