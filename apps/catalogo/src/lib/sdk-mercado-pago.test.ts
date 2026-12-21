import { describe, expect, it } from "vitest";

import {
  contadorDeConsultas,
  pesosParaElBrick,
  tipoDeTarjeta,
} from "./sdk-mercado-pago";

describe("formulario de tarjeta", () => {
  it("toma el tipo de tarjeta del Brick o lo deduce de la marca", () => {
    expect(tipoDeTarjeta("visa", { paymentTypeId: "credit_card" })).toBe(
      "credit_card",
    );
    expect(tipoDeTarjeta("debvisa")).toBe("debit_card");
    expect(tipoDeTarjeta("maestro")).toBe("debit_card");
    expect(tipoDeTarjeta("naranja")).toBe("credit_card");
  });

  it("descarta una respuesta tardía de una tarjeta anterior", () => {
    const consultas = contadorDeConsultas();
    const naranja = consultas.nueva();
    const visa = consultas.nueva();
    expect(consultas.vigente(naranja)).toBe(false);
    expect(consultas.vigente(visa)).toBe(true);
    // Borró la tarjeta: ninguna respuesta pendiente vale.
    consultas.cancelar();
    expect(consultas.vigente(visa)).toBe(false);
  });

  it("pasa centavos a pesos para cotizar cuotas", () => {
    expect(pesosParaElBrick("12000000")).toBe(120000);
  });
});
