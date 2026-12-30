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
  // Acciones que contienen una palabra de lo que no es remedio (SISTEMA-222).
  item("DBI AP METFORMINA", "850 mg comp.rec.x 60", "metformina", {
    therapeuticAction: "Hipoglucemiante oral",
  }),
  item("ISLOTIN", "850 mg comp.x 60", "metformina", {
    therapeuticAction: "Hipoglucemiante oral",
  }),
  item("LANTUS", "100 UI/ml vial x 10 ml", "insulina glargina", {
    therapeuticAction: "Hipoglucemiante",
  }),
  item("GLUCAGEN", "1 mg iny.x 1", "glucagon", {
    therapeuticAction: "Hiperglucemiante",
  }),
  item("NIMODILAT PLUS", "30/100 mg comp.x 30", "nimodipina+citicolina", {
    therapeuticAction: "Reactivador cerebrovascular",
  }),
  item("MAGNUS", "50 mg comp.rec.x 20", "sildenafil"),
  item("LANX", "25 mg comp.x 30", "espironolactona"),
  item("LANX EP 25 MG", "25 mg comp.x 30", "eplerenona"),
  item(
    "BAYASPIRINA C LIMON 240 MG VIT.C",
    "comp.eferv.x 10",
    "aspirina+cafeina",
  ),
  item("CIPROLIP", "100 mg comp.x 30", "ciprofibrato"),
  item("LOGICAL", "400 mg comp.x 60", "magnesio,valproato"),
  item("RAPILAX", "gts.x 20 ml", "sodio,picosulfato"),
  item("ROVARTAL", "10 mg comp.x 30", "rosuvastatina"),
  item("NIZORAL", "200 mg comp.x 10", "ketoconazol"),
  ...Array.from({ length: 10 }, (_, i) =>
    item(`KETO ${i}`, "200 mg comp.x 10", "ketoconazol"),
  ),
  item("NIZORAL SHAMPOO", "shamp.x 100 ml", "ketoconazol", libre("Anticaspa")),
  item("MAGNUS 36", "20 mg comp.rec.x 10", "tadalafilo"),
  item("ACCU CHEK", "tiras x 50", "tiras reactivas", {
    therapeuticAction: "Control glucosa",
  }),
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
    ["METFORMINA 850 X 60 COMP", "Metformina"],
    ["ISLOTIN 850 X 60", "Metformina"],
    ["MAGNUS 50 COMP.REC.X 20", "Sildenafil"],
    ["MAGNUS 50 X 20 COMP", "Sildenafil"],
    ["LANX 25 X 30 COMP", "Espironolactona"],
    ["CIPROFIBRATO 100 X 30", "Ciprofibrato"],
    ["LOGICAL 400 MG X 60 COMP", "Magnesio valproato"],
    ["ROSUVASTATINA CALCIO 10 X 30", "Rosuvastatina"],
    ["PICOSULFATO DE SODIO GOTAS X 20 ML", "Sodio picosulfato"],
    ["KETOCONAZOL 200 X 10", "Ketoconazol"],
    ["BAYASPIRINA C LIMON 240 MG VIT.C X 10", "Aspirina + cafeina"],
    ["LANX EP 25 COMP X 30", "Eplerenona"],
    ["MAGNUS 20 MG COMP X 10", "Tadalafilo"],
    ["DBI AP METFORMINA 850 X 60", "Metformina"],
    ["LANTUS 100 UI/ML VIAL X 10 ML", "Insulina glargina"],
    ["GLUCAGEN 1 MG INY", "Glucagon"],
    ["NIMODILAT PLUS 30/100 X 30 COMP", "Nimodipina + citicolina"],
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
    "ACCU CHEK TIRAS X 50",
    "CALCIO 500 X 30",
    "CLORURO DE MAGNESIO X 100 G",
    "BICARBONATO DE SODIO X 100 G",
    "GASA 10 X 10",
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
