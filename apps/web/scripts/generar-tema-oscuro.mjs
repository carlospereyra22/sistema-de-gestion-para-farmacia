// Genera src/tema-oscuro.css: la paleta del modo oscuro (SISTEMA-105, rehecha
// en SISTEMA-223 y con más color en SISTEMA-224).
//
// El modo oscuro no reescribe pantallas: redefine las variables de color
// (`--color-slate-200`, `--color-marca-535`, `--color-white`...) cuando <html>
// tiene la clase `dark`. Un mismo color claro se usa para cosas distintas, y en
// oscuro cada una necesita lo suyo:
//   - superficies y bordes (grises claros): azul noche, cada vez más claro
//     cuanto más arriba está la pieza;
//   - tintes (teal-50, amber-100...): el color en versión profunda, que se
//     reconoce de lejos (petróleo, vino, ciruela) sin competir con el texto;
//   - textos, íconos y bordes de color: claros;
//   - rellenos (`bg-teal-700`, `from-rose-600`): vivos, con letra blanca. Tailwind
//     los busca primero en `--background-color-*`, así no pisan a los textos.
//
// Uso, desde apps/web, después de agregar un token en src/tema.css o empezar a
// usar una familia nueva de Tailwind:
//   node scripts/generar-tema-oscuro.mjs
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const web = resolve(import.meta.dirname, "..");
const src = join(web, "src");
const pedir = createRequire(join(web, "package.json"));
const temaTailwind = readFileSync(
  pedir.resolve("tailwindcss/theme.css"),
  "utf8",
);
const temaPropio = readFileSync(join(src, "tema.css"), "utf8");

/** Tono de todas las superficies: azul noche. */
const SUPERFICIE = { C: 0.038, H: 266 };
const superficie = (L) => ({ L, ...SUPERFICIE });

/** Tarjetas, menús y diálogos (en claro, blanco). Los tintes parten de ella. */
const TARJETA = superficie(0.24);

/** Valores elegidos a mano: superficies y velo de diálogos. */
const fijos = {
  white: TARJETA,
  // Fondo de la aplicación, más oscuro que las tarjetas para que se despeguen.
  fondo: superficie(0.198),
  // Velo detrás de los diálogos: siempre oscuro.
  velo: { L: 0.09, C: 0.02, H: 265 },
  // Blanco de verdad: perillas y brillos sobre un relleno.
  blanco: { L: 1, C: 0, H: 0 },
};

/** Valor de una tabla de pares [x, y] con x creciente, interpolado. */
function segun(tabla, x) {
  if (x <= tabla[0][0]) return tabla[0][1];
  for (let i = 1; i < tabla.length; i++) {
    const [x0, y0] = tabla[i - 1];
    const [x1, y1] = tabla[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return tabla.at(-1)[1];
}

/** Grises: luminosidad clara -> oscura. */
const GRISES = [
  [0, 0.985],
  [0.13, 0.97],
  [0.21, 0.95],
  [0.28, 0.915],
  [0.37, 0.865],
  [0.45, 0.8],
  [0.55, 0.725],
  [0.6, 0.69],
  [0.7, 0.655],
  [0.78, 0.5],
  [0.87, 0.41],
  [0.93, 0.345],
  [0.968, 0.3],
  [0.985, 0.27],
  [1, TARJETA.L],
];
/** Tintes (tonos 0 a 300): luminosidad y qué parte de la saturación llevan. */
const TINTES = [
  [0, 0.262],
  [50, 0.3],
  [100, 0.335],
  [200, 0.385],
  [300, 0.47],
];
const COLOR_DE_LOS_TINTES = [
  [0, 0.2],
  [50, 0.42],
  [100, 0.5],
  [200, 0.58],
  [300, 0.66],
];
/** Textos, íconos y bordes de color (tonos 400 a 950): luminosidad. */
const TEXTOS = [
  [300, 0.56],
  [400, 0.64],
  [500, 0.71],
  [600, 0.745],
  [700, 0.785],
  [800, 0.84],
  [900, 0.885],
  [950, 0.935],
];
/** Rellenos con letra blanca (tonos 400 a 950): luminosidad mínima. */
const RELLENOS = [
  [400, 0.6],
  [500, 0.58],
  [600, 0.56],
  [700, 0.53],
  [800, 0.47],
  [900, 0.4],
  [950, 0.33],
];
/** Rellenos grises: globitos, botones neutros. */
const RELLENOS_GRISES = [
  [400, 0.56],
  [500, 0.52],
  [600, 0.44],
  [700, 0.38],
  [800, 0.34],
  [900, 0.31],
  [950, 0.29],
];

const lineal = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function hexAOklch(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((x) => x + x).join("");
  const [r, g, b] = [0, 2, 4].map((i) =>
    lineal(parseInt(h.slice(i, i + 2), 16) / 255),
  );
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const H = (Math.atan2(B, A) * 180) / Math.PI;
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    C: Math.hypot(A, B),
    H: H < 0 ? H + 360 : H,
  };
}
function dentroDeSrgb({ L, C, H }) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return rgb.every((v) => v >= -0.0005 && v <= 1.0005);
}

/** Familias neutras: grises; no ganan saturación en oscuro. */
const neutras = new Set([
  "slate",
  "gray",
  "zinc",
  "neutral",
  "stone",
  "mist",
  "niebla",
]);

/** Baja la saturación hasta que el color exista en pantalla. */
function enPantalla({ L, C, H }) {
  if (dentroDeSrgb({ L, C, H })) return { L, C, H };
  let lo = 0;
  let hi = C;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (dentroDeSrgb({ L, C: mid, H })) lo = mid;
    else hi = mid;
  }
  return { L, C: lo, H };
}
// Sin ceros de más, como los deja Prettier.
const n = (valor, decimales) => String(+valor.toFixed(decimales));
const css = (color) => {
  const { L, C, H } = enPantalla(color);
  return `oklch(${n(L * 100, 1)}% ${n(C, 3)} ${n(H, 1)})`;
};

/** Ámbar oscuro tira a marrón: en modo oscuro va dorado. */
const tonoVivo = (familia, H) =>
  familia === "amber" || familia === "ambar" ? 76 : H;
/** Un fondo verde azulado muy oscuro se lee verde bosque: va más hacia el azul. */
const tonoDeTinte = (familia, H) =>
  ["teal", "marca"].includes(familia) ? Math.max(H, 200) : H;
/** El verde de los tintes es el de «elegido»: más sobrio que los de estado. */
const cromaDeTinte = (familia) =>
  ["teal", "marca", "petroleo"].includes(familia) ? 0.72 : 1;
/** El verde de la marca, algo más sereno: en letra grande se veía neón. */
const cromaMaxima = (familia) =>
  ["teal", "marca", "petroleo"].includes(familia) ? 0.112 : 0.14;

function oscuro({ L, C, H }, familia, tono) {
  if (neutras.has(familia)) {
    const L2 = segun(GRISES, L);
    // Superficies y bordes: el azul noche. Textos: casi blancos, apenas fríos.
    return L2 < 0.5 ? superficie(L2) : { L: L2, C: Math.min(C, 0.024), H: 262 };
  }
  const croma = Math.min(CROMA.get(familia) ?? C, cromaMaxima(familia));
  const tonoFinal = tonoVivo(familia, H);
  if (tono <= 300)
    return {
      L: segun(TINTES, tono),
      C: croma * cromaDeTinte(familia) * segun(COLOR_DE_LOS_TINTES, tono),
      H: tonoDeTinte(familia, tonoFinal),
    };
  const L2 = segun(TEXTOS, tono);
  return { L: L2, C: L2 > 0.8 ? croma * 0.72 : croma, H: tonoFinal };
}
/** El mismo color, sin que se apague contra el fondo oscuro. */
function relleno({ L, C, H }, familia, tono) {
  if (neutras.has(familia)) return superficie(segun(RELLENOS_GRISES, tono));
  return { L: Math.max(L, segun(RELLENOS, tono)), C, H };
}

// Familias de Tailwind que usa la web (clases o var(--color-...)).
const familias = new Set();
const recorrer = (dir) => {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) recorrer(ruta);
    else if (/\.(tsx?|css)$/.test(nombre))
      for (const m of readFileSync(ruta, "utf8").matchAll(
        /(?:-|--color-)([a-z]+)-(?:50|[1-9]00|950)\b/g,
      ))
        familias.add(m[1]);
  }
};
recorrer(src);

/** Los colores propios llevan la luminosidad en el nombre; su tono (50 a 950)
 * se busca en la familia de Tailwind a la que se parecen. */
const PARECIDAS = {
  marca: "teal",
  petroleo: "teal",
  ambar: "amber",
  rosa: "rose",
  violeta: "violet",
  azul: "blue",
  verde: "green",
};
const TONOS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const escalas = new Map(); // familia -> [[luminosidad, tono]...] creciente
const CROMA = new Map(); // familia -> la saturación de su tono más vivo
const deTailwind = [
  ...temaTailwind.matchAll(
    /--color-([a-z]+)-(\d+): oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\);/g,
  ),
].map((m) => ({
  familia: m[1],
  tono: +m[2],
  texto: `oklch(${m[3]}% ${m[4]} ${m[5]})`,
  color: { L: +m[3] / 100, C: +m[4], H: +m[5] },
}));
for (const { familia, tono, color } of deTailwind) {
  escalas.set(familia, [
    ...(escalas.get(familia) ?? [[1, 0]]),
    [color.L, tono],
  ]);
  CROMA.set(familia, Math.max(CROMA.get(familia) ?? 0, color.C));
}
for (const escala of escalas.values()) escala.sort((a, b) => a[0] - b[0]);
for (const [propia, parecida] of Object.entries(PARECIDAS))
  CROMA.set(propia, CROMA.get(parecida));

const colores = []; // { nombre, claro, oscuro, relleno? }
const agregar = (nombre, familia, tono, claro, color) =>
  colores.push({
    nombre,
    claro,
    oscuro: css(fijos[nombre] ?? oscuro(color, familia, tono)),
    relleno:
      tono >= 400 && !fijos[nombre]
        ? css(relleno(color, familia, tono))
        : undefined,
  });
for (const { familia, tono, texto, color } of deTailwind)
  if (familias.has(familia) && TONOS.includes(tono))
    agregar(`${familia}-${tono}`, familia, tono, texto, color);
const bloqueTheme = /@theme[^{]*\{([\s\S]*?)\n\}/.exec(temaPropio)?.[1] ?? "";
if (!bloqueTheme)
  throw new Error("No se encontró el bloque @theme en src/tema.css.");
for (const m of bloqueTheme.matchAll(
  /--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6});/g,
)) {
  const familia = m[1].split("-")[0];
  const color = hexAOklch(m[2]);
  const escala = escalas.get(PARECIDAS[familia] ?? "slate");
  agregar(m[1], familia, segun(escala, color.L), m[2].toLowerCase(), color);
}
colores.push({ nombre: "white", claro: "#fff", oscuro: css(fijos.white) });

const conRelleno = colores.filter((c) => c.relleno);
// Letra sobre un relleno: blanca (o casi) en los dos temas.
const letras = colores.filter((c) => /^teal-(50|100)$/.test(c.nombre));
const lineas = (campo) =>
  [
    ...colores.map((c) => `--color-${c.nombre}: ${c[campo]};`),
    ...conRelleno.map(
      (c) =>
        `--background-color-${c.nombre}: ${campo === "claro" ? c.claro : c.relleno};`,
    ),
  ]
    .map((linea) => `    ${linea}`)
    .join("\n");
const hoja = `/*
 * ARCHIVO GENERADO por scripts/generar-tema-oscuro.mjs: no editar a mano.
 * Paleta del modo oscuro (clase \`dark\` en <html>). Ver docs/MODO_OSCURO.md.
 */

/* Rellenos (bg-*, from-*, to-*) y letra sobre ellos, aparte de los textos. En
   modo claro son los mismos colores de siempre. */
@theme static {
  --text-color-white: #fff;
${letras.map((c) => `  --text-color-${c.nombre}: ${c.claro};`).join("\n")}
${conRelleno.map((c) => `  --background-color-${c.nombre}: var(--color-${c.nombre});`).join("\n")}
}

@media screen {
  :root.dark {
${lineas("oscuro")}
  }

  /* Zonas que se ven siempre claras (vistas previas de papel, etiquetas). */
  :root.dark .tema-claro {
${lineas("claro")}
  }
}
`;
writeFileSync(join(src, "tema-oscuro.css"), hoja);
console.log(
  `tema-oscuro.css: ${colores.length} colores (${[...familias].filter((f) => colores.some((c) => c.nombre.startsWith(`${f}-`))).join(", ")}).`,
);
