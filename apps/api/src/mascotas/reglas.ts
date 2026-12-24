/** Reglas puras de las mascotas de una veterinaria (SISTEMA-202). */
import type { FiltroDeProximos, TipoDeAtencion } from "@gestion/contracts";

import { primerNombre } from "../seguimientos/reglas";

const DIA = 86_400_000;

export const comoFecha = (dia: string) => new Date(`${dia}T00:00:00Z`);
export const comoDia = (fecha: Date) => fecha.toISOString().slice(0, 10);

/** Una fecha que existe: "2026-02-30" tiene el formato pero no es un día. */
export function esDia(dia: string) {
  const fecha = comoFecha(dia);
  return !Number.isNaN(fecha.getTime()) && comoDia(fecha) === dia;
}

export const diasHasta = (dia: string, hoy: string) =>
  Math.round((comoFecha(dia).getTime() - comoFecha(hoy).getTime()) / DIA);

export const sumarDias = (dia: string, dias: number) =>
  comoDia(new Date(comoFecha(dia).getTime() + dias * DIA));

/** Lo que se junta en un mismo aviso: lo que viene y lo que se pasó hace poco. */
export const JUNTAR = { desde: -90, hasta: 30 } as const;

/** Hasta qué día llega cada filtro; ATRASADOS, hasta ayer. */
export const hastaDe = (filtro: FiltroDeProximos, hoy: string) =>
  sumarDias(hoy, { ATRASADOS: -1, SEMANA: 7, MES: 30 }[filtro]);

const clave = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export type AtencionParaCumplir = {
  id: string;
  tipo: string;
  titulo: string;
  fecha: Date;
  createdAt: Date;
  proximaFecha: Date | null;
};

/**
 * Si la atención posterior es la que se esperaba. Una vacuna o un
 * antiparasitario, sólo si es el mismo: la antirrábica no reemplaza a la
 * quíntuple. El control de una cirugía o de un estudio se hace en una consulta.
 */
export function cumple(
  esperada: { tipo: string; titulo: string },
  posterior: { tipo: string; titulo: string },
) {
  const tipo = esperada.tipo as TipoDeAtencion;
  if (tipo === "VACUNA" || tipo === "DESPARASITACION")
    return (
      posterior.tipo === tipo &&
      clave(posterior.titulo) === clave(esperada.titulo)
    );
  return (
    posterior.tipo === tipo ||
    (posterior.tipo === "CONSULTA" &&
      (tipo === "CIRUGIA" || tipo === "ESTUDIO"))
  );
}

/**
 * Con qué atención se cumplió la próxima fecha de cada una (o null). Mira toda la
 * historia y no el orden en que se cargó: pasar después las vacunas viejas de la
 * libreta no deja avisos de más.
 */
export function cumplidas(
  atenciones: readonly AtencionParaCumplir[],
): Map<string, string | null> {
  const orden = [...atenciones].sort(
    (a, b) =>
      a.fecha.getTime() - b.fecha.getTime() ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );
  return new Map(
    orden.map((atencion, i) => [
      atencion.id,
      atencion.proximaFecha
        ? (orden
            .slice(i + 1)
            .find(
              (otra) =>
                otra.fecha.getTime() > atencion.fecha.getTime() &&
                cumple(atencion, otra),
            )?.id ?? null)
        : null,
    ]),
  );
}

const QUE_LE_TOCA: Record<TipoDeAtencion, string> = {
  CONSULTA: "el control",
  VACUNA: "la vacuna",
  DESPARASITACION: "el antiparasitario",
  CIRUGIA: "el control de la cirugía",
  ESTUDIO: "el control del estudio",
  PELUQUERIA: "el turno de baño y peluquería",
};

type LoQueLeToca = {
  mascota: string;
  tipo: TipoDeAtencion;
  titulo: string;
  fecha: string;
  dias: number;
};

/** «el 05/01 le toca la vacuna (Antirrábica)». */
function cuandoYQue(datos: LoQueLeToca) {
  const dia = `${datos.fecha.slice(8, 10)}/${datos.fecha.slice(5, 7)}`;
  // En una vacuna o un antiparasitario el nombre dice cuál es.
  const que =
    datos.tipo === "VACUNA" || datos.tipo === "DESPARASITACION"
      ? `${QUE_LE_TOCA[datos.tipo]} (${datos.titulo})`
      : QUE_LE_TOCA[datos.tipo];
  return datos.dias < 0
    ? `le tocaba ${que} el ${dia}`
    : datos.dias === 0
      ? `hoy le toca ${que}`
      : `el ${dia} le toca ${que}`;
}

/** El aviso para el dueño; en la pantalla se puede retocar antes de mandarlo. */
export function mensajeDeProximo(
  datos: LoQueLeToca & { cliente: string; empresa: string },
) {
  return `Hola ${primerNombre(datos.cliente)}! Te escribimos de ${datos.empresa}. A ${datos.mascota} ${cuandoYQue(datos)}. Escribinos y lo coordinamos.`;
}

export const minutoDe = (hora: string) =>
  Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

type Lugar = { hora: string; minutos: number; profesional: string | null };

/**
 * Dos turnos que se pisan: del mismo profesional y a la misma hora. Sin
 * profesional en los dos, también: es la agenda de uno solo.
 */
export const sePisan = (a: Lugar, b: Lugar) =>
  clave(a.profesional ?? "") === clave(b.profesional ?? "") &&
  minutoDe(a.hora) < minutoDe(b.hora) + b.minutos &&
  minutoDe(b.hora) < minutoDe(a.hora) + a.minutos;

const DIAS = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];

/** El recordatorio de un turno. El motivo no va: es de la historia clínica. */
export function mensajeDeTurno(datos: {
  cliente: string;
  mascota: string;
  empresa: string;
  fecha: string;
  hora: string;
  hoy: string;
}) {
  const dia = `${DIAS[comoFecha(datos.fecha).getUTCDay()]} ${datos.fecha.slice(8, 10)}/${datos.fecha.slice(5, 7)}`;
  const faltan = diasHasta(datos.fecha, datos.hoy);
  const cuando =
    faltan === 0 ? "hoy" : faltan === 1 ? `mañana ${dia}` : `el ${dia}`;
  return `Hola ${primerNombre(datos.cliente)}! Te escribimos de ${datos.empresa}. Te recordamos el turno de ${datos.mascota}: ${cuando} a las ${datos.hora}. ¿Nos confirmás?`;
}

/** Un solo aviso por todo lo que les toca a los animales de un dueño. */
export function mensajeDeVarios(datos: {
  cliente: string;
  empresa: string;
  items: LoQueLeToca[];
}) {
  return [
    `Hola ${primerNombre(datos.cliente)}! Te escribimos de ${datos.empresa} por tus mascotas:`,
    ...datos.items.map((item) => `- A ${item.mascota} ${cuandoYQue(item)}.`),
    "Escribinos y lo coordinamos.",
  ].join("\n");
}
