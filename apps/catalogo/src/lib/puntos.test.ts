import { describe, expect, it } from "vitest";
import {
  comoSeSuman,
  textoPuntos,
  tituloMovimiento,
  valenEnPesos,
} from "./puntos";

const sinEspacioDuro = (texto: string) =>
  texto.split(String.fromCharCode(160)).join(" ");

describe("puntos en el catálogo (SISTEMA-129)", () => {
  it("dice cuántos puntos y cuánto valen", () => {
    expect(textoPuntos(1)).toBe("1 punto");
    expect(textoPuntos(1250)).toBe("1.250 puntos");
    expect(sinEspacioDuro(valenEnPesos(1250, "100"))).toBe("$ 1.250,00");
    expect(sinEspacioDuro(valenEnPesos(-5, "100"))).toBe("$ 0,00");
  });

  it("explica cómo se suman", () => {
    expect(
      sinEspacioDuro(
        comoSeSuman({ forma: { tipo: "PER_AMOUNT", cadaMinor: "100000" } }),
      ),
    ).toBe("Sumás 1 punto cada $ 1.000,00 que pagás.");
    expect(
      comoSeSuman({ forma: { tipo: "PERCENT", porcentajeBps: 1000 } }),
    ).toBe("El 10 % de lo que pagás vuelve en puntos.");
  });

  it("nombra cada movimiento", () => {
    const base = {
      id: "m",
      points: 10,
      expiresAt: null,
      createdAt: "2026-11-30T12:00:00Z",
    };
    expect(
      tituloMovimiento({
        ...base,
        type: "EARN",
        channel: "POS",
        pedidoNumero: null,
      }),
    ).toBe("Sumaste · En la farmacia");
    expect(
      tituloMovimiento({
        ...base,
        type: "REDEEM",
        channel: "CATALOG",
        pedidoNumero: 12,
      }),
    ).toBe("Usaste · Pedido #12");
    expect(
      tituloMovimiento({
        ...base,
        type: "EXPIRE",
        channel: null,
        pedidoNumero: null,
      }),
    ).toBe("Vencieron");
  });
});
