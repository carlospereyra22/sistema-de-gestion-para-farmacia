import {
  cantidadDeFoto,
  costoDeFoto,
  descripcionConLaboratorio,
  precioDeFoto,
  renglonesDeFoto,
} from "./foto-factura";
import { reconocerRenglones } from "./reconocer-productos";
import { productoParaReconocer } from "./reconocer-productos.service";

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

describe("remito con el importe del renglón (SISTEMA-158)", () => {
  it("sin precio unitario, el costo es el importe ÷ la cantidad", () => {
    expect(costoDeFoto(null, "36.333,15", 5)).toBe(7266.63);
    expect(costoDeFoto(undefined, 40784.23, "1")).toBe(40784.23);
    // Con precio unitario manda el precio.
    expect(costoDeFoto("6.724,14", "20.172,42", 3)).toBe(6724.14);
    // Sin cantidad no se puede dividir.
    expect(costoDeFoto(null, "36.333,15", null)).toBeNull();
  });

  it("lee el renglón del remito de la foto", () => {
    expect(
      renglonesDeFoto({
        renglones: [
          {
            codigo: "7793640232261",
            descripcion: "ASPIRINA PREVENT COM.RE X50",
            cantidad: 5,
            precioUnitario: null,
            importe: "36.333,15",
          },
        ],
      }),
    ).toEqual([
      {
        code: "7793640232261",
        name: "ASPIRINA PREVENT COM.RE X50",
        quantity: 5,
        cost: 7266.63,
      },
    ]);
  });
});

describe("el laboratorio de su columna (SISTEMA-163)", () => {
  it("se suma a la descripción si no lo dice ya", () => {
    expect(
      descripcionConLaboratorio("AMOXICILINA 500 MG X 80 COMP", "savant"),
    ).toBe("AMOXICILINA 500 MG X 80 COMP - savant");
    expect(
      descripcionConLaboratorio("AMOXICILINA 500MG - SAVANT", "Savant"),
    ).toBe("AMOXICILINA 500MG - SAVANT");
    expect(descripcionConLaboratorio("DICLO 100 MG", "")).toBe("DICLO 100 MG");
  });

  it("con el laboratorio del presupuesto, la amoxicilina genérica encuentra FABAMOX de Savant", () => {
    const [renglon] = renglonesDeFoto({
      renglones: [
        {
          codigo: "0101418",
          descripcion: "AMOXICILINA 500 MG X 80 COMP",
          laboratorio: "savant",
          cantidad: 10,
          precioUnitario: "10.830,00",
        },
      ],
    })!;
    const fabamox = productoParaReconocer({
      id: "fabamox",
      name: "FABAMOX",
      presentation: "500 mg comp.x 80",
      externalReferenceName: "FABAMOX",
      externalReferencePresentation: "500 mg comp.x 80",
      externalReferenceBarcode: null,
      barcodes: [{ code: "7798032936659" }],
      laboratory: { name: "Savant Generic" },
      activeIngredient: "amoxicilina",
      concentration: "500 mg",
      pharmaceuticalForm: "Comprimidos/Pastillas/Tabletas/Grageas",
      splitSources: [],
    });
    expect(
      reconocerRenglones(
        [{ rowNumber: 1, code: renglon!.code, name: renglon!.name }],
        [fabamox],
        { proveedor: new Map(), organizacion: new Map() },
        new Map(),
        new Set(["savant", "generic"]),
      )[0],
    ).toMatchObject({ estado: "sugerido", productId: "fabamox" });
  });
});
