import { describe, expect, it } from "vitest";

import {
  comoSePagaConModo,
  comoSePagoEnElCatalogo,
  tiempoParaPagar,
} from "./pago-online";
import type { PagoOnline } from "./api";

const pago: PagoOnline = {
  id: "1",
  estado: "PAGADO",
  tipo: "TARJETA",
  proveedor: "MERCADO_PAGO",
  amountMinor: "12000000",
  pagadoMinor: "13800000",
  cuotas: 6,
  sinInteres: false,
  marca: "naranja",
  tipoDeTarjeta: "credit_card",
  detalle: null,
  validarEn: null,
  pagarEn: null,
  pagadoAt: null,
};

describe("pago online en el catálogo", () => {
  it("dice cómo se pagó", () => {
    expect(comoSePagoEnElCatalogo(pago)).toBe(
      "Con Naranja X crédito, 6 cuotas",
    );
    expect(
      comoSePagoEnElCatalogo({ ...pago, cuotas: 3, sinInteres: true }),
    ).toBe("Con Naranja X crédito, 3 cuotas sin interés");
    expect(
      comoSePagoEnElCatalogo({ ...pago, tipo: "BILLETERA", marca: null }),
    ).toBe("Con Mercado Pago");
  });

  it("nombra a MODO y la tarjeta que eligió ahí", () => {
    const modo = { ...pago, tipo: "MODO" as const, cuotas: 1, marca: null };
    expect(comoSePagoEnElCatalogo(modo)).toBe("Con MODO");
    expect(
      comoSePagoEnElCatalogo({
        ...modo,
        marca: "AMERICAN EXPRESS",
        tipoDeTarjeta: "credit_card",
      }),
    ).toBe("Con MODO, American Express crédito, en un pago");
  });

  it("explica MODO según se esté en el celular o en la computadora", () => {
    expect(comoSePagaConModo(true)).not.toMatch(/QR/);
    expect(comoSePagaConModo(false)).toMatch(/código QR/);
  });

  it("cuenta el tiempo que queda para pagar", () => {
    const ahora = Date.parse("2026-12-20T12:00:00Z");
    expect(tiempoParaPagar("2026-12-20T12:25:30Z", ahora)).toBe("25 minutos");
    expect(tiempoParaPagar("2026-12-22T12:00:00Z", ahora)).toBe("48 horas");
    expect(tiempoParaPagar("2026-12-20T11:59:00Z", ahora)).toBeNull();
  });
});
