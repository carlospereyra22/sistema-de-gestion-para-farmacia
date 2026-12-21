import { describe, expect, it } from "vitest";

import { choquesConReservas, textoDelChoque } from "./reservas-catalogo";

describe("reservas del catálogo en Ventas", () => {
  const reservas = [
    { productId: "crema", nombre: "Crema", unidades: 2, pedidos: [15] },
  ];

  it("avisa sólo si la venta se come unidades reservadas", () => {
    // Hay 10 y 2 están reservadas: vender 8 no toca la reserva.
    expect(
      choquesConReservas(
        [{ productId: "crema", quantity: 8 }],
        () => 10,
        reservas,
      ),
    ).toEqual([]);
    // Vender 9 se come 1 de las reservadas.
    expect(
      choquesConReservas(
        [{ productId: "crema", quantity: 9 }],
        () => 10,
        reservas,
      ),
    ).toEqual([{ nombre: "Crema", usadas: 1, pedidos: [15] }]);
    // Con 2 en stock y 2 reservadas, cualquier venta se come la reserva.
    expect(
      choquesConReservas(
        [
          { productId: "crema", quantity: 1 },
          { productId: "crema", quantity: 1 },
        ],
        () => 2,
        reservas,
      )[0]?.usadas,
    ).toBe(2);
  });

  it("no cuenta los conceptos manuales", () => {
    expect(
      choquesConReservas(
        [{ productId: "crema", quantity: 5, description: "Servicio" }],
        () => 2,
        reservas,
      ),
    ).toEqual([]);
  });

  it("arma el aviso", () => {
    expect(textoDelChoque({ nombre: "Crema", usadas: 2, pedidos: [15] })).toBe(
      "2 unidades de Crema están reservadas por el pedido 000015 del catálogo, ya pagado. Si las vendés, ese pedido se queda sin stock.",
    );
  });
});
