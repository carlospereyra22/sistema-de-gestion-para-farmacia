import { productoParaReconocer } from "./reconocer-productos.service";
import { reconocerRenglones } from "./reconocer-productos";

/**
 * SISTEMA-160: la caja que se vende también por blíster tiene un segundo
 * producto (el blíster) con la misma droga, laboratorio y referencia. Al
 * reconocer una factura sólo vale la caja: el blíster no se compra.
 */
const fila = {
  name: "FABAMOX",
  externalReferenceName: "FABAMOX",
  externalReferencePresentation: "500 mg comp.x 80",
  externalReferenceBarcode: "7798032936659",
  laboratory: { name: "Savant Generic" },
  activeIngredient: "amoxicilina",
  concentration: null,
  pharmaceuticalForm: null,
};
const caja = productoParaReconocer({
  ...fila,
  id: "caja",
  presentation: "500 mg comp.x 80",
  barcodes: [{ code: "7798032936659" }],
  splitSources: [],
});
const blister = productoParaReconocer({
  ...fila,
  id: "blister",
  presentation: "blíster x 8",
  barcodes: [],
  // La caja se abre en este producto.
  splitSources: [{ id: "caja" }],
});
const reconocer = (code: string, name: string) =>
  reconocerRenglones(
    [{ rowNumber: 1, code, name }],
    [caja, blister],
    { proveedor: new Map(), organizacion: new Map() },
    new Map(),
    new Set(["savant", "generic"]),
  )[0];

describe("la caja y su blíster (SISTEMA-160)", () => {
  it("el genérico propone la caja y no dice que hay varios", () => {
    expect(
      reconocer("0101418", "AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT."),
    ).toMatchObject({ estado: "sugerido", productId: "caja" });
  });

  it("desde un Excel con el laboratorio en otra columna", () => {
    expect(
      reconocer("0101418", "AMOXICILINA 500 MG X 80 COMP - savant"),
    ).toMatchObject({ estado: "sugerido", productId: "caja" });
  });

  it("por la marca también es la caja", () => {
    expect(reconocer("", "FABAMOX 500 MG X 80 COMP")).toMatchObject({
      productId: "caja",
    });
  });

  it("por el código de la referencia vincula la caja", () => {
    expect(reconocer("7798032936659", "FABAMOX")).toMatchObject({
      estado: "vinculado",
      productId: "caja",
    });
  });

  it("el blíster sigue valiendo por su propio código de barras", () => {
    const conCodigo = productoParaReconocer({
      ...fila,
      id: "blister",
      presentation: "blíster x 8",
      barcodes: [{ code: "2000000000017" }],
      splitSources: [{ id: "caja" }],
    });
    expect(conCodigo).toEqual({
      id: "blister",
      nombres: [],
      codigos: ["2000000000017"],
    });
  });
});
