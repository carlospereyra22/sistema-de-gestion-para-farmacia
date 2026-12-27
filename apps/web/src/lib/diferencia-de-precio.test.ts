import { expect, it } from "vitest";
import { diferenciaDePrecio } from "./diferencia-de-precio";

it.each([
  ["10000", "11000", "sube", "+10 %"],
  ["10000", "9500", "baja", "−5 %"],
  ["30000", "31000", "sube", "+3,3 %"],
  ["10000000", "10000001", "sube", "+0,1 %"],
  ["10000", "10000", "igual", "Igual"],
  ["0", "500", "sube", "Tenía $ 0"],
  ["10000", "0", "baja", "−100 %"],
  [null, "500", "nuevo", "Se agrega"],
  [undefined, "500", "nuevo", "Se agrega"],
])("de %s a %s: %s %s", (antes, despues, tipo, texto) => {
  expect(diferenciaDePrecio(antes, despues)).toEqual({ tipo, texto });
});
