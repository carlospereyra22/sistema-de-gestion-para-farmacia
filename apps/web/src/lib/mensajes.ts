import type { FranjaHorario } from "./catalogo-online-api";
import type { MensajeChat, ResumenSinLeer } from "./mensajes-api";

/** Mensajes del chat del catálogo en la gestión (DRO-39): lógica pura. */

/** Junta lo que llegó con lo que ya había, sin repetir y en orden. */
export function unirMensajes(
  actuales: readonly MensajeChat[],
  nuevos: readonly MensajeChat[],
): MensajeChat[] {
  const porId = new Map(actuales.map((m) => [m.id, m]));
  for (const mensaje of nuevos) porId.set(mensaje.id, mensaje);
  return [...porId.values()].sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

const ZONA = "America/Argentina/Buenos_Aires";
const diaCivil = (fecha: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(fecha);

export const horaDelMensaje = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: ZONA,
  }).format(new Date(iso));

/** Separador de día: "Hoy", "Ayer" o "lun 7 dic". */
export function diaDelMensaje(iso: string, ahora = new Date()) {
  const dia = diaCivil(new Date(iso));
  if (dia === diaCivil(ahora)) return "Hoy";
  if (dia === diaCivil(new Date(ahora.getTime() - 86_400_000))) return "Ayer";
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: ZONA,
  })
    .format(new Date(iso))
    .replace(/\./g, "");
}

/** Cuándo fue el último mensaje, para la bandeja: la hora si fue hoy. */
export function cuandoEnBandeja(iso: string, ahora = new Date()) {
  const dia = diaDelMensaje(iso, ahora);
  return dia === "Hoy" ? horaDelMensaje(iso) : dia;
}

/**
 * Aviso emergente de mensaje nuevo: sólo si el último sin leer es más nuevo
 * que el que ya se conocía. En la primera consulta no avisa (ya estaban).
 */
export function avisoDeMensajeNuevo(
  anterior: string | null | undefined,
  resumen: ResumenSinLeer,
) {
  const ultimo = resumen.ultimo;
  if (anterior === undefined || !ultimo) return null;
  if (anterior !== null && ultimo.at <= anterior) return null;
  return {
    titulo: `Mensaje de ${ultimo.customerName}`,
    mensaje: ultimo.preview,
    chatId: ultimo.chatId,
  };
}

/** Días del horario, de lunes a domingo (0 = domingo, como la API). */
export const DIAS_SEMANA = [
  { day: 1, nombre: "Lunes" },
  { day: 2, nombre: "Martes" },
  { day: 3, nombre: "Miércoles" },
  { day: 4, nombre: "Jueves" },
  { day: 5, nombre: "Viernes" },
  { day: 6, nombre: "Sábado" },
  { day: 0, nombre: "Domingo" },
] as const;

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Horas para elegir en el horario, de a media hora. Si la guardada no cae en
 * media hora (08:15), se suma para no perderla.
 */
export function horasDelDia(actual?: string): string[] {
  const horas = Array.from(
    { length: 48 },
    (_, i) =>
      `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
  );
  if (actual && HORA.test(actual) && !horas.includes(actual))
    return [...horas, actual].sort();
  return horas;
}

/** Revisa el horario antes de guardar; null si está bien. */
export function problemaDelHorario(horario: readonly FranjaHorario[]) {
  for (const franja of horario) {
    if (!HORA.test(franja.from) || !HORA.test(franja.to))
      return "Revisá el horario: cada franja lleva desde y hasta (por ejemplo 08:00 a 12:00).";
    if (franja.from >= franja.to)
      return "Revisá el horario: el desde tiene que ser antes que el hasta.";
  }
  for (const { day } of DIAS_SEMANA) {
    const delDia = horario
      .filter((f) => f.day === day)
      .sort((a, b) => a.from.localeCompare(b.from));
    if (delDia.some((f, i) => i > 0 && f.from < delDia[i - 1]!.to))
      return "Revisá el horario: las franjas de un mismo día no se pueden pisar.";
  }
  return null;
}
