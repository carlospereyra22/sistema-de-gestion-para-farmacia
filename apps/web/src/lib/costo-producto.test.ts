import { describe, expect, it } from "vitest";

import {
  ayudaDelIva,
  costoManualParaRecibir,
  importeACentavos,
  ivaPredeterminado,
  margenSobreCosto,
  porcentajeABps,
  precioDesdeMargen,
} from "./costo-producto";

describe("costo, margen e IVA del producto (SISTEMA-132)", () => {
  it("calcula el margen sobre el costo y el precio desde un margen", () => {
    expect(margenSobreCosto(12500n, 10000n)).toBe("25");
    expect(margenSobreCosto(9000n, 10000n)).toBe("-10");
    expect(margenSobreCosto(12345n, 10000n)).toBe("23,45");
    // Sin costo no hay margen.
    expect(margenSobreCosto(12500n, null)).toBeNull();
    expect(margenSobreCosto(12500n, 0n)).toBeNull();
    expect(precioDesdeMargen(10000n, 2500)).toBe(12500n);
    // Redondea al centavo, la mitad hacia arriba.
    expect(precioDesdeMargen(333n, 5000)).toBe(500n);
  });

  it("lee porcentajes e importes tipeados", () => {
    expect(porcentajeABps("12,5")).toBe(1250);
    expect(porcentajeABps("30")).toBe(3000);
    expect(porcentajeABps("abc")).toBeNull();
    expect(importeACentavos("8440,50")).toBe(844050n);
    expect(importeACentavos("")).toBeNull();
    expect(importeACentavos("1,234")).toBeNull();
  });

  it("propone el costo a mano sólo si el producto nunca tuvo lotes", () => {
    const producto = { id: "p1", manualCostMinor: "150000" };
    expect(costoManualParaRecibir(producto, [])).toBe("150000");
    expect(costoManualParaRecibir(producto, [{ productId: "p2" }])).toBe(
      "150000",
    );
    expect(costoManualParaRecibir(producto, [{ productId: "p1" }])).toBeNull();
    expect(costoManualParaRecibir({ id: "p1" }, [])).toBeNull();
    expect(costoManualParaRecibir(undefined, [])).toBeNull();
  });

  it("arranca medicamentos sin IVA y el resto con 21 %", () => {
    expect(ivaPredeterminado(true)).toBe("EXENTO");
    expect(ivaPredeterminado(false)).toBe("IVA_21");
    expect(ayudaDelIva("IVA_21")).toContain("Factura C");
  });
});
