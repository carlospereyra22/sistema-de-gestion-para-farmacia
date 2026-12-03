import { describe, expect, it } from "vitest";

import {
  condicionDePago,
  fechaDelMovimiento,
  porcentajePagado,
  rutaDelDocumento,
  rutaDelRecibo,
  sinSigno,
  textoDelVencimiento,
  usoDelLimite,
  volverDelDocumento,
} from "./cuenta";

describe("Mi cuenta del catálogo (SISTEMA-124)", () => {
  it("dice el vencimiento con palabras", () => {
    expect(
      textoDelVencimiento({ vence: "2026-11-24", dias: -3, estado: "VENCIDO" }),
    ).toEqual({ texto: "Vencido hace 3 días", tono: "mal" });
    expect(
      textoDelVencimiento({ vence: "2026-11-26", dias: -1, estado: "VENCIDO" })
        .texto,
    ).toBe("Vencido hace 1 día");
    expect(
      textoDelVencimiento({
        vence: "2026-11-27",
        dias: 0,
        estado: "VENCE_PRONTO",
      }),
    ).toEqual({ texto: "Vence hoy", tono: "aviso" });
    expect(
      textoDelVencimiento({
        vence: "2026-12-02",
        dias: 5,
        estado: "VENCE_PRONTO",
      }).texto,
    ).toBe("Vence en 5 días");
    expect(
      textoDelVencimiento({ vence: "2026-12-15", dias: 18, estado: "AL_DIA" }),
    ).toEqual({ texto: "Vence el 15/12/2026", tono: "neutro" });
    expect(
      textoDelVencimiento({ vence: null, dias: null, estado: "AL_DIA" }).texto,
    ).toBe("Sin vencimiento");
  });

  it("calcula lo pagado y el uso del límite sin pasarse", () => {
    expect(
      porcentajePagado({ totalMinor: "50000", pagadoMinor: "20000" }),
    ).toBe(40);
    expect(porcentajePagado({ totalMinor: "0", pagadoMinor: "0" })).toBe(0);
    expect(usoDelLimite({ saldoMinor: "30000", limiteMinor: "200000" })).toBe(
      15,
    );
    expect(usoDelLimite({ saldoMinor: "300000", limiteMinor: "200000" })).toBe(
      100,
    );
    expect(usoDelLimite({ saldoMinor: "-500", limiteMinor: "200000" })).toBe(0);
    expect(usoDelLimite({ saldoMinor: "500", limiteMinor: null })).toBeNull();
  });

  it("nombra el plazo, el saldo a favor y la fecha de Argentina", () => {
    expect(condicionDePago(null)).toBe("Sin plazo");
    expect(condicionDePago(0)).toBe("Contado");
    expect(condicionDePago(30)).toBe("30 días");
    expect(sinSigno("-1500")).toBe("1500");
    expect(sinSigno("1500")).toBe("1500");
    // 01:00 UTC del 28 todavía es el 27 en Argentina.
    expect(fechaDelMovimiento("2026-11-28T01:00:00.000Z")).toBe("27/11/2026");
  });

  it("arma la dirección del documento", () => {
    expect(rutaDelDocumento("demo", "v1", "remito")).toBe(
      "/demo/cuenta/comprobante/v1",
    );
    expect(rutaDelDocumento("demo", "v1", "factura")).toBe(
      "/demo/cuenta/comprobante/v1?doc=factura",
    );
    expect(rutaDelRecibo("demo", "m1")).toBe("/demo/cuenta/recibo/m1");
  });

  it("desde un pedido, el documento vuelve a ese pedido (SISTEMA-132)", () => {
    const pedido = "3f2b8c1e-7a4d-4e9b-9c1a-2d5e6f7a8b9c";
    expect(rutaDelDocumento("demo", "v1", "interno", pedido)).toBe(
      `/demo/cuenta/comprobante/v1?doc=interno&pedido=${pedido}`,
    );
    expect(rutaDelDocumento("demo", "v1", "remito", pedido)).toBe(
      `/demo/cuenta/comprobante/v1?pedido=${pedido}`,
    );
    expect(volverDelDocumento("demo", pedido)).toEqual({
      ruta: `/demo/pedidos/${pedido}`,
      texto: "Volver al pedido",
    });
    // Sin pedido, o con un valor que no es un id, vuelve a Mi cuenta.
    for (const valor of [null, "", "../cuenta", "abc"])
      expect(volverDelDocumento("demo", valor)).toEqual({
        ruta: "/demo/cuenta",
        texto: "Mi cuenta",
      });
  });
});
