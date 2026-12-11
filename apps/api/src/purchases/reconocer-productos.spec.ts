import {
  claveDeCodigo,
  claveDeNombre,
  reconocerRenglones,
  type ProductoParaReconocer,
} from "./reconocer-productos";

const productos: ProductoParaReconocer[] = [
  {
    id: "ibu400x20",
    nombres: ["Ibuprofeno 400 mg x 20 comp"],
    codigos: ["7795312109383"],
  },
  { id: "ibu400x10", nombres: ["Ibuprofeno 400 mg x 10 comp"], codigos: [] },
  {
    id: "amoxidal",
    // Vinculado al padrón: también tiene el nombre de la referencia.
    nombres: ["Amoxicilina 500", "AMOXIDAL 500 mg comp.x 16"],
    codigos: ["7790000000017"],
  },
];
const sinAprender = { proveedor: new Map(), organizacion: new Map() };
const reconocer = (
  renglones: { code?: string; name?: string }[],
  opciones: {
    aprendido?: typeof sinAprender;
    padron?: Map<string, string[]>;
  } = {},
) =>
  reconocerRenglones(
    renglones.map((r, i) => ({
      rowNumber: i + 1,
      code: r.code ?? "",
      name: r.name ?? "",
    })),
    productos,
    opciones.aprendido ?? sinAprender,
    opciones.padron ?? new Map(),
    new Set(["genomma"]),
  );

describe("reconocer los renglones de una factura", () => {
  it("lo aprendido del proveedor manda", () => {
    const aprendido = {
      proveedor: new Map([
        [`NAME:${claveDeNombre("IBU 400 BLISTER X 20")}`, "ibu400x20"],
      ]),
      organizacion: new Map(),
    };
    expect(
      reconocer([{ name: "IBU 400 BLISTER X 20" }], { aprendido }),
    ).toEqual([
      {
        rowNumber: 1,
        estado: "vinculado",
        productId: "ibu400x20",
        como: "proveedor",
      },
    ]);
  });

  it("lo aprendido de un producto que ya no está disponible no se usa", () => {
    const aprendido = {
      proveedor: new Map([[`CODE:${claveDeCodigo("123")}`, "borrado"]]),
      organizacion: new Map(),
    };
    expect(reconocer([{ code: "123" }], { aprendido })).toEqual([]);
  });

  it("el código del catálogo, con o sin ceros adelante", () => {
    expect(reconocer([{ code: "07795312109383" }])[0]).toMatchObject({
      estado: "vinculado",
      productId: "ibu400x20",
      como: "codigo",
    });
  });

  it("otro código o el troquel de la misma presentación, por el padrón", () => {
    const padron = new Map([
      [claveDeCodigo("7790000000024"), ["7790000000017", "7790000000024"]],
      ["445566", ["7790000000017"]],
    ]);
    expect(reconocer([{ code: "7790000000024" }], { padron })[0]).toMatchObject(
      {
        estado: "vinculado",
        productId: "amoxidal",
        como: "padron",
      },
    );
    expect(reconocer([{ code: "445566" }], { padron })[0]).toMatchObject({
      productId: "amoxidal",
      como: "padron",
    });
  });

  it("sin código: el nombre tal cual vincula, el parecido se propone", () => {
    expect(reconocer([{ name: "IBUPROFENO 400MG X20 COMP" }])[0]).toMatchObject(
      {
        estado: "vinculado",
        productId: "ibu400x20",
        como: "nombre",
      },
    );
    expect(
      reconocer([{ name: "IBUPROF 400 MG X 20 COMP GENOMMA" }])[0],
    ).toMatchObject({
      estado: "sugerido",
      productId: "ibu400x20",
    });
  });

  it("reconoce por el nombre del padrón del producto", () => {
    expect(reconocer([{ name: "AMOXIDAL 500MG X16 COMP" }])[0]).toMatchObject({
      estado: "vinculado",
      productId: "amoxidal",
    });
  });

  it("un código que no está en ningún lado no frena el nombre", () => {
    expect(
      reconocer([{ code: "000123", name: "IBUPROFENO 400MG X10 COMP" }])[0],
    ).toMatchObject({ estado: "vinculado", productId: "ibu400x10" });
  });

  it("sin nada preciso no devuelve nada", () => {
    expect(reconocer([{ name: "IBUPROFENO 600MG X20" }])).toEqual([]);
    expect(reconocer([{ name: "PARACETAMOL 500" }])).toEqual([]);
  });
});
