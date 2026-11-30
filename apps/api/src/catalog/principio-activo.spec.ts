import {
  clavesDeLaDroga,
  drogaDe,
  iniciosDeBusqueda,
  indexarClaves,
  mismaDroga,
  salesCompatibles,
} from "./principio-activo";

// Claves tal como las escribe el padrón.
const indice = indexarClaves([
  "ketorolac",
  "ketorolac trometamina",
  "ketoprofeno",
  "atorvastatin",
  "atorvastatin+ezetimibe",
  "diclofenac",
  "diclofenac sodico",
  "diclofenac potasico",
  "diclofenac+pridinol",
  "amoxicilina",
  "amoxicilina+clavulanico,ac.",
  "acetilsalicilico,ac.",
  "dipirona",
  "paracetamol",
  "metformina",
  "losartan+hidroclorot.",
  "hioscina,n-butilbr.",
  "hierro,sulfato",
  "insulina glargina",
  "insulina lispro",
]);

describe("principio activo cargado a mano y padrón (SISTEMA-128)", () => {
  it.each([
    ["Ketorolaco", "ketorolac"],
    ["Atorvastatina", "atorvastatin"],
    ["Diclofenaco", "diclofenac"],
    ["Diclofenaco sódico", "diclofenac sodico"],
    ["Amoxicilina + ácido clavulánico", "amoxicilina+clavulanico,ac."],
    ["Ácido acetilsalicílico", "acetilsalicilico,ac."],
    ["Aspirina", "acetilsalicilico,ac."],
    ["Metamizol", "dipirona"],
    ["Acetaminofeno", "paracetamol"],
    ["Metformina clorhidrato", "metformina"],
    ["Losartán + hidroclorotiazida", "losartan+hidroclorot."],
    ["Butilbromuro de hioscina", "hioscina,n-butilbr."],
    ["Sulfato ferroso", "hierro,sulfato"],
    ["Insulina glargina", "insulina glargina"],
  ])("%s encuentra %s primero", (cargado, clave) => {
    expect(clavesDeLaDroga(cargado, indice)[0]).toBe(clave);
  });

  it("no mezcla drogas parecidas ni combinaciones", () => {
    expect(clavesDeLaDroga("Ketorolaco", indice)).toEqual([
      "ketorolac",
      "ketorolac trometamina",
    ]);
    expect(clavesDeLaDroga("Ketoprofeno", indice)).toEqual(["ketoprofeno"]);
    expect(clavesDeLaDroga("Diclofenaco", indice)).not.toContain(
      "diclofenac+pridinol",
    );
    expect(clavesDeLaDroga("Insulina lispro", indice)).toEqual([
      "insulina lispro",
    ]);
    expect(clavesDeLaDroga("Droga inexistente", indice)).toEqual([]);
  });

  it("sales distintas no son compatibles; sin sal de un lado sí", () => {
    const sodico = drogaDe("diclofenac sodico");
    const potasico = drogaDe("Diclofenaco potásico");
    const sinSal = drogaDe("Diclofenaco");
    expect(mismaDroga(sodico, potasico)).toBe(true);
    expect(salesCompatibles(sodico, potasico)).toBe(false);
    expect(salesCompatibles(sodico, sinSal)).toBe(true);
  });

  it("arma pedazos con y sin tilde y de los sinónimos para filtrar", () => {
    const inicios = iniciosDeBusqueda(["dipirona"]);
    expect(inicios).toContain("dipi");
    expect(inicios).toContain("meta");
    expect(iniciosDeBusqueda(["clavulanico,ac."])).toContain("clav");
    expect(iniciosDeBusqueda(["omeprazol"])).toContain("ómep");
  });
});
