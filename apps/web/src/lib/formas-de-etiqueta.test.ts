import { FORMAS_DE_ETIQUETA } from "@gestion/contracts";
import { expect, it } from "vitest";
import {
  agujeroDeForma,
  contornoDeForma,
  letraSobre,
  margenesDeForma,
  MEDIDA_DE_FORMA,
} from "./formas-de-etiqueta";

it("cada forma cierra su contorno y deja lugar para escribir", () => {
  for (const forma of FORMAS_DE_ETIQUETA) {
    const { ancho, alto } = MEDIDA_DE_FORMA[forma];
    const trazo = contornoDeForma(forma, ancho, alto, 0.35);
    expect(trazo, forma).toMatch(/^M.*Z$/);
    expect(trazo, forma).not.toMatch(/NaN|undefined/);
    const m = margenesDeForma(forma, ancho, alto);
    expect(ancho - m.izquierda - m.derecha, forma).toBeGreaterThan(40);
    expect(alto - m.arriba - m.abajo, forma).toBeGreaterThan(20);
  }
});
it("en la redonda, las esquinas de lo escrito caen adentro del círculo", () => {
  const { arriba, izquierda } = margenesDeForma("redonda", 60, 60);
  expect(Math.hypot(30 - izquierda, 30 - arriba)).toBeLessThan(30);
});
it("sólo la colgante lleva agujero, antes de lo escrito", () => {
  expect(agujeroDeForma("sello", 60, 60)).toBeUndefined();
  const agujero = agujeroDeForma("colgante", 63, 33)!;
  expect(agujero.x + agujero.radio).toBeLessThan(
    margenesDeForma("colgante", 63, 33).izquierda,
  );
});
it("elige letra blanca o negra según el fondo", () => {
  expect(letraSobre("#000000")).toBe("#ffffff");
  expect(letraSobre("#b91c1c")).toBe("#ffffff");
  expect(letraSobre("#facc15")).toBe("#000000");
});
