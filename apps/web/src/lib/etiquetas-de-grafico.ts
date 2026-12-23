import type { EChartsCoreOption } from "echarts/core";

type Objeto = Record<string, unknown>;
const esObjeto = (valor: unknown): valor is Objeto =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor);

/** Lo que ocupan los números del eje de la izquierda («$ 1,2 M»). */
const EJE_DE_VALORES = 48;
/** Ancho medio de una letra, en proporción al tamaño. */
const LETRA = 0.58;
/** Aire entre una etiqueta y la de al lado. */
const AIRE = 6;

/**
 * Los nombres de abajo de un gráfico de columnas, según el lugar que hay. Con
 * todos a la vista (`interval: 0`) y un ancho fijo se escribían uno arriba del
 * otro en el celular, y con ocho columnas también en una notebook (SISTEMA-194).
 * Cada nombre se parte en renglones dentro de su columna; si una palabra entera
 * no entra, van inclinados.
 */
export function etiquetasQueEntran(
  option: EChartsCoreOption,
  ancho: number,
): Objeto | null {
  const eje = option.xAxis;
  if (!esObjeto(eje) || eje.type !== "category" || !Array.isArray(eje.data))
    return null;
  const etiqueta = eje.axisLabel;
  if (!esObjeto(etiqueta) || etiqueta.interval !== 0) return null;
  const nombres = eje.data.map(String);
  if (!nombres.length || ancho <= 0) return null;
  const grilla = esObjeto(option.grid) ? option.grid : {};
  const margen = (lado: "left" | "right") =>
    typeof grilla[lado] === "number" ? grilla[lado] : 0;
  const columna =
    (ancho - margen("left") - margen("right") - EJE_DE_VALORES) /
      nombres.length -
    AIRE;
  const letra =
    (typeof etiqueta.fontSize === "number" ? etiqueta.fontSize : 11) * LETRA;
  const palabra = Math.max(
    ...nombres.flatMap((nombre) => nombre.split(/\s+/).map((p) => p.length)),
  );
  return palabra * letra <= columna
    ? { ...etiqueta, width: Math.floor(columna), overflow: "break", rotate: 0 }
    : { ...etiqueta, width: 92, overflow: "truncate", rotate: 40 };
}

/** La opción con sus etiquetas acomodadas al ancho del gráfico. */
export function conEtiquetasQueEntran(
  option: EChartsCoreOption,
  ancho: number,
): EChartsCoreOption {
  const axisLabel = etiquetasQueEntran(option, ancho);
  return axisLabel
    ? { ...option, xAxis: { ...(option.xAxis as Objeto), axisLabel } }
    : option;
}
