import {
  ESPECIES,
  TIPOS_DE_ATENCION,
  type AtencionDeMascota,
  type Especie,
  type Mascota,
  type ProximoDeMascota,
  type TipoDeAtencion,
} from "@gestion/contracts";

import { fechaCorta } from "./ficha-cliente";

/** Textos y cuentas de las mascotas de una veterinaria (SISTEMA-202). */
export const nombreDeEspecie = (especie: Especie) =>
  ESPECIES.find(({ codigo }) => codigo === especie)?.nombre ?? "Mascota";

export const nombreDeTipo = (tipo: TipoDeAtencion) =>
  TIPOS_DE_ATENCION.find(({ codigo }) => codigo === tipo)?.nombre ?? "Atención";

export const hoyEnArgentina = () =>
  new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });

/** "3 años", "5 meses", "20 días"; hasta que falleció, si falleció. */
export function edad(nacimiento: string | null, hasta: string): string | null {
  if (!nacimiento || nacimiento > hasta) return null;
  const [a1, m1, d1] = nacimiento.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const [a2, m2, d2] = hasta.split("-").map(Number) as [number, number, number];
  const meses = (a2 - a1) * 12 + m2 - m1 - (d2 < d1 ? 1 : 0);
  if (meses >= 24) return `${Math.floor(meses / 12)} años`;
  if (meses >= 12) return meses === 12 ? "1 año" : `1 año y ${meses - 12} m`;
  if (meses >= 1) return meses === 1 ? "1 mes" : `${meses} meses`;
  const dias = Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${nacimiento}T00:00:00Z`)) /
      86_400_000,
  );
  return dias === 1 ? "1 día" : `${dias} días`;
}

/** "Perro · Caniche · Hembra castrada · 3 años". */
export function descripcion(
  m: Pick<
    Mascota,
    "especie" | "raza" | "sexo" | "castrada" | "nacimiento" | "fallecidaOn"
  >,
  hoy: string,
) {
  const sexo =
    m.sexo === "HEMBRA"
      ? `Hembra${m.castrada ? " castrada" : ""}`
      : m.sexo === "MACHO"
        ? `Macho${m.castrada ? " castrado" : ""}`
        : m.castrada
          ? "Castrado"
          : null;
  return [
    nombreDeEspecie(m.especie),
    m.raza,
    sexo,
    edad(m.nacimiento, m.fallecidaOn ?? hoy),
  ]
    .filter(Boolean)
    .join(" · ");
}

export const pesoEnKilos = (gramos: number) =>
  `${(gramos / 1000).toLocaleString("es-AR", { maximumFractionDigits: 3 })} kg`;

export const temperatura = (decimas: number) =>
  `${(decimas / 10).toLocaleString("es-AR", { minimumFractionDigits: 1 })} °C`;

/**
 * "12,5" o "12.5" en la unidad chica (gramos, décimas). `null` si está vacío y
 * `undefined` si no se entiende: "1.250" no se adivina si son mil o uno.
 */
export function numeroEscrito(
  valor: string,
  decimales: number,
): number | null | undefined {
  const texto = valor.trim();
  if (!texto) return null;
  const partes = /^(\d{1,4})(?:([.,])(\d+))?$/.exec(texto);
  if (!partes || (partes[3]?.length ?? 0) > decimales) return undefined;
  if (partes[2] === "." && partes[3]?.length === 3) return undefined;
  return (
    Number(partes[1]) * 10 ** decimales +
    Number((partes[3] ?? "").padEnd(decimales, "0") || 0)
  );
}

/** Un número guardado, para volver a editarlo: 12500 → "12,5". */
export const paraEscribir = (valor: number | null, decimales: number) =>
  valor === null ? "" : String(valor / 10 ** decimales).replace(".", ",");

/** El último peso y cuánto cambió contra el anterior. */
export function ultimoPeso(atenciones: readonly AtencionDeMascota[]) {
  const pesos = atenciones.filter((a) => a.pesoGramos !== null && !a.anulada);
  const [ultimo, anterior] = pesos;
  if (!ultimo) return null;
  const cambio = anterior ? ultimo.pesoGramos! - anterior.pesoGramos! : null;
  return {
    peso: pesoEnKilos(ultimo.pesoGramos!),
    fecha: ultimo.fecha,
    cambio:
      cambio === null
        ? null
        : cambio === 0
          ? "Igual que la vez anterior"
          : `${cambio > 0 ? "+" : "−"}${pesoEnKilos(Math.abs(cambio))} desde el ${fechaCorta(anterior!.fecha)}`,
  };
}

export type Tono = "rojo" | "ambar" | "verde";

/** "Se le pasó hace 3 días", "Hoy", "En 5 días". */
export function cuandoLeToca(p: Pick<ProximoDeMascota, "dias" | "fecha">): {
  texto: string;
  tono: Tono;
} {
  const dias = Math.abs(p.dias);
  const cantidad = dias === 1 ? "1 día" : `${dias} días`;
  if (p.dias < 0)
    return {
      texto:
        dias <= 60
          ? `Se le pasó hace ${cantidad}`
          : `Se le pasó el ${fechaCorta(p.fecha)}`,
      tono: "rojo",
    };
  if (p.dias === 0) return { texto: "Le toca hoy", tono: "ambar" };
  if (p.dias <= 7)
    return {
      texto: p.dias === 1 ? "Le toca mañana" : `Le toca en ${cantidad}`,
      tono: "ambar",
    };
  return { texto: `Le toca el ${fechaCorta(p.fecha)}`, tono: "verde" };
}

/**
 * Nombres para elegir con un toque, así la próxima fecha encuentra la vacuna
 * siguiente. Son sólo nombres: cuándo repetirla lo decide el veterinario.
 */
export function sugerencias(tipo: TipoDeAtencion, especie: Especie): string[] {
  if (tipo === "VACUNA")
    return especie === "PERRO"
      ? ["Quíntuple", "Séxtuple", "Antirrábica", "Tos de las perreras"]
      : especie === "GATO"
        ? ["Triple felina", "Leucemia felina", "Antirrábica"]
        : ["Antirrábica"];
  if (tipo === "DESPARASITACION") return ["Interna", "Externa"];
  if (tipo === "CONSULTA") return ["Control general", "Urgencia"];
  if (tipo === "CIRUGIA") return ["Castración"];
  if (tipo === "ESTUDIO")
    return ["Análisis de sangre", "Ecografía", "Radiografía"];
  return ["Baño", "Baño y corte", "Corte de uñas"];
}

export const PLAZOS = [
  { texto: "7 días", dias: 7 },
  { texto: "21 días", dias: 21 },
  { texto: "3 meses", meses: 3 },
  { texto: "6 meses", meses: 6 },
  { texto: "1 año", meses: 12 },
] as const;

/** La fecha más ese plazo; el 31 de un mes corto queda en su último día. */
export function masPlazo(
  fecha: string,
  plazo: { dias: number } | { meses: number },
) {
  const d = new Date(`${fecha}T00:00:00Z`);
  if ("dias" in plazo) d.setUTCDate(d.getUTCDate() + plazo.dias);
  else {
    const dia = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + plazo.meses);
    const ultimo = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
    ).getUTCDate();
    d.setUTCDate(Math.min(dia, ultimo));
  }
  return d.toISOString().slice(0, 10);
}

/** Lo que falló, para mostrarlo en un formulario. */
export const mensajeDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo guardar.";

/** Los pesos cargados, del más viejo al último: uno por fecha. */
export function pesosDe(atenciones: readonly AtencionDeMascota[]) {
  const porFecha = new Map<string, number>();
  // Vienen de la más nueva a la más vieja: gana la última cargada ese día.
  for (const a of atenciones)
    if (a.pesoGramos && !a.anulada && !porFecha.has(a.fecha))
      porFecha.set(a.fecha, a.pesoGramos);
  return [...porFecha]
    .map(([fecha, gramos]) => ({ fecha, gramos }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export type FiltroHistoria = "TODO" | "PESO" | TipoDeAtencion;

/** Los renglones de la historia que se eligió ver. */
export const filtrarHistoria = (
  atenciones: readonly AtencionDeMascota[],
  filtro: FiltroHistoria,
) => {
  const quedan = atenciones.filter(
    (a) =>
      filtro === "TODO" ||
      (filtro === "PESO" ? a.pesoGramos && !a.anulada : a.tipo === filtro),
  );
  // Se corrigió la última de ese tipo: no queda una historia vacía.
  return quedan.length ? quedan : [...atenciones];
};
