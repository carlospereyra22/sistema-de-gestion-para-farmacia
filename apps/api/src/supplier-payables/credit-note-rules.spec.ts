import {
  creditoAplicado,
  creditoEsperado,
  deudaIncluyeFaltantes,
  faltantesDeCompra,
  vencimientosConCredito,
} from "./credit-note-rules";

const nota = (
  status: string,
  amountMinor: bigint,
  extra: { voidedAt?: Date; appliesToBalance?: boolean } = {},
) => ({
  status,
  amountMinor,
  voidedAt: extra.voidedAt ?? null,
  appliesToBalance: extra.appliesToBalance ?? true,
});

describe("notas de crédito de proveedores (SISTEMA-163)", () => {
  it("sólo las recibidas, vigentes y que descuentan bajan el saldo", () => {
    const notas = [
      nota("RECEIVED", 1000n),
      nota("RECEIVED", 200n, { voidedAt: new Date() }),
      nota("RECEIVED", 300n, { appliesToBalance: false }),
      nota("EXPECTED", 500n),
      nota("EXPECTED", 50n, { voidedAt: new Date() }),
    ];
    expect(creditoAplicado(notas)).toBe(1000n);
    expect(creditoEsperado(notas)).toBe(500n);
  });

  it("descuenta del vencimiento más viejo y nunca deja uno negativo", () => {
    const dues = [
      {
        id: "b",
        sequence: 2,
        dueOn: new Date("2027-02-01"),
        balanceMinor: 500n,
      },
      {
        id: "a",
        sequence: 1,
        dueOn: new Date("2027-01-01"),
        balanceMinor: 300n,
      },
      { id: "c", sequence: 3, dueOn: null, balanceMinor: 400n },
    ];
    expect(
      vencimientosConCredito(dues, 600n).map((d) => [d.id, d.balanceMinor]),
    ).toEqual([
      ["b", 200n],
      ["a", 0n],
      ["c", 400n],
    ]);
    // Más crédito que saldo: todo en cero, sin negativos.
    expect(
      vencimientosConCredito(dues, 5000n).every((d) => d.balanceMinor === 0n),
    ).toBe(true);
  });

  it("los faltantes son lo cancelado de la compra, a costo", () => {
    const faltan = faltantesDeCompra(
      [
        {
          productId: "actron",
          orderedQuantity: 10,
          receivedQuantity: 5,
          cancelledQuantity: 5,
          unitCostMinor: 30000n,
        },
        {
          productId: "ibu",
          orderedQuantity: 2,
          receivedQuantity: 2,
          cancelledQuantity: 0,
          unitCostMinor: 1000n,
        },
      ],
      (id) => id.toUpperCase(),
    );
    expect(faltan.totalMinor).toBe(150000n);
    expect(faltan.items).toEqual([
      {
        productId: "actron",
        productName: "ACTRON",
        quantity: 5,
        unitCostMinor: 30000n,
        totalMinor: 150000n,
      },
    ]);
  });

  it("sabe si la deuda se cargó con los faltantes (el proveedor facturó todo)", () => {
    // Pidió 10 a $300, llegaron 5: lo recibido vale $1.500 y faltó $1.500.
    expect(deudaIncluyeFaltantes(300000n, 150000n, 150000n)).toBe(true);
    // La deuda se cargó sólo por lo recibido: la nota no debe bajar el saldo.
    expect(deudaIncluyeFaltantes(150000n, 150000n, 150000n)).toBe(false);
    expect(deudaIncluyeFaltantes(300000n, 150000n, 0n)).toBe(false);
  });
});
