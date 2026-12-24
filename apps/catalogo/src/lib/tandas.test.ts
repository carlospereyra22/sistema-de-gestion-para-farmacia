import { describe, expect, it } from "vitest";

import { cuantasEntran, tandaSiguiente } from "./tandas";

describe("fila que pasa de a una tanda (SISTEMA-189)", () => {
  it("avanza la pantalla entera y la última queda justo al final", () => {
    expect(tandaSiguiente(0, 5, 12)).toEqual({ indice: 5, vuelta: false });
    expect(tandaSiguiente(5, 5, 12)).toEqual({ indice: 7, vuelta: false });
  });

  it("después de la última vuelve al comienzo para el mismo lado", () => {
    expect(tandaSiguiente(7, 5, 12)).toEqual({ indice: 12, vuelta: true });
    expect(tandaSiguiente(6, 6, 12)).toEqual({ indice: 12, vuelta: true });
  });

  it("de a una llega hasta la última y sigue de largo (SISTEMA-201)", () => {
    expect(tandaSiguiente(0, 2, 5, 1)).toEqual({ indice: 1, vuelta: false });
    expect(tandaSiguiente(3, 2, 5, 1)).toEqual({ indice: 5, vuelta: true });
  });

  it("si entran todas no se mueve", () => {
    expect(tandaSiguiente(0, 5, 5)).toBeNull();
    expect(tandaSiguiente(0, 6, 4)).toBeNull();
  });

  it("cuenta las que entran enteras", () => {
    // Seis de 296 con 16 de espacio en 1856.
    expect(cuantasEntran(1856, 312, 16)).toBe(6);
    // En el celular, dos y un pedacito de la tercera.
    expect(cuantasEntran(358, 177, 12)).toBe(2);
  });
});
