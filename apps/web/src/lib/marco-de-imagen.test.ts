import { describe, expect, it } from "vitest";

import { marcoDeLaImagen, type Pixeles } from "./marco-de-imagen";

type Color = [number, number, number, number];
const BLANCO: Color = [255, 255, 255, 255];
const TURQUESA: Color = [20, 150, 140, 255];

/** Una imagen de `lado` × `lado` pintada píxel por píxel. */
function imagen(
  ancho: number,
  alto: number,
  pintar: (x: number, y: number) => Color,
): Pixeles {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) data.set(pintar(x, y), (y * ancho + x) * 4);
  return { data, width: ancho, height: alto };
}

/** Una foto "en tarjeta": marco de `margen` y esquinas de radio `radio`. */
function enTarjeta(lado: number, margen: number, radio: number) {
  return imagen(lado, lado, (x, y) => {
    const a = margen;
    const b = lado - 1 - margen;
    if (x < a || x > b || y < a || y > b) return BLANCO;
    // Fuera del arco de cada esquina, también blanco.
    const cx = x < a + radio ? a + radio : x > b - radio ? b - radio : x;
    const cy = y < a + radio ? a + radio : y > b - radio ? b - radio : y;
    return (x - cx) ** 2 + (y - cy) ** 2 > radio ** 2 ? BLANCO : TURQUESA;
  });
}

describe("marco que trae la imagen adentro (SISTEMA-143)", () => {
  it("recorta un marco recto parejo", () => {
    const recorte = marcoDeLaImagen(enTarjeta(200, 6, 0));
    expect(recorte).not.toBeNull();
    expect(recorte!.x).toBeGreaterThanOrEqual(6);
    expect(recorte!.x).toBeLessThanOrEqual(9);
    expect(recorte!.ancho).toBeGreaterThan(180);
  });

  it("con esquinas redondeadas recorta un poco más, para que no queden puntas blancas", () => {
    const recorte = marcoDeLaImagen(enTarjeta(400, 10, 40))!;
    expect(recorte).not.toBeNull();
    // Lo que se mete el arco: 40 × (1 − 1/√2) ≈ 12 px más allá del margen.
    expect(recorte.x).toBeGreaterThanOrEqual(10 + 11);
    expect(recorte.x).toBeLessThanOrEqual(10 + 16);
    expect(recorte.y).toBe(recorte.x);
    // Adentro del recorte no queda blanco en las esquinas.
    const { x, y, ancho, alto } = recorte;
    const datos = enTarjeta(400, 10, 40).data;
    for (const [px, py] of [
      [x, y],
      [x + ancho - 1, y],
      [x, y + alto - 1],
      [x + ancho - 1, y + alto - 1],
    ] as const)
      expect(datos[(py * 400 + px) * 4]).toBe(TURQUESA[0]);
  });

  it("una foto sin marco no se toca", () => {
    expect(marcoDeLaImagen(imagen(200, 150, () => TURQUESA))).toBeNull();
    // Fondo liso que sigue hasta el producto, lejos del borde: no es marco.
    expect(
      marcoDeLaImagen(
        imagen(200, 200, (x, y) =>
          x > 70 && x < 130 && y > 70 && y < 130 ? TURQUESA : BLANCO,
        ),
      ),
    ).toBeNull();
  });

  it("un margen desparejo (un logo sobre blanco) no se toca", () => {
    expect(
      marcoDeLaImagen(
        imagen(200, 200, (x, y) =>
          x >= 3 && x < 185 && y >= 3 && y < 197 ? TURQUESA : BLANCO,
        ),
      ),
    ).toBeNull();
  });

  it("con transparencia no se toca (los logos en PNG)", () => {
    expect(
      marcoDeLaImagen(imagen(100, 100, () => [255, 255, 255, 0])),
    ).toBeNull();
  });
});
