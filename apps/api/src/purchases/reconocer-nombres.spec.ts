import {
  analizarNombre,
  compararNombres,
  drogaParaReconocer,
  elegir,
  nombraLaboratorio,
  type NombreAnalizado,
} from "./reconocer-nombres";

const laboratorios = new Set(["bago", "genomma", "fabra"]);
const comparar = (factura: string, producto: string, laboratorio?: string) =>
  compararNombres(
    analizarNombre(factura),
    {
      ...analizarNombre(producto),
      ...(laboratorio
        ? { laboratorio: analizarNombre(laboratorio).palabras }
        : {}),
    },
    laboratorios,
  );

describe("analizar el nombre de un medicamento", () => {
  it("separa palabras, concentración, cantidad y forma", () => {
    const n = analizarNombre("IBUPROFENO 400MG X20 COMP");
    expect(n.palabras).toEqual(["ibuprofeno"]);
    expect(n.medidas.map((m) => `${m.valor}${m.unidad}`)).toEqual(["400mg"]);
    expect(n.cantidad).toBe(20);
    expect(n.forma).toBe("comprimido");
  });

  it("entiende las formas de escribir la cantidad", () => {
    for (const nombre of [
      "Amoxidal 500 mg x 16 caps",
      "AMOXIDAL 500MG C/16 CAPS",
      "Amoxidal 500 mg por 16 cápsulas",
      "AMOXIDAL 500 16 CAPS",
    ])
      expect(analizarNombre(nombre).cantidad).toBe(16);
  });

  it("pasa gramos y microgramos a miligramos y la coma decimal a punto", () => {
    expect(analizarNombre("Levotiroxina 0,1 mg").medidas[0]).toMatchObject({
      valor: "0.1",
      unidad: "mg",
    });
    expect(analizarNombre("Levotiroxina 100 mcg").medidas[0]).toMatchObject({
      valor: "0.1",
      unidad: "mg",
    });
    expect(analizarNombre("Amoxicilina 1 g").medidas[0]).toMatchObject({
      valor: "1000",
      unidad: "mg",
    });
  });

  it("la concentración por volumen queda por mililitro", () => {
    const a = analizarNombre("Amoxicilina susp 250 mg/5 ml x 90 ml");
    const b = analizarNombre("AMOXICILINA SUSP 50MG/ML 90ML");
    expect(a.clave).toBe(b.clave);
  });

  it("toma las dos concentraciones de una asociación", () => {
    const n = analizarNombre("Amoxicilina Clavulanico 875/125 mg x 14 comp");
    expect(n.medidas.map((m) => m.valor).sort()).toEqual(["125", "875"]);
  });

  it("expande las abreviaturas de sales", () => {
    expect(analizarNombre("Diclofenac sod 75 mg").palabras).toEqual([
      "diclofenac",
      "sodico",
    ]);
  });
});

describe("comparar el renglón de la factura con un producto", () => {
  it("tal cual, escrito distinto", () => {
    expect(
      comparar(
        "IBUPROFENO 400MG X20 COMP",
        "Ibuprofeno 400 mg comprimidos x 20",
      ),
    ).toBe("igual");
    expect(
      comparar("Amoxidal 500 mg c/16 caps", "AMOXIDAL 500MG X16 CAP"),
    ).toBe("igual");
    expect(
      comparar(
        "Levotiroxina 100 mcg x 50 comp",
        "Levotiroxina 0,1 mg x50 comp",
      ),
    ).toBe("igual");
  });

  it("lee la forma abreviada de las facturas PDF", () => {
    expect(
      comparar(
        "DICLOGESIC PLUS B12 COM.RE X10",
        "Diclogesic Plus B12 comp x 10",
      ),
    ).toBe("igual");
  });

  it("parecido: la factura abrevia o agrega el laboratorio", () => {
    expect(
      comparar("IBUPROF 400MG X20 COMP BAGO", "Ibuprofeno 400 mg x 20 comp"),
    ).toBe("parecido");
    expect(comparar("IBUPIRAC 400 X 20", "Ibupirac 400 mg x 20 comp")).toBe(
      "parecido",
    );
    expect(
      comparar(
        "IBUPROF 400MG X20 COMP BAGO",
        "Ibuprofeno 400 mg x 20 comp",
        "Bagó",
      ),
    ).toBe("parecido");
  });

  it("no propone si la factura dice algo de más que no es el laboratorio", () => {
    // "D", "LS": son otros productos de la misma marca.
    expect(comparar("ALERPRIV D COMP X 10", "Alerpriv comp x 10")).toBeNull();
    expect(
      comparar("ACULAR LS SOL OFT X 5 ML", "Acular sol oft x 5 ml"),
    ).toBeNull();
    expect(
      comparar("BIOGAIA C/VIT D GOTAS X 5 ML", "Biogaia gotas x 5 ml"),
    ).toBeNull();
  });

  it("tal cual más su propio laboratorio vincula solo", () => {
    expect(
      comparar(
        "IBUPROFENO 400MG X20 COMP BAGO",
        "Ibuprofeno 400 mg x 20 comp",
        "Bagó",
      ),
    ).toBe("igual");
  });

  it("no propone el producto de otro laboratorio", () => {
    expect(
      comparar(
        "ATORVASTATINA FABRA 10 MG COMP X 30",
        "Atorvastatina 10 mg comp x 30",
        "Richet",
      ),
    ).toBeNull();
  });

  it("no confunde una letra ni el porcentaje", () => {
    expect(comparar("AMENITE E CR X 100 G", "Amenite A cr x 100 g")).toBeNull();
    expect(
      comparar(
        "ALIVIAMAX 0.5% SOL OFT X 10 ML",
        "Aliviamax 1% sol oft x 10 ml",
      ),
    ).toBeNull();
  });

  it("no propone si sólo un lado dice la cantidad", () => {
    expect(
      comparar(
        "ARTROSTOP SUPER ALOE POUCH X 4 X 5 G",
        "Artrostop Super Aloe pouch x 5 g",
      ),
    ).toBeNull();
  });

  it("una letra sola distingue productos", () => {
    expect(comparar("ATOPIX COMP REC X 20", "Atopix L comp x 20")).toBeNull();
    expect(comparar("ATOPIX L COMP X20", "Atopix L comp x 20")).toBe("igual");
  });

  it("separa lo que viene pegado", () => {
    expect(comparar("ATENIX50MG COMP X30", "Atenix 50 mg comp x 30")).toBe(
      "igual",
    );
    expect(
      comparar(
        "BAGOVIT SOLAR POST ALOE 80% GELX350G",
        "Bagovit Solar Post Aloe 80% gel x 350 g",
      ),
    ).toBe("igual");
    expect(
      comparar(
        "BAGOVIT SOLAR POST ALOE 80% GELX200G",
        "Bagovit Solar Post Aloe 80% gel x 350 g",
      ),
    ).toBeNull();
    expect(
      comparar("AIRCOSALM HFA X 210DS", "Aircosalm HFA x 200 ds"),
    ).toBeNull();
  });

  it("la factura abrevia, el catálogo no", () => {
    expect(comparar("ALPRAZOLAM 2 MG X 60", "Alprazol 2 mg x 60")).toBeNull();
  });

  it("no propone otra concentración", () => {
    expect(
      comparar("IBUPROFENO 600MG X20 COMP", "Ibuprofeno 400 mg x 20 comp"),
    ).toBeNull();
    expect(
      comparar("Levotiroxina 50 mcg x 50", "Levotiroxina 100 mcg x 50"),
    ).toBeNull();
  });

  it("no propone otra cantidad del envase", () => {
    expect(
      comparar("IBUPROFENO 400MG X10 COMP", "Ibuprofeno 400 mg x 20 comp"),
    ).toBeNull();
    expect(
      comparar("IBUPROFENO 400MG COMP", "Ibuprofeno 400 mg x 20 comp"),
    ).toBeNull();
  });

  it("no propone otra forma", () => {
    expect(
      comparar("Ibuprofeno 400 mg x 20 caps", "Ibuprofeno 400 mg x 20 comp"),
    ).toBeNull();
  });

  it("no propone otra droga ni otra sal", () => {
    expect(
      comparar("Naproxeno 500 mg x 20", "Ibuprofeno 500 mg x 20"),
    ).toBeNull();
    expect(
      comparar(
        "Diclofenac sodico 75 mg x 15",
        "Diclofenac potasico 75 mg x 15",
      ),
    ).toBeNull();
  });

  it("no confunde una droga sola con su asociación", () => {
    expect(
      comparar(
        "Amoxicilina clavulanico 875/125 x 14",
        "Amoxicilina 875 mg x 14 comp",
      ),
    ).toBeNull();
    expect(
      comparar(
        "Amoxicilina 875 mg x 14",
        "Amoxicilina Clavulanico 875/125 mg x 14",
      ),
    ).toBeNull();
  });

  it("sin concentración ni cantidad en el producto no adivina", () => {
    expect(comparar("Ibuprofeno 400 mg x 20", "Ibuprofeno")).toBeNull();
  });

  it("una abreviatura corta no alcanza", () => {
    expect(comparar("IBU 400 X 20", "Ibuprofeno 400 mg x 20")).toBeNull();
  });
});

describe("elegir entre los productos del catálogo", () => {
  const catalogo = (nombres: string[]) =>
    nombres.map((nombre) => ({ item: nombre, nombre: analizarNombre(nombre) }));
  const factura = (n: string): NombreAnalizado => analizarNombre(n);

  it("vincula el que es tal cual entre varias presentaciones", () => {
    expect(
      elegir(
        factura("IBUPROFENO 400MG X20 COMP"),
        catalogo([
          "Ibuprofeno 400 mg x 10 comp",
          "Ibuprofeno 400 mg x 20 comp",
          "Ibuprofeno 600 mg x 20 comp",
        ]),
      ),
    ).toEqual({ tipo: "igual", item: "Ibuprofeno 400 mg x 20 comp" });
  });

  it("propone el parecido que gana claro", () => {
    expect(
      elegir(
        factura("IBUPROF 400MG X20 COMP BAGO"),
        catalogo([
          "Ibuprofeno 400 mg x 20 comp",
          "Ibuprofeno 400 mg x 10 comp",
        ]),
        laboratorios,
      ),
    ).toEqual({ tipo: "parecido", item: "Ibuprofeno 400 mg x 20 comp" });
  });

  it("si dos quedan empatados no propone ninguno", () => {
    expect(
      elegir(
        factura("IBUPROFENO 400MG X20 COMP"),
        catalogo(["Ibuprofeno 400 mg x 20", "IBUPROFENO 400MG X20"]),
      ),
    ).toEqual({ tipo: "varios" });
  });

  it("no propone el genérico si la factura nombra una variante", () => {
    expect(
      elegir(
        factura("BIFORT- FRUT 50 MG COMP MAST X 2"),
        catalogo([
          "BIFORT 50 mg comp.rec.x 2",
          "BIFORT-FRUTILLA 50 mg comp.mast.x 2",
        ]),
        laboratorios,
      ),
    ).toBeNull();
  });

  it("sin nada preciso devuelve null", () => {
    expect(
      elegir(
        factura("PARACETAMOL 500 X 20"),
        catalogo(["Ibuprofeno 400 mg x 20 comp"]),
      ),
    ).toBeNull();
  });
});

describe("remitos y presupuestos con el laboratorio al final (SISTEMA-137)", () => {
  it("separa el laboratorio del final y descarta códigos, blísteres y miles", () => {
    const n = analizarNombre("IBUPROFENO 600MG X90COMP (9BLIST) -SAVANT");
    expect(n.sufijo).toEqual(["savant"]);
    expect(n.medidas.map((m) => `${m.valor}${m.unidad}`)).toEqual(["600mg"]);
    expect(n.cantidad).toBe(90);
    expect(analizarNombre("PARACETAMOL 1G X 10COMP -VENT 3").medidas).toEqual([
      { valor: "1000", unidad: "mg", crudo: "1" },
    ]);
    expect(
      analizarNombre("ALGABO VAIS REPELENTE SPRAY X200ML -5952").medidas,
    ).toHaveLength(1);
    expect(
      analizarNombre("PENICILINA 1.500.000UI X 12COMP").medidas[0]!.valor,
    ).toBe("1500000");
    // Pegado al nombre es parte del producto, no el laboratorio.
    expect(analizarNombre("ALLEGRA-D 60MG X10 COMP").sufijo).toBeUndefined();
  });

  it("el laboratorio cortado al final es el del producto", () => {
    const producto = "OMEPRAZOL KILAB 20 mg cáps.x 14";
    expect(comparar("OMEPRAZOL 20MG X14 CAPS -KILAB", producto, "Kilab")).toBe(
      "igual",
    );
    expect(
      comparar(
        "FABOGESIC 600MG X 50CAPS -SAVA",
        "FABOGESIC 600 mg caps.x 50",
        "Savant Consumer",
      ),
    ).toBe("igual");
    expect(
      comparar(
        "FABOGESIC 600MG X 50CAPS -SAVAT",
        "FABOGESIC 600 mg caps.x 50",
        "Savant Consumer",
      ),
    ).toBe("igual");
    // Otro laboratorio es otro producto.
    expect(
      comparar(
        "FABOGESIC 600MG X 50CAPS -BAGO",
        "FABOGESIC 600 mg caps.x 50",
        "Savant Consumer",
      ),
    ).toBeNull();
  });

  it("la droga del producto junto a la marca lo confirma", () => {
    const factura = analizarNombre("IBUPROFENO FABOGESIC 600MG X 50CAPS -SAVA");
    const producto = {
      ...analizarNombre("FABOGESIC 600 mg caps.x 50"),
      laboratorio: ["savant", "consumer"],
    };
    expect(compararNombres(factura, producto, laboratorios)).toBeNull();
    expect(
      compararNombres(
        factura,
        { ...producto, droga: ["ibuprofeno"] },
        laboratorios,
      ),
    ).toBe("igual");
    // Otra droga, no.
    expect(
      compararNombres(
        analizarNombre("DICLOFENAC FABOGESIC 600MG X 50CAPS -SAVA"),
        { ...producto, droga: ["ibuprofeno"] },
        laboratorios,
      ),
    ).toBeNull();
  });
});

describe("lo que cada droguería escribe distinto (SISTEMA-158)", () => {
  it("el armado en blísteres no es un número del producto", () => {
    const clave = analizarNombre("AMOXICILINA 500MG X 80COMP").clave;
    for (const nombre of [
      "AMOXICILINA 500MG X 80COMP (X10BLIST)",
      "AMOXICILINA 500MG X 80COMP X10 BLIST",
      "AMOXICILINA 500MG X 80COMP (10 BLISTERS)",
      "AMOXICILINA 500MG X 80COMP X 10 BLISTER",
    ])
      expect(analizarNombre(nombre).clave).toBe(clave);
    // Pegado a otro número es la caja: 10 blísteres de 10.
    expect(analizarNombre("IBUPROFENO 400 X10X10 BLISTER").medidas).not.toEqual(
      [],
    );
  });

  it("el laboratorio del final, con guion pegado, número o punto", () => {
    expect(analizarNombre("DICLOFENAC 100 MG X 15 CAPS- VENT 3")).toMatchObject(
      {
        palabras: ["diclofenac", "vent"],
        medidas: [{ valor: "100", unidad: "mg" }],
        cantidad: 15,
        forma: "capsula",
        sufijo: ["vent"],
      },
    );
    expect(
      analizarNombre("AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT.").sufijo,
    ).toEqual(["savant"]);
    // Sin espacio de ningún lado es parte del nombre.
    expect(analizarNombre("ALLEGRA-D X 10 COMP").sufijo).toBeUndefined();
    // Un código del proveedor al final, aunque tenga punto.
    expect(analizarNombre("ALCOHOL X250ML-4810.").palabras).toEqual([
      "alcohol",
    ]);
  });

  it("la cantidad repetida en el nombre y la presentación es una sola", () => {
    expect(
      analizarNombre("AMOXICILINA 500MG X 80COMP Caja x 80 comprimidos").clave,
    ).toBe(analizarNombre("AMOXICILINA 500MG X 80COMP").clave);
    // Otra cantidad sigue siendo otra medida: no es el mismo envase.
    expect(analizarNombre("IBUPROFENO 400 X 20 X 12.5").medidas).toHaveLength(
      2,
    );
  });

  it("entiende más formas abreviadas", () => {
    expect(analizarNombre("ATENOLOL 50 MG X 30 CMP").forma).toBe("comprimido");
    expect(analizarNombre("OMEPRAZOL 20 X 14 CAPSUL").forma).toBe("capsula");
    expect(analizarNombre("CEFTRIAXONA 1 G X 1 VIAL").forma).toBe("vial");
    expect(analizarNombre("ENOXAPARINA 40 MG X 2 JGA").forma).toBe("jeringa");
    expect(analizarNombre("SALBUTAMOL INH 200 DS").forma).toBe("inhalador");
  });

  it("sabe si la factura nombra el laboratorio", () => {
    const savant = ["savant", "pharm"];
    expect(
      nombraLaboratorio(
        analizarNombre("AMOXICILINA 500 X 80 -SAVANT."),
        savant,
      ),
    ).toBe(true);
    expect(
      nombraLaboratorio(analizarNombre("AMOXICILINA 500 X 80 -SAVA"), savant),
    ).toBe(true);
    expect(
      nombraLaboratorio(analizarNombre("AMOXICILINA 500 X 80 -BAGO"), savant),
    ).toBe(false);
    // "Pharm" solo no es Savant.
    expect(
      nombraLaboratorio(analizarNombre("AMOXICILINA 500 X 80 PHARM"), savant),
    ).toBe(false);
  });

  it("la droga sin la sal, para el genérico", () => {
    expect(drogaParaReconocer("diclofenac sódico")).toBe("diclofenac");
    expect(drogaParaReconocer("amoxicilina,clavulánico,ácido")).toBe(
      "amoxicilina clavulanico",
    );
    expect(drogaParaReconocer("diclofenac potásico+paracetamol")).toBe(
      "diclofenac paracetamol",
    );
  });
});
