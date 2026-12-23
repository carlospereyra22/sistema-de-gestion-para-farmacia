import { describe, expect, it } from "vitest";

import { paginaALaQueIr } from "./pagina-que-existe";

describe("paginaALaQueIr (SISTEMA-194)", () => {
  it("vuelve a la última cuando la página pedida se quedó sin renglones", () => {
    expect(paginaALaQueIr(5, 40, 10)).toBe(4);
    expect(paginaALaQueIr(9, 12, 10)).toBe(2);
  });

  it("deja la página si existe, aunque sea la última", () => {
    expect(paginaALaQueIr(5, 41, 10)).toBeUndefined();
    expect(paginaALaQueIr(1, 3, 10)).toBeUndefined();
  });

  it("una lista vacía es la primera página, no otra", () => {
    expect(paginaALaQueIr(1, 0, 10)).toBeUndefined();
    expect(paginaALaQueIr(3, 0, 10)).toBe(1);
  });
});
