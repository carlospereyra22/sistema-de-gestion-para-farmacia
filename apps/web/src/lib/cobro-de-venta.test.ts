import { expect, it } from "vitest";
import { cobroDeVenta, vuelvePorQuienCobro } from "./cobro-de-venta";

it("junta cada medio y descuenta el vuelto del efectivo", () => {
  expect(
    cobroDeVenta({
      totalMinor: "30000",
      payments: [
        { method: "CASH", amountMinor: "20000" },
        { method: "CARD", amountMinor: "10000" },
        { method: "CASH", amountMinor: "5000" },
      ],
    }),
  ).toEqual({
    partes: [
      { method: "CASH", amountMinor: 20000n },
      { method: "CARD", amountMinor: 10000n },
    ],
    recibidoMinor: 25000n,
    vueltoMinor: 5000n,
  });
});

it("con el pago justo no hay vuelto", () => {
  const cobro = cobroDeVenta({
    totalMinor: "1000",
    payments: [{ method: "CASH", amountMinor: "1000" }],
  });
  expect(cobro.vueltoMinor).toBe(0n);
  expect(cobro.recibidoMinor).toBe(0n);
});

it("sin cobro registrado no inventa ninguno", () => {
  expect(cobroDeVenta({ totalMinor: "1000", payments: [] }).partes).toEqual([]);
});

it("al anular dice quién puede devolver sola la plata", () => {
  const con = (method: "CARD" | "MERCADO_PAGO" | "CASH", cobradoPor?: string) =>
    vuelvePorQuienCobro({
      totalMinor: "1000",
      payments: [{ method, amountMinor: "1000" }],
      detallePago: cobradoPor
        ? { forma: cobradoPor, cuenta: "", cobradoPor }
        : null,
    });
  expect(con("CARD", "MODO")).toEqual({ por: "MODO", amountMinor: 1000n });
  expect(con("MERCADO_PAGO")).toEqual({
    por: "Mercado Pago",
    amountMinor: 1000n,
  });
  // Con tarjeta en el mostrador la plata no vuelve sola.
  expect(con("CARD")).toBeNull();
  expect(con("CASH")).toBeNull();
});
