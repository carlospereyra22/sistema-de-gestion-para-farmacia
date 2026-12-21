import { describe, expect, it } from "vitest";
import { crearMinimoDe, minimoFijo } from "./stock-minimos";
import { stockLevel } from "./stock-level";

const producto = (id: string, laboratorio?: string, categoria?: string) => ({
  id,
  laboratory: laboratorio ? { id: laboratorio } : null,
  category: categoria ? { id: categoria } : null,
});

describe("mínimo para volver a pedir", () => {
  it("sin configuración usa 5", () => {
    expect(crearMinimoDe(undefined)(producto("a"))).toBe(5);
    expect(minimoFijo(undefined)).toBe(5);
  });

  it("producto, laboratorio, categoría y general, en ese orden", () => {
    const minimoDe = crearMinimoDe({
      general: 3,
      predeterminado: 5,
      reglas: [
        { tipo: "PRODUCTO", destinoId: "p1", nombre: "P", minimo: 0 },
        { tipo: "LABORATORIO", destinoId: "lab", nombre: "L", minimo: 8 },
        { tipo: "CATEGORIA", destinoId: "cat", nombre: "C", minimo: 20 },
      ],
      categorias: { cat: 20, hija: 20 },
    });
    expect(minimoDe(producto("p1", "lab", "cat"))).toBe(0);
    expect(minimoDe(producto("p2", "lab", "cat"))).toBe(8);
    expect(minimoDe(producto("p3", "otro", "hija"))).toBe(20);
    expect(minimoDe(producto("p4", "otro", "suelta"))).toBe(3);
    expect(minimoDe(undefined)).toBe(3);
  });

  it("sin general usa el predeterminado", () => {
    const minimoDe = crearMinimoDe({
      general: null,
      predeterminado: 5,
      reglas: [],
      categorias: {},
    });
    expect(minimoDe(producto("x"))).toBe(5);
  });

  it("el nivel de stock respeta el mínimo", () => {
    expect(stockLevel(5)).toBe("low");
    expect(stockLevel(5, 2)).toBe("ok");
    expect(stockLevel(15, 20)).toBe("low");
    expect(stockLevel(0, 0)).toBe("out");
    expect(stockLevel(1, 0)).toBe("ok");
  });
});

describe("edición de mínimos", () => {
  it("lee sólo enteros de 0 a 100.000", async () => {
    const { leerMinimo } = await import("./stock-minimos");
    expect(leerMinimo("0")).toBe(0);
    expect(leerMinimo(" 12 ")).toBe(12);
    expect(leerMinimo("100000")).toBe(100000);
    expect(leerMinimo("100001")).toBeUndefined();
    expect(leerMinimo("2,5")).toBeUndefined();
    expect(leerMinimo("-1")).toBeUndefined();
    expect(leerMinimo("")).toBeUndefined();
  });

  it("una regla nueva va primero y reemplaza la del mismo destino", async () => {
    const { conRegla } = await import("./stock-minimos");
    const a = { tipo: "LABORATORIO", destinoId: "l1", minimo: 3 };
    const b = { tipo: "CATEGORIA", destinoId: "l1", minimo: 4 };
    expect(conRegla([a, b], { ...a, minimo: 9 })).toEqual([
      { ...a, minimo: 9 },
      b,
    ]);
  });
});
