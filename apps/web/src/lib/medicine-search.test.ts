import { describe, expect, it } from "vitest";
import type { MedicineReference } from "./api";
import { referenciaDeAlfaBeta } from "./medicine-search";

const fila = {
  presentation: "comp.x 20",
  priceMinor: 2630247,
  updatedAt: "03/12/26",
};

describe("medicamento elegido en AlfaBeta (SISTEMA-176)", () => {
  it("vincula la ficha de nuestra base cuando la tenemos", () => {
    const ficha = {
      source: "official",
      name: "IBUPIRAC 800 MG",
    } as MedicineReference;
    expect(
      referenciaDeAlfaBeta({ laboratory: "Pfizer" }, "IBUPIRAC 800 MG", {
        ...fila,
        ficha,
      }),
    ).toBe(ficha);
  });

  it("queda vinculado a AlfaBeta si la base no lo tiene", () => {
    expect(
      referenciaDeAlfaBeta({ laboratory: "Pfizer" }, "IBUPIRAC 800 MG", fila),
    ).toMatchObject({
      source: "alfabeta",
      name: "IBUPIRAC 800 MG",
      laboratory: "Pfizer",
      ...fila,
    });
  });
});
