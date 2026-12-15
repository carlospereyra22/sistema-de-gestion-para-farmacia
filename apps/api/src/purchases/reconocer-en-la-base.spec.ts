import {
  candidatosEnLaBase,
  palabrasParaConsultar,
  prepararMedicamentos,
  sinBlisteres,
  type MedicamentoDeLaBase,
} from "./reconocer-en-la-base";

/** Medicamentos tal como están en la base (copiados de la base local). */
const BASE: MedicamentoDeLaBase[] = [
  {
    id: "fabamox-80",
    name: "FABAMOX",
    presentation: "500 mg comp.x 80",
    laboratory: "Savant Generic",
    activeIngredient: "amoxicilina",
  },
  {
    id: "fabamox-susp",
    name: "FABAMOX",
    presentation: "500 mg/5 ml susp.x 90 ml",
    laboratory: "Savant Generic",
    activeIngredient: "amoxicilina",
  },
  {
    id: "amoxidal-80",
    name: "AMOXIDAL",
    presentation: "500 mg comp.x 80",
    laboratory: "Roemmers",
    activeIngredient: "amoxicilina",
  },
  {
    id: "super-o-36-30",
    name: "SUPER-O 36",
    presentation: "5 mg comp.rec.x 30",
    laboratory: "Biotenk",
    activeIngredient: "",
  },
  {
    id: "super-o-36-20mg",
    name: "SUPER-O 36",
    presentation: "20 mg comp.rec.x 4",
    laboratory: "Biotenk",
    activeIngredient: "",
  },
  {
    id: "super-o-50",
    name: "SUPER-O",
    presentation: "50 mg comp.rec.x 20",
    laboratory: "Biotenk",
    activeIngredient: "",
  },
  {
    id: "norviken-100-30",
    name: "NORVIKEN 100 VENT-3",
    presentation: "100mg cáps.lib.prol.x 30",
    laboratory: "Vent 3",
    activeIngredient: "diclofenac sódico",
  },
];
const LABORATORIOS = new Set([
  "savant",
  "generic",
  "roemmers",
  "biotenk",
  "vent",
]);
const preparados = prepararMedicamentos(BASE);
const ids = (nombre: string) =>
  candidatosEnLaBase(nombre, preparados, LABORATORIOS).map((c) => c.id);

describe("sugerir el medicamento de la base (SISTEMA-157)", () => {
  it("encuentra la misma marca con la misma presentación", () => {
    expect(ids("SUPER-O 36 5MG X 30COMP -BIOTENK")).toEqual(["super-o-36-30"]);
  });

  it("por la droga, si la factura dice el laboratorio", () => {
    expect(ids("AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT.")).toEqual([
      "fabamox-80",
    ]);
  });

  it("por la droga sin laboratorio no sugiere: podría ser de cualquiera", () => {
    expect(ids("AMOXICILINA 500MG X 80COMP")).toEqual([]);
  });

  it("con otra cantidad en el envase no sugiere", () => {
    expect(ids("DICLOFENAC 100 MG X 15 CAPS- VENT 3")).toEqual([]);
  });

  it("el armado en blísteres no es un número del producto", () => {
    expect(sinBlisteres("AMOXI 500 X 80COMP (X10BLIST) -SAVANT.")).not.toMatch(
      /10/,
    );
    expect(sinBlisteres("IBU 400 X 30 COMP X10 BLISTERS")).not.toMatch(/10/);
    // La caja de 100 en blísteres de 10 no pasa a ser el blíster x 10.
    expect(sinBlisteres("BUSCAPINA DUO COM.RE X10X10 BLISTER")).toContain(
      "X10X10",
    );
  });

  it("una bonificación no es un medicamento", () => {
    expect(ids("BONIFICACION")).toEqual([]);
  });

  it("busca en la base por la marca o la droga, sin el laboratorio ni números", () => {
    expect(
      palabrasParaConsultar(
        "AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT.",
        LABORATORIOS,
      ),
    ).toContain("amoxicilina");
    expect(
      palabrasParaConsultar("SUPER-O 36 5MG X 30COMP -BIOTENK", LABORATORIOS),
    ).not.toContain("biotenk");
  });
});
