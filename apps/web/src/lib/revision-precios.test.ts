import { describe, expect, it } from "vitest";
import type { PrecioParaRevisar } from "./precios-revisar-api";
import {
  margenesDe,
  precioNuevo,
  revisionesDe,
  sinPrecioNuevo,
  textoAumento,
} from "./revision-precios";

// Champú de la foto (SISTEMA-161): costo 11.390 → 12.529, precio 16.750.
const shampoo: PrecioParaRevisar = {
  id: "a",
  productId: "p",
  nombre: "Shampoo",
  presentacion: "400 ml",
  motivo: "COSTO",
  anteriorMinor: "1139000",
  nuevoMinor: "1252900",
  aumentoBps: 1000,
  precioGeneralMinor: "1675000",
  propuestoMinor: "1842500",
  fraccionado: false,
  createdAt: "2026-12-16T12:00:00.000Z",
  updatedAt: "2026-12-16T12:00:00.000Z",
};

describe("revisión de precios por aumento de costo", () => {
  it("muestra el aumento del costo", () => {
    expect(textoAumento(1000)).toBe("+10 %");
    expect(textoAumento(1250)).toBe("+12,5 %");
  });

  it("mantener el margen deja el margen de hoy; dejar el precio lo baja", () => {
    expect(margenesDe(shampoo, precioNuevo(shampoo, {}))).toEqual({
      hoy: "47,05",
      siDeja: "33,68",
      nuevo: "47,05",
    });
  });

  it("sin permiso de costos no hay márgenes", () => {
    expect(
      margenesDe({ ...shampoo, anteriorMinor: null, nuevoMinor: null }, "1"),
    ).toEqual({ hoy: null, siDeja: null, nuevo: null });
  });

  it("arma el pedido: mantener margen, a mano o dejar, con el precio visto", () => {
    expect(revisionesDe([shampoo], ["a"], "APLICAR", {})).toEqual([
      { id: "a", accion: "AJUSTAR", expectedGeneralMinor: "1675000" },
    ]);
    expect(revisionesDe([shampoo], ["a"], "APLICAR", { a: "1800000" })).toEqual(
      [
        {
          id: "a",
          accion: "A_MANO",
          amountMinor: "1800000",
          expectedGeneralMinor: "1675000",
        },
      ],
    );
    expect(revisionesDe([shampoo], ["a"], "DEJAR", { a: "1" })).toEqual([
      { id: "a", accion: "DEJAR", expectedGeneralMinor: "1675000" },
    ]);
  });

  it("un fraccionado no se carga a mano: siempre mantiene el margen", () => {
    const blister = { ...shampoo, fraccionado: true };
    expect(precioNuevo(blister, { a: "1" })).toBe("1842500");
    expect(revisionesDe([blister], ["a"], "APLICAR", { a: "1" })).toEqual([
      { id: "a", accion: "AJUSTAR", expectedGeneralMinor: "1675000" },
    ]);
  });

  it("sin precio de venta pide cargarlo a mano", () => {
    const sinPrecio = {
      ...shampoo,
      precioGeneralMinor: null,
      propuestoMinor: null,
    };
    expect(sinPrecioNuevo([sinPrecio], ["a"], {})).toHaveLength(1);
    expect(sinPrecioNuevo([sinPrecio], ["a"], { a: "100" })).toHaveLength(0);
  });
});
