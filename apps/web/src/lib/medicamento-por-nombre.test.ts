import { afterEach, describe, expect, it, vi } from "vitest";
import {
  convieneLeerElNombre,
  leerMedicamentoDelNombre,
  nadieDijoSiEsMedicamento,
} from "./medicamento-por-nombre";

const ficha = {
  nombre: "DICLOFENAC 100 MG X 15 CAPS- VENT 3",
  esMedicamento: false,
  droga: "",
  elegidoAMano: false,
  vinculado: false,
};

describe("medicamento por el nombre (SISTEMA-221)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pregunta si nadie dijo qué es, o si falta la droga", () => {
    expect(convieneLeerElNombre(ficha)).toBe(true);
    // Marcado a mano, como en el caso que trajo Carlos: falta la droga.
    expect(
      convieneLeerElNombre({
        ...ficha,
        esMedicamento: true,
        elegidoAMano: true,
      }),
    ).toBe(true);
  });

  it("no pregunta si lo desmarcaron, si ya tiene todo o si el nombre es muy corto", () => {
    expect(convieneLeerElNombre({ ...ficha, elegidoAMano: true })).toBe(false);
    expect(convieneLeerElNombre({ ...ficha, vinculado: true })).toBe(false);
    expect(
      convieneLeerElNombre({
        ...ficha,
        esMedicamento: true,
        droga: "Diclofenac",
      }),
    ).toBe(false);
    expect(convieneLeerElNombre({ ...ficha, nombre: "Peine" })).toBe(false);
    // «LORATADINA JARABE» no tiene ningún número y es un medicamento.
    expect(
      convieneLeerElNombre({ ...ficha, nombre: "LORATADINA JARABE" }),
    ).toBe(true);
  });

  it("al guardar sin haber tocado nada, lo decide el servidor", () => {
    const alta = {
      conMedicamentos: true,
      esMedicamento: false,
      elegidoAMano: false,
      sinLote: false,
      sinVencimiento: false,
    };
    expect(nadieDijoSiEsMedicamento(alta)).toBe(true);
    for (const cambio of [
      { esMedicamento: true },
      { elegidoAMano: true },
      { sinLote: true },
      { sinVencimiento: true },
      { conMedicamentos: false },
    ])
      expect(nadieDijoSiEsMedicamento({ ...alta, ...cambio })).toBe(false);
  });

  it("si no se puede consultar, la ficha queda como está", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("red")));
    await expect(
      leerMedicamentoDelNombre(
        "t",
        "o",
        ficha.nombre,
        undefined,
        new AbortController().signal,
      ),
    ).resolves.toBeNull();
  });
});
