import { describe, expect, it } from "vitest";

import {
  ayudaDelIva,
  costoManualParaRecibir,
  costoVigente,
  importeACentavos,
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

  // Los mismos casos que `apps/api/src/inventory/costo-vigente.spec.ts`.
  it("vale el costo más nuevo: la última compra o el escrito a mano", () => {
    const compra = (unitCostMinor: string, dia: string) => ({
      unitCostMinor,
      receivedAt: `2026-12-${dia}T12:00:00.000Z`,
    });
    const escrito = {
      manualCostMinor: "450000",
      manualCostAt: "2026-12-20T12:00:00.000Z",
    };
    expect(costoVigente(escrito, compra("400000", "10"))).toEqual({
      minor: "450000",
      origen: "A_MANO",
    });
    for (const minor of ["500000", "300000"])
      expect(costoVigente(escrito, compra(minor, "21"))).toEqual({
        minor,
        origen: "COMPRA",
      });
    // Sin fecha (de antes), vale sólo si no hay compras.
    const deAntes = { manualCostMinor: "450000" };
    expect(costoVigente(deAntes, compra("400000", "01"))?.minor).toBe("400000");
    expect(costoVigente(deAntes, undefined)?.origen).toBe("A_MANO");
    // Una compra en $0 no es un costo; un lote de otra sucursal no lo reemplaza.
    expect(costoVigente(deAntes, compra("0", "25"))?.minor).toBe("450000");
    expect(
      costoVigente(escrito, { ...compra("390000", "25"), sinCompra: true })
        ?.minor,
    ).toBe("450000");
    expect(costoVigente({}, undefined)).toBeNull();
  });

  it("explica que el IVA ya está en el precio", () => {
    expect(ayudaDelIva("EXENTO")).toContain("exento");
    expect(ayudaDelIva("IVA_21")).toContain("incluido en el precio");
  });
});
