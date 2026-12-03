import { describe, expect, it } from "vitest";

import {
  esPedidoNuevo,
  pedidosQueLlegaron,
  textoDeLlegada,
  textoDelContador,
} from "./pedidos-catalogo-sin-ver";

const pedido = (number: number, customerName = "Ana Pérez") => ({
  id: String(number),
  number,
  customerName,
  createdAt: "2026-12-02T15:00:00.000Z",
});

describe("pedidos del catálogo sin ver (SISTEMA-132)", () => {
  it("el numerito llega hasta 99 y sin pedidos no se muestra", () => {
    expect(textoDelContador(0)).toBeNull();
    expect(textoDelContador(3)).toBe("3");
    expect(textoDelContador(120)).toBe("99+");
  });

  it("marca Nuevo lo que llegó después de la visita anterior, sin cancelados", () => {
    const desde = "2026-12-02T14:00:00.000Z";
    const nuevo = { createdAt: "2026-12-02T15:00:00.000Z", status: "RECEIVED" };
    expect(esPedidoNuevo(nuevo, desde)).toBe(true);
    expect(esPedidoNuevo({ ...nuevo, status: "CANCELLED" }, desde)).toBe(false);
    expect(
      esPedidoNuevo({ ...nuevo, createdAt: "2026-12-02T13:00:00.000Z" }, desde),
    ).toBe(false);
    // Primera vez que entra: no se marca ninguno.
    expect(esPedidoNuevo(nuevo, null)).toBe(false);
  });

  it("avisa sólo lo que llegó desde la consulta anterior", () => {
    expect(pedidosQueLlegaron(null, [pedido(5)])).toEqual([]);
    expect(pedidosQueLlegaron(4, [pedido(5), pedido(4)])).toEqual([pedido(5)]);
    expect(textoDeLlegada([])).toBeNull();
    expect(textoDeLlegada([pedido(5)])).toEqual({
      titulo: "Llegó un pedido del catálogo",
      mensaje: expect.stringContaining("Ana Pérez"),
    });
    expect(textoDeLlegada([pedido(6, "Juan"), pedido(5)])?.titulo).toBe(
      "Llegaron 2 pedidos del catálogo",
    );
  });
});
