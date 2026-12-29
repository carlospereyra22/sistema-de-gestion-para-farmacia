import {
  enGama,
  hexAOklch,
  oklchAHex,
  teñirDeMarca,
  type Paleta,
} from "@gestion/tema";

import type { Matiz } from "./matices";
import type { Tema } from "./tema";

/**
 * Tema de ECharts con la paleta del sistema (verde/teal de Caja e Inicio).
 * Series en tonos del mismo verde, de mas oscuro a mas claro, mas un gris para
 * "Otros"; el periodo de comparacion se dibuja en gris punteado.
 *
 * ECharts no lee variables CSS: en modo oscuro (SISTEMA-105) se usa
 * `reportChartThemeOscuro` y `adaptarOpcionAlTema` cambia los colores claros
 * que traen las opciones por su par oscuro.
 */
export const reportPalette = [
  "#087f70",
  "#31826a",
  "#3fa392",
  "#6fc1b1",
  "#a5dccf",
  "#94a3b8",
] as const;

export const reportComparisonColor = "#94a3b8";

/**
 * Paleta categórica (SISTEMA-117; profunda en SISTEMA-118, pedido del
 * usuario): partes de un total sin orden (medios de pago, categorías,
 * proveedores). Tonos oscuros y apagados, como el anillo exterior de una
 * rueda de color: se distinguen bien sin gritar.
 */
export const reportCategorical = [
  "#1f6f6b",
  "#2f55a4",
  "#c8641b",
  "#7b2d4f",
  "#c99a12",
  "#3f7d3a",
  "#5b3b8c",
  "#64748b",
] as const;

/** Colores con significado, profundos: bien, atención, mal y sus intermedios. */
export const reportStatus = {
  good: "#2f8f6f",
  info: "#2f6fb0",
  new: "#4b4fa8",
  warn: "#c99a12",
  alert: "#c8641b",
  bad: "#b23a48",
  worst: "#7b2d4f",
  neutral: "#94a3b8",
} as const;

export const reportInk = "#334155";

/** Mismo orden que `reportPalette`: la serie principal es la más visible. */
const paletaOscura = [
  "#47c5b6",
  "#30a093",
  "#24857c",
  "#1a6862",
  "#1a4e4b",
  "#717b87",
] as const;

/** Color claro -> su par en modo oscuro (series, ejes, textos y tooltip). */
const coloresOscuros: Record<string, string> = {
  ...Object.fromEntries(
    reportPalette.map((color, indice) => [color, paletaOscura[indice]]),
  ),
  [reportComparisonColor]: "#8b95a2",
  "#1f6f6b": "#3fb3aa",
  "#2f55a4": "#6f93e0",
  "#c8641b": "#e8904e",
  "#7b2d4f": "#c46b93",
  "#c99a12": "#e6bd45",
  "#3f7d3a": "#79b672",
  "#5b3b8c": "#9b7fd0",
  "#2f8f6f": "#5cc09c",
  "#2f6fb0": "#6aa6e3",
  "#4b4fa8": "#8589dc",
  "#b23a48": "#e07482",

  "#066b60": "#6ad6c8",
  "#8fd3c3": "#1a6862",
  "#334155": "#c8d3e0",
  "#475569": "#b5c0cd",
  "#64748b": "#9ca6b3",
  "#0f172a": "#e7eff9",
  "#dce7ef": "#363f55",
  "#edf2f7": "#252d41",
  "#ffffff": "#171f31",
};

/** Tono y saturación de cada matiz en los gráficos (los de src/tema.css). */
const TONO_DE_MATIZ: Record<Exclude<Matiz, "marca">, [number, number]> = {
  cielo: [237, 0.13],
  cian: [212, 0.11],
  azul: [260, 0.14],
  indigo: [277, 0.14],
  violeta: [293, 0.14],
  fucsia: [322, 0.14],
  rosa: [14, 0.14],
  naranja: [48, 0.13],
  ambar: [76, 0.13],
  esmeralda: [162, 0.13],
};
/** Las series de un matiz, con la luminosidad de `paletaOscura`. */
export function seriesDeMatiz(matiz: Exclude<Matiz, "marca">): string[] {
  const [h, c] = TONO_DE_MATIZ[matiz];
  return [0.76, 0.67, 0.57, 0.47, 0.39].map((l) =>
    oklchAHex(enGama({ l, c, h })),
  );
}

/**
 * En modo oscuro cada gráfico toma el matiz de su panel (SISTEMA-224): los
 * tonos de marca pasan a los suyos, y un dato con `matiz` propio (un medio de
 * pago), al de él. Los colores con significado no cambian.
 */
export function opcionConMatiz<T>(
  opcion: T,
  matiz: Matiz | undefined,
  tema: Tema,
): T {
  if (tema === "claro") return opcion;
  const series = matiz && matiz !== "marca" ? seriesDeMatiz(matiz) : null;
  const mapa = new Map(
    series?.map((color, indice) => [reportPalette[indice] as string, color]),
  );
  const cambiar = (valor: unknown): unknown => {
    if (typeof valor === "string") return mapa.get(valor) ?? valor;
    if (Array.isArray(valor)) return valor.map(cambiar);
    if (
      valor !== null &&
      typeof valor === "object" &&
      Object.getPrototypeOf(valor) === Object.prototype
    ) {
      const nuevo = Object.fromEntries(
        Object.entries(valor).map(([clave, dato]) => [clave, cambiar(dato)]),
      );
      const propio = nuevo.matiz as Matiz | undefined;
      if (!propio || !(propio in TONO_DE_MATIZ)) return nuevo;
      const [claro, lleno] = seriesDeMatiz(propio as Exclude<Matiz, "marca">);
      return {
        ...nuevo,
        itemStyle: { color: lleno },
        emphasis: { itemStyle: { color: claro } },
      };
    }
    return valor;
  };
  const cambiada = cambiar(opcion) as T;
  // Sin colores propios, las series usan la paleta del tema: va la del matiz.
  if (
    series &&
    cambiada &&
    typeof cambiada === "object" &&
    !("color" in cambiada)
  )
    return { ...cambiada, color: [...series, paletaOscura[5]] };
  return cambiada;
}

type Barra = { type?: unknown; itemStyle?: { color?: unknown } };
type Area = { areaStyle?: Record<string, unknown>; lineStyle?: object };

/** Un color de más hondo a más claro, en el sentido en que crece la barra. */
function degrade(color: string, acostada: boolean) {
  const c = hexAOklch(color);
  const hondo = oklchAHex(enGama({ ...c, l: c.l * 0.68 }));
  return {
    type: "linear",
    x: 0,
    y: acostada ? 0 : 1,
    x2: acostada ? 1 : 0,
    y2: 0,
    colorStops: [
      { offset: 0, color: hondo },
      { offset: 1, color },
    ],
  };
}
const esHex = (valor: unknown): valor is string =>
  typeof valor === "string" && /^#[0-9a-f]{6}$/i.test(valor);

/**
 * Terminación de los gráficos en modo oscuro (SISTEMA-224): barras y áreas con
 * profundidad en lugar de colores planos. Va al final, con los colores ya
 * definitivos.
 */
export function conProfundidad<T>(opcion: T, tema: Tema): T {
  if (tema === "claro" || !opcion || typeof opcion !== "object") return opcion;
  const { series, yAxis, color } = opcion as {
    series?: unknown;
    yAxis?: { type?: unknown };
    color?: unknown;
  };
  if (!Array.isArray(series)) return opcion;
  const acostada = !Array.isArray(yAxis) && yAxis?.type === "category";
  const colores = Array.isArray(color) ? color : paletaOscura;
  const pintar = <P extends Barra>(pieza: P): P =>
    esHex(pieza.itemStyle?.color)
      ? {
          ...pieza,
          itemStyle: {
            ...pieza.itemStyle,
            color: degrade(pieza.itemStyle.color, acostada),
          },
        }
      : pieza;
  return {
    ...opcion,
    series: series.map((serie: Barra & Area & { data?: unknown }, indice) => {
      if (serie.type === "bar")
        return {
          ...pintar(serie),
          ...(Array.isArray(serie.data)
            ? {
                data: serie.data.map((dato: unknown) =>
                  dato && typeof dato === "object" && !Array.isArray(dato)
                    ? pintar(dato as Barra)
                    : dato,
                ),
              }
            : {}),
        };
      const linea = serie.itemStyle?.color ?? colores[indice];
      if (serie.type !== "line" || !serie.areaStyle || !esHex(linea))
        return serie;
      return {
        ...serie,
        lineStyle: { width: 2.5, ...serie.lineStyle },
        areaStyle: {
          ...serie.areaStyle,
          opacity: 0.38,
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: linea },
              { offset: 1, color: `${linea}00` },
            ],
          },
        },
      };
    }),
  };
}

/** El globito flota sobre la tarjeta: en oscuro va un paso más claro que ella. */
const GLOBITO_OSCURO = "#232c42";

/**
 * La letra del sistema, escrita entera: ECharts mide los textos en un canvas, y
 * para el canvas "inherit" no es una letra válida. Con "inherit" medía con la
 * letra por defecto (más angosta) y dibujaba con Inter: los nombres largos se
 * salían del gráfico y las leyendas se pisaban (SISTEMA-137).
 */
export const LETRA_DE_GRAFICOS =
  '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif';

function temaDeGrafico(color: (claro: string) => string) {
  const axis = {
    axisLine: { lineStyle: { color: color("#dce7ef") } },
    axisTick: { show: false },
    axisLabel: { color: color("#64748b"), fontSize: 11 },
    splitLine: { lineStyle: { color: color("#edf2f7") } },
  };
  return {
    color: reportPalette.map(color),
    backgroundColor: "transparent",
    textStyle: { fontFamily: LETRA_DE_GRAFICOS, color: color("#334155") },
    categoryAxis: axis,
    valueAxis: axis,
    legend: { textStyle: { color: color("#475569"), fontSize: 11 } },
    tooltip: {
      backgroundColor: color("#ffffff"),
      borderColor: color("#dce7ef"),
      textStyle: { color: color("#0f172a"), fontSize: 12 },
    },
  };
}

export function colorDeGrafico(color: string, tema: Tema) {
  return tema === "oscuro"
    ? (coloresOscuros[color.toLowerCase()] ?? color)
    : color;
}

export const reportChartTheme = temaDeGrafico((color) => color);
const oscuro = temaDeGrafico((color) => colorDeGrafico(color, "oscuro"));
export const reportChartThemeOscuro = {
  ...oscuro,
  tooltip: { ...oscuro.tooltip, backgroundColor: GLOBITO_OSCURO },
};

/**
 * Copia de la opción con los colores conocidos pasados al tema. Sólo recorre
 * objetos y listas comunes: funciones (formatters) y objetos de ECharts quedan
 * tal cual.
 */
export function adaptarOpcionAlTema<T>(opcion: T, tema: Tema): T {
  if (tema === "claro") return opcion;
  const adaptar = (valor: unknown): unknown => {
    if (typeof valor === "string") return colorDeGrafico(valor, tema);
    if (Array.isArray(valor)) return valor.map(adaptar);
    if (
      valor !== null &&
      typeof valor === "object" &&
      Object.getPrototypeOf(valor) === Object.prototype
    )
      return Object.fromEntries(
        Object.entries(valor).map(([clave, dato]) => [clave, adaptar(dato)]),
      );
    return valor;
  };
  return adaptar(opcion) as T;
}

/**
 * Colores del gráfico con la paleta de la farmacia (SISTEMA-124): los tonos de
 * marca (`reportPalette`) toman el tono del principal y conservan su
 * luminosidad; los de categorías pasan a ser los "Gráfico 1 a 5" de la paleta.
 * En modo oscuro se aclaran para que se vean sobre el fondo oscuro.
 */
export function coloresConPaleta(
  paleta: Paleta,
  tema: Tema,
): Record<string, string> {
  const principal = hexAOklch(paleta.principal);
  const paraTema = (hex: string) => {
    if (tema === "claro") return hex;
    const c = hexAOklch(hex);
    return oklchAHex(enGama({ ...c, l: Math.max(c.l, 0.66) }));
  };
  const mapa: Record<string, string> = {};
  for (const hex of reportPalette.slice(0, -1)) {
    const c = hexAOklch(hex);
    mapa[hex] = paraTema(
      // Igual que el resto del sistema: el tono más fuerte es el principal.
      oklchAHex(teñirDeMarca(c, principal, false)),
    );
  }
  const graficos = [
    paleta.grafico1,
    paleta.grafico2,
    paleta.grafico3,
    paleta.grafico4,
    paleta.grafico5,
  ];
  reportCategorical
    .slice(0, graficos.length)
    .forEach((hex, i) => (mapa[hex] = paraTema(graficos[i]!)));
  return mapa;
}

/** La opción del gráfico con los colores de la paleta (antes de pasarla al tema). */
export function opcionConPaleta<T>(opcion: T, paleta: Paleta, tema: Tema): T {
  const mapa = coloresConPaleta(paleta, tema);
  const cambiar = (valor: unknown): unknown => {
    if (typeof valor === "string") return mapa[valor.toLowerCase()] ?? valor;
    if (Array.isArray(valor)) return valor.map(cambiar);
    if (
      valor !== null &&
      typeof valor === "object" &&
      Object.getPrototypeOf(valor) === Object.prototype
    )
      return Object.fromEntries(
        Object.entries(valor).map(([clave, dato]) => [clave, cambiar(dato)]),
      );
    return valor;
  };
  const cambiada = cambiar(opcion) as T;
  // Sin colores propios, las series usan la paleta del tema: va la de la farmacia.
  if (
    cambiada &&
    typeof cambiada === "object" &&
    !Array.isArray(cambiada) &&
    !("color" in cambiada)
  )
    return {
      ...cambiada,
      color: reportPalette.map((hex) => mapa[hex] ?? hex),
    } as T;
  return cambiada;
}
