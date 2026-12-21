import { describe, expect, it } from "vitest";
import { nombreDelMedio, porcentaje } from "./liquidaciones-mp";

describe("liquidaciones de Mercado Pago", () => {
  it("nombra el medio con su tipo y las cuotas", () => {
    expect(nombreDelMedio("visa", "credit_card", 6)).toBe(
      "Visa crédito · 6 cuotas",
    );
    expect(nombreDelMedio("debvisa", "debit_card", 1)).toBe("Visa débito");
    expect(nombreDelMedio("account_money", "account_money", null)).toBe(
      "Dinero en Mercado Pago",
    );
    expect(nombreDelMedio(null, null, null)).toBe("—");
  });

  it("muestra los puntos básicos como porcentaje", () => {
    expect(porcentaje(410)).toBe("4,10 %");
    expect(porcentaje(0)).toBe("0,00 %");
  });
});
