import { describe, expect, it } from "vitest";

import { valorDeCuota } from "./tarjeta-diseno";
import { tocaVentanaDeEntrada } from "./ventana-entrada";

describe("cuotas de la tarjeta (SISTEMA-189)", () => {
  it("redondea para arriba: nunca promete menos de lo que se cobra", () => {
    expect(valorDeCuota("1000000", 3)).toBe("$3.334");
    expect(valorDeCuota("1200000", 6)).toBe("$2.000");
  });

  it("no muestra nada sin precio o sin cuotas", () => {
    expect(valorDeCuota(null, 3)).toBeNull();
    expect(valorDeCuota("0", 3)).toBeNull();
    expect(valorDeCuota("1000000", 0)).toBeNull();
    expect(valorDeCuota("1000000", 1)).toBeNull();
  });
});

describe("ventana de entrada (SISTEMA-189)", () => {
  const visto = (huella: string, dia: string) =>
    JSON.stringify({ huella, dia });

  it("sale la primera vez, al otro día y si cambió la promo", () => {
    expect(tocaVentanaDeEntrada(null, "a", "DIA", "hoy")).toBe(true);
    expect(tocaVentanaDeEntrada(visto("a", "ayer"), "a", "DIA", "hoy")).toBe(
      true,
    );
    expect(tocaVentanaDeEntrada(visto("b", "hoy"), "a", "DIA", "hoy")).toBe(
      true,
    );
  });

  it("no vuelve a salir el mismo día ni en la misma visita", () => {
    expect(tocaVentanaDeEntrada(visto("a", "hoy"), "a", "DIA", "hoy")).toBe(
      false,
    );
    expect(tocaVentanaDeEntrada(visto("a", "ayer"), "a", "VISITA", "hoy")).toBe(
      false,
    );
  });

  it("si lo guardado está roto, la muestra", () => {
    expect(tocaVentanaDeEntrada("{no", "a", "DIA", "hoy")).toBe(true);
  });
});
