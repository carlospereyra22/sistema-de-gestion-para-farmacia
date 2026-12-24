import {
  comoFecha,
  cumple,
  cumplidas,
  diasHasta,
  esDia,
  hastaDe,
  mensajeDeProximo,
  mensajeDeTurno,
  mensajeDeVarios,
  sePisan,
  type AtencionParaCumplir,
} from "./reglas";

const atencion = (
  id: string,
  tipo: string,
  titulo: string,
  fecha: string,
  proxima: string | null = null,
  cargada = fecha,
): AtencionParaCumplir => ({
  id,
  tipo,
  titulo,
  fecha: comoFecha(fecha),
  createdAt: comoFecha(cargada),
  proximaFecha: proxima ? comoFecha(proxima) : null,
});

describe("próximas fechas de una mascota (SISTEMA-202)", () => {
  it("una vacuna se cumple sólo con la misma, se escriba como se escriba", () => {
    const quintuple = { tipo: "VACUNA", titulo: "Quíntuple" };
    expect(cumple(quintuple, { tipo: "VACUNA", titulo: "quintuple " })).toBe(
      true,
    );
    expect(cumple(quintuple, { tipo: "VACUNA", titulo: "Antirrábica" })).toBe(
      false,
    );
    expect(cumple(quintuple, { tipo: "CONSULTA", titulo: "Quíntuple" })).toBe(
      false,
    );
  });

  it("el control de una cirugía o un estudio es la consulta siguiente", () => {
    for (const tipo of ["CONSULTA", "CIRUGIA", "ESTUDIO"])
      expect(
        cumple({ tipo, titulo: "Uno" }, { tipo: "CONSULTA", titulo: "Otro" }),
      ).toBe(true);
    expect(
      cumple(
        { tipo: "CONSULTA", titulo: "Otitis" },
        { tipo: "PELUQUERIA", titulo: "Baño" },
      ),
    ).toBe(false);
  });

  it("mira las fechas y no el orden en que se cargaron", () => {
    const r = cumplidas([
      atencion("nueva", "VACUNA", "Séxtuple", "2026-10-01", "2027-10-01"),
      // Pasada después, de la libreta: no deja un aviso atrasado.
      atencion(
        "vieja",
        "VACUNA",
        "Sextuple",
        "2025-10-01",
        "2026-10-01",
        "2026-12-01",
      ),
      atencion("otra", "VACUNA", "Antirrábica", "2025-10-01", "2026-10-01"),
    ]);
    expect(r.get("vieja")).toBe("nueva");
    expect(r.get("nueva")).toBeNull();
    expect(r.get("otra")).toBeNull();
  });

  it("dos del mismo día no se cumplen entre sí", () => {
    const r = cumplidas([
      atencion("a", "CONSULTA", "Otitis", "2026-12-01", "2026-12-08"),
      atencion("b", "CONSULTA", "Piel", "2026-12-01"),
    ]);
    expect(r.get("a")).toBeNull();
  });

  it("los plazos y las fechas", () => {
    expect(hastaDe("ATRASADOS", "2026-12-24")).toBe("2026-12-23");
    expect(hastaDe("SEMANA", "2026-12-28")).toBe("2027-01-04");
    expect(diasHasta("2027-01-01", "2026-12-24")).toBe(8);
    expect(esDia("2026-02-28")).toBe(true);
    expect(esDia("2026-02-30")).toBe(false);
    expect(esDia("no")).toBe(false);
  });

  it("el mensaje dice qué le toca y cuándo", () => {
    const datos = {
      cliente: "PEREZ, ROSA",
      mascota: "Luna",
      empresa: "Vet Sur",
      tipo: "VACUNA" as const,
      titulo: "Antirrábica",
      fecha: "2027-01-05",
    };
    expect(mensajeDeProximo({ ...datos, dias: 12 })).toBe(
      "Hola Rosa! Te escribimos de Vet Sur. A Luna el 05/01 le toca la vacuna (Antirrábica). Escribinos y lo coordinamos.",
    );
    expect(mensajeDeProximo({ ...datos, dias: -3 })).toContain(
      "le tocaba la vacuna (Antirrábica) el 05/01",
    );
    // El motivo de una consulta es de la historia clínica: no va en el aviso.
    expect(
      mensajeDeProximo({
        ...datos,
        tipo: "CONSULTA",
        titulo: "Tumor de piel",
        dias: 0,
      }),
    ).toBe(
      "Hola Rosa! Te escribimos de Vet Sur. A Luna hoy le toca el control. Escribinos y lo coordinamos.",
    );
  });

  it("dos turnos se pisan sólo con el mismo profesional", () => {
    const turno = (
      hora: string,
      minutos = 30,
      profesional: string | null = "Dra. Gómez",
    ) => ({ hora, minutos, profesional });
    expect(sePisan(turno("10:00"), turno("10:15"))).toBe(true);
    // Uno termina cuando empieza el otro.
    expect(sePisan(turno("10:00"), turno("10:30"))).toBe(false);
    expect(sePisan(turno("10:00", 60), turno("10:30"))).toBe(true);
    expect(sePisan(turno("10:00"), turno("10:00", 30, "Dr. Sosa"))).toBe(false);
    expect(sePisan(turno("10:00"), turno("10:00", 30, "dra gomez"))).toBe(true);
    expect(sePisan(turno("10:00", 30, null), turno("10:15", 30, null))).toBe(
      true,
    );
  });

  it("el recordatorio del turno dice el día y la hora", () => {
    const datos = {
      cliente: "Rosa Díaz",
      mascota: "Luna",
      empresa: "Vet Sur",
      fecha: "2026-12-26",
      hora: "10:30",
    };
    expect(mensajeDeTurno({ ...datos, hoy: "2026-12-24" })).toBe(
      "Hola Rosa! Te escribimos de Vet Sur. Te recordamos el turno de Luna: el sábado 26/12 a las 10:30. ¿Nos confirmás?",
    );
    expect(mensajeDeTurno({ ...datos, hoy: "2026-12-26" })).toContain(
      "Luna: hoy a las 10:30",
    );
  });

  it("varios animales de un dueño van en un solo mensaje", () => {
    expect(
      mensajeDeVarios({
        cliente: "Rosa Díaz",
        empresa: "Vet Sur",
        items: [
          {
            mascota: "Luna",
            tipo: "VACUNA",
            titulo: "Antirrábica",
            fecha: "2027-01-05",
            dias: 12,
          },
          {
            mascota: "Milo",
            tipo: "CONSULTA",
            titulo: "Tumor de piel",
            fecha: "2026-12-20",
            dias: -4,
          },
        ],
      }),
    ).toBe(
      "Hola Rosa! Te escribimos de Vet Sur por tus mascotas:\n- A Luna el 05/01 le toca la vacuna (Antirrábica).\n- A Milo le tocaba el control el 20/12.\nEscribinos y lo coordinamos.",
    );
  });
});
