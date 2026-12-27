import { expect, it } from "vitest";
import { quitarFondo } from "./logo-sin-fondo";

const LADO = 40;
/** Un logo de prueba: cada punto es blanco o azul según la función. */
const logo = (azul: (x: number, y: number) => boolean) => {
  const pixeles = new Uint8ClampedArray(LADO * LADO * 4).fill(255);
  for (let y = 0; y < LADO; y++)
    for (let x = 0; x < LADO; x++)
      if (azul(x, y)) pixeles.set([20, 30, 90, 255], (y * LADO + x) * 4);
  return pixeles;
};
const opaco = (pixeles: Uint8ClampedArray, x: number, y: number) =>
  pixeles[(y * LADO + x) * 4 + 3]! > 0;

it("saca el blanco de afuera de un escudo redondo y deja el de adentro", () => {
  const pixeles = logo((x, y) => {
    const radio = Math.hypot(x - 20, y - 20);
    return radio > 13 && radio < 16;
  });
  const quedo = quitarFondo(pixeles, LADO, LADO)!;
  expect(opaco(pixeles, 0, 0)).toBe(false);
  expect(opaco(pixeles, 20, 20)).toBe(true);
  expect(quedo.macizo).toBe(true);
  expect(quedo.caja).toEqual({ x: 5, y: 5, ancho: 31, alto: 31 });
});
it("unas letras sueltas no son macizas: necesitan fondo blanco", () => {
  const pixeles = logo((x, y) => y > 10 && y < 30 && x % 8 < 2 && x > 4);
  expect(quitarFondo(pixeles, LADO, LADO)!.macizo).toBe(false);
});
it("una imagen toda blanca no se toca", () => {
  expect(
    quitarFondo(
      logo(() => false),
      LADO,
      LADO,
    ),
  ).toBeUndefined();
});
