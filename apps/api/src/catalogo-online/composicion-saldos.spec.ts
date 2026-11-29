import { composicionDeSaldos } from "./composicion-saldos";

const items = [
  { saleItemId: "a1", saleId: "A", financedMinor: "1000", pendingMinor: "0" },
  { saleItemId: "b1", saleId: "B", financedMinor: "800", pendingMinor: "500" },
  { saleItemId: "b2", saleId: "B", financedMinor: "200", pendingMinor: "200" },
];
const comprobantes = [
  {
    saleId: "B",
    date: new Date("2026-11-04T11:05:00Z"),
    dueDate: new Date("2026-12-04T00:00:00Z"),
    remitoNumber: "R-389",
    orderNumber: 410,
  },
  {
    saleId: "A",
    date: new Date("2026-11-02T11:05:00Z"),
    dueDate: null,
    remitoNumber: "R-374",
    orderNumber: 400,
  },
];
const aplicaciones = [
  {
    movementId: "r1",
    kind: "COBRO" as const,
    receiptNumber: 503,
    createdAt: new Date("2026-11-23T15:00:00Z"),
    items: [
      { saleItemId: "a1", amountMinor: 1000 },
      { saleItemId: "b1", amountMinor: 300 },
    ],
  },
];

describe("composición de saldos (SISTEMA-124)", () => {
  it("sin fechas muestra sólo los comprobantes con saldo y lo aplicado", () => {
    const filas = composicionDeSaldos(items, comprobantes, aplicaciones);
    expect(filas).toEqual([
      {
        saleId: "B",
        date: "2026-11-04T11:05:00.000Z",
        dueDate: "2026-12-04",
        remitoNumber: "R-389",
        orderNumber: 410,
        debitMinor: "1000",
        pendingMinor: "700",
        settledAt: null,
        applications: [
          {
            movementId: "r1",
            kind: "COBRO",
            receiptNumber: 503,
            date: "2026-11-23T15:00:00.000Z",
            amountMinor: "300",
          },
        ],
      },
    ]);
  });

  it("con fechas suma los saldados en el rango, ordenados por fecha", () => {
    const filas = composicionDeSaldos(items, comprobantes, aplicaciones, {
      inicio: new Date("2026-11-20T03:00:00Z"),
      fin: new Date("2026-11-24T02:59:59Z"),
    });
    expect(filas.map((f) => [f.saleId, f.pendingMinor, f.settledAt])).toEqual([
      ["A", "0", "2026-11-23T15:00:00.000Z"],
      ["B", "700", null],
    ]);
  });

  it("deja afuera los saldados fuera del rango", () => {
    const filas = composicionDeSaldos(items, comprobantes, aplicaciones, {
      inicio: new Date("2026-11-24T03:00:00Z"),
    });
    expect(filas.map((f) => f.saleId)).toEqual(["B"]);
  });
});
