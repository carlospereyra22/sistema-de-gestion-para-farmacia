import { describe, expect, it } from "vitest";

import {
  desdeQueHora,
  diaLargo,
  horasDeTurno,
  masMinutos,
  primeraHoraLibre,
  semanaDe,
  textoDeTurno,
} from "./turnos";

const turno = (
  hora: string,
  minutos = 30,
  estado: "PENDIENTE" | "CANCELADO" = "PENDIENTE",
  profesional: string | null = null,
) => ({ hora, minutos, estado, profesional });

describe("agenda de turnos (SISTEMA-202)", () => {
  it("la semana va de lunes a domingo, también cruzando el año", () => {
    expect(semanaDe("2027-01-01")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(semanaDe("2027-01-03")[0]).toBe("2026-12-28");
    expect(diaLargo("2026-12-26")).toBe("Sábado 26 de diciembre");
  });

  it("propone el primer lugar libre", () => {
    expect(primeraHoraLibre([], "")).toBe("09:00");
    expect(primeraHoraLibre([turno("09:30"), turno("09:00")], "")).toBe(
      "10:00",
    );
    // Un cancelado y el de otro profesional no ocupan.
    expect(
      primeraHoraLibre(
        [
          turno("09:00", 30, "CANCELADO"),
          turno("09:00", 30, "PENDIENTE", "Ana"),
        ],
        "",
      ),
    ).toBe("09:00");
    expect(primeraHoraLibre([turno("09:15", 45)], "")).toBe("10:00");
  });

  it("para hoy no propone una hora que ya pasó", () => {
    const alas = (hora: string) => new Date(`2026-12-24T${hora}:00-03:00`);
    expect(desdeQueHora("2026-12-24", alas("16:07"))).toBe("16:15");
    expect(desdeQueHora("2026-12-24", alas("07:00"))).toBe("09:00");
    expect(desdeQueHora("2026-12-24", alas("23:50"))).toBe("23:50");
    expect(desdeQueHora("2026-12-26", alas("16:07"))).toBe("09:00");
  });

  it("horas y textos", () => {
    expect(masMinutos("10:30", 45)).toBe("11:15");
    expect(horasDeTurno("10:20")).toContain("10:20");
    expect(horasDeTurno("10:15")).toHaveLength(72);
    expect(textoDeTurno({ fecha: "2026-12-26", hora: "10:30" })).toBe(
      "Turno el 26/12 a las 10:30",
    );
  });
});
