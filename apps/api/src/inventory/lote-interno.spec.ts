import { elegirLoteInterno, esLoteInterno } from "./lote-interno";

const lote = (
  number: string,
  costo: bigint,
  expiresAt: Date | null = null,
) => ({
  number,
  unitCostMinor: costo,
  expiresAt,
});

describe("lote interno de los productos sin lote (SISTEMA-183)", () => {
  it("reconoce sólo los que crea el sistema", () => {
    expect(esLoteInterno("Sin lote")).toBe(true);
    expect(esLoteInterno("Sin lote 12")).toBe(true);
    expect(esLoteInterno("Sin lote A")).toBe(false);
    expect(esLoteInterno("L-1")).toBe(false);
  });

  it("reusa el del mismo costo y crea otro si el costo cambia", () => {
    expect(elegirLoteInterno([], 100n)).toBe("Sin lote");
    const lotes = [lote("Sin lote", 100n), lote("Sin lote 3", 300n)];
    expect(elegirLoteInterno(lotes, 100n)).toBe("Sin lote");
    expect(elegirLoteInterno(lotes, 300n)).toBe("Sin lote 3");
    expect(elegirLoteInterno(lotes, 200n)).toBe("Sin lote 2");
  });

  it("si el producto vence, hay uno por costo y vencimiento", () => {
    const enero = new Date("2027-01-31");
    const lotes = [lote("Sin lote", 100n), lote("Sin lote 2", 100n, enero)];
    expect(elegirLoteInterno(lotes, 100n, new Date("2027-01-31"))).toBe(
      "Sin lote 2",
    );
    expect(elegirLoteInterno(lotes, 100n, new Date("2027-02-28"))).toBe(
      "Sin lote 3",
    );
    expect(elegirLoteInterno(lotes, 100n)).toBe("Sin lote");
  });

  it("no usa uno cargado a mano con ese nombre y vencimiento", () => {
    expect(elegirLoteInterno([lote("Sin lote", 100n, new Date())], 100n)).toBe(
      "Sin lote 2",
    );
  });
});
