import {
  candidatosDe,
  elegirConDosModelos,
  votar,
  modelosParaCompras,
  type Eleccion,
  distancia,
  leerEleccion,
  mensajeParaIa,
  palabrasParecidas,
  prepararProductos,
  sinContradicciones,
  analizarParaIa,
} from "./reconocer-con-ia";
import type { ProductoParaReconocer } from "./reconocer-productos";

const catalogo: ProductoParaReconocer[] = [
  {
    id: "actron600",
    nombres: ["ACTRON 600 RAPIDA ACCION cáps.gelatina blanda x20"],
    codigos: [],
    laboratorio: "Bayer Consumer",
  },
  {
    id: "actronMujer",
    nombres: ["ACTRON MUJER RAPIDA ACCION 400 mg cáps.x 10"],
    codigos: [],
    laboratorio: "Bayer Consumer",
  },
  {
    id: "atenololGador",
    nombres: ["ATENOLOL GADOR 50 mg comp.x 60"],
    codigos: [],
    laboratorio: "Gador",
  },
  {
    id: "amoxicler",
    nombres: ["AMOXICLER 500 comp.x 21"],
    codigos: [],
    laboratorio: "Monserrat",
  },
  {
    id: "amoxidal",
    nombres: ["AMOXIDAL ped.250 mg susp.x 90 ml"],
    codigos: [],
    laboratorio: "Roemmers",
  },
  {
    id: "amoxiDuo",
    nombres: ["AMOXI DUO MAR 875 mg comp. x 14"],
    codigos: [],
    laboratorio: "Mar",
  },
  {
    id: "amoxiClavRichet",
    nombres: ["AMOXICILINA CLAVULANICO 7:1 RICHET 875/125 mg comp.x 14"],
    codigos: [],
    laboratorio: "Richet",
  },
];
const productos = prepararProductos(catalogo);
const laboratorios = new Set([
  "bayer",
  "gador",
  "monserrat",
  "roemmers",
  "richet",
  "elea",
  "mar",
]);
const candidatos = (nombre: string) =>
  candidatosDe(nombre, productos, laboratorios).map((c) => c.id);

describe("reconocer con IA: los candidatos (SISTEMA-137)", () => {
  it("encuentra el mismo producto abreviado o mal escrito", () => {
    expect(candidatos("ACTRON RAP.ACC.600MG CAP.BL.X20")).toEqual([
      "actron600",
    ]);
    expect(candidatos("ACTRON 600 CAPS BLANDAS X 20")).toEqual(["actron600"]);
    expect(candidatos("AMOXICILER 500 X 21")).toEqual(["amoxicler"]);
    expect(candidatos("AMOXI CLAVUL RICHET 875/125 X14")).toEqual([
      "amoxiClavRichet",
    ]);
    expect(candidatos("AMOXIDAL PED 250MG/5ML SUSP 90ML")).toEqual([
      "amoxidal",
    ]);
  });

  it("no propone otra concentración, otra cantidad ni otra forma", () => {
    expect(candidatos("ACTRON 400 CAPS X 20")).toEqual([]);
    expect(candidatos("ACTRON 600 CAPS X 10")).toEqual([]);
    expect(candidatos("AMOXICLER 500 SUSP X 21")).toEqual([]);
    expect(candidatos("AMOXIDAL PED 500MG/5ML SUSP 90ML")).toEqual([]);
  });

  it("otra variante (DUO, PLUS, MUJER, PED) es otro producto", () => {
    expect(candidatos("AMOXIDAL DUO 250 SUSP X 90")).toEqual([]);
    expect(candidatos("ACTRON PLUS 600 CAPS X 20")).toEqual([]);
    expect(candidatos("AMOXIDAL 250 SUSP X 90 ML")).toEqual([]);
    expect(candidatos("AMOXIDAL PEDIATRICO 250 SUSP X 90")).toEqual([
      "amoxidal",
    ]);
    expect(candidatos("ACTRON MUJER 400 X 10")).toEqual(["actronMujer"]);
    // Pegada a la marca: "AMOXIDUO" es "AMOXI DUO".
    expect(candidatos("AMOXIDUO MAR 875MG COMP X14")).toEqual(["amoxiDuo"]);
    expect(candidatos("AMOXI 875MG COMP X14 -MAR")).toEqual([]);
  });

  it("sin números en la factura no hay cómo saber la presentación", () => {
    expect(candidatos("ACTRON RAPIDA ACCION")).toEqual([]);
  });

  it("un genérico necesita su laboratorio en la factura", () => {
    expect(candidatos("ATENOLOL 50 MG X 60")).toEqual([]);
    expect(candidatos("ATENOLOL GA 50 X 60 COMP")).toEqual(["atenololGador"]);
    expect(candidatos("ATENOLOL 50 X 60 COMP -GADOR")).toEqual([
      "atenololGador",
    ]);
  });

  it("otro laboratorio en la factura es otro producto", () => {
    expect(candidatos("ATENOLOL ELEA 50 X 60")).toEqual([]);
  });

  it("no alcanza con compartir sólo el laboratorio", () => {
    expect(candidatos("IBUPROFENO GADOR 50 X 60")).toEqual([]);
  });
});

describe("reconocer con IA: palabras y números", () => {
  it("distancia de edición con tope", () => {
    expect(distancia("amoxicler", "amoxiciler", 2)).toBe(1);
    expect(distancia("ibuprofeno", "paracetamol", 2)).toBe(3);
  });

  it("palabras parecidas: abreviadas o con un error de tipeo", () => {
    expect(palabrasParecidas("amox", "amoxicilina")).toBe(true);
    expect(palabrasParecidas("ibuprofeno", "ibuprofenno")).toBe(true);
    // Cortas y distintas: no ("aspen" y "aspid" son otras).
    expect(palabrasParecidas("aspen", "aspid")).toBe(false);
    expect(palabrasParecidas("ibu", "ibuprofeno")).toBe(false);
  });

  it("1 g es 1000 mg y 250 mg/5 ml es la dosis de 250 mg", () => {
    expect(
      sinContradicciones(
        analizarParaIa("AMOXICILINA 1000 MG X 8"),
        analizarParaIa("AMOXICILINA 1 g comp.x 8"),
      ),
    ).toBe(true);
    expect(
      sinContradicciones(
        analizarParaIa("AMOXIDAL 250MG/5ML X 90ML"),
        analizarParaIa("AMOXIDAL 250 mg susp.x 90 ml"),
      ),
    ).toBe(true);
  });
});

describe("reconocer con IA: la respuesta", () => {
  const renglones = [
    {
      rowNumber: 7,
      name: "ACTRON 600 CAPS X 20",
      candidatos: productos.filter((p) => p.id === "actron600"),
    },
    {
      rowNumber: 9,
      name: "AMOXICILER 500 X 21",
      candidatos: productos.filter((p) => p.id === "amoxicler"),
    },
  ];

  it("numera los candidatos sin repetir en todo el pedido", () => {
    const mensaje = mensajeParaIa(renglones);
    expect(mensaje).toContain("Renglón 1: ACTRON 600 CAPS X 20");
    expect(mensaje).toContain(
      "P1: ACTRON 600 RAPIDA ACCION cáps.gelatina blanda x20; laboratorio: Bayer Consumer",
    );
    expect(mensaje).toContain("Renglón 2: AMOXICILER 500 X 21");
    expect(mensaje).toContain("P2: AMOXICLER 500 comp.x 21");
  });

  it("lee lo elegido y los null", () => {
    const elegidos = leerEleccion(
      {
        renglones: [
          { renglon: 1, producto: "P1" },
          { renglon: 2, producto: null },
        ],
      },
      renglones,
    );
    expect(elegidos && [...elegidos]).toEqual([
      [7, "actron600"],
      [9, null],
    ]);
  });

  it("si inventa un candidato o uno de otro renglón, no se le cree nada", () => {
    for (const producto of ["P3", "P2"])
      expect(
        leerEleccion(
          {
            renglones: [
              { renglon: 1, producto },
              { renglon: 2, producto: "P2" },
            ],
          },
          renglones,
        ),
      ).toBeNull();
    expect(
      leerEleccion({ renglones: [{ renglon: 5, producto: null }] }, renglones),
    ).toBeNull();
    expect(leerEleccion("cualquier cosa", renglones)).toBeNull();
  });

  it("si contesta dos veces el mismo renglón distinto, no sirve", () => {
    expect(
      leerEleccion(
        {
          renglones: [
            { renglon: 1, producto: "P1" },
            { renglon: 1, producto: null },
          ],
        },
        renglones,
      ),
    ).toBeNull();
  });
});

describe("reconocer con IA: doble control", () => {
  const eleccion = (...pares: [number, string | null][]): Eleccion =>
    new Map(pares);

  it("va lo que eligieron dos igual y nadie eligió distinto", () => {
    const resultado = votar([
      eleccion([1, "a"], [2, "b"], [3, "c"], [4, null]),
      eleccion([1, "a"], [2, "otro"], [3, null], [4, null]),
      eleccion([1, null], [2, "b"], [3, "c"], [4, "d"]),
    ]);
    // 1: dos "a" y un null. 2: dos "b" pero uno eligió otro. 3: dos "c".
    // 4: uno solo.
    expect([...resultado]).toEqual([
      [1, "a"],
      [3, "c"],
    ]);
  });

  it("pregunta a tres modelos distintos y, si uno no sirve, al próximo", async () => {
    const preguntados: string[] = [];
    const respuestas: Record<string, Eleccion | null> = {
      inventa: null,
      todoNull: eleccion([1, null], [2, null]),
      grande: eleccion([1, "a"], [2, "b"]),
      otro: eleccion([1, "a"], [2, null]),
    };
    const resultado = await elegirConDosModelos(
      ["inventa", "todoNull", "grande", "grande", "otro"].map((modelo) => ({
        modelo,
      })),
      async ({ modelo }) => {
        preguntados.push(modelo);
        return respuestas[modelo] ?? null;
      },
    );
    expect(preguntados.sort()).toEqual([
      "grande",
      "inventa",
      "otro",
      "todoNull",
    ]);
    expect([...resultado]).toEqual([[1, "a"]]);
  });

  it("con una sola respuesta que sirve no propone nada", async () => {
    const resultado = await elegirConDosModelos(
      [{ modelo: "uno" }, { modelo: "dos" }],
      async ({ modelo }) => {
        if (modelo === "dos") throw new Error("se cayó");
        return eleccion([1, "a"]);
      },
    );
    expect(resultado.size).toBe(0);
  });

  it("en compras no se le pregunta a Z.ai: Groq y Gemini, en orden", () => {
    const de = (url: string, modelo: string) => ({
      servicio: { url },
      modelo,
    });
    expect(
      modelosParaCompras([
        de("https://api.z.ai/api/paas/v4", "glm-4.6v-flash"),
        de("https://api.groq.com/openai/v1", "openai/gpt-oss-120b"),
        de("https://api.groq.com/openai/v1", "openai/gpt-oss-20b"),
        de(
          "https://generativelanguage.googleapis.com/v1beta/openai",
          "gemini-3.1-flash-lite",
        ),
        de("no es una url", "roto"),
      ]).map((m) => m.modelo),
    ).toEqual([
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "gemini-3.1-flash-lite",
    ]);
  });

  it("con un solo modelo configurado vale lo suyo", async () => {
    const resultado = await elegirConDosModelos([{ modelo: "uno" }], async () =>
      eleccion([1, "a"], [2, null]),
    );
    expect([...resultado]).toEqual([[1, "a"]]);
  });
});
