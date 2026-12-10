import { describe, expect, it } from "vitest";

import {
  avisoDeMensajeNuevo,
  cuandoEnBandeja,
  diaDelMensaje,
  horasDelDia,
  problemaDelHorario,
  unirMensajes,
} from "./mensajes";
import type { MensajeChat } from "./mensajes-api";

const mensaje = (id: string, createdAt: string): MensajeChat => ({
  id,
  author: "CUSTOMER",
  authorName: "Compras",
  body: id,
  createdAt,
});

describe("mensajes del catálogo (DRO-39)", () => {
  it("une lo nuevo sin repetir y en orden", () => {
    const a = mensaje("a", "2026-12-07T12:00:00.000Z");
    const b = mensaje("b", "2026-12-07T12:01:00.000Z");
    expect(unirMensajes([b], [a, b]).map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("muestra la hora si fue hoy y el día si no", () => {
    const ahora = new Date("2026-12-07T15:00:00.000Z");
    expect(cuandoEnBandeja("2026-12-07T14:05:00.000Z", ahora)).toBe("11:05");
    expect(cuandoEnBandeja("2026-12-06T14:05:00.000Z", ahora)).toBe("Ayer");
    expect(diaDelMensaje("2026-12-07T02:00:00.000Z", ahora)).toBe("Ayer");
  });

  it("avisa un mensaje nuevo sólo si es más nuevo que el conocido", () => {
    const resumen = {
      chats: 1,
      mensajes: 1,
      ultimo: {
        chatId: "c",
        customerName: "Farmacia Sol",
        preview: "Hola",
        at: "2026-12-07T12:00:00.000Z",
      },
    };
    // Primera consulta: no avisa.
    expect(avisoDeMensajeNuevo(undefined, resumen)).toBeNull();
    expect(avisoDeMensajeNuevo(null, resumen)).toEqual({
      titulo: "Mensaje de Farmacia Sol",
      mensaje: "Hola",
      chatId: "c",
    });
    expect(avisoDeMensajeNuevo("2026-12-07T12:00:00.000Z", resumen)).toBeNull();
    expect(
      avisoDeMensajeNuevo(null, { chats: 0, mensajes: 0, ultimo: null }),
    ).toBeNull();
  });

  it("revisa el horario antes de guardar", () => {
    expect(
      problemaDelHorario([
        { day: 1, from: "08:00", to: "12:00" },
        { day: 1, from: "16:00", to: "20:00" },
      ]),
    ).toBeNull();
    expect(
      problemaDelHorario([{ day: 1, from: "12:00", to: "08:00" }]),
    ).toMatch(/antes/);
    expect(
      problemaDelHorario([
        { day: 2, from: "08:00", to: "13:00" },
        { day: 2, from: "12:00", to: "20:00" },
      ]),
    ).toMatch(/pisar/);
    expect(problemaDelHorario([{ day: 1, from: "8", to: "12:00" }])).toMatch(
      /desde y hasta/,
    );
  });

  it("ofrece las horas de a media hora y no pierde una guardada", () => {
    const horas = horasDelDia();
    expect(horas).toHaveLength(48);
    expect(horas.slice(16, 18)).toEqual(["08:00", "08:30"]);
    expect(horasDelDia("08:15")).toContain("08:15");
    expect(horasDelDia("08:15").indexOf("08:15")).toBe(17);
  });
});
