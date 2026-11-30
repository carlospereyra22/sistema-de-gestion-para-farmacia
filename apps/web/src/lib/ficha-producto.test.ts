import { describe, expect, it } from "vitest";
import { fichaDeProducto } from "./ficha-producto";

const base = {
  name: "ACTRON 400 RAPIDA ACCION NF",
  presentation: "cáps.x 10",
  concentration: "400 mg",
  pharmaceuticalForm: "Cápsulas",
  activeIngredient: "Ibuprofeno",
  laboratory: { id: "l", name: "Bayer Consumer" },
  category: { id: "c", name: "Medicamentos" },
  barcodes: [
    { code: "7793640215400", primary: true, kind: "PACKAGE" as const },
    { code: "SG000123", kind: "INTERNAL" as const },
  ],
  saleUnit: "BOX" as const,
  prescriptionRequired: false,
  description: "PREPROD-MUESTRA nota interna",
  isMedication: true,
  isGeneric: false,
  prices: [{ amountMinor: "297900" }],
};

describe("ficha del producto", () => {
  it("lleva presentación, laboratorio, código, precio y stock (sin nombre ni notas)", () => {
    const ficha = Object.fromEntries(
      fichaDeProducto(base, { stock: 84 }).map((d) => [d.etiqueta, d.valor]),
    );
    expect(ficha.Nombre).toBeUndefined();
    expect(ficha.Indicaciones).toBeUndefined();
    expect(ficha["Presentación"]).toBe("cáps.x 10");
    expect(ficha.Laboratorio).toBe("Bayer Consumer");
    expect(ficha["Código de barras"]).toBe("7793640215400");
    expect(ficha.Precio).toContain("2.979,00");
    expect(ficha.Stock).toBe("84 disponibles");
    expect(ficha.Receta).toBe("Venta libre");
    expect(ficha["Genérico"]).toBeUndefined();
  });

  it("no muestra datos vacíos y en otros productos no habla de receta", () => {
    const ficha = fichaDeProducto({
      ...base,
      concentration: null,
      pharmaceuticalForm: null,
      activeIngredient: null,
      laboratory: null,
      isMedication: false,
      barcodes: [],
    }).map((d) => d.etiqueta);
    expect(ficha).not.toContain("Concentración");
    expect(ficha).not.toContain("Laboratorio");
    expect(ficha).not.toContain("Receta");
    expect(ficha).not.toContain("Código de barras");
  });

  it("con un solo código interno lo muestra igual", () => {
    const ficha = fichaDeProducto({
      ...base,
      barcodes: [{ code: "SG000123", kind: "INTERNAL" }],
    });
    expect(ficha.find((d) => d.etiqueta === "Código de barras")?.valor).toBe(
      "SG000123",
    );
  });
});
