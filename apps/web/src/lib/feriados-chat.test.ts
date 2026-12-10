import { describe, expect, it } from "vitest";

import {
  conModo,
  diaEspecialNuevo,
  diasQueVienen,
  fechaDeFeriado,
  hoyEnArgentina,
  problemaDeLosFeriados,
} from "./feriados-chat";

const hoy = "2026-12-05";

describe("días especiales del chat (DRO-39)", () => {
  it("muestra sólo los que vienen, por fecha", () => {
    const dias = diasQueVienen(
      [
        { date: "2026-12-24", name: "", mode: "cerrado", hours: [] },
        { date: "2026-12-01", name: "Ya pasó", mode: "cerrado", hours: [] },
        diaEspecialNuevo("2026-12-08"),
      ],
      hoy,
    );
    expect(dias.map((d) => d.date)).toEqual(["2026-12-08", "2026-12-24"]);
  });

  it("un día nuevo arranca con horario especial de 9 a 13 y se revisa", () => {
    const dia = diaEspecialNuevo("2026-12-24");
    expect(dia).toMatchObject({ mode: "especial", name: "" });
    expect(dia.hours).toEqual([{ from: "09:00", to: "13:00" }]);
    // Sin motivo vale.
    expect(problemaDeLosFeriados([dia], hoy)).toBeNull();
    expect(
      problemaDeLosFeriados(
        [{ ...dia, hours: [{ from: "13:00", to: "09:00" }] }],
        hoy,
      ),
    ).toMatch(/Jue 24 dic/);
    const cerrado = conModo(dia, "cerrado");
    expect(cerrado.hours).toEqual([]);
    expect(conModo(cerrado, "especial").hours).toEqual([
      { from: "09:00", to: "13:00" },
    ]);
  });

  it("muestra la fecha corta y el año si es otro", () => {
    expect(fechaDeFeriado("2026-12-08", hoy)).toBe("Mar 8 dic");
    expect(fechaDeFeriado("2027-01-01", hoy)).toBe("Vie 1 ene 2027");
    expect(hoyEnArgentina(new Date("2026-12-06T02:00:00Z"))).toBe("2026-12-05");
  });
});
