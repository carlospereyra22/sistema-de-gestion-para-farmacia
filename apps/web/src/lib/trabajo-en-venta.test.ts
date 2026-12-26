import type { CobroParaVentas } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import {
  cargarTrabajo,
  conLoPactado,
  cuentaParaCobrar,
  esDelTrabajo,
  nombreEncargado,
  nombreDelCobro,
  opticaParaEnviar,
  sigueEnLaVenta,
} from "./trabajo-en-venta";

const cobro: CobroParaVentas = {
  parte: "CLIENTE",
  clienteId: "c1",
  clienteNombre: "Ana",
  trabajos: [{ id: "t1", numero: 12 }],
  renglones: [
    {
      productId: "p1",
      descripcion: "Armazón Vulk",
      cantidad: 1,
      precioMinor: "50000",
    },
    {
      productId: null,
      descripcion: "Cristales (trabajo N° 12)",
      cantidad: 2,
      precioMinor: "20000",
    },
  ],
  totalMinor: "90000",
};
const { trabajo, lineas } = cargarTrabajo(cobro, () => "concepto");

describe("cobrar un trabajo en Ventas (SISTEMA-206)", () => {
  it("carga lo del stock por su producto y lo demás como concepto", () => {
    expect(lineas).toEqual([
      { productId: "p1", quantity: 1, discountMinor: 0 },
      {
        productId: "concepto",
        description: "Cristales (trabajo N° 12)",
        unitPriceMinor: 20000,
        quantity: 2,
        discountMinor: 0,
      },
    ]);
    expect(nombreDelCobro(cobro)).toBe("Trabajo N° 12");
    expect(opticaParaEnviar(trabajo)).toEqual({
      parte: "CLIENTE",
      trabajoIds: ["t1"],
    });
  });

  it("el precio pactado queda aunque Ventas borre los precios a mano", () => {
    const borrados = lineas.map((l) => ({
      ...l,
      requestedUnitPriceMinor: undefined,
    }));
    const [armazon, cristales] = conLoPactado(borrados, trabajo);
    expect(armazon).toMatchObject({
      requestedUnitPriceMinor: 50000,
      skipOffers: true,
    });
    expect(cristales!.requestedUnitPriceMinor).toBeUndefined();
    // Sin trabajo no cambia nada, ni siquiera el arreglo.
    expect(conLoPactado(lineas, null)).toBe(lineas);
  });

  it("deja de ser el trabajo si falta un renglón o cambia el cliente", () => {
    expect(sigueEnLaVenta(trabajo, lineas, "c1")).toBe(true);
    expect(
      sigueEnLaVenta(trabajo, [...lineas, { productId: "otro" }], "c1"),
    ).toBe(true);
    expect(sigueEnLaVenta(trabajo, lineas.slice(1), "c1")).toBe(false);
    expect(sigueEnLaVenta(trabajo, lineas, "")).toBe(false);
    expect(sigueEnLaVenta(trabajo, [], "c1")).toBe(false);
    expect(esDelTrabajo(trabajo, "p1")).toBe(true);
    expect(esDelTrabajo(trabajo, "otro")).toBe(false);
    expect(nombreEncargado(trabajo, "p1")).toBe("Armazón Vulk");
    expect(nombreEncargado(trabajo, "otro")).toBeUndefined();
    expect(esDelTrabajo(null, "p1")).toBe(false);
  });

  it("lo que falte queda a cuenta sin crédito, hasta lo acordado", () => {
    expect(cuentaParaCobrar(undefined, trabajo)).toEqual({
      active: true,
      creditEnabled: true,
      creditLimitMinor: "90000",
      balanceMinor: "0",
    });
    const cuenta = {
      active: true,
      creditEnabled: true,
      creditLimitMinor: "100000",
      balanceMinor: "50000",
    };
    expect(cuentaParaCobrar(cuenta, trabajo)?.creditLimitMinor).toBe("90000");
    // Con crédito de sobra, vale el suyo.
    const amplia = { ...cuenta, creditLimitMinor: null };
    expect(cuentaParaCobrar(amplia, trabajo)).toBe(amplia);
    expect(cuentaParaCobrar(undefined, null)).toBeUndefined();
  });
});
