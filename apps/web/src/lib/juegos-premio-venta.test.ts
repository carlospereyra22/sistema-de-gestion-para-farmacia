import { describe, expect, it } from "vitest";

import { descuentoDelPremio, esPremioDeDescuento } from "./juegos";

describe("premio de los juegos en Ventas (SISTEMA-132)", () => {
  it("calcula el descuento igual que la API", () => {
    // 10 % de $200 = $20, redondeado para abajo.
    expect(descuentoDelPremio("DESCUENTO_PORCENTAJE", "1000", 20000)).toBe(
      2000,
    );
    expect(descuentoDelPremio("DESCUENTO_PORCENTAJE", "1000", 999)).toBe(99);
    // El monto fijo nunca supera el total.
    expect(descuentoDelPremio("DESCUENTO_MONTO", "50000", 20000)).toBe(20000);
    expect(descuentoDelPremio("DESCUENTO_MONTO", "500", 20000)).toBe(500);
    // Sin total o sin valor, nada; los que no son descuento, nada.
    expect(descuentoDelPremio("DESCUENTO_MONTO", "500", 0)).toBe(0);
    expect(descuentoDelPremio("REGALO", null, 20000)).toBe(0);
  });

  it("sólo los descuentos se aplican a la venta", () => {
    expect(esPremioDeDescuento("DESCUENTO_PORCENTAJE")).toBe(true);
    expect(esPremioDeDescuento("DESCUENTO_MONTO")).toBe(true);
    expect(esPremioDeDescuento("REGALO")).toBe(false);
    expect(esPremioDeDescuento("ENVIO_GRATIS")).toBe(false);
  });
});
