import { describe, expect, it } from "vitest";

import {
  duracionDeCinta,
  espacioEntreAvisos,
  repeticionesDeCinta,
} from "./avisos";

describe("cinta de avisos (SISTEMA-124)", () => {
  it("repite los avisos cortos para que la cinta no deje huecos", () => {
    expect(repeticionesDeCinta([])).toBe(0);
    // 14 letras + 6 del espacio compacto + el punto = 21: hacen falta 16 vueltas.
    expect(repeticionesDeCinta(["Envío gratis!!"], 1.5)).toBe(16);
    expect(repeticionesDeCinta(["x".repeat(400)])).toBe(1);
  });

  it("con más separación hacen falta menos vueltas", () => {
    const avisos = ["Envío gratis"];
    expect(repeticionesDeCinta(avisos, 8)).toBeLessThan(
      repeticionesDeCinta(avisos, 1.5),
    );
  });

  it("la velocidad no depende del largo: a más texto, más segundos", () => {
    const corto = ["Envío gratis"];
    const largo = ["x".repeat(400), "y".repeat(400)];
    expect(duracionDeCinta(corto, repeticionesDeCinta(corto))).toBeGreaterThan(
      12,
    );
    expect(duracionDeCinta(largo, repeticionesDeCinta(largo), 1.5)).toBe(90);
    expect(duracionDeCinta(["a"], 1, 1.5)).toBe(12);
  });

  it("lee la separación elegida; lo desconocido es Normal", () => {
    expect(espacioEntreAvisos("COMPACT")).toBe(1.5);
    expect(espacioEntreAvisos("EXTRA")).toBe(8);
    expect(espacioEntreAvisos(undefined)).toBe(3);
    expect(espacioEntreAvisos("OTRA")).toBe(3);
  });
});
