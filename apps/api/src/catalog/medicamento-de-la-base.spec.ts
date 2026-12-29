import {
  buscarEnLaBase,
  prepararBase,
  type ItemDeLaBase,
} from "./medicamento-de-la-base";

const item = (
  name: string,
  presentation: string,
  guideKey: string,
  mas: Partial<ItemDeLaBase> = {},
): ItemDeLaBase => ({
  name,
  presentation,
  guideKey,
  laboratory: "",
  activeIngredient: guideKey,
  doseText: "",
  saleCondition: "Venta Bajo Receta",
  therapeuticAction: "Analgésico",
  ...mas,
});
const libre = (therapeuticAction: string) => ({
  saleCondition: "Venta Libre",
  therapeuticAction,
});

const base = prepararBase([
  item("TAFIROL", "comp.x 30", "paracetamol", libre("Analgésico Antifebril")),
  item("TAFIROL 1 G", "1 g comp.x 16", "paracetamol"),
  item("TAFIROL FLEX", "comp.x 10", "paracetamol+clorzoxazona"),
  item("IBUPIRAC 600 CAPSULA BLANDA", "600 mg cáps.x 50", "ibuprofeno"),
  item("LOTRIAL", "10 mg comp.x 30", "enalapril", { laboratory: "Roemmers" }),
  item("LOTRIAL D", "10/25 mg comp.x 30", "enalapril+hidroclorot."),
  item("ALERPRIV", "jbe.x 60 ml", "loratadina"),
  item("DIOXAFLEX", "100 mg cáps.x 15", "diclofenac", { laboratory: "Vent 3" }),
  item("EMPECID", "1% cr.x 20 g", "clotrimazol"),
  item("DEPAKENE", "250 mg cáps.x 50", "valproico,ac."),
  item("NOVENO", "500 UI vial x 1", "factor viii"),
  item("FACTOR VIII GRIFOLS", "500 UI vial x 1", "factor viii"),
  item("ACTRON", "400 mg cáps.x 10", "ibuprofeno"),
  item("ACTRON MUJER RAPIDA ACCION", "400 mg cáps.x 10", "ibuprofeno"),
  item("ACTRON FLEX", "400 mg cáps.x 10", "ibuprofeno+clorzoxazona"),
  item("FABAMOX", "500 mg comp.x 80", "amoxicilina", {
    laboratory: "Savant Generic",
  }),
  item("CATAFLAM", "50 mg comp.x 20", "diclofenac potasico"),
  item("VOLTAREN", "50 mg comp.x 20", "diclofenac sodico"),
  item("SIN DROGA", "comp.x 60", "", { activeIngredient: "dipirona" }),
  item(
    "SANCOR BEBE 1",
    "brick x 200 ml",
    "form.etapa 1",
    libre("Fórmula de inicio"),
  ),
  item("TEATRICAL", "cr.x 100 g", "humectantes", libre("Dermatocosméticos")),
  item("GLUTA MAX", "cáps.x 60", "glutamina", libre("Suplemento dietario")),
  item("UREADIN", "10% cr.x 50 g", "urea", libre("Humectante")),
]);
const droga = (nombre: string) =>
  buscarEnLaBase(nombre, base)?.activeIngredient ?? null;

describe("medicamento de la base por el nombre (SISTEMA-221)", () => {
  it.each([
    ["TAFIROL 500 X 30 COMP", "Paracetamol"],
    ["Tafirol x 10", "Paracetamol"],
    ["IBUPIRAC 600", "Ibuprofeno"],
    ["LOTRIAL 10 X 30 - ROEMMERS", "Enalapril"],
    ["ENALAPRIL 10 X 30", "Enalapril"],
    ["ENALAPRIL 10 + HIDROCLOROTIAZIDA 25 X 30", "Enalapril + hidroclorot."],
    ["LORATADINA JARABE", "Loratadina"],
    ["LORATAD 10 X 10", "Loratadina"],
    ["VENT 3 DICLOFENAC 100", "Diclofenac"],
    ["CREMA CLOTRIMAZOL 1%", "Clotrimazol"],
    ["ACIDO VALPROICO 250 X 50", "Ácido valproico"],
    // Como los escriben las droguerías.
    ["AMOXI 500 X 80COMP (X10BLIST) -SAVANT.", "Amoxicilina"],
    ["AMOXICILINA 500 (X10BLIST) -SAVA", "Amoxicilina"],
    ["AMOXICILINA 500 X 80 -SAVAT", "Amoxicilina"],
    ["DICLO 100 MG X 15 CAPS", "Diclofenac"],
    ["IBUPROFENO ACTRON 400MG X 10CAPS", "Ibuprofeno"],
    ["ACTRON MUJER 400 X 10", "Ibuprofeno"],
    ["ACTRON RAP.ACC.400MG CAP.BL.X20", "Ibuprofeno"],
    // Sódico o potásico: no se sabe, va sin la sal.
    ["DICLOFENAC 50 X 20", "Diclofenac"],
  ])("reconoce %s", (nombre, esperada) => {
    expect(droga(nombre)).toBe(esperada);
  });

  it("completa la dosis y la forma", () => {
    expect(buscarEnLaBase("LOTRIAL 10 X 30 COMP", base)).toMatchObject({
      concentration: "10 mg",
      pharmaceuticalForm: "Comprimidos",
    });
    // Los gramos de la crema son el pomo, no la dosis.
    expect(buscarEnLaBase("CLOTRIMAZOL CREMA X 20 G", base)).toMatchObject({
      concentration: "",
      pharmaceuticalForm: "Crema",
    });
  });

  it("si la marca es toda de remedios, es un medicamento aunque no se sepa la droga", () => {
    expect(droga("ACTRON PLUS 600 CAPS X 20")).toBe("");
    // No es el VIII, que es el que está en la base.
    expect(droga("FACTOR IX 500 UI VIAL")).toBe("");
  });

  it("una marca con receta sin droga en la base igual es un medicamento", () => {
    expect(droga("SIN DROGA X 60 COMP")).toBe("");
  });

  it.each([
    "SANCOR BEBE 1 BRICK X 200 ML",
    "TEATRICAL CREMA X 100 G",
    "GLUTA MAX CAPS X 60",
    "GLUTAMINA X 300 G",
    "UREA 10% CREMA X 50 G",
    "TAFIROL",
    "TAFIROL PEINE X 30",
    "LIDOCAINA 2% C/EPI X 20 ML",
    "PANTENE SHAMPOO 400 ML",
    "ALGODON X 200 G",
    "BODY ROSA TALLE 2",
  ])("no marca %s", (nombre) => {
    expect(droga(nombre)).toBeNull();
  });
});
