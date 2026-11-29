/**
 * Colores en OKLCH (SISTEMA-124): el mismo espacio que usa el modo oscuro del
 * sistema (docs/MODO_OSCURO.md). L = luminosidad (0 a 1), C = croma
 * (saturación), H = tono en grados. Cambiar el tono conservando L mantiene el
 * contraste de cada pieza de la pantalla.
 */
/** `a`: transparencia (0 a 1), si el color la tiene. */
export type Oklch = { l: number; c: number; h: number; a?: number };

const lineal = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const gamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

export const esHex = (valor: string) => /^#[0-9a-f]{6}$/i.test(valor.trim());

/** "#rrggbb" (o "#rgb") a OKLCH. */
export function hexAOklch(hex: string): Oklch {
  let limpio = hex.trim().replace("#", "");
  if (limpio.length === 3)
    limpio = limpio
      .split("")
      .map((c) => c + c)
      .join("");
  const n = Number.parseInt(limpio, 16);
  const r = lineal(((n >> 16) & 255) / 255);
  const g = lineal(((n >> 8) & 255) / 255);
  const b = lineal((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.hypot(A, B);
  const h = c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

/** OKLCH a RGB lineal sin recortar (puede salirse de 0..1). */
function aRgb({ l: L, c, h }: Oklch): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const A = c * Math.cos(rad);
  const B = c * Math.sin(rad);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const dentro = (rgb: [number, number, number]) =>
  rgb.every((v) => v >= -0.0005 && v <= 1.0005);

/** Baja el croma hasta que el color se pueda mostrar en pantalla (sRGB). */
export function enGama(color: Oklch): Oklch {
  const l = Math.min(1, Math.max(0, color.l));
  if (dentro(aRgb({ ...color, l }))) return { ...color, l };
  let bajo = 0;
  let alto = color.c;
  for (let i = 0; i < 24; i++) {
    const medio = (bajo + alto) / 2;
    if (dentro(aRgb({ l, c: medio, h: color.h }))) bajo = medio;
    else alto = medio;
  }
  return { l, c: bajo, h: color.h };
}

export function oklchAHex(color: Oklch): string {
  const rgb = aRgb(enGama(color)).map((v) =>
    Math.round(
      Math.min(1, Math.max(0, gamma(Math.min(1, Math.max(0, v))))) * 255,
    ),
  );
  return `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Para CSS: "oklch(60.2% 0.118 184.7)". */
export const oklchCss = ({ l, c, h, a }: Oklch) =>
  `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${h.toFixed(1)}${
    a === undefined ? "" : ` / ${Number(a.toFixed(3))}`
  })`;

/** Lee un color de CSS: "#rrggbb", "#rgb" u "oklch(L C H)" (L en % o 0..1). */
export function leerColor(valor: string): Oklch | null {
  const texto = valor.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(texto)) return hexAOklch(texto);
  const m =
    /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?)\s*)?\)$/i.exec(
      texto,
    );
  if (!m) return null;
  const l = Number(m[1]) / (m[2] ? 100 : 1);
  const color: Oklch = { l, c: Number(m[3]), h: Number(m[4]) };
  if (m[5] !== undefined) color.a = Number(m[5]) / (m[6] ? 100 : 1);
  return color;
}

export const girar = (h: number, grados: number) =>
  (((h + grados) % 360) + 360) % 360;

/** Contraste WCAG entre dos colores hex (1 a 21). */
export function contraste(a: string, b: string): number {
  const luminancia = (hex: string) => {
    const n = Number.parseInt(hex.replace("#", ""), 16);
    const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
      lineal(v / 255),
    );
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
