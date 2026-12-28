import { expect, it } from "vitest";
import { entradaDeVenta } from "./entrada-de-venta";
it("al escanear, Enter pide el código exacto aunque siga visible la página anterior", () => {
  for (const codigo of ["7790000079403", "SG123456789012", "12345678"]) {
    expect(entradaDeVenta(codigo, "", false, false)).toBe("codigo");
    expect(entradaDeVenta(codigo, "", true, false)).toBe("codigo");
  }
});
it("mientras llega el blíster de la caja abierta no agrega la caja", () => {
  expect(entradaDeVenta("7790000079403", "", true, true, true)).toBe("esperar");
  expect(entradaDeVenta("Actron", "caja", true, false, true)).toBe("esperar");
});
it("sólo permite elegir el primer resultado vigente o la selección explícita", () => {
  expect(entradaDeVenta("ibu", "", false, false)).toBe("esperar");
  expect(entradaDeVenta("ibu", "", true, false)).toBe("seleccion");
  expect(entradaDeVenta("ibu", "id", false, false)).toBe("seleccion");
  expect(entradaDeVenta("ABC", "", false, true)).toBe("codigo");
});
