import { describe, expect, it } from "vitest";
import {
  datosDeRenglon,
  laboratorioDelCatalogo,
  laboratorioAlFinal,
  detallesFarmaceuticos,
  pareceMedicamento,
  separarLaboratorio,
} from "./renglon-a-producto";

describe("renglón de factura a Nuevo producto", () => {
  it("no copia el código interno de la droguería como código de barras", () => {
    const datos = datosDeRenglon({
      barcode: "0101418",
      name: "AMOXICILINA 500MG X 80COMP (X10BLIST) -SAVANT.",
      cost: "10830.00",
    });
    expect(datos).toEqual({
      barcode: "",
      name: "AMOXICILINA 500MG X 80COMP (X10BLIST)",
      laboratorio: "Savant",
      esMedicamento: true,
      costo: "10830",
      busqueda: "AMOXICILINA",
      concentracion: "500 mg",
      forma: "Comprimidos",
      presentacion: "Caja x 80 comprimidos",
    });
  });

  it("deja el EAN válido como código de barras", () => {
    expect(
      datosDeRenglon({ barcode: "7790010000011", name: "ALGODON 100G" })
        .barcode,
    ).toBe("");
    expect(
      datosDeRenglon({ barcode: "7791234567898", name: "ALGODON 100G" })
        .barcode,
    ).toBe("7791234567898");
  });

  it("pasa el costo con centavos y descarta el vacío o cero", () => {
    expect(
      datosDeRenglon({ barcode: "", name: "X", cost: "842.53" }).costo,
    ).toBe("842.53");
    expect(datosDeRenglon({ barcode: "", name: "X", cost: "0.00" }).costo).toBe(
      "",
    );
    expect(datosDeRenglon({ barcode: "", name: "X" }).costo).toBe("");
  });

  it("separa el laboratorio del final del nombre", () => {
    expect(separarLaboratorio("DICLOFENAC 100 MG X 15 CAPS- VENT 3")).toEqual({
      nombre: "DICLOFENAC 100 MG X 15 CAPS",
      laboratorio: "Vent 3",
    });
    expect(separarLaboratorio("SUPER-O 36 5MG X 30COMP -BIOTENK")).toEqual({
      nombre: "SUPER-O 36 5MG X 30COMP",
      laboratorio: "Biotenk",
    });
  });

  it("no confunde un guion del nombre con el laboratorio", () => {
    expect(separarLaboratorio("SUPER-O 36 5MG X 30COMP").laboratorio).toBe("");
    expect(separarLaboratorio("IBUPROFENO - 400MG X 10").laboratorio).toBe("");
    expect(separarLaboratorio("CREMA - X 30G").laboratorio).toBe("");
  });

  it("reconoce medicamentos por dosis o forma farmacéutica", () => {
    expect(pareceMedicamento("AMOXICILINA 500MG X 80COMP")).toBe(true);
    expect(pareceMedicamento("DICLOFENAC 100 MG X 15 CAPS")).toBe(true);
    expect(pareceMedicamento("BUSCAPINA X 6 AMP")).toBe(true);
    expect(pareceMedicamento("SHAMPOO ANTICASPA 400ML")).toBe(false);
    expect(pareceMedicamento("PAÑALES COMPACTOS XG")).toBe(false);
  });

  it("elige el laboratorio del catálogo aunque esté abreviado", () => {
    const laboratorios = [
      { id: "1", name: "Savant Pharm" },
      { id: "2", name: "Laboratorios Biotenk" },
      { id: "3", name: "Bago" },
      { id: "4", name: "Bagó Genéricos" },
    ];
    expect(laboratorioDelCatalogo("Savant", laboratorios)?.id).toBe("1");
    expect(laboratorioDelCatalogo("Biotenk", laboratorios)?.id).toBe("2");
    expect(laboratorioDelCatalogo("BAGÓ", laboratorios)?.id).toBe("3");
    expect(laboratorioDelCatalogo("Vent 3", laboratorios)).toBeUndefined();
    expect(laboratorioDelCatalogo("Ba", laboratorios)).toBeUndefined();
  });

  it("saca del nombre el laboratorio escrito sin guion", () => {
    const laboratorios = [
      { id: "bio", name: "Biotenk" },
      { id: "sav", name: "Savant Pharm" },
      { id: "plus", name: "Plus" },
    ];
    expect(
      laboratorioAlFinal("SUPER-O 36 5MG X 30COMP BIOTENK", laboratorios),
    ).toEqual({
      nombre: "SUPER-O 36 5MG X 30COMP",
      laboratorio: laboratorios[0],
    });
    expect(
      laboratorioAlFinal("AMOXICILINA 500MG X 80COMP SAVANT.", laboratorios)
        ?.laboratorio.id,
    ).toBe("sav");
    // Antes de la presentación es parte del nombre, no el laboratorio.
    expect(laboratorioAlFinal("ACTRON PLUS", laboratorios)).toBeUndefined();
    expect(
      laboratorioAlFinal("IBUPROFENO 400MG X 10 COMP", laboratorios),
    ).toBeUndefined();
  });

  it("lee concentración, forma y presentación del nombre", () => {
    expect(detallesFarmaceuticos("DICLOFENAC 100 MG X 15 CAPS")).toEqual({
      concentracion: "100 mg",
      forma: "Cápsulas",
      presentacion: "Caja x 15 cápsulas",
    });
    expect(detallesFarmaceuticos("SUPER-O 36 5MG X 30COMP")).toEqual({
      concentracion: "5 mg",
      forma: "Comprimidos",
      presentacion: "Caja x 30 comprimidos",
    });
    expect(detallesFarmaceuticos("IBUPIRAC JBE 2% 120 ML")).toEqual({
      concentracion: "",
      forma: "Jarabe",
      presentacion: "Frasco x 120 ml",
    });
    expect(detallesFarmaceuticos("VITAMINA C 1000000 UI")).toEqual({
      concentracion: "1000000 UI",
      forma: "",
      presentacion: "",
    });
  });
});
