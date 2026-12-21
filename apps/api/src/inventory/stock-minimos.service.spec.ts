import { BadRequestException } from "@nestjs/common";

import { validarReglas } from "./stock-minimos.service";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("mínimos de stock (SISTEMA-178)", () => {
  it("acepta el general en null y reglas de producto, laboratorio y categoría", () => {
    expect(
      validarReglas(null, [
        { tipo: "PRODUCTO", destinoId: id(1), minimo: 0 },
        { tipo: "LABORATORIO", destinoId: id(2), minimo: 20 },
        { tipo: "CATEGORIA", destinoId: id(3), minimo: 100_000 },
      ]),
    ).toHaveLength(3);
  });

  it("rechaza mínimos fuera de rango o no enteros", () => {
    expect(() => validarReglas(-1, [])).toThrow(BadRequestException);
    expect(() => validarReglas(2.5, [])).toThrow(BadRequestException);
    expect(() =>
      validarReglas(5, [
        { tipo: "PRODUCTO", destinoId: id(1), minimo: 100_001 },
      ]),
    ).toThrow(/entre 0 y 100\.000/);
  });

  it("rechaza el mismo destino dos veces, pero no el mismo id en otro tipo", () => {
    expect(() =>
      validarReglas(5, [
        { tipo: "PRODUCTO", destinoId: id(1), minimo: 2 },
        { tipo: "PRODUCTO", destinoId: id(1), minimo: 3 },
      ]),
    ).toThrow(/repetido/);
    expect(
      validarReglas(5, [
        { tipo: "PRODUCTO", destinoId: id(1), minimo: 2 },
        { tipo: "CATEGORIA", destinoId: id(1), minimo: 3 },
      ]),
    ).toHaveLength(2);
  });
});
