import { describe, expect, it } from "vitest";

import { filterSearchOptions } from "./search-options";

const opciones = [
  { value: "1", label: "Ibuprofeno 600 · Actron" },
  { value: "2", label: "Pañales Pampers XG" },
  // El servidor la encontró por la droga, que no está en lo que se muestra.
  { value: "3", label: "Amoxidal 500", buscar: "amoxicilina" },
];
const valores = (texto: string) =>
  filterSearchOptions(opciones, texto).map(({ value }) => value);

describe("filterSearchOptions", () => {
  it("busca todas las palabras, sin importar el orden ni las tildes", () => {
    expect(valores("actron 600")).toEqual(["1"]);
    expect(valores("panales xg")).toEqual(["2"]);
    expect(valores("actron 800")).toEqual([]);
  });

  it("sin texto muestra todas", () => {
    expect(valores("  ")).toEqual(["1", "2", "3"]);
  });

  it("no esconde lo que el servidor encontró por otro dato", () => {
    expect(valores("Amoxicilina")).toEqual(["3"]);
    expect(valores("amoxicilina 500")).toEqual(["3"]);
    expect(valores("amoxicilina 750")).toEqual([]);
  });
});
