import {
  contraste,
  esHex,
  girar,
  hexAOklch,
  oklchAHex,
  type Oklch,
} from "./color";

/**
 * Paleta de cada droguería (SISTEMA-124, pedido del usuario del 27/11/2026): el
 * superadmin elige un color principal y el sistema sugiere otros 9 que
 * combinan; cualquiera se puede cambiar a mano. Se usan en la gestión, el
 * catálogo, la app del celular y los documentos impresos.
 */

export const ROLES = [
  {
    clave: "principal",
    nombre: "Principal",
    uso: "Tiñe todo el sistema: botones, menú, enlaces, encabezados y documentos.",
  },
  {
    clave: "degrade1",
    nombre: "Degradé 1",
    uso: "Comienzo de los degradés (tarjetas destacadas, encabezados).",
  },
  {
    clave: "degrade2",
    nombre: "Degradé 2",
    uso: "Medio de los degradés.",
  },
  {
    clave: "degrade3",
    nombre: "Degradé 3",
    uso: "Final de los degradés.",
  },
  {
    clave: "acento",
    nombre: "Acento",
    uso: "Ofertas del catálogo (etiquetas, precios, Ofertas destacadas) y detalles que resaltan.",
  },
  {
    clave: "grafico1",
    nombre: "Gráfico 1",
    uso: "Series e indicadores de Reportes.",
  },
  {
    clave: "grafico2",
    nombre: "Gráfico 2",
    uso: "Series e indicadores de Reportes.",
  },
  {
    clave: "grafico3",
    nombre: "Gráfico 3",
    uso: "Series e indicadores de Reportes.",
  },
  {
    clave: "grafico4",
    nombre: "Gráfico 4",
    uso: "Series e indicadores de Reportes.",
  },
  {
    clave: "grafico5",
    nombre: "Gráfico 5",
    uso: "Series e indicadores de Reportes.",
  },
] as const;

export type ClaveDeColor = (typeof ROLES)[number]["clave"];
export type Paleta = Record<ClaveDeColor, string>;

export const CLAVES = ROLES.map((r) => r.clave) as ClaveDeColor[];

/** Colores de partida para elegir el principal (probados con texto blanco). */
export const PRINCIPALES_SUGERIDOS = [
  "#0f766e", // verde azulado (el de siempre)
  "#1d4ed8", // azul
  "#4338ca", // índigo
  "#7e22ce", // violeta
  "#a21caf", // magenta
  "#be123c", // bordó
  "#c2410c", // naranja
  "#15803d", // verde
  "#0369a1", // celeste
  "#334155", // pizarra
] as const;

const conLuz = (o: Oklch, l: number, c = o.c): Oklch => ({ ...o, l, c });

/**
 * Tonos de oferta (OKLCH), en orden de preferencia: rojo-rosa (el rose-600 de
 * siempre), naranja y fucsia. Una oferta tiene que ser un color "caliente" que
 * llame la atención; el complementario del principal caía en ocres, verdes o
 * celestes (SISTEMA-132, pedido del usuario: "casi siempre no pega").
 */
const TONOS_DE_OFERTA = [16, 42, 352] as const;

/** Cuánto se separa el tono de la oferta del principal, como mínimo. */
const SEPARACION_DE_OFERTA = 70;

/** Contraste del texto blanco sobre el acento (etiquetas de oferta). */
const CONTRASTE_DE_OFERTA = 4.5;

const distanciaDeTono = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/**
 * El acento de las ofertas: el primer tono caliente bien separado del
 * principal (o, si ninguno llega, el más alejado) y lo bastante oscuro para
 * que el texto blanco de las etiquetas se lea.
 */
export function sugerirAcento(principalHex: string): string {
  const p = hexAOklch(principalHex);
  // Un gris casi sin color no tiene tono propio: va el de siempre.
  const masLejos = Math.max(
    ...TONOS_DE_OFERTA.map((h) => distanciaDeTono(h, p.h)),
  );
  const tono =
    p.c < 0.04
      ? TONOS_DE_OFERTA[0]
      : (TONOS_DE_OFERTA.find(
          (h) => distanciaDeTono(h, p.h) >= SEPARACION_DE_OFERTA,
        ) ??
        // Ninguno llega: el más alejado; casi empatados, el de preferencia.
        TONOS_DE_OFERTA.find((h) => distanciaDeTono(h, p.h) >= masLejos - 5)!);
  let acento = oklchAHex({ l: 0.6, c: 0.21, h: tono });
  for (
    let l = 0.6;
    contraste(acento, "#ffffff") < CONTRASTE_DE_OFERTA && l > 0.4;
    l -= 0.01
  )
    acento = oklchAHex({ l, c: 0.21, h: tono });
  return acento;
}

/**
 * Los 9 colores que combinan con el principal, en OKLCH:
 * - Degradé: tres pasos análogos (el tono se corre ±30°), del más oscuro al
 *   más claro, como un degradé de marca.
 * - Acento (ofertas): un tono caliente separado del principal, con texto
 *   blanco legible (`sugerirAcento`, SISTEMA-132).
 * - Gráficos: cinco tonos repartidos a partir del principal, con la misma
 *   luminosidad para que ninguna serie domine.
 */
export function sugerirPaleta(principalHex: string): Paleta {
  const p = hexAOklch(principalHex);
  // Un gris casi sin color: se le da un poco de croma para que el resto tenga tono.
  const c = Math.max(p.c, 0.06);
  const base: Oklch = { l: p.l, c, h: p.h };
  const l = Math.min(0.62, Math.max(0.42, p.l));
  const graficos = [0, 72, 144, 216, 288].map((giro, i) =>
    oklchAHex({
      l: i % 2 ? 0.7 : 0.6,
      c: Math.max(0.11, Math.min(0.16, c)),
      h: girar(p.h, giro),
    }),
  );
  return {
    principal: principalHex.toLowerCase(),
    degrade1: oklchAHex({ ...conLuz(base, l - 0.06), h: girar(p.h, -30) }),
    degrade2: oklchAHex(conLuz(base, l + 0.04)),
    degrade3: oklchAHex({
      ...conLuz(base, Math.min(0.78, l + 0.16), c * 0.9),
      h: girar(p.h, 32),
    }),
    acento: sugerirAcento(principalHex),
    grafico1: graficos[0]!,
    grafico2: graficos[1]!,
    grafico3: graficos[2]!,
    grafico4: graficos[3]!,
    grafico5: graficos[4]!,
  };
}

/** Lee la paleta guardada: sólo si están los 10 colores válidos. */
export function leerPaleta(valor: unknown): Paleta | null {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
  const objeto = valor as Record<string, unknown>;
  const paleta: Partial<Paleta> = {};
  for (const clave of CLAVES) {
    const color = objeto[clave];
    if (typeof color !== "string" || !esHex(color)) return null;
    paleta[clave] = color.toLowerCase();
  }
  return paleta as Paleta;
}

/**
 * Avisos de legibilidad: el principal lleva texto blanco encima (botones) y
 * los colores muy claros no se ven sobre el fondo blanco.
 */
export function avisosDePaleta(paleta: Paleta): string[] {
  const avisos: string[] = [];
  if (contraste(paleta.principal, "#ffffff") < 3)
    avisos.push(
      "El principal es muy claro: el texto blanco de los botones no se va a leer bien. Elegí uno más oscuro.",
    );
  for (const rol of ROLES)
    if (
      rol.clave !== "principal" &&
      contraste(paleta[rol.clave], "#ffffff") < 1.4
    )
      avisos.push(`${rol.nombre} casi no se ve sobre el fondo blanco.`);
  return avisos;
}
