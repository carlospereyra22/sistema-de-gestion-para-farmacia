import { BadRequestException } from "@nestjs/common";

/**
 * Chat del catálogo (DRO-39). La farmacia con usuario le escribe a la
 * droguería desde una ventanita del catálogo y la droguería contesta desde
 * Mensajes. WhatsApp queda como link secundario.
 */
export const CHAT_INICIAL = {
  bubble: "Chateá con nosotros",
  greeting: "¡Hola! ¿En qué te podemos ayudar?",
};
export const LARGO_BURBUJA = 40;
export const LARGO_SALUDO = 200;
export const MAX_CONSULTAS = 4;
export const LARGO_CONSULTA = 60;
export const LARGO_MENSAJE = 1000;
export const MAX_FRANJAS_HORARIO = 14;
/** Tope de mensajes por minuto de un usuario del portal: frena un envío trabado. */
export const MENSAJES_POR_MINUTO = 20;

const espacios = (valor: string) => valor.trim().replace(/\s+/g, " ");

/**
 * WhatsApp de la droguería con su código de país, como lo guarda el selector
 * de teléfonos de la gestión ("+54 9 376 412-3456"). Vacío: sin link.
 */
export function telefonoDeWhatsapp(valor: string | null | undefined) {
  const texto = espacios(valor ?? "");
  if (!texto) return null;
  const digitos = texto.replace(/[\s()+.-]/g, "");
  if (!texto.startsWith("+") || !/^[1-9]\d{6,14}$/.test(digitos))
    throw new BadRequestException(
      "Revisá el número de WhatsApp: va con el código de país y sólo números.",
    );
  return texto.slice(0, 40);
}

export function burbujaDelChat(valor: string) {
  const texto = espacios(valor);
  if (texto.length > LARGO_BURBUJA)
    throw new BadRequestException(
      `El texto de la burbuja va hasta ${LARGO_BURBUJA} letras.`,
    );
  return texto;
}

export function saludoDelChat(valor: string) {
  const texto = espacios(valor);
  if (!texto) throw new BadRequestException("Escribí el saludo del chat.");
  if (texto.length > LARGO_SALUDO)
    throw new BadRequestException(`El saludo va hasta ${LARGO_SALUDO} letras.`);
  return texto;
}

/** Consultas rápidas: se descartan las vacías y las repetidas. */
export function consultasDelChat(valores: readonly string[]) {
  const consultas = [...new Set(valores.map(espacios).filter(Boolean))];
  if (consultas.length > MAX_CONSULTAS)
    throw new BadRequestException(
      `Podés tener hasta ${MAX_CONSULTAS} consultas rápidas.`,
    );
  if (consultas.some((consulta) => consulta.length > LARGO_CONSULTA))
    throw new BadRequestException(
      `Cada consulta rápida va hasta ${LARGO_CONSULTA} letras.`,
    );
  return consultas;
}

/** Una franja del horario de atención: día (0 = domingo) y horas "HH:MM". */
export type FranjaHorario = { day: number; from: string; to: string };

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutos = (hora: string) =>
  Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/**
 * Horario de atención del chat. Un día puede tener dos franjas (mañana y
 * tarde), sin pisarse. Vacío: sin horario.
 */
export function horarioDelChat(valor: unknown): FranjaHorario[] {
  if (!Array.isArray(valor))
    throw new BadRequestException("Revisá el horario de atención.");
  if (valor.length > MAX_FRANJAS_HORARIO)
    throw new BadRequestException(
      `El horario va hasta ${MAX_FRANJAS_HORARIO} franjas.`,
    );
  const franjas = valor.map((franja: unknown) => {
    const { day, from, to } = (franja ?? {}) as Record<string, unknown>;
    if (
      typeof day !== "number" ||
      !Number.isInteger(day) ||
      day < 0 ||
      day > 6 ||
      typeof from !== "string" ||
      typeof to !== "string" ||
      !HORA.test(from) ||
      !HORA.test(to)
    )
      throw new BadRequestException(
        "Revisá el horario de atención: cada franja lleva día, desde y hasta.",
      );
    if (minutos(from) >= minutos(to))
      throw new BadRequestException(
        "En el horario de atención, el desde tiene que ser antes que el hasta.",
      );
    return { day, from, to };
  });
  const ordenadas = [...franjas].sort(
    (a, b) => a.day - b.day || minutos(a.from) - minutos(b.from),
  );
  ordenadas.forEach((franja, i) => {
    const anterior = ordenadas[i - 1];
    if (
      anterior &&
      anterior.day === franja.day &&
      minutos(franja.from) < minutos(anterior.to)
    )
      throw new BadRequestException(
        "En el horario de atención, las franjas de un mismo día no se pueden pisar.",
      );
  });
  return ordenadas;
}

/** Lee el horario guardado; si estuviera roto, sin horario. */
export function horarioGuardado(valor: unknown): FranjaHorario[] {
  try {
    return horarioDelChat(valor);
  } catch {
    return [];
  }
}

const DIAS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];
/** Argentina no tiene horario de verano: siempre UTC-3. */
const DESFASE_ARGENTINA_MS = 3 * 60 * 60 * 1000;
const horaLegible = (hora: string) =>
  `${Number(hora.slice(0, 2))}:${hora.slice(3)}`;

/** Cómo atiende la droguería un día especial. */
export type ModoFeriado = "cerrado" | "especial";
/**
 * Un día especial que carga la droguería (un feriado, un puente, inventario):
 * cerrado o con horario especial. El nombre es opcional. No hay feriados
 * cargados de antemano: sólo cuentan los días que ella pone (pedido del
 * usuario, DRO-39).
 */
export type DiaEspecial = {
  date: string;
  name: string;
  mode: ModoFeriado;
  hours: { from: string; to: string }[];
};
export const MAX_DIAS_ESPECIALES = 60;
export const LARGO_NOMBRE_FERIADO = 40;
const MODOS: readonly ModoFeriado[] = ["cerrado", "especial"];

/** Suma días a una fecha "YYYY-MM-DD" (en UTC, sin horas que corran). */
export function sumarDias(fecha: string, dias: number) {
  const dia = new Date(`${fecha}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

const fechaValida = (fecha: unknown): fecha is string =>
  typeof fecha === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(fecha) &&
  !Number.isNaN(Date.parse(`${fecha}T00:00:00Z`)) &&
  new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) === fecha;

/** Franjas de un día especial: una o dos, sin pisarse. */
function franjasEspeciales(valor: unknown, fecha: string) {
  const problema = () =>
    new BadRequestException(
      `Revisá el horario especial del ${fechaCorta(fecha)}: una o dos franjas, con el desde antes que el hasta y sin pisarse.`,
    );
  if (!Array.isArray(valor) || valor.length < 1 || valor.length > 2)
    throw problema();
  const franjas = valor.map((franja: unknown) => {
    const { from, to } = (franja ?? {}) as Record<string, unknown>;
    if (
      typeof from !== "string" ||
      typeof to !== "string" ||
      !HORA.test(from) ||
      !HORA.test(to) ||
      minutos(from) >= minutos(to)
    )
      throw problema();
    return { from, to };
  });
  franjas.sort((x, y) => minutos(x.from) - minutos(y.from));
  if (franjas[1] && minutos(franjas[1].from) < minutos(franjas[0]!.to))
    throw problema();
  return franjas;
}

/**
 * Días especiales del chat: los que carga la droguería, cerrados o con
 * horario especial. Los días que ya pasaron (antes de `hoy`) se descartan.
 */
export function feriadosDelChat(valor: unknown, hoy: string): DiaEspecial[] {
  if (!Array.isArray(valor))
    throw new BadRequestException("Revisá los días especiales del horario.");
  if (valor.length > MAX_DIAS_ESPECIALES)
    throw new BadRequestException(
      `Podés cargar hasta ${MAX_DIAS_ESPECIALES} días especiales.`,
    );
  const vistos = new Set<string>();
  const dias: DiaEspecial[] = [];
  for (const item of valor as unknown[]) {
    const { date, name, mode, hours } = (item ?? {}) as Record<string, unknown>;
    if (!fechaValida(date) || !MODOS.includes(mode as ModoFeriado))
      throw new BadRequestException(
        "Revisá los días especiales: cada uno lleva fecha y cómo se atiende.",
      );
    if (vistos.has(date))
      throw new BadRequestException(
        `El ${fechaCorta(date)} está cargado dos veces en los días especiales.`,
      );
    vistos.add(date);
    const nombre = espacios(typeof name === "string" ? name : "");
    if (nombre.length > LARGO_NOMBRE_FERIADO)
      throw new BadRequestException(
        `El motivo de un día especial va hasta ${LARGO_NOMBRE_FERIADO} letras.`,
      );
    if (date < hoy) continue;
    dias.push({
      date,
      name: nombre,
      mode: mode as ModoFeriado,
      hours: mode === "especial" ? franjasEspeciales(hours, date) : [],
    });
  }
  return dias.sort((x, y) => x.date.localeCompare(y.date));
}

/** Lee los feriados guardados (también los pasados); rotos, ninguno. */
export function feriadosGuardados(valor: unknown): DiaEspecial[] {
  try {
    // "Atiende normal" (un feriado nacional que se atendía) ya no existe:
    // ese día es uno común.
    const vigentes = Array.isArray(valor)
      ? valor.filter(
          (d: unknown) =>
            (d as Record<string, unknown> | null)?.mode !== "normal",
        )
      : valor;
    return feriadosDelChat(vigentes, "0000-00-00");
  } catch {
    return [];
  }
}

const fechaCorta = (fecha: string) =>
  `${Number(fecha.slice(8, 10))}/${Number(fecha.slice(5, 7))}`;

/** La fecha ("YYYY-MM-DD"), el día de la semana y el minuto en Argentina. */
export function momentoArgentino(ahora: Date) {
  const local = new Date(ahora.getTime() - DESFASE_ARGENTINA_MS);
  return {
    fecha: local.toISOString().slice(0, 10),
    dia: local.getUTCDay(),
    minuto: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/**
 * Las franjas de una fecha: las del día de la semana, salvo que la droguería
 * haya cargado ese día como especial (cerrado o con otro horario).
 */
export function franjasDeLaFecha(
  horario: readonly FranjaHorario[],
  feriados: readonly DiaEspecial[],
  fecha: string,
  dia: number,
): { franjas: { from: string; to: string }[]; especial: DiaEspecial | null } {
  const propio = feriados.find((f) => f.date === fecha);
  if (propio) return { franjas: propio.hours, especial: propio };
  return { franjas: horario.filter((f) => f.day === dia), especial: null };
}

/** Por qué no se atiende ahora: "Hoy no atendemos (Inventario)." */
function motivoFueraDeHorario(especial: DiaEspecial | null) {
  if (!especial) return "Estamos fuera de horario.";
  const nombre = especial.name ? ` (${especial.name})` : "";
  return especial.mode === "cerrado"
    ? `Hoy no atendemos${nombre}.`
    : `Hoy atendemos con horario especial${nombre}.`;
}

/** Hasta cuántos días adelante se busca cuándo se vuelve a atender. */
const DIAS_A_BUSCAR = 21;

/**
 * Si el chat está atendido ahora y, si no, el aviso para la farmacia con
 * cuándo le responden ("Te respondemos mañana a las 8:00"), contando los
 * feriados. Sin horario cargado, no se avisa nada.
 */
export function avisoFueraDeHorario(
  horario: readonly FranjaHorario[],
  ahora: Date,
  feriados: readonly DiaEspecial[] = [],
): string | null {
  if (!horario.length) return null;
  const { fecha, dia, minuto } = momentoArgentino(ahora);
  const hoy = franjasDeLaFecha(horario, feriados, fecha, dia);
  const atendido = hoy.franjas.some(
    (f) => minutos(f.from) <= minuto && minuto < minutos(f.to),
  );
  if (atendido) return null;
  const motivo = motivoFueraDeHorario(hoy.especial);
  for (let dias = 0; dias <= DIAS_A_BUSCAR; dias += 1) {
    const otraFecha = sumarDias(fecha, dias);
    const otroDia = (dia + dias) % 7;
    const proxima = (
      dias === 0
        ? hoy.franjas
        : franjasDeLaFecha(horario, feriados, otraFecha, otroDia).franjas
    )
      .filter((f) => dias > 0 || minutos(f.from) > minuto)
      .sort((a, b) => minutos(a.from) - minutos(b.from))[0];
    if (!proxima) continue;
    const cuando =
      dias === 0
        ? "hoy"
        : dias === 1
          ? "mañana"
          : dias < 7
            ? `el ${DIAS[otroDia]}`
            : `el ${DIAS[otroDia]} ${fechaCorta(otraFecha)}`;
    return `${motivo} Te respondemos ${cuando} a las ${horaLegible(proxima.from)}.`;
  }
  return `${motivo} Te respondemos apenas volvamos.`;
}

/** Texto de un mensaje: sin espacios de más al principio y al final. */
/** Cuánto dura el "escribiendo" sin otro aviso (se avisa cada 3 segundos). */
export const ESCRIBIENDO_DURA_MS = 8_000;
/** Cada cuánto avisa el que escribe (como mucho). */
export const AVISO_ESCRIBIENDO_MS = 3_000;

/**
 * Si el otro lo ve escribiendo (DRO-40): tecleó hace poco y después de su
 * último mensaje (al mandarlo, dejan de verse los puntitos).
 */
export function estaEscribiendo(
  tecleo: Date | null,
  ultimoMensaje: Date | null,
  ahora = new Date(),
) {
  return Boolean(
    tecleo &&
    ahora.getTime() - tecleo.getTime() < ESCRIBIENDO_DURA_MS &&
    (!ultimoMensaje || tecleo > ultimoMensaje),
  );
}

export function cuerpoDelMensaje(valor: string) {
  const texto = valor.replace(/\r\n/g, "\n").trim();
  if (!texto) throw new BadRequestException("Escribí el mensaje.");
  if (texto.length > LARGO_MENSAJE)
    throw new BadRequestException(
      `El mensaje va hasta ${LARGO_MENSAJE} letras.`,
    );
  return texto;
}

/** Principio del mensaje para la bandeja de Mensajes. */
export function vistaPreviaDelMensaje(cuerpo: string) {
  // Por caracteres completos: un emoji no se parte al medio.
  const letras = Array.from(espacios(cuerpo));
  return letras.length > 120
    ? `${letras.slice(0, 119).join("")}…`
    : letras.join("");
}
