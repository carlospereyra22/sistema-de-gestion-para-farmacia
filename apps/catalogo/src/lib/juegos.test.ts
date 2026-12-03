import { describe, expect, it } from "vitest";

import type { JuegoPublico } from "./api";
import {
  etiquetaCorta,
  gajosDeRuleta,
  giroHacia,
  jugadasQueQuedan,
  textoProbabilidad,
  textoTickets,
} from "./juegos";

const premio = (id: string, probabilidadBps: number) => ({
  id,
  nombre: id,
  tipo: "REGALO" as const,
  color: null,
  probabilidadBps,
});

describe("juegos del catálogo (SISTEMA-132)", () => {
  it("cada gajo mide lo que mide su probabilidad y dan la vuelta entera", () => {
    const gajos = gajosDeRuleta([premio("a", 2500), premio("b", 7500)]);
    expect(gajos[0]).toMatchObject({ desde: 0, hasta: 90 });
    expect(gajos[1]!.hasta).toBeCloseTo(360, 6);
    // Uno muy chico igual se ve.
    const chicos = gajosDeRuleta([premio("a", 1), premio("b", 9999)]);
    expect(chicos[0]!.hasta - chicos[0]!.desde).toBeGreaterThanOrEqual(3.9);
    expect(chicos[1]!.hasta).toBeCloseTo(360, 6);
  });

  it("gira vueltas completas y frena con el premio debajo del puntero", () => {
    const gajos = gajosDeRuleta([premio("a", 2500), premio("b", 7500)]);
    // "b" va de 90 a 360: su centro es 225; hay que girar 135 más 5 vueltas.
    const giro = giroHacia(gajos, "b", 0);
    expect(giro).toBe(5 * 360 + 135);
    // Desde donde quedó, el próximo giro vuelve a sumar vueltas enteras.
    const otro = giroHacia(gajos, "a", giro);
    expect(otro - giro).toBeGreaterThanOrEqual(5 * 360);
    expect(((otro % 360) + 45) % 360).toBeCloseTo(0, 6); // "a" centrado en 45
  });

  it("textos de tickets, probabilidad y jugadas que quedan", () => {
    expect(textoTickets(1)).toBe("1 ticket");
    expect(textoTickets(3)).toBe("3 tickets");
    expect(textoProbabilidad(1250)).toBe("12,5 %");
    const juego = {
      limiteDiario: 2,
      jugadasHoy: 1,
    } as JuegoPublico;
    expect(jugadasQueQuedan(juego)).toBe(1);
    expect(jugadasQueQuedan({ ...juego, limiteDiario: null })).toBeNull();
  });
});

describe("etiquetas cortas de la ruleta (SISTEMA-132)", () => {
  it("resume el premio con su número", () => {
    expect(
      etiquetaCorta({
        nombre: "15 % de descuento",
        tipo: "DESCUENTO_PORCENTAJE",
      }),
    ).toBe("15 %");
    expect(
      etiquetaCorta({
        nombre: "$ 2.000 de descuento",
        tipo: "DESCUENTO_MONTO",
      }),
    ).toBe("$ 2.000");
    expect(etiquetaCorta({ nombre: "300 puntos", tipo: "PUNTOS" })).toBe(
      "300 pts",
    );
    expect(etiquetaCorta({ nombre: "Otro ticket", tipo: "TICKETS" })).toBe(
      "+1 ticket",
    );
    expect(
      etiquetaCorta({ nombre: "Protector solar de regalo", tipo: "REGALO" }),
    ).toBe("Regalo");
    expect(etiquetaCorta({ nombre: "Seguí participando", tipo: "NADA" })).toBe(
      "Otra vez",
    );
  });
});
