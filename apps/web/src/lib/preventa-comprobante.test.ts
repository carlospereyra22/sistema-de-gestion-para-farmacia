import { describe, expect, it } from "vitest";
import { hexAOklch, sugerirPaleta } from "@gestion/tema";
import { coloresDeMarca } from "./preventa-comprobante";

describe("colores del comprobante de preventa (SISTEMA-125)", () => {
  it("sin paleta, el verde azulado de siempre", () => {
    expect(coloresDeMarca(null)).toEqual({
      marca: "#0f766e",
      marcaSuave: "#ccfbf1",
    });
  });

  it("con paleta, el principal y un fondo muy claro del mismo tono", () => {
    const paleta = sugerirPaleta("#072883");
    const { marca, marcaSuave } = coloresDeMarca(paleta);
    expect(marca).toBe("#072883");
    const suave = hexAOklch(marcaSuave);
    expect(suave.l).toBeGreaterThan(0.9);
    expect(Math.abs(suave.h - hexAOklch("#072883").h)).toBeLessThan(3);
  });
});
