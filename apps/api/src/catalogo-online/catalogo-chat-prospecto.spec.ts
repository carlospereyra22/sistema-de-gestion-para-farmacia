import { interpretarPorReglas } from "./catalogo-chat-asistente";
import {
  queEntreEnElMensaje,
  resumido,
  textoDelProspecto,
  type FichaPublicada,
  type GuiaDeLaDroga,
} from "./catalogo-chat-prospecto";
import { LARGO_MENSAJE } from "./catalogo-chat-reglas";

const alplax: FichaPublicada = {
  name: "ALPLAX",
  laboratory: "Gador",
  therapeuticAction: "Ansiolítico.",
  composition: "Cada comprimido contiene: Alprazolam 1 mg.",
  indications: "Tratamiento de la ansiedad y del trastorno de pánico.",
  dosage: "Adultos: 0,25 a 0,5 mg tres veces por día. Según indicación médica.",
  sourceUrl: "https://ar.prvademecum.com/medicamento/alplax-1234/",
};

const guia: GuiaDeLaDroga = {
  activeIngredient: "alprazolam",
  therapeuticAction: "Ansiolítico",
  usage: "Ansiedad y crisis de pánico.",
  dosage: "0,25-0,5 mg cada 8 h.",
  route: "oral",
  dosageSource: "ia",
};

describe("el prospecto en el chat del catálogo (DRO-42)", () => {
  it("cuenta lo que dice la ficha publicada de la marca, con su enlace", () => {
    const texto = textoDelProspecto(alplax, guia)!;
    expect(texto).toContain("Del prospecto de ALPLAX (Gador):");
    expect(texto).toContain(
      "• Para qué se usa: Tratamiento de la ansiedad y del trastorno de pánico.",
    );
    expect(texto).toContain("• Cómo se usa: Adultos: 0,25 a 0,5 mg");
    expect(texto).toContain("• Composición: Cada comprimido contiene");
    expect(texto).toContain(
      "Prospecto completo: https://ar.prvademecum.com/medicamento/alplax-1234/",
    );
    expect(texto).toContain("la da el médico");
  });

  it("sin ficha de la marca, la guía de la droga avisando que es orientativa", () => {
    const texto = textoDelProspecto(null, guia)!;
    expect(texto).toContain(
      "Según la guía de alprazolam (orientativa, no es el prospecto de la marca):",
    );
    expect(texto).toContain("• Para qué se usa: Ansiedad y crisis de pánico.");
    expect(texto).toContain(
      "• Dosis habitual en adultos (orientativa): 0,25-0,5 mg cada 8 h.",
    );
    expect(texto).toContain("• Vía: oral");
    // La dosis guardada es de otra forma: no se muestra.
    expect(
      textoDelProspecto(null, { ...guia, dosageOtherForm: true }),
    ).not.toContain("Dosis habitual");
  });

  it("si la ficha no trae para qué se usa, lo toma de la guía", () => {
    expect(textoDelProspecto({ ...alplax, indications: "" }, guia)).toContain(
      "• Para qué se usa: Ansiedad y crisis de pánico.",
    );
  });

  it("sin ficha ni guía no inventa nada", () => {
    expect(textoDelProspecto(null, null)).toBeNull();
    expect(
      textoDelProspecto(
        { ...alplax, indications: "", dosage: "" },
        { ...guia, usage: "", dosage: "" },
      ),
    ).toBeNull();
  });

  it("resume las partes largas en una oración", () => {
    const largo = `${"Primera oración bastante larga del prospecto. ".repeat(4)}${"x ".repeat(200)}`;
    const corto = resumido(largo, 280);
    expect(corto.length).toBeLessThanOrEqual(280);
    expect(corto.endsWith(".")).toBe(true);
    expect(resumido("corto")).toBe("corto");
  });

  it("una respuesta larga se corta en un renglón y entra en el mensaje", () => {
    const lista = Array.from(
      { length: 30 },
      (_, i) => `• Producto ${i} comp.x 30 — $ 1.000 · stock alto`,
    );
    const texto = `Del prospecto de ALPLAX:\n${lista.join("\n")}`;
    expect(texto.length).toBeGreaterThan(LARGO_MENSAJE);
    const cortado = queEntreEnElMensaje(texto);
    expect(cortado.length).toBeLessThanOrEqual(LARGO_MENSAJE);
    expect(cortado.startsWith("Del prospecto de ALPLAX:")).toBe(true);
    expect(cortado.endsWith("…y más en el catálogo.")).toBe(true);
    // Sólo renglones enteros.
    for (const renglon of cortado.split("\n").slice(1, -1))
      expect(lista).toContain(renglon);
    expect(queEntreEnElMensaje("corto")).toBe("corto");
  });

  it("entiende «¿cuál es el prospecto?» del producto del que venían hablando", () => {
    for (const mensaje of [
      "sabes cual es el prospecto ?",
      "¿cómo se toma?",
      "¿cuál es la dosis?",
      "pasame el prospecto del alplax",
    ])
      expect(
        interpretarPorReglas(mensaje, [], ["tenes alplax de 1 mg?"]),
      ).toMatchObject({ intencion: "general", busqueda: expect.any(String) });
    expect(
      interpretarPorReglas("pasame el prospecto del alplax", [], []),
    ).toEqual({ intencion: "general", busqueda: "alplax" });
  });
});
