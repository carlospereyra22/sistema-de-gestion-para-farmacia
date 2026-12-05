import { BadRequestException } from "@nestjs/common";

import { cortesDeStock, nivelDeStock } from "./catalogo-stock";

describe("catálogo online: semáforo de stock (SISTEMA-133)", () => {
  const cortes = { bajoHasta: 10, medioHasta: 50 };

  it("sin unidades para pedir es Sin stock", () => {
    expect(nivelDeStock(0, cortes)).toBe("SIN");
    expect(nivelDeStock(-3, cortes)).toBe("SIN");
  });

  it("los cortes son inclusivos: 10 es Bajo y 50 es Medio", () => {
    expect(nivelDeStock(1, cortes)).toBe("BAJO");
    expect(nivelDeStock(10, cortes)).toBe("BAJO");
    expect(nivelDeStock(11, cortes)).toBe("MEDIO");
    expect(nivelDeStock(50, cortes)).toBe("MEDIO");
    expect(nivelDeStock(51, cortes)).toBe("ALTO");
  });

  it("usa los cortes que eligió la farmacia", () => {
    expect(nivelDeStock(30, { bajoHasta: 50, medioHasta: 200 })).toBe("BAJO");
    expect(nivelDeStock(300, { bajoHasta: 50, medioHasta: 200 })).toBe("ALTO");
  });

  it("acepta cortes enteros con el medio mayor que el bajo", () => {
    expect(cortesDeStock(5, 20)).toEqual({
      stockLowMax: 5,
      stockMediumMax: 20,
    });
  });

  it("rechaza cortes en cero, con decimales o al revés", () => {
    expect(() => cortesDeStock(0, 20)).toThrow(BadRequestException);
    expect(() => cortesDeStock(2.5, 20)).toThrow(BadRequestException);
    expect(() => cortesDeStock(20, 20)).toThrow(BadRequestException);
    expect(() => cortesDeStock(30, 20)).toThrow(BadRequestException);
  });
});
