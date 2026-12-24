import {
  ESTADOS_DE_TURNO,
  type EstadoDeTurno,
  type ProximoTurno,
  type TurnoDeMascota,
} from "@gestion/contracts";

/** Cuentas de la agenda de una veterinaria (SISTEMA-202). */
const DIA = 86_400_000;
const comoFecha = (dia: string) => new Date(`${dia}T00:00:00Z`);

export const sumarDias = (dia: string, dias: number) =>
  new Date(comoFecha(dia).getTime() + dias * DIA).toISOString().slice(0, 10);

/** Los siete días de la semana de esa fecha, de lunes a domingo. */
export function semanaDe(dia: string): string[] {
  const lunes = sumarDias(dia, -((comoFecha(dia).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

const formato = (opciones: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("es-AR", { ...opciones, timeZone: "UTC" });
  return (dia: string) => f.format(comoFecha(dia));
};
/** "lun" */
export const diaCorto = (dia: string) =>
  formato({ weekday: "short" })(dia).replace(".", "");
/** "Sábado 26 de diciembre" */
export const diaLargo = (dia: string) => {
  const texto = formato({ weekday: "long", day: "numeric", month: "long" })(
    dia,
  ).replace(",", "");
  return texto[0]!.toLocaleUpperCase("es") + texto.slice(1);
};

/** "10:30" más 45 minutos: "11:15". */
export function masMinutos(hora: string, minutos: number) {
  const total =
    (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)) + minutos) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Cada quince minutos, de 6 a 23:45, y la guardada si es otra. */
export function horasDeTurno(actual: string) {
  const horas = Array.from({ length: 72 }, (_, i) =>
    masMinutos("06:00", i * 15),
  );
  return horas.includes(actual) ? horas : [...horas, actual].sort();
}

export const DURACIONES = [15, 20, 30, 45, 60, 90, 120, 180];
export const duracion = (minutos: number) =>
  minutos < 60
    ? `${minutos} min`
    : `${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ""}`;

export const nombreDeEstado = (estado: EstadoDeTurno) =>
  ESTADOS_DE_TURNO.find(({ codigo }) => codigo === estado)?.nombre ?? estado;

export const ocupa = (estado: EstadoDeTurno) =>
  estado === "PENDIENTE" || estado === "CONFIRMADO" || estado === "ESPERA";

/** Desde qué hora se propone: a las 9 o, si es hoy y ya pasó, el cuarto que viene. */
export function desdeQueHora(dia: string, ahora = new Date()) {
  const zona = "America/Argentina/Buenos_Aires";
  if (ahora.toLocaleDateString("en-CA", { timeZone: zona }) !== dia)
    return "09:00";
  const hora = ahora.toLocaleTimeString("en-GB", {
    timeZone: zona,
    hour: "2-digit",
    minute: "2-digit",
  });
  const proximo = masMinutos(hora, 15 - (Number(hora.slice(3)) % 15));
  // Pasada la medianoche no hay más lugar hoy: queda la hora que es.
  if (proximo < hora) return hora;
  return proximo > "09:00" ? proximo : "09:00";
}

/** El primer lugar libre de ese día para ese profesional. */
export function primeraHoraLibre(
  delDia: readonly Pick<
    TurnoDeMascota,
    "hora" | "minutos" | "profesional" | "estado"
  >[],
  profesional: string,
  desde = "09:00",
) {
  let hora = desde;
  for (const t of [...delDia].sort((a, b) => a.hora.localeCompare(b.hora))) {
    if (!ocupa(t.estado) || (t.profesional ?? "") !== profesional) continue;
    if (t.hora >= masMinutos(hora, 30)) break;
    const fin = masMinutos(t.hora, t.minutos);
    if (fin > hora) hora = fin;
  }
  return hora;
}

/** "Turno el 26/12 a las 10:30". */
export const textoDeTurno = (t: Pick<ProximoTurno, "fecha" | "hora">) =>
  `Turno el ${t.fecha.slice(8, 10)}/${t.fecha.slice(5, 7)} a las ${t.hora}`;
