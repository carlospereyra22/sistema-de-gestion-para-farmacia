import type { DiaEspecial, ModoFeriado } from "./catalogo-online-api";

/**
 * Días especiales del horario del chat (DRO-39). No hay feriados cargados de
 * antemano: la droguería pone el día que atiende con horario especial (o que
 * no atiende) y listo. El motivo es opcional.
 */

export const MAX_DIAS_ESPECIALES = 60;
export const LARGO_NOMBRE_FERIADO = 40;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Horario con el que arranca un día especial nuevo. */
export const FRANJA_ESPECIAL = { from: "09:00", to: "13:00" };

/** Hoy en Argentina ("YYYY-MM-DD"): siempre UTC-3. */
export const hoyEnArgentina = (ahora = new Date()) =>
  new Date(ahora.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** Los días que vienen (desde hoy), por fecha. */
export function diasQueVienen(
  dias: readonly DiaEspecial[],
  hoy: string,
): DiaEspecial[] {
  return dias
    .filter((d) => d.date >= hoy)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Un día nuevo, con horario especial de 9 a 13. */
export const diaEspecialNuevo = (fecha: string): DiaEspecial => ({
  date: fecha,
  name: "",
  mode: "especial",
  hours: [FRANJA_ESPECIAL],
});

/** Cambia cómo se atiende: el horario especial arranca de 9 a 13. */
export function conModo(dia: DiaEspecial, mode: ModoFeriado): DiaEspecial {
  return {
    ...dia,
    mode,
    hours:
      mode === "especial"
        ? dia.hours.length
          ? dia.hours
          : [FRANJA_ESPECIAL]
        : [],
  };
}

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

/** "Mar 8 dic", y con el año si no es el de `hoy`. */
export function fechaDeFeriado(fecha: string, hoy: string) {
  const dia = new Date(`${fecha}T00:00:00Z`);
  const texto = `${DIAS[dia.getUTCDay()]} ${dia.getUTCDate()} ${MESES[dia.getUTCMonth()]}`;
  return fecha.slice(0, 4) === hoy.slice(0, 4)
    ? texto
    : `${texto} ${fecha.slice(0, 4)}`;
}

/** El primer problema de los días especiales, con el mismo criterio que la API. */
export function problemaDeLosFeriados(
  dias: readonly DiaEspecial[],
  hoy: string,
) {
  const vigentes = diasQueVienen(dias, hoy);
  if (vigentes.length > MAX_DIAS_ESPECIALES)
    return `Podés cargar hasta ${MAX_DIAS_ESPECIALES} días especiales.`;
  for (const dia of vigentes) {
    const fecha = fechaDeFeriado(dia.date, hoy);
    if (dia.name.trim().length > LARGO_NOMBRE_FERIADO)
      return `El motivo de un día especial va hasta ${LARGO_NOMBRE_FERIADO} letras.`;
    if (dia.mode !== "especial") continue;
    const franjas = [...dia.hours].sort((a, b) => a.from.localeCompare(b.from));
    if (
      !franjas.length ||
      franjas.some(
        (f) => !HORA.test(f.from) || !HORA.test(f.to) || f.from >= f.to,
      ) ||
      (franjas[1] && franjas[1].from < franjas[0]!.to)
    )
      return `Revisá el horario especial del ${fecha}: el desde va antes que el hasta y los turnos no se pisan.`;
  }
  return null;
}
