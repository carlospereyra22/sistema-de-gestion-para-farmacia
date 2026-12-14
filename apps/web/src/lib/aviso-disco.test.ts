import { describe, expect, it } from "vitest";

import { avisoDeDisco } from "./aviso-disco";

const GB = 1024 ** 3;

describe("aviso de disco del servidor", () => {
  it("no avisa si el disco está bien o no se pudo leer", () => {
    expect(avisoDeDisco(undefined)).toBeNull();
    expect(
      avisoDeDisco({
        totalBytes: 100 * GB,
        libreBytes: 60 * GB,
        usadoPorcentaje: 40,
        nivel: "ok",
      }),
    ).toBeNull();
  });

  it("avisa desde el 80 % con lo que queda libre", () => {
    const aviso = avisoDeDisco({
      totalBytes: 174 * GB,
      libreBytes: 30.5 * GB,
      usadoPorcentaje: 82,
      nivel: "alerta",
    });
    expect(aviso?.critico).toBe(false);
    expect(aviso?.titulo).toContain("82 %");
    expect(aviso?.detalle).toContain("30,5 GB");
  });

  it("marca crítico desde el 90 %", () => {
    expect(
      avisoDeDisco({
        totalBytes: 100 * GB,
        libreBytes: 5 * GB,
        usadoPorcentaje: 95,
        nivel: "critico",
      })?.critico,
    ).toBe(true);
  });
});
