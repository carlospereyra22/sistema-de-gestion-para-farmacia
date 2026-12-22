import { expect, it } from "vitest";
import { stockDeVenta } from "./primera-venta";
import type { StockLot } from "./api";

it("descarta vencidos, resta ventas locales sin negativos y suma ingresos pendientes", () => {
  const lote: StockLot = {
    id: "l",
    productId: "a",
    productName: "Crema",
    metadataVersion: 1,
    quantity: 8,
    sellableQuantity: 8,
    expiredQuantity: 0,
    expiryStatus: "AVAILABLE",
    expiresAt: null,
    number: "L01",
  };
  const stock = stockDeVenta(
    [
      lote,
      {
        ...lote,
        id: "otro",
        expiryStatus: "EXPIRED",
        expiredQuantity: 8,
        sellableQuantity: 0,
      },
    ],
    new Map([
      ["a", 12],
      ["b", -3],
    ]),
  );
  expect(stock.get("a")).toEqual({ available: 0, expired: 8 });
  expect(stock.get("b")).toEqual({ available: 3, expired: 0 });
});
