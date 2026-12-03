import { describe, expect, it } from "vitest";

import {
  borradorDe,
  juegoNuevo,
  juegoParaEnviar,
  probabilidadesDelBorrador,
  valorDelPremio,
  type Juego,
} from "./juegos";

describe("juegos del catálogo en la gestión (SISTEMA-132)", () => {
  it("un juego nuevo trae premios de ejemplo que suman 100 %", () => {
    const juego = juegoNuevo("RULETA");
    expect(juego.premios.length).toBeGreaterThanOrEqual(2);
    const total = probabilidadesDelBorrador(juego.premios).reduce(
      (s, n) => s + n,
      0,
    );
    expect(total).toBeCloseTo(100, 5);
    expect(juego.activo).toBe(false);
  });

  it("calcula la probabilidad con los pesos y saca los de cupo 0", () => {
    const premios = juegoNuevo("CAJAS").premios.slice(0, 2);
    premios[0] = { ...premios[0]!, peso: "1" };
    premios[1] = { ...premios[1]!, peso: "3" };
    expect(probabilidadesDelBorrador(premios)).toEqual([25, 75]);
    premios[1] = { ...premios[1]!, cupo: "0" };
    expect(probabilidadesDelBorrador(premios)).toEqual([100, 0]);
  });

  it("guarda % en centésimos, $ en centavos y puntos enteros", () => {
    const p = juegoNuevo("RULETA").premios[0]!;
    expect(
      valorDelPremio({ ...p, tipo: "DESCUENTO_PORCENTAJE", valor: "12,5" }),
    ).toBe("1250");
    expect(
      valorDelPremio({ ...p, tipo: "DESCUENTO_MONTO", valor: "2.000" }),
    ).toBe("200000");
    expect(valorDelPremio({ ...p, tipo: "PUNTOS", valor: "300" })).toBe("300");
    expect(valorDelPremio({ ...p, tipo: "NADA", valor: "5" })).toBeNull();
  });

  it("avisa lo que falta antes de enviar", () => {
    const juego = juegoNuevo("RASPADITA");
    expect(
      juegoParaEnviar({ ...juego, conTickets: false, conPuntos: false }),
    ).toEqual({ error: "Elegí con qué se juega: tickets, puntos o los dos." });
    expect(
      juegoParaEnviar({ ...juego, conPuntos: true, costoPuntos: "" }),
    ).toEqual({ error: "Escribí cuántos puntos cuesta jugar." });
    const { datos } = juegoParaEnviar(juego);
    expect(datos?.premios[0]!.valor).toBe("500");
    expect(datos?.costoPuntos).toBeNull();
  });

  it("vuelve de lo guardado al formulario sin perder los valores", () => {
    const guardado: Juego = {
      id: "j",
      tipo: "RULETA",
      nombre: "Ruleta",
      descripcion: "",
      activo: true,
      costoTickets: null,
      costoPuntos: 500,
      limiteDiario: 2,
      venceDias: 15,
      updatedAt: "2026-12-02T00:00:00.000Z",
      premios: [
        {
          id: "a",
          nombre: "7,5 %",
          descripcion: "",
          tipo: "DESCUENTO_PORCENTAJE",
          valor: "750",
          peso: 1,
          cupo: null,
          entregados: 0,
          color: null,
          activo: true,
          probabilidadBps: 5000,
        },
        {
          id: "b",
          nombre: "Viejo",
          descripcion: "",
          tipo: "NADA",
          valor: null,
          peso: 1,
          cupo: null,
          entregados: 3,
          color: null,
          activo: false,
          probabilidadBps: 0,
        },
      ],
    };
    const b = borradorDe(guardado);
    expect(b.conTickets).toBe(false);
    expect(b.costoPuntos).toBe("500");
    expect(b.premios).toHaveLength(1); // el apagado no vuelve
    expect(b.premios[0]!.valor).toBe("7,5");
    expect(valorDelPremio(b.premios[0]!)).toBe("750");
  });
});
