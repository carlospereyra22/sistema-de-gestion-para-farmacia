/**
 * Cinta corrida de las franjas de aviso (SISTEMA-124): lógica de vista.
 */

export type SeparacionAvisos = "COMPACT" | "NORMAL" | "WIDE" | "EXTRA";

/**
 * Espacio a cada lado del punto que separa dos avisos, en rem. La farmacia
 * lo elige en Vitrina; lo desconocido se lee como Normal.
 */
const ESPACIO_REM: Record<SeparacionAvisos, number> = {
  COMPACT: 1.5,
  NORMAL: 3,
  WIDE: 5,
  EXTRA: 8,
};

export function espacioEntreAvisos(separacion: string | undefined): number {
  return ESPACIO_REM[separacion as SeparacionAvisos] ?? ESPACIO_REM.NORMAL;
}

/** Letras que tiene que ocupar media cinta para cubrir una pantalla ancha. */
const LETRAS_MEDIA_CINTA = 320;

/**
 * Lo que ocupa un aviso con su separador, en letras (a 13 px una letra mide
 * cerca de medio rem: cada rem de espacio cuenta como dos letras).
 */
const letrasDe = (avisos: readonly string[], espacioRem: number) =>
  avisos.reduce(
    (total, aviso) => total + aviso.length + Math.round(espacioRem * 4) + 1,
    0,
  );

/**
 * Cuántas veces se repiten los avisos en cada mitad de la cinta: con pocos o
 * cortos, una sola vuelta deja huecos en una pantalla ancha.
 */
export function repeticionesDeCinta(
  avisos: readonly string[],
  espacioRem = ESPACIO_REM.NORMAL,
): number {
  if (!avisos.length) return 0;
  return Math.max(
    1,
    Math.ceil(LETRAS_MEDIA_CINTA / letrasDe(avisos, espacioRem)),
  );
}

/** Cuánto tarda la vuelta según la velocidad que elige la farmacia. */
const FACTOR_VELOCIDAD = { LENTA: 1.5, NORMAL: 1, RAPIDA: 0.65 } as const;
export type VelocidadAvisos = keyof typeof FACTOR_VELOCIDAD;

/**
 * Segundos de una vuelta: la misma velocidad de lectura con textos largos o
 * cortos (nunca menos de 12 s).
 */
export function duracionDeCinta(
  avisos: readonly string[],
  repeticiones: number,
  espacioRem = ESPACIO_REM.NORMAL,
  velocidad: VelocidadAvisos = "NORMAL",
): number {
  const normal = Math.max(
    12,
    Math.round(letrasDe(avisos, espacioRem) * repeticiones * 0.11),
  );
  return Math.max(8, Math.round(normal * FACTOR_VELOCIDAD[velocidad]));
}

/** Letra y alto de la cinta, según el tamaño que elige la farmacia. */
export const TAMANO_CINTA: Record<
  "CHICO" | "NORMAL" | "GRANDE",
  { letra: string; alto: string }
> = {
  CHICO: { letra: "text-[12px]", alto: "py-1.5" },
  NORMAL: { letra: "text-[13px]", alto: "py-2" },
  GRANDE: { letra: "text-[15px]", alto: "py-2.5" },
};
