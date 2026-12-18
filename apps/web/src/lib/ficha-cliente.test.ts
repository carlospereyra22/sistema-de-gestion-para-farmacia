import { describe, expect, it } from "vitest";

import {
  comprobanteDeVenta,
  fechaCorta,
  fechaLarga,
  haceCuanto,
  mesCorto,
  precioUnitario,
  textoDelSeguimiento,
  textoDelStock,
  variacion,
} from "./ficha-cliente";

describe("textos de la ficha del cliente (SISTEMA-163)", () => {
  it("dice hace cuánto compró", () => {
    expect(haceCuanto(null)).toBe("Sin compras");
    expect(haceCuanto(0)).toBe("hoy");
    expect(haceCuanto(1)).toBe("ayer");
    expect(haceCuanto(12)).toBe("hace 12 días");
    expect(haceCuanto(95)).toBe("hace 3 meses");
    expect(haceCuanto(800)).toBe("hace 2 años");
  });

  it("compara con los 12 meses anteriores sólo si compró antes", () => {
    expect(variacion("12500", "10000")).toEqual({
      porcentaje: 25,
      texto: "+25 %",
    });
    expect(variacion("9000", "10000")?.texto).toBe("−10 %");
    expect(variacion("5000", "0")).toBeNull();
  });

  it("formatea meses y fechas", () => {
    expect(mesCorto("2026-12")).toBe("dic");
    expect(fechaCorta("2026-12-07")).toBe("07/12/2026");
    expect(fechaCorta(null)).toBe("—");
  });

  it("arma el detalle de una venta", () => {
    expect(precioUnitario("300000", 3)).toBe("100000");
    expect(precioUnitario("5000", 0)).toBe("5000");
    expect(comprobanteDeVenta("INVOICE")).toBe("Factura");
    expect(comprobanteDeVenta("INTERNAL")).toBe("Comprobante interno");
    // 21:29 UTC son las 18:29 en Argentina.
    expect(fechaLarga("2026-12-02T21:29:00.000Z")).toBe(
      "miércoles, 2 de diciembre de 2026, 18:29",
    );
  });

  it("cuenta cómo viene un seguimiento", () => {
    expect(
      textoDelSeguimiento({
        estado: "ATRASADO",
        proxima: "2026-12-10",
        dias: -7,
      }),
    ).toEqual({ texto: "Se le pasó 7 días", tono: "rojo" });
    expect(
      textoDelSeguimiento({ estado: "PRONTO", proxima: "2026-12-17", dias: 0 }),
    ).toEqual({ texto: "Le toca hoy", tono: "ambar" });
    expect(
      textoDelSeguimiento({ estado: "PRONTO", proxima: "2026-12-20", dias: 3 }),
    ).toEqual({ texto: "Le toca en 3 días", tono: "ambar" });
    expect(
      textoDelSeguimiento({
        estado: "AL_DIA",
        proxima: "2026-12-31",
        dias: 14,
      }),
    ).toEqual({ texto: "Le toca el 31/12/2026", tono: "verde" });
  });

  it("dice si el stock alcanza para lo que lleva", () => {
    expect(textoDelStock(null, 1)).toBeNull();
    expect(textoDelStock(0, 1)).toEqual({ texto: "Sin stock", tono: "rojo" });
    expect(textoDelStock(1, 2)).toEqual({
      texto: "Sólo 1 unidad: no alcanza",
      tono: "ambar",
    });
    expect(textoDelStock(6, 2)).toEqual({
      texto: "Hay 6 unidades",
      tono: "verde",
    });
  });
});
