import { describe, expect, it } from "vitest";
import { repartirRecargo } from "./recargo-general";

const cobrado = (
  renglones: { netoMinor: number; cantidad: number }[],
  recargo: number,
) =>
  repartirRecargo(renglones, recargo).reduce(
    (suma, unidad, i) => suma + unidad * renglones[i]!.cantidad,
    0,
  );

describe("aumento general repartido en los precios", () => {
  it("con una unidad queda exacto", () => {
    expect(
      repartirRecargo([{ netoMinor: 952_500, cantidad: 1 }], 95_250),
    ).toEqual([95_250]);
  });

  it("reparte según lo que pesa cada renglón", () => {
    expect(
      repartirRecargo(
        [
          { netoMinor: 300_000, cantidad: 1 },
          { netoMinor: 100_000, cantidad: 1 },
        ],
        40_000,
      ),
    ).toEqual([30_000, 10_000]);
  });

  it("los centavos que sobran van al producto de una unidad", () => {
    const renglones = [
      { netoMinor: 100_000, cantidad: 1 },
      { netoMinor: 300_000, cantidad: 3 },
    ];
    expect(cobrado(renglones, 10_001)).toBe(10_001);
  });

  it("si no entra justo queda por debajo, nunca por encima", () => {
    expect(cobrado([{ netoMinor: 300_000, cantidad: 3 }], 10_000)).toBe(9_999);
  });

  it("un renglón bonificado no aumenta, salvo que todo esté en cero", () => {
    expect(
      repartirRecargo(
        [
          { netoMinor: 0, cantidad: 1 },
          { netoMinor: 1_000, cantidad: 1 },
        ],
        100,
      ),
    ).toEqual([0, 100]);
    expect(repartirRecargo([{ netoMinor: 0, cantidad: 2 }], 100)).toEqual([50]);
  });

  it("sin aumento o sin productos no hace nada", () => {
    expect(repartirRecargo([{ netoMinor: 100, cantidad: 1 }], 0)).toEqual([0]);
    expect(repartirRecargo([], 100)).toEqual([]);
  });
});
