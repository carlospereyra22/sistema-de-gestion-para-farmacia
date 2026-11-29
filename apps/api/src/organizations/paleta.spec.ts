import { acentoDeDocumentos, leerPaleta } from "./paleta";

const paleta = {
  principal: "#1D4ED8",
  degrade1: "#005679",
  degrade2: "#285be6",
  degrade3: "#9c6ef5",
  acento: "#dd7000",
  grafico1: "#4f7adf",
  grafico2: "#db74c3",
  grafico3: "#c95c07",
  grafico4: "#92ac1a",
  grafico5: "#009390",
};

describe("paleta de la farmacia (SISTEMA-124)", () => {
  it("lee los 10 colores en minúscula", () => {
    expect(leerPaleta(paleta)?.principal).toBe("#1d4ed8");
  });

  it("rechaza una paleta incompleta o con otro formato", () => {
    expect(leerPaleta(null)).toBeNull();
    expect(leerPaleta([])).toBeNull();
    expect(leerPaleta({ ...paleta, acento: "orange" })).toBeNull();
    const { grafico5: _, ...incompleta } = paleta;
    void _;
    expect(leerPaleta(incompleta)).toBeNull();
  });

  it("los documentos toman el principal; sin paleta, el de la plantilla", () => {
    expect(acentoDeDocumentos(paleta, "#087f70")).toBe("#1d4ed8");
    expect(acentoDeDocumentos(null, "#087f70")).toBe("#087f70");
  });
});
