import { describe, expect, it } from "vitest";

import { minimoParaEscribir } from "./catalogo-online";
import { pesosAMinor } from "./oferta-formulario";

describe("pedido mínimo del catálogo (SISTEMA-124)", () => {
  it("muestra el mínimo guardado como se escribe", () => {
    expect(minimoParaEscribir(null)).toBe("");
    expect(minimoParaEscribir("0")).toBe("");
    expect(minimoParaEscribir("5000000")).toBe("50.000");
    expect(minimoParaEscribir("5000050")).toBe("50.000,50");
    expect(minimoParaEscribir("1205")).toBe("12,05");
  });

  it("lo escrito vuelve a los mismos centavos", () => {
    for (const minor of ["5000000", "5000050", "1205", "123456789"])
      expect(String(pesosAMinor(minimoParaEscribir(minor)))).toBe(minor);
  });
});
