import {
  cambiosDeClientes,
  compararProveedores,
  comportamientoDePago,
  excesoDeStock,
  imputarCobros,
} from "./report-detalle";

describe("detalle de cada pestaña de reportes (SISTEMA-137)", () => {
  describe("imputarCobros", () => {
    it("salda primero la venta más vieja y mide los días hasta el cobro", () => {
      const porciones = imputarCobros(
        [
          { at: "2026-11-01", amount: 1000n, dueOn: "2026-11-15" },
          { at: "2026-11-10", amount: 500n, dueOn: "2026-11-30" },
        ],
        [{ at: "2026-11-20", amount: 1200n, isPayment: true }],
        "2026-11-01",
        "2026-11-30",
      );
      expect(porciones).toEqual([
        { amount: 1000n, days: 19, agreedDays: 14, late: true },
        { amount: 200n, days: 10, agreedDays: 20, late: false },
      ]);
    });

    it("las notas de crédito bajan la deuda pero no cuentan como cobro", () => {
      const porciones = imputarCobros(
        [{ at: "2026-11-01", amount: 1000n, dueOn: null }],
        [
          { at: "2026-11-02", amount: 400n, isPayment: false },
          { at: "2026-11-05", amount: 600n, isPayment: true },
        ],
        "2026-11-01",
        "2026-11-30",
      );
      expect(porciones).toEqual([
        { amount: 600n, days: 4, agreedDays: null, late: null },
      ]);
    });

    it("sólo devuelve los cobros del período, aunque imputa también los anteriores", () => {
      const porciones = imputarCobros(
        [
          { at: "2026-10-01", amount: 300n, dueOn: null },
          { at: "2026-10-20", amount: 300n, dueOn: null },
        ],
        [
          { at: "2026-10-10", amount: 300n, isPayment: true },
          { at: "2026-11-05", amount: 300n, isPayment: true },
        ],
        "2026-11-01",
        "2026-11-30",
      );
      expect(porciones).toEqual([
        { amount: 300n, days: 16, agreedDays: null, late: null },
      ]);
    });
  });

  it("comportamientoDePago pondera por importe y calcula lo pagado a término", () => {
    const resultado = comportamientoDePago([
      {
        id: "a",
        name: "Juan Pérez",
        porciones: [
          { amount: 1000n, days: 10, agreedDays: 15, late: false },
          { amount: 3000n, days: 30, agreedDays: 15, late: true },
        ],
      },
      {
        id: "b",
        name: "Clínica Norte",
        porciones: [{ amount: 500n, days: 5, agreedDays: null, late: null }],
      },
    ]);
    expect(resultado.paidMinor).toBe("4500");
    expect(resultado.onTimePct).toBe(25);
    expect(resultado.lateMinor).toBe("3000");
    expect(resultado.rows.map((row) => [row.name, row.averageDays])).toEqual([
      ["Juan Pérez", 25],
      ["Clínica Norte", 5],
    ]);
    expect(resultado.rows[1]!.onTimePct).toBeNull();
  });

  it("compararProveedores calcula lo pagado de más contra el más barato", () => {
    const resultado = compararProveedores([
      {
        productId: "p1",
        product: "Ibuprofeno 400",
        supplier: "Norte",
        units: 10,
        amount: 10000n,
      },
      {
        productId: "p1",
        product: "Ibuprofeno 400",
        supplier: "Sur",
        units: 5,
        amount: 6000n,
      },
      {
        productId: "p2",
        product: "Sólo un proveedor",
        supplier: "Norte",
        units: 5,
        amount: 500n,
      },
    ]);
    expect(resultado.extraMinor).toBe("1000");
    expect(resultado.rows).toHaveLength(1);
    expect(resultado.rows[0]).toMatchObject({
      bestSupplier: "Norte",
      bestCostMinor: "1000",
      units: 15,
    });
  });

  it("excesoDeStock deja lo que se vende en los días pedidos", () => {
    expect(excesoDeStock(100, 0.5, 90)).toBe(55);
    expect(excesoDeStock(20, 1, 90)).toBe(0);
    expect(excesoDeStock(8, null, 90)).toBe(8);
  });

  it("cambiosDeClientes pone primero las que bajaron", () => {
    const cambios = cambiosDeClientes(
      new Map([
        ["a", { name: "A", amount: 500n }],
        ["b", { name: "B", amount: 3000n }],
      ]),
      new Map([
        ["a", { name: "A", amount: 2000n }],
        ["c", { name: "C", amount: 800n }],
      ]),
      new Map(),
    );
    expect(cambios.map((fila) => [fila.name, fila.changeMinor])).toEqual([
      ["A", "-1500"],
      ["C", "-800"],
      ["B", "3000"],
    ]);
    expect(cambios[0]!.changePct).toBe(-75);
  });
});
