import { BadRequestException } from "@nestjs/common";

import {
  avisoFueraDeHorario,
  burbujaDelChat,
  consultasDelChat,
  cuerpoDelMensaje,
  feriadosDelChat,
  feriadosGuardados,
  horarioDelChat,
  horarioGuardado,
  saludoDelChat,
  telefonoDeWhatsapp,
  vistaPreviaDelMensaje,
} from "./catalogo-chat-reglas";

/** Una hora de Argentina (UTC-3) como instante. 2026-12-07 es lunes. */
const argentina = (fecha: string) => new Date(`${fecha}-03:00`);

describe("catálogo online: chat (DRO-39)", () => {
  it("el WhatsApp secundario va con código de país", () => {
    expect(telefonoDeWhatsapp(" +54 9 376 412-3456 ")).toBe(
      "+54 9 376 412-3456",
    );
    expect(telefonoDeWhatsapp("")).toBeNull();
    expect(() => telefonoDeWhatsapp("376 412-3456")).toThrow(
      BadRequestException,
    );
  });

  it("la burbuja puede quedar vacía y el saludo no", () => {
    expect(burbujaDelChat("  ")).toBe("");
    expect(() => saludoDelChat(" ")).toThrow(BadRequestException);
    expect(() => burbujaDelChat("x".repeat(41))).toThrow(BadRequestException);
  });

  it("las consultas rápidas descartan vacías y repetidas, hasta 4", () => {
    expect(consultasDelChat(["Mi pedido", " ", "Mi pedido"])).toEqual([
      "Mi pedido",
    ]);
    expect(() => consultasDelChat(["a", "b", "c", "d", "e"])).toThrow(
      BadRequestException,
    );
  });

  it("el horario acepta mañana y tarde y rechaza franjas que se pisan", () => {
    expect(
      horarioDelChat([
        { day: 1, from: "16:00", to: "20:00" },
        { day: 1, from: "08:00", to: "12:00" },
      ]),
    ).toEqual([
      { day: 1, from: "08:00", to: "12:00" },
      { day: 1, from: "16:00", to: "20:00" },
    ]);
    expect(() =>
      horarioDelChat([
        { day: 1, from: "08:00", to: "13:00" },
        { day: 1, from: "12:00", to: "20:00" },
      ]),
    ).toThrow(BadRequestException);
    expect(() =>
      horarioDelChat([{ day: 1, from: "18:00", to: "08:00" }]),
    ).toThrow(BadRequestException);
    expect(() =>
      horarioDelChat([{ day: 7, from: "08:00", to: "12:00" }]),
    ).toThrow(BadRequestException);
    expect(horarioGuardado("roto")).toEqual([]);
  });

  describe("aviso fuera de horario (hora de Argentina)", () => {
    // Lunes a viernes de 8 a 12 y de 16 a 20; sábado de 9 a 13.
    const horario = horarioDelChat([
      ...[1, 2, 3, 4, 5].flatMap((day) => [
        { day, from: "08:00", to: "12:00" },
        { day, from: "16:00", to: "20:00" },
      ]),
      { day: 6, from: "09:00", to: "13:00" },
    ]);

    it("dentro del horario no avisa nada", () => {
      expect(avisoFueraDeHorario(horario, argentina("2026-12-07T09:30"))).toBe(
        null,
      );
      expect(avisoFueraDeHorario(horario, argentina("2026-12-07T19:59"))).toBe(
        null,
      );
    });

    it("al mediodía responde hoy a la tarde", () => {
      expect(avisoFueraDeHorario(horario, argentina("2026-12-07T13:00"))).toBe(
        "Estamos fuera de horario. Te respondemos hoy a las 16:00.",
      );
    });

    it("a la noche responde mañana, y el sábado a la tarde, el lunes", () => {
      expect(avisoFueraDeHorario(horario, argentina("2026-12-09T21:00"))).toBe(
        "Estamos fuera de horario. Te respondemos mañana a las 8:00.",
      );
      expect(avisoFueraDeHorario(horario, argentina("2026-12-12T14:00"))).toBe(
        "Estamos fuera de horario. Te respondemos el lunes a las 8:00.",
      );
    });

    it("un feriado que la droguería no cargó se atiende normal", () => {
      // Martes 8/12 (Inmaculada): sin cargarlo, es un martes más.
      expect(
        avisoFueraDeHorario(horario, argentina("2026-12-08T10:00")),
      ).toBeNull();
    });

    it("un día con horario especial usa ese horario", () => {
      const especial = feriadosDelChat(
        [
          {
            date: "2026-12-08",
            name: "",
            mode: "especial",
            hours: [{ from: "09:00", to: "11:00" }],
          },
        ],
        "2026-12-01",
      );
      expect(especial[0]!.name).toBe("");
      expect(
        avisoFueraDeHorario(horario, argentina("2026-12-08T10:00"), especial),
      ).toBeNull();
      expect(
        avisoFueraDeHorario(horario, argentina("2026-12-07T21:00"), especial),
      ).toBe("Estamos fuera de horario. Te respondemos mañana a las 9:00.");
      expect(
        avisoFueraDeHorario(horario, argentina("2026-12-08T12:00"), especial),
      ).toBe(
        "Hoy atendemos con horario especial. Te respondemos mañana a las 8:00.",
      );
    });

    it("un día propio cerrado se saltea, y lejos dice la fecha", () => {
      const propios = feriadosDelChat(
        [
          {
            date: "2026-12-09",
            name: "Inventario",
            mode: "cerrado",
            hours: [],
          },
          {
            date: "2026-12-10",
            name: "Inventario",
            mode: "cerrado",
            hours: [],
          },
        ],
        "2026-12-01",
      );
      expect(
        avisoFueraDeHorario(horario, argentina("2026-12-09T10:00"), propios),
      ).toBe(
        "Hoy no atendemos (Inventario). Te respondemos el viernes a las 8:00.",
      );
      // Vacaciones largas: más de una semana, con la fecha.
      const vacaciones = feriadosDelChat(
        Array.from({ length: 10 }, (_, i) => ({
          date: `2026-12-${String(14 + i).padStart(2, "0")}`,
          name: "Vacaciones",
          mode: "cerrado",
          hours: [],
        })),
        "2026-12-01",
      );
      expect(
        avisoFueraDeHorario(horario, argentina("2026-12-14T10:00"), vacaciones),
      ).toBe(
        "Hoy no atendemos (Vacaciones). Te respondemos el jueves 24/12 a las 8:00.",
      );
    });

    it("sin horario cargado no avisa nada", () => {
      expect(avisoFueraDeHorario([], argentina("2026-12-07T03:00"))).toBe(null);
    });
  });

  it("valida los feriados y descarta los pasados", () => {
    const hoy = "2026-12-05";
    expect(
      feriadosDelChat(
        [
          { date: "2026-12-01", name: "Ya pasó", mode: "cerrado", hours: [] },
          // Sin motivo también vale.
          { date: "2026-12-25", name: "", mode: "cerrado", hours: [] },
          {
            date: "2026-12-24",
            name: " Noche  buena ",
            mode: "especial",
            hours: [{ from: "08:00", to: "12:00" }],
          },
        ],
        hoy,
      ),
    ).toEqual([
      {
        date: "2026-12-24",
        name: "Noche buena",
        mode: "especial",
        hours: [{ from: "08:00", to: "12:00" }],
      },
      { date: "2026-12-25", name: "", mode: "cerrado", hours: [] },
    ]);
    const mal = (valor: unknown) => () => feriadosDelChat(valor, hoy);
    expect(
      mal([{ date: "2026-12-24", name: "X", mode: "normal", hours: [] }]),
    ).toThrow(BadRequestException);
    expect(
      mal([{ date: "2026-02-30", name: "X", mode: "cerrado", hours: [] }]),
    ).toThrow(BadRequestException);
    expect(
      mal([{ date: "2026-12-24", name: "X", mode: "especial", hours: [] }]),
    ).toThrow(/especial/);
    expect(
      mal([
        {
          date: "2026-12-24",
          name: "X",
          mode: "especial",
          hours: [
            { from: "08:00", to: "12:00" },
            { from: "11:00", to: "13:00" },
          ],
        },
      ]),
    ).toThrow(/pisarse/);
    expect(
      mal([
        { date: "2026-12-24", name: "X", mode: "cerrado", hours: [] },
        { date: "2026-12-24", name: "Y", mode: "cerrado", hours: [] },
      ]),
    ).toThrow(/dos veces/);
    expect(feriadosGuardados("roto")).toEqual([]);
  });

  it("el mensaje no va vacío y la vista previa se corta", () => {
    expect(cuerpoDelMensaje("  Hola\r\n¿tienen stock?  ")).toBe(
      "Hola\n¿tienen stock?",
    );
    expect(() => cuerpoDelMensaje("   ")).toThrow(BadRequestException);
    expect(() => cuerpoDelMensaje("x".repeat(1001))).toThrow(
      BadRequestException,
    );
    expect(vistaPreviaDelMensaje("Hola\n  todo bien")).toBe("Hola todo bien");
    expect(vistaPreviaDelMensaje("x".repeat(200))).toHaveLength(120);
    // Un emoji en el corte no queda partido.
    const conEmojis = vistaPreviaDelMensaje("👍".repeat(200));
    expect(Array.from(conEmojis)).toHaveLength(120);
    expect(conEmojis.endsWith("👍…")).toBe(true);
  });
});
