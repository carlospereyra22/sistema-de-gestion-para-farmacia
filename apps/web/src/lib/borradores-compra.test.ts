import { describe, expect, it } from "vitest";
import {
  contenidoDelBorrador,
  importeDelBorrador,
  textoDelVencimiento,
  type BorradorCompra,
} from "./borradores-compra";

const borrador = (
  lines: BorradorCompra["content"]["lines"],
): BorradorCompra => ({
  id: "b1",
  operationId: "op1",
  supplierId: null,
  supplierName: null,
  content: {
    mode: "order",
    supplierId: "",
    reference: "",
    notes: "",
    orderedAt: "",
    lines,
  },
  createdAt: "2026-12-10T12:00:00.000Z",
  updatedAt: "2026-12-10T12:00:00.000Z",
  expiresAt: "2026-12-17T12:00:00.000Z",
});

describe("borradores de compra", () => {
  it("guarda sólo los datos de la compra, no la recepción", () => {
    const contenido = contenidoDelBorrador({
      mode: "direct",
      supplierId: "p1",
      reference: "FA 0001",
      notes: "",
      orderedAt: "2026-12-10",
      lines: [
        { productId: "x", quantity: "2", cost: "10.5", packFactor: 6 },
        { productId: "y", quantity: "1", cost: "3" },
      ],
    });
    expect(contenido).toEqual({
      mode: "direct",
      supplierId: "p1",
      reference: "FA 0001",
      notes: "",
      orderedAt: "2026-12-10",
      lines: [
        { productId: "x", quantity: "2", cost: "10.5", packFactor: 6 },
        { productId: "y", quantity: "1", cost: "3" },
      ],
    });
  });

  it("una recepción de un pedido se guarda como pedido", () => {
    expect(
      contenidoDelBorrador({
        mode: "receive",
        supplierId: "",
        reference: "",
        notes: "",
        orderedAt: "",
        lines: [],
      }).mode,
    ).toBe("order");
  });

  it("suma el importe estimado de los renglones válidos", () => {
    expect(
      importeDelBorrador(
        borrador([
          { productId: "x", quantity: "2", cost: "10.50" },
          { productId: "y", quantity: "", cost: "3" },
        ]),
      ),
    ).toBe(2100);
  });

  it("dice cuánto falta para que venza", () => {
    const ahora = new Date("2026-12-10T12:00:00");
    expect(textoDelVencimiento("2026-12-17T12:00:00", ahora)).toBe(
      "Vence en 7 días",
    );
    expect(textoDelVencimiento("2026-12-11T09:00:00", ahora)).toBe(
      "Vence mañana",
    );
    expect(textoDelVencimiento("2026-12-10T20:00:00", ahora)).toBe("Vence hoy");
  });
});
