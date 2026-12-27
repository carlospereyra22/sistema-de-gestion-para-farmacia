import { describe, expect, it } from "vitest";

import { primeroLasDelProveedor } from "./lib/purchases";

describe("compras pendientes al recibir en Inventario", () => {
  const compras = [
    { id: "1", supplierId: "a" },
    { id: "2", supplierId: "b" },
    { id: "3", supplierId: "a" },
    { id: "4", supplierId: "b" },
  ];
  it("pone primero las del proveedor elegido, sin perder las demás", () => {
    expect(primeroLasDelProveedor(compras, "b").map(({ id }) => id)).toEqual([
      "2",
      "4",
      "1",
      "3",
    ]);
  });
  it("sin proveedor deja el orden que traían", () => {
    expect(primeroLasDelProveedor(compras, "")).toEqual(compras);
  });
});
