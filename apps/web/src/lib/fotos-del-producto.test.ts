import { expect, it } from "vitest";

import { mismasFotos, moverFoto } from "./fotos-del-producto";

const [a, b, c] = ["a", "b", "c"].map((dataUrl) => ({ dataUrl }));

it("mueve una foto sin perder ninguna; la primera es la principal", () => {
  const fotos = [a!, b!, c!];
  expect(moverFoto(fotos, 2, 0)).toEqual([c, a, b]);
  expect(moverFoto(fotos, 0, 1)).toEqual([b, a, c]);
  // Más allá de las puntas queda en la punta.
  expect(moverFoto(fotos, 0, 9)).toEqual([b, c, a]);
  expect(moverFoto(fotos, 9, 0)).toEqual(fotos);
  expect(mismasFotos(fotos, moverFoto(fotos, 0, 0))).toBe(true);
  expect(mismasFotos(fotos, moverFoto(fotos, 0, 1))).toBe(false);
});
