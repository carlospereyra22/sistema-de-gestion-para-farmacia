import { describe, expect, it } from "vitest";

import { TEXTO_STOCK, textoHasta } from "./lista";

describe("lista de Productos (SISTEMA-133)", () => {
  it("cada nivel del semáforo tiene su palabra, no sólo el color", () => {
    expect(TEXTO_STOCK).toEqual({
      SIN: "Sin stock",
      BAJO: "Bajo",
      MEDIO: "Medio",
      ALTO: "Alto",
    });
  });

  it("muestra el último día de la oferta en hora argentina", () => {
    // Termina a la medianoche del 16/12 en Argentina: vale hasta el 15/12.
    expect(textoHasta("2026-12-16T03:00:00.000Z")).toBe("Hasta 15/12");
    expect(textoHasta("2026-12-15T20:00:00.000Z")).toBe("Hasta 15/12");
    expect(textoHasta(null)).toBeNull();
    expect(textoHasta("no es fecha")).toBeNull();
  });
});
