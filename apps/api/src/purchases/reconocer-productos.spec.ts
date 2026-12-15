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

describe("productos ya cargados escritos distinto (SISTEMA-158)", () => {
  const catalogo: ProductoParaReconocer[] = [
    {
      // Cargado desde una factura: el nombre tal cual y la presentación aparte.
      id: "amoxi-savant",
      nombres: [
        "AMOXICILINA 500MG X 80COMP (X10BLIST)",
        "AMOXICILINA 500MG X 80COMP (X10BLIST) Caja x 80 comprimidos",
      ],
      codigos: [],
      laboratorio: "savant pharm",
      droga: "AMOXICILINA",
    },
    {
      // La marca de Savant, cargada desde la base.
      id: "fabamox-80",
      nombres: ["FABAMOX", "FABAMOX 500 mg comp.x 80"],
      codigos: ["7795300000010"],
      laboratorio: "Savant Pharm",
      droga: "amoxicilina",
      porDroga: ["amoxicilina 500 mg comp.x 80"],
    },
    {
      id: "amoxidal-16",
      nombres: ["AMOXIDAL", "AMOXIDAL 500 mg comp.rec.x 16"],
      codigos: [],
      laboratorio: "Roemmers",
      droga: "amoxicilina",
      porDroga: ["amoxicilina 500 mg comp.rec.x 16"],
    },
    {
      id: "lafenac",
      nombres: ["LAFENAC 100 mg cáps.x 15"],
      codigos: [],
      laboratorio: "Lafedar",
      droga: "diclofenac sódico",
      porDroga: ["diclofenac 100 mg cáps.x 15"],
    },
    {
      id: "super-o",
      nombres: ["SUPER-O 36 5 mg comp.rec.x 30"],
      codigos: [],
      laboratorio: "Biotenk",
      droga: "ácidos grasos omega 3",
    },
  ];
  const reconocerEn = (productos: ProductoParaReconocer[], name: string) =>
    reconocerRenglones(
      [{ rowNumber: 1, code: "0101418", name }],
      productos,
      sinAprender,
      new Map(),
      new Set(["savant", "pharm", "roemmers", "lafedar", "vent", "biotenk"]),
    )[0];

  it("encuentra el producto cargado con la misma factura, con el punto final", () => {
    expect(
      reconocerEn(
        [catalogo[0]!],
        "AMOXICILINA 500MG X 80COMP (X10BLIST) - SAVANT.",
      ),
    ).toMatchObject({ productId: "amoxi-savant" });
  });

  it("el genérico encuentra la marca del laboratorio que nombra la factura", () => {
    expect(
      reconocerEn(
        catalogo.slice(1),
        "AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT.",
      ),
    ).toEqual({
      rowNumber: 1,
      // Otra marca: siempre lo confirma el usuario.
      estado: "sugerido",
      productId: "fabamox-80",
      como: "nombre",
    });
  });

  it("el genérico nunca es de otro laboratorio ni sin laboratorio", () => {
    expect(
      reconocerEn(catalogo.slice(1), "AMOXICILINA 500MG X 80COMP -BAGO"),
    ).toBeUndefined();
    expect(
      reconocerEn(catalogo.slice(1), "AMOXICILINA 500MG X 80COMP"),
    ).toBeUndefined();
    // La misma droga y laboratorio, otro envase: no.
    expect(
      reconocerEn(catalogo.slice(1), "AMOXICILINA 500MG X 16COMP -SAVANT"),
    ).toBeUndefined();
  });

  it("la sal de la droga no hace falta, pero otra sal no es el mismo", () => {
    expect(
      reconocerEn(catalogo, "DICLOFENAC 100 MG X 15 CAPS- LAFEDAR"),
    ).toMatchObject({ estado: "sugerido", productId: "lafenac" });
    expect(
      reconocerEn(catalogo, "DICLOFENAC POTASICO 100 MG X 15 CAPS- LAFEDAR"),
    ).toBeUndefined();
    // Vent 3 no es Lafedar.
    expect(
      reconocerEn(catalogo, "DICLOFENAC 100 MG X 15 CAPS- VENT 3"),
    ).toBeUndefined();
  });

  it("la marca escrita como la droguería, con el laboratorio al final", () => {
    expect(
      reconocerEn(catalogo, "SUPER-O 36 5MG X 30COMP -BIOTENK"),
    ).toMatchObject({ productId: "super-o" });
  });
});
