import JsBarcode from "jsbarcode";

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
/** Barras del código interno: "1" es negro. */
function barrasDelCodigo(code: string) {
  if (!/^SG\d{12}$/.test(code)) throw new Error("Código interno inválido.");
  const result: { encodings?: { data: string }[] } = {};
  JsBarcode(result, code, { format: "CODE128", displayValue: false });
  const bits = result.encodings?.map((encoding) => encoding.data).join("");
  if (!bits || !/^[01]+$/.test(bits))
    throw new Error("No se pudo dibujar el código.");
  return bits;
}
export function internalBarcodeSvg(code: string) {
  const bits = barrasDelCodigo(code);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bits.length + 40} 60" role="img" aria-label="${code}" preserveAspectRatio="none"><rect width="100%" height="100%" fill="white"/>${[...bits].map((bit, i) => (bit === "1" ? `<rect x="${i + 20}" y="0" width="1" height="60" fill="black"/>` : "")).join("")}</svg>`;
}
export function barcodeLabelsHtml(
  name: string,
  unit: string,
  code: string,
  copies: number,
) {
  if (!Number.isInteger(copies) || copies < 1 || copies > 210)
    throw new Error("Elegí entre 1 y 210 etiquetas.");
  const svg = internalBarcodeSvg(code);
  const label = `<article><div class="name">${escape(name)}</div><div class="unit">${escape(unit)} · Código interno</div>${svg}<div class="code">${code}</div></article>`;
  const pages = Array.from(
    { length: Math.ceil(copies / 21) },
    (_, page) =>
      `<section>${label.repeat(Math.min(21, copies - page * 21))}</section>`,
  ).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas internas</title><style>@page{size:A4 portrait;margin:10mm}*{box-sizing:border-box}body{margin:0;background:white;color:black;font-family:Arial,sans-serif}section{display:grid;grid-template-columns:repeat(3,62mm);grid-auto-rows:36mm;gap:2mm;width:190mm;break-after:page}section:last-child{break-after:auto}article{border:.15mm dashed #aaa;padding:2mm;text-align:center;break-inside:avoid;display:flex;flex-direction:column;align-items:center;justify-content:center}.name{font-size:8pt;line-height:1.1;overflow-wrap:anywhere}.unit{font-size:7pt;margin:1mm 0}svg{display:block;width:56mm;height:12mm;flex-shrink:0}.code{font:9pt monospace;margin-top:1mm}</style></head><body>${pages}</body></html>`;
}

/**
 * Tamaños de etiqueta para imprimir muchos productos juntos (SISTEMA-184), en
 * mm sobre una A4 con 8 mm de margen. Con la chica la barra más fina mide
 * 0,25 mm, lo mínimo cómodo para un lector común: más chicas no se leerían.
 */
export const TAMANOS_DE_ETIQUETA = {
  chica: { nombre: "Chica", columnas: 5, filas: 16, ancho: 38.8, alto: 17.5 },
  mediana: {
    nombre: "Mediana",
    columnas: 4,
    filas: 11,
    ancho: 48.5,
    alto: 25.5,
  },
  grande: { nombre: "Grande", columnas: 3, filas: 7, ancho: 64.6, alto: 40 },
} as const;
export type TamanoDeEtiqueta = keyof typeof TAMANOS_DE_ETIQUETA;
const LETRA: Record<
  TamanoDeEtiqueta,
  { nombre: number; codigo: number; barras: number }
> = {
  chica: { nombre: 6, codigo: 6, barras: 8 },
  mediana: { nombre: 7.5, codigo: 7.5, barras: 12 },
  grande: { nombre: 10, codigo: 10, barras: 20 },
};

export const porHoja = (tamano: TamanoDeEtiqueta) =>
  TAMANOS_DE_ETIQUETA[tamano].columnas * TAMANOS_DE_ETIQUETA[tamano].filas;

/** Tope por impresión: 25 hojas de las chicas. */
export const MAXIMO_DE_ETIQUETAS = 2000;

/** Barras en un solo trazo, con las 10 de blanco que el lector necesita. */
function barrasCompactas(code: string) {
  const bits = barrasDelCodigo(code);
  const trazo = [...bits.matchAll(/1+/g)]
    .map((m) => `M${m.index + 10} 0h${m[0].length}v1h-${m[0].length}z`)
    .join("");
  return `<svg viewBox="0 0 ${bits.length + 20} 1" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="${code}"><path d="${trazo}"/></svg>`;
}

/** Etiquetas de varios productos, una tras otra, en hojas A4 completas. */
export function etiquetasDeProductosHtml(
  productos: readonly { nombre: string; codigo: string; copias: number }[],
  tamano: TamanoDeEtiqueta,
) {
  const total = productos.reduce((suma, p) => suma + p.copias, 0);
  if (
    productos.some((p) => !Number.isInteger(p.copias) || p.copias < 1) ||
    total < 1 ||
    total > MAXIMO_DE_ETIQUETAS
  )
    throw new Error(
      `Elegí entre 1 y ${MAXIMO_DE_ETIQUETAS.toLocaleString("es-AR")} etiquetas.`,
    );
  const { columnas, ancho, alto } = TAMANOS_DE_ETIQUETA[tamano];
  const letra = LETRA[tamano];
  const etiquetas = productos.flatMap((p) => {
    const una = `<article><div class="nombre">${escape(p.nombre)}</div>${barrasCompactas(p.codigo)}<div class="codigo">${p.codigo}</div></article>`;
    return Array.from({ length: p.copias }, () => una);
  });
  const cada = porHoja(tamano);
  const hojas = Array.from(
    { length: Math.ceil(total / cada) },
    (_, i) =>
      `<section class="hoja">${etiquetas.slice(i * cada, (i + 1) * cada).join("")}</section>`,
  ).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas de códigos internos</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}body{margin:0;background:white;color:black;font-family:Arial,sans-serif}.hoja{display:grid;grid-template-columns:repeat(${columnas},${ancho}mm);grid-auto-rows:${alto}mm;align-content:start;justify-content:center;width:210mm;height:296.5mm;padding:8mm 0;overflow:hidden;break-after:page}.hoja:last-child{break-after:auto}article{outline:.1mm dashed #bbb;padding:.6mm 0;text-align:center;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center}.nombre{font-size:${letra.nombre}pt;line-height:1.1;max-height:2.2em;overflow:hidden;padding:0 1.5mm;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}svg{display:block;width:100%;height:${letra.barras}mm;flex-shrink:0;margin:.5mm 0}.codigo{font:${letra.codigo}pt/1 monospace}@media screen{.hoja+.hoja{margin-top:24px}}</style></head><body>${hojas}</body></html>`;
}
