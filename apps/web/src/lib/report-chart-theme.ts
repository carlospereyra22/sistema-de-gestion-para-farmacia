import {
  enGama,
  hexAOklch,
  oklchAHex,
  teñirDeMarca,
  type Paleta,
} from "@gestion/tema";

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
  "#dce7ef": "#3a434e",
  "#edf2f7": "#28313b",
  "#ffffff": "#1a222c",
};

/** El globito flota sobre la tarjeta: en oscuro va un paso más claro que ella. */
const GLOBITO_OSCURO = "#262f39";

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
