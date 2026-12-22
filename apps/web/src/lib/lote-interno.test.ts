import { describe, expect, it } from "vitest";

import {
  elegirLoteInterno,
  esLoteInterno,
  nombreDelLote,
} from "./lote-interno";
import { prepareReceiptLines } from "./purchases";

const items = [
  {
    id: "i1",
    productId: "panal",
    orderedQuantity: 10,
    receivedQuantity: 0,
    cancelledQuantity: 0,
  },
] as unknown as Parameters<typeof prepareReceiptLines>[1];
const fila = (quantity: string) => [
  { key: "k", itemId: "i1", quantity, lotNumber: "", expiresAt: "2027-01-31" },
];

describe("productos sin lote o sin vencimiento (SISTEMA-183)", () => {
  it("nombra el lote interno sin repetir «Lote»", () => {
    expect(nombreDelLote("Sin lote 2")).toBe("Sin lote 2");
    expect(nombreDelLote("L-1")).toBe("Lote L-1");
    expect(esLoteInterno("Sin lote viejo")).toBe(false);
  });

  it("sin las dos cosas recibe sólo con la cantidad", () => {
    const ninguna = () => ({ sinLote: true, sinVencimiento: true });
    expect(prepareReceiptLines(fila("4"), items, ninguna)).toEqual([
      {
        itemId: "i1",
        quantity: 4,
        lotNumber: "Sin lote",
        expiresAt: undefined,
      },
    ]);
    expect(() => prepareReceiptLines(fila("1.5"), items, ninguna)).toThrow(
      "La cantidad recibida",
    );
  });

  it("cada opción vale por separado", () => {
    expect(
      prepareReceiptLines(fila("4"), items, () => ({ sinLote: true })),
    ).toMatchObject([{ lotNumber: "Sin lote", expiresAt: "2027-01-31" }]);
    const sinVencimiento = () => ({ sinVencimiento: true });
    expect(() => prepareReceiptLines(fila("4"), items, sinVencimiento)).toThrow(
      "número de lote",
    );
    expect(
      prepareReceiptLines(
        [{ ...fila("4")[0]!, lotNumber: "A1" }],
        items,
        sinVencimiento,
      ),
    ).toMatchObject([{ lotNumber: "A1", expiresAt: undefined }]);
  });

  it("sin conexión elige el lote por costo y vencimiento", () => {
    const lotes = [
      { number: "Sin lote", expiresAt: null, unitCostMinor: "100" },
      {
        number: "Sin lote 2",
        expiresAt: "2027-01-31T00:00:00.000Z",
        unitCostMinor: "100",
      },
    ];
    expect(elegirLoteInterno(lotes, 100, null)).toBe("Sin lote");
    expect(elegirLoteInterno(lotes, 100, "2027-01-31")).toBe("Sin lote 2");
    expect(elegirLoteInterno(lotes, 200, null)).toBe("Sin lote 3");
  });

  it("al resto le sigue exigiendo el lote", () => {
    expect(() => prepareReceiptLines(fila("4"), items)).toThrow(
      "número de lote",
    );
  });
});
