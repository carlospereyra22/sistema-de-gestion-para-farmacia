import { describe, expect, it } from "vitest";

import { minimoParaEscribir, pasoParaPublicar } from "./catalogo-online";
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

describe("publicar el catálogo (SISTEMA-215)", () => {
  const paso = (publicado: boolean, existe: boolean, sinFormaDePago: boolean) =>
    pasoParaPublicar({ publicado, existe, sinFormaDePago });

  it("sin una forma de pago lleva a Cobros en vez de fallar al guardar", () => {
    expect(paso(false, true, true)).toBe("ir-a-cobros");
  });

  it("uno nuevo se crea apagado y después se elige cómo te pagan", () => {
    expect(paso(false, false, true)).toBe("crear-apagado");
  });

  it("con una forma de pago, o si ya estaba publicado, se guarda", () => {
    expect(paso(false, true, false)).toBe("publicar");
    expect(paso(true, true, true)).toBe("publicar");
  });
});
