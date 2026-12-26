import { describe, expect, it } from "vitest";

import {
  armarStockInicial,
  avisoYaTieneStock,
  STOCK_INICIAL_VACIO,
  textoDeGuardar,
  unidadesDeLotes,
} from "./stock-inicial";

const datos = { branchId: "s1", costoMinor: 5000, reglas: {} };
const lleno = {
  ...STOCK_INICIAL_VACIO,
  cantidad: "50",
  lote: " A1 ",
  vence: "2027-05-31",
};

describe("stock inicial de un producto nuevo (SISTEMA-183)", () => {
  it("sin cantidad no carga nada, aunque falte el costo", () => {
    expect(
      armarStockInicial(STOCK_INICIAL_VACIO, { ...datos, costoMinor: null }),
    ).toBeUndefined();
    // Escribió el lote y se olvidó la cantidad: se avisa, no se pierde.
    expect(() => armarStockInicial({ ...lleno, cantidad: "" }, datos)).toThrow(
      "falta la cantidad",
    );
  });

  it("arma el ingreso", () => {
    expect(armarStockInicial(lleno, datos)).toEqual({
      branchId: "s1",
      supplierId: null,
      lotNumber: "A1",
      quantity: 50,
      unitCostMinor: 5000,
      expiresAt: "2027-05-31",
    });
    expect(
      armarStockInicial({ ...lleno, proveedor: "p1" }, datos)?.supplierId,
    ).toBe("p1");
  });

  it("cada switch saca su dato", () => {
    expect(
      armarStockInicial(
        { ...lleno, lote: "" },
        { ...datos, reglas: { sinLote: true } },
      ),
    ).toMatchObject({ lotNumber: "Sin lote", expiresAt: "2027-05-31" });
    const sinFecha = armarStockInicial(lleno, {
      ...datos,
      reglas: { sinVencimiento: true },
    });
    expect(sinFecha).toMatchObject({ lotNumber: "A1" });
    expect(sinFecha).not.toHaveProperty("expiresAt");
  });

  it("dice qué falta", () => {
    const con =
      (cambio: object, costoMinor: number | null = 5000) =>
      () =>
        armarStockInicial({ ...lleno, ...cambio }, { ...datos, costoMinor });
    expect(con({ cantidad: "1.5" })).toThrow("entera");
    expect(con({ cantidad: "0" })).toThrow("mayor a cero");
    expect(con({ lote: " " })).toThrow("número de lote");
    expect(con({ proveedor: "" })).toThrow("proveedor");
    expect(con({}, null)).toThrow("falta el costo");
    // Un costo cero escrito a propósito vale, como en Recibir.
    expect(con({}, 0)).not.toThrow();
  });

  it("el botón dice cuántas unidades entran", () => {
    expect(textoDeGuardar("")).toBe("Guardar producto");
    expect(textoDeGuardar("1")).toBe("Guardar con 1 unidad");
    expect(textoDeGuardar("50")).toBe("Guardar con 50 unidades");
  });

  it("al editar uno sin stock (SISTEMA-205)", () => {
    expect(textoDeGuardar("", "Guardar cambios")).toBe("Guardar cambios");
    expect(textoDeGuardar("3", "Guardar cambios")).toBe(
      "Guardar con 3 unidades",
    );
    expect(() =>
      armarStockInicial({ ...lleno, lote: "" }, datos, "Cargar stock"),
    ).toThrow("Cargar stock: falta el número de lote.");
    expect(unidadesDeLotes([])).toBe(0);
    expect(unidadesDeLotes([{ quantity: 2 }, { quantity: 5 }])).toBe(7);
    expect(avisoYaTieneStock(1, "Centro")).toContain(
      "ya tiene 1 unidad en Centro",
    );
  });
});
