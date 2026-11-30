import { describe, expect, it } from "vitest";
import {
  configuracionDe,
  ejemploPuntos,
  formularioDe,
  opcionesVencimiento,
} from "./puntos-configuracion";
import type { ConfiguracionPuntos } from "./puntos-api";

const guardada: ConfiguracionPuntos = {
  paused: false,
  posActive: true,
  catalogActive: false,
  earnMode: "PERCENT",
  earnPercentBps: 1000,
  earnStepMinor: null,
  pointValueMinor: "100",
  pointsPerValue: 1,
  minRedeemPoints: 0,
  maxRedeemPercentBps: 10000,
  expiryMonths: null,
};

describe("configuración de puntos (SISTEMA-129)", () => {
  it("lleva lo guardado al formulario y vuelve igual", () => {
    const formulario = formularioDe(guardada);
    expect(formulario).toMatchObject({
      porcentaje: "10",
      valorPunto: "1",
      tope: "100",
      vencimiento: "",
    });
    expect(configuracionDe(formulario)).toEqual({ configuracion: guardada });
  });

  it("1 punto cada $1.000 guarda el paso en centavos", () => {
    const formulario = {
      ...formularioDe(guardada),
      earnMode: "PER_AMOUNT" as const,
      cadaPesos: "1.000",
      vencimiento: "6",
    };
    expect(configuracionDe(formulario)).toEqual({
      configuracion: {
        ...guardada,
        earnMode: "PER_AMOUNT",
        earnPercentBps: null,
        earnStepMinor: "100000",
        expiryMonths: 6,
      },
    });
    expect(ejemploPuntos(formulario)).toBe(
      "Una compra de $ 10.000 suma 10 puntos, que valen $ 10 en la próxima compra.",
    );
  });

  it("muestra el ejemplo con el porcentaje", () => {
    expect(ejemploPuntos(formularioDe(guardada))).toBe(
      "Una compra de $ 10.000 suma 1.000 puntos, que valen $ 1.000 en la próxima compra.",
    );
  });

  it("avisa lo que falta o está mal", () => {
    const base = formularioDe(guardada);
    expect(configuracionDe({ ...base, porcentaje: "" })).toHaveProperty(
      "error",
    );
    expect(configuracionDe({ ...base, valorPunto: "0" })).toHaveProperty(
      "error",
    );
    expect(
      configuracionDe({ ...base, conMinimo: true, minimo: "1,5" }),
    ).toHaveProperty("error");
    expect(
      configuracionDe({ ...base, conMinimo: true, minimo: "" }),
    ).toHaveProperty("error");
    expect(configuracionDe({ ...base, tope: "150" })).toHaveProperty("error");
    expect(ejemploPuntos({ ...base, porcentaje: "" })).toBeNull();
  });

  it("el mínimo para canjear es Sí con su valor, o No (desde 1 punto)", () => {
    expect(formularioDe({ ...guardada, minRedeemPoints: 0 })).toMatchObject({
      conMinimo: false,
      minimo: "",
    });
    const con = formularioDe({ ...guardada, minRedeemPoints: 50 });
    expect(con).toMatchObject({ conMinimo: true, minimo: "50" });
    expect(configuracionDe(con)).toMatchObject({
      configuracion: { minRedeemPoints: 50 },
    });
    // Al pasar a No se guarda sin mínimo aunque quede el número escrito.
    expect(configuracionDe({ ...con, conMinimo: false })).toMatchObject({
      configuracion: { minRedeemPoints: 0 },
    });
  });

  it("conserva un vencimiento que no está en la lista", () => {
    expect(opcionesVencimiento("9").at(-1)).toEqual({
      value: "9",
      label: "A los 9 meses",
    });
    expect(opcionesVencimiento("6")).toHaveLength(6);
  });
});
