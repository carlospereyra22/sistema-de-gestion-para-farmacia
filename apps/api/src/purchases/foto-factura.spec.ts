import { cantidadDeFoto, precioDeFoto, renglonesDeFoto } from "./foto-factura";

describe("leer la foto de una factura", () => {
  it("toma cantidades enteras y descarta las dudosas", () => {
    expect(cantidadDeFoto(12)).toBe(12);
    expect(cantidadDeFoto("12")).toBe(12);
    expect(cantidadDeFoto("12,00")).toBe(12);
    expect(cantidadDeFoto("1.200")).toBe(1200);
    expect(cantidadDeFoto("1,5")).toBeNull();
    expect(cantidadDeFoto(0)).toBeNull();
    expect(cantidadDeFoto(null)).toBeNull();
    expect(cantidadDeFoto("doce")).toBeNull();
  });

  it("lee precios con coma o punto decimal", () => {
    expect(precioDeFoto(1234.567)).toBe(1234.57);
    expect(precioDeFoto("1.234,56")).toBe(1234.56);
    expect(precioDeFoto("1234,5")).toBe(1234.5);
    expect(precioDeFoto("$ 6.724,14")).toBe(6724.14);
    expect(precioDeFoto("1.234")).toBe(1234);
    expect(precioDeFoto("-5")).toBeNull();
    expect(precioDeFoto("ilegible")).toBeNull();
  });

  it("valida la respuesta de la IA y limpia los renglones", () => {
    expect(
      renglonesDeFoto({
        renglones: [
          {
            codigo: "7795312 109383",
            descripcion: "  IBUPROFENO   400MG X20 ",
            cantidad: "3",
            precioUnitario: "1.234,50",
          },
          { codigo: null, descripcion: "", cantidad: 1 },
          {
            codigo: 445566,
            descripcion: "AMOXIDAL 500",
            cantidad: "1,5",
            precioUnitario: null,
          },
        ],
      }),
    ).toEqual([
      {
        code: "7795312109383",
        name: "IBUPROFENO 400MG X20",
        quantity: 3,
        cost: 1234.5,
      },
      { code: "445566", name: "AMOXIDAL 500", quantity: null, cost: null },
    ]);
  });

  it("una respuesta sin renglones no sirve", () => {
    expect(renglonesDeFoto({ texto: "no puedo" })).toBeNull();
  });
});
