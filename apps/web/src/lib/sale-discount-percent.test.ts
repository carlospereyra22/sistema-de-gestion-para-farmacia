import { describe, expect, it } from "vitest";
import {
  descuentoAlAbrir,
  percentToDiscountMinor,
} from "./sale-discount-percent";

describe("general discount in percent", () => {
  it("converts whole percentages to cents", () => {
    expect(percentToDiscountMinor("10", 1_707_000)).toBe(170_700);
  });
  it("accepts a decimal comma", () => {
    expect(percentToDiscountMinor("12,5", 1_000_000)).toBe(125_000);
  });
  it("rounds to the nearest cent", () => {
    expect(percentToDiscountMinor("33,33", 1_001)).toBe(334);
  });
  it("treats an empty draft as no discount", () => {
    expect(percentToDiscountMinor("", 1_000_000)).toBe(0);
  });
  it("allows the full subtotal", () => {
    expect(percentToDiscountMinor("100", 238_000)).toBe(238_000);
  });
  it.each(["100,01", "-5", "abc", "10%"])("rejects %s", (value) => {
    expect(percentToDiscountMinor(value, 1_000_000)).toBeUndefined();
  });
  it("rejects an invalid subtotal", () => {
    expect(percentToDiscountMinor("10", -1)).toBeUndefined();
  });
});

it("al volver a la venta el descuento general sigue como se escribió (SISTEMA-194)", () => {
  const diez = { mode: "percent", draft: "10", signo: "-" } as const;
  const venta = {
    escrito: diez,
    subtotalMinor: 510820,
    descuentoMinor: 51082,
    aumentoMinor: 0,
    signoInicial: "-",
  } as const;
  expect(descuentoAlAbrir(venta)).toEqual(diez);
  // Al retomar una venta no se sabe qué se escribió: el importe, nunca vacío.
  expect(
    descuentoAlAbrir({ ...venta, escrito: undefined, descuentoMinor: 151082 }),
  ).toEqual({ mode: "amount", draft: "1.510,82", signo: "-" });
  // Lo escrito era de otra venta: manda lo que ésta tiene aplicado.
  expect(descuentoAlAbrir({ ...venta, descuentoMinor: 30000 })).toEqual({
    mode: "amount",
    draft: "300,00",
    signo: "-",
  });
  expect(
    descuentoAlAbrir({ ...venta, descuentoMinor: 0, aumentoMinor: 51082 }),
  ).toEqual({ mode: "amount", draft: "510,82", signo: "+" });
  expect(descuentoAlAbrir({ ...venta, descuentoMinor: 0 })).toEqual({
    mode: "percent",
    draft: "",
    signo: "-",
  });
});
