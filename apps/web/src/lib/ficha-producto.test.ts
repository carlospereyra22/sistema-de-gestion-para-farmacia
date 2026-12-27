import { describe, expect, it } from "vitest";
import {
  fichaDeModelo,
  fichaDePreventa,
  fichaDeProducto,
} from "./ficha-producto";
import type { CatalogProduct } from "./api";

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

  it("la descripción del producto va al final; la nota interna no se muestra", () => {
    const ficha = fichaDeProducto({
      ...base,
      descripcionCatalogo: "  Alivia el dolor.\nCaja de 10.  ",
    });
    expect(ficha.at(-1)).toEqual({
      etiqueta: "Descripción",
      valor: "Alivia el dolor.\nCaja de 10.",
    });
    expect(JSON.stringify(ficha)).not.toContain("nota interna");
    for (const vacia of [undefined, null, "   "])
      expect(
        fichaDeProducto({ ...base, descripcionCatalogo: vacia }).map(
          (d) => d.etiqueta,
        ),
      ).not.toContain("Descripción");
  });

  it("un modelo con talles lleva la descripción, sin el código ni el precio de uno solo", () => {
    const producto = {
      ...base,
      id: "p",
      descripcionCatalogo: "Algodón peinado",
    } as unknown as CatalogProduct;
    const etiquetas = (variosPrecios: boolean) =>
      Object.fromEntries(
        fichaDeModelo(producto, { disponible: 12, variosPrecios }).map((d) => [
          d.etiqueta,
          d.valor,
        ]),
      );
    expect(etiquetas(true)["Descripción"]).toBe("Algodón peinado");
    expect(etiquetas(true).Stock).toBe("12 disponibles");
    expect(etiquetas(true).Precio).toBeUndefined();
    expect(etiquetas(true)["Código de barras"]).toBeUndefined();
    expect(etiquetas(false).Precio).toContain("2.979,00");
  });

  it("en preventa lleva el precio del cliente y calla el stock si no se muestra", () => {
    const producto = {
      brand: "Bayer",
      presentation: "x 10",
      priceMinor: "150000",
      stock: null,
      descripcion: "Alivia el dolor.",
    };
    const ficha = Object.fromEntries(
      fichaDePreventa(producto).map((d) => [d.etiqueta, d.valor]),
    );
    expect(ficha.Precio).toContain("1.500,00");
    expect(ficha.Stock).toBeUndefined();
    expect(ficha["Descripción"]).toBe("Alivia el dolor.");
    // Un pedido guardado en el teléfono antes de este cambio no la trae.
    expect(
      fichaDePreventa({ ...producto, stock: 3, descripcion: undefined }).map(
        (d) => d.etiqueta,
      ),
    ).toEqual(["Marca", "Presentación", "Precio", "Stock"]);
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
