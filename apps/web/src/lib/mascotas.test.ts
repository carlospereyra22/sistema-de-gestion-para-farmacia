import type { AtencionDeMascota } from "@gestion/contracts";
import { describe, expect, it } from "vitest";

import {
  cuandoLeToca,
  descripcion,
  edad,
  masPlazo,
  numeroEscrito,
  paraEscribir,
  PLAZOS,
  sugerencias,
  ultimoPeso,
} from "./mascotas";

describe("mascotas (SISTEMA-202)", () => {
  it("la edad cumple el día, no antes", () => {
    expect(edad("2023-12-25", "2026-12-24")).toBe("2 años");
    expect(edad("2023-12-24", "2026-12-24")).toBe("3 años");
    expect(edad("2025-10-24", "2026-12-24")).toBe("1 año y 2 m");
    expect(edad("2026-11-25", "2026-12-24")).toBe("29 días");
    expect(edad("2026-11-24", "2026-12-24")).toBe("1 mes");
    expect(edad(null, "2026-12-24")).toBeNull();
    expect(edad("2027-01-01", "2026-12-24")).toBeNull();
  });

  it("se describe con lo que se sabe", () => {
    const base = {
      especie: "PERRO" as const,
      raza: null,
      sexo: null,
      castrada: null,
      nacimiento: null,
      fallecidaOn: null,
    };
    expect(descripcion(base, "2026-12-24")).toBe("Perro");
    expect(
      descripcion(
        {
          ...base,
          raza: "Caniche",
          sexo: "HEMBRA",
          castrada: true,
          nacimiento: "2020-01-01",
          fallecidaOn: "2024-01-01",
        },
        "2026-12-24",
      ),
    ).toBe("Perro · Caniche · Hembra castrada · 4 años");
  });

  it("entiende el peso con coma o punto y no adivina", () => {
    expect(numeroEscrito("12,5", 3)).toBe(12500);
    expect(numeroEscrito("12.5", 3)).toBe(12500);
    expect(numeroEscrito("0,350", 3)).toBe(350);
    expect(numeroEscrito("38,5", 1)).toBe(385);
    expect(numeroEscrito("", 3)).toBeNull();
    for (const raro of ["1.250", "12,5555", "doce", "-3", "38,55555"])
      expect(numeroEscrito(raro, 3)).toBeUndefined();
    for (const gramos of [350, 12500, 4200, 40000])
      expect(numeroEscrito(paraEscribir(gramos, 3), 3)).toBe(gramos);
  });

  it("el peso compara con el anterior y saltea lo anulado", () => {
    const con = (pesoGramos: number | null, fecha: string, anulada = false) =>
      ({
        pesoGramos,
        fecha,
        anulada: anulada ? { fecha, motivo: "x" } : null,
      }) as AtencionDeMascota;
    expect(
      ultimoPeso([
        con(99000, "2026-12-20", true),
        con(null, "2026-12-15"),
        con(12500, "2026-12-01"),
        con(12000, "2026-06-01"),
      ]),
    ).toEqual({
      peso: "12,5 kg",
      fecha: "2026-12-01",
      cambio: "+0,5 kg desde el 01/06/2026",
    });
    expect(ultimoPeso([])).toBeNull();
  });

  it("dice cuándo le toca", () => {
    expect(cuandoLeToca({ dias: -1, fecha: "2026-12-23" })).toEqual({
      texto: "Se le pasó hace 1 día",
      tono: "rojo",
    });
    expect(cuandoLeToca({ dias: 0, fecha: "2026-12-24" }).texto).toBe(
      "Le toca hoy",
    );
    expect(cuandoLeToca({ dias: 1, fecha: "2026-12-25" }).texto).toBe(
      "Le toca mañana",
    );
    expect(cuandoLeToca({ dias: 40, fecha: "2027-02-02" })).toEqual({
      texto: "Le toca el 02/02/2027",
      tono: "verde",
    });
  });

  it("los plazos no se pasan de mes", () => {
    const seis = PLAZOS.find((p) => p.texto === "6 meses")!;
    const anio = PLAZOS.find((p) => p.texto === "1 año")!;
    const veintiuno = PLAZOS.find((p) => p.texto === "21 días")!;
    expect(masPlazo("2026-08-31", seis)).toBe("2027-02-28");
    expect(masPlazo("2028-02-29", anio)).toBe("2029-02-28");
    expect(masPlazo("2026-12-24", veintiuno)).toBe("2027-01-14");
  });

  it("las vacunas sugeridas son de la especie", () => {
    expect(sugerencias("VACUNA", "GATO")).toContain("Triple felina");
    expect(sugerencias("VACUNA", "PERRO")).not.toContain("Triple felina");
  });
});
