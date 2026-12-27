import JsBarcode from "jsbarcode";
import type {
  BloqueDeEtiqueta,
  EstiloDeBloque,
  PlantillaDeEtiqueta,
  TamanoDeEtiquetaInterna,
} from "@gestion/contracts";
import {
  agujeroDeForma,
  contornoDeForma,
  letraSobre,
  margenesDeForma,
} from "./formas-de-etiqueta";
import {
  enLaHoja,
  PLANTILLA_INICIAL,
  precioDeEtiqueta,
  renglonesDe,
} from "./plantilla-etiqueta";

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
/** Los de siempre o la medida propia de la empresa (SISTEMA-208). */
export type TamanoDeEtiqueta = TamanoDeEtiquetaInterna;
type Letra = { nombre: number; codigo: number; barras: number };
const LETRA: Record<keyof typeof TAMANOS_DE_ETIQUETA, Letra> = {
  chica: { nombre: 6, codigo: 6, barras: 8 },
  mediana: { nombre: 7.5, codigo: 7.5, barras: 12 },
  grande: { nombre: 10, codigo: 10, barras: 20 },
};

/** Todo lo que hace falta para acomodarla en la hoja, en mm. */
export function medidasDeEtiqueta(
  tamano: TamanoDeEtiqueta,
  { medida }: Pick<PlantillaDeEtiqueta, "medida"> = PLANTILLA_INICIAL,
) {
  if (tamano !== "medida")
    return {
      ...TAMANOS_DE_ETIQUETA[tamano],
      margen: 8,
      separacion: 0,
      letra: LETRA[tamano],
    };
  // La letra normal crece con la etiqueta, en la misma proporción que las otras.
  const lado = Math.min(medida.alto, medida.ancho * 0.62);
  const puntos = Math.max(4, 6 + (lado - 17.5) * 0.178);
  return {
    nombre: "A medida",
    ...medida,
    ...enLaHoja(medida),
    letra: {
      nombre: puntos,
      codigo: puntos,
      barras: Math.max(4, 8 + (lado - 17.5) * 0.533),
    },
  };
}

export const porHoja = (
  tamano: TamanoDeEtiqueta,
  plantilla?: Pick<PlantillaDeEtiqueta, "medida">,
) => {
  const { columnas, filas } = medidasDeEtiqueta(tamano, plantilla);
  return columnas * filas;
};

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

export type ProductoDeEtiqueta = {
  nombre: string;
  codigo: string;
  presentacion?: string;
  marca?: string;
  /** En centavos; sin precio, ese dato no sale. */
  precioMinor?: string | null;
};
/** Lo que es de la empresa y no del producto. Logo null: no tiene. */
export type NegocioDeEtiqueta = {
  nombre?: string;
  logo?: string | null;
  /** El de sus documentos, para los diseños con color. */
  color?: string;
};

/** Letra normal de cada dato, contra la del nombre. */
const PROPORCION: Partial<Record<BloqueDeEtiqueta, number>> = {
  empresa: 0.9,
  presentacion: 0.85,
  marca: 0.85,
  precio: 1.4,
  texto: 0.85,
};
const TIPOGRAFIA: Record<PlantillaDeEtiqueta["tipografia"], string> = {
  normal: "Arial,sans-serif",
  condensada: "'Arial Narrow','Roboto Condensed',Arial,sans-serif",
  clasica: "Georgia,'Times New Roman',serif",
  maquina: "Consolas,'Courier New',monospace",
};
const ALINEAR = { izquierda: "left", centro: "center", derecha: "right" };
/** El logo va una sola vez, en el estilo: repetido pesaría megas. */
const esLogo = (logo?: string | null): logo is string =>
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(logo ?? "");

const PX_POR_MM = 96 / 25.4;
const MM_POR_PUNTO = 25.4 / 72;

const puntosDe = (
  { tipo, letra: por }: Pick<EstiloDeBloque, "tipo" | "letra">,
  letra: Letra,
) =>
  ((tipo === "codigo" ? letra.codigo : letra.nombre * (PROPORCION[tipo] ?? 1)) *
    por) /
  100;

/**
 * El precio y el número tienen que salir enteros: cortados se leen como otros.
 * Devuelve la letra más chica que hace falta, o nada si ya entran.
 */
function letraQueEntra(
  texto: string,
  { tipo, letra: por, destacar }: EstiloDeBloque,
  enElRenglon: number,
  tamano: TamanoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta,
) {
  const { letra, ancho, alto } = medidasDeEtiqueta(tamano, plantilla);
  const m = margenesDeForma(plantilla.forma, ancho, alto);
  const puntos = puntosDe({ tipo, letra: por }, letra);
  // Ancho de cada carácter en negrita, en partes del tamaño de la letra.
  const pareja = tipo === "codigo" || plantilla.tipografia === "maquina";
  const [cifra, signo] = pareja
    ? [0.61, 0.61]
    : plantilla.tipografia === "clasica"
      ? [0.72, 0.36]
      : [0.57, 0.29];
  const letras = [...texto].reduce(
    (suma, c) => suma + (/[.,\s]/.test(c) ? signo : cifra),
    destacar === "pastilla" ? 1.65 : 0,
  );
  const lugar =
    (ancho - m.izquierda - m.derecha) / enElRenglon - (m.izquierda ? 0.8 : 3);
  const maximo = lugar / (letras * MM_POR_PUNTO);
  return maximo < puntos ? +maximo.toFixed(2) : undefined;
}

function estiloDeEtiquetas(
  tamano: TamanoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta,
  negocio: NegocioDeEtiqueta,
) {
  const { letra, ancho, alto } = medidasDeEtiqueta(tamano, plantilla);
  const { forma, color } = plantilla;
  const m = margenesDeForma(forma, ancho, alto);
  const mm = (valor: number) => `${+valor.toFixed(2)}mm`;
  const deBloque = ({ tipo, letra: por, negrita, alinear }: EstiloDeBloque) => {
    if (tipo === "barras") {
      const alto = (letra.barras * por) / 100;
      return `.barras{height:${mm(alto)};min-height:${mm(Math.min(5, alto))}}`;
    }
    if (tipo === "logo")
      return esLogo(negocio.logo)
        ? `.logo{height:${mm((letra.barras * 0.6 * por) / 100)};margin:0 1.5mm;background:url(${negocio.logo}) ${ALINEAR[alinear]} center/contain no-repeat}`
        : "";
    return `.${tipo}{font-size:${+puntosDe({ tipo, letra: por }, letra).toFixed(2)}pt;text-align:${ALINEAR[alinear]}${negrita ? ";font-weight:700" : ""}}`;
  };
  const tinta = letraSobre(color);
  // En las recortadas la franja sigue el contorno; en la recta no hace falta.
  const recorte =
    forma === "rectangulo"
      ? ""
      : `;clip-path:path("${contornoDeForma(forma, ancho, alto, 0, PX_POR_MM)}")`;
  return [
    "*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}",
    `body{margin:0;background:white;color:black;font-family:${TIPOGRAFIA[plantilla.tipografia]}}`,
    `article{position:relative;width:${ancho}mm;height:${alto}mm;padding:${mm(m.arriba)} ${mm(m.derecha)} ${mm(m.abajo)} ${mm(m.izquierda)};overflow:hidden;display:flex;flex-direction:column;align-items:stretch;justify-content:center${recorte}}`,
    "article>*{flex-shrink:0}",
    `.forma{position:absolute;inset:0;width:100%;height:100%;margin:0;fill:none}`,
    `.dato{padding:0 ${m.izquierda ? ".4mm" : "1.5mm"};line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
    `.nombre{white-space:normal;overflow-wrap:anywhere;max-height:${+(plantilla.renglones * 1.15).toFixed(2)}em;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${plantilla.renglones}}`,
    ".barras{display:block;width:100%;margin:.5mm 0}article>.barras{flex-shrink:1}",
    ".codigo{font-family:monospace}.precio{text-overflow:clip}",
    ".par{display:flex;align-items:center}.par>*{flex:1 1 0;min-width:0}",
    // Un color claro no se lee sobre el blanco: ahí va oscurecido.
    `.color{color:${tinta === "#000000" ? `color-mix(in srgb,${color} 50%,black)` : color}}`,
    // De lado a lado: tapa los márgenes de la forma, y los de arriba o abajo si es la primera o la última.
    `.franja{background:${color};color:${tinta};margin:.4mm ${mm(-m.derecha)} .4mm ${mm(-m.izquierda)};padding:.5mm ${mm(m.derecha)} .5mm ${mm(m.izquierda)}}`,
    `.franja.primera{margin-top:${mm(-m.arriba)};margin-bottom:auto;padding-top:${mm(m.arriba + 0.2)}}`,
    `.franja.ultima{margin-bottom:${mm(-m.abajo)};margin-top:auto;padding-bottom:${mm(m.abajo + 0.2)}}`,
    ".tras-franja{margin-bottom:auto}.ante-franja{margin-top:auto}",
    `.pastilla{text-align:center;margin:.3mm 0}.pastilla>span{display:inline-block;max-width:100%;overflow:hidden;background:${color};color:${tinta};border-radius:99mm;padding:.2em .8em;line-height:1}`,
    ...plantilla.bloques.filter((b) => b.visible).map(deBloque),
    ".pastilla{overflow:visible}",
  ].join("");
}

/** La línea del borde, dibujada sobre todo lo demás. */
function bordeDeEtiqueta(
  tamano: TamanoDeEtiqueta,
  { forma, borde, color, medida }: PlantillaDeEtiqueta,
) {
  const { ancho, alto } = medidasDeEtiqueta(tamano, { medida });
  const linea =
    borde === "linea"
      ? `stroke="${color}" stroke-width=".35"`
      : borde === "corte"
        ? 'stroke="#aaa" stroke-width=".12" stroke-dasharray=".9 .7"'
        : "";
  const agujero = agujeroDeForma(forma, ancho, alto);
  const hilo = agujero
    ? `<circle cx="${+agujero.x.toFixed(2)}" cy="${agujero.y}" r="${agujero.radio}" fill="white" ${linea || 'stroke="#aaa" stroke-width=".12"'}/>`
    : "";
  return linea || hilo
    ? `<svg class="forma" viewBox="0 0 ${ancho} ${alto}">${linea ? `<path d="${contornoDeForma(forma, ancho, alto, borde === "linea" ? 0.35 : 0.08)}" ${linea}/>` : ""}${hilo}</svg>`
    : "";
}

function dibujarEtiqueta(
  producto: ProductoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta,
  negocio: NegocioDeEtiqueta,
  borde: string,
  tamano: TamanoDeEtiqueta,
) {
  const dibujar = (bloque: EstiloDeBloque, enElRenglon: number) => {
    const { tipo, destacar } = bloque;
    if (tipo === "barras")
      return barrasCompactas(producto.codigo).replace(
        "<svg ",
        '<svg class="barras" ',
      );
    if (tipo === "logo")
      return esLogo(negocio.logo) ? '<div class="logo"></div>' : "";
    const texto = {
      empresa: negocio.nombre,
      nombre: producto.nombre,
      presentacion: producto.presentacion,
      marca: producto.marca,
      codigo: producto.codigo,
      precio: precioDeEtiqueta(producto.precioMinor, plantilla.centavos),
      texto: plantilla.texto,
    }[tipo];
    if (!texto) return "";
    const entra =
      (tipo === "precio" || tipo === "codigo") &&
      letraQueEntra(texto, bloque, enElRenglon, tamano, plantilla);
    const estilo = entra ? ` style="font-size:${entra}pt"` : "";
    if (destacar === "pastilla")
      return `<div class="dato ${tipo} pastilla"${estilo}><span>${escape(texto)}</span></div>`;
    return `<div class="dato ${tipo}${destacar === "color" ? " color" : ""}"${estilo}>${escape(texto)}</div>`;
  };
  const renglones = renglonesDe(plantilla.bloques)
    .map((renglon) => {
      const piezas = renglon
        .map((b) => dibujar(b, renglon.length))
        .filter(Boolean);
      const html =
        piezas.length > 1
          ? `<div class="par">${piezas.join("")}</div>`
          : piezas.join("");
      // Las barras van siempre en negro sobre blanco: ahí no hay franja.
      const franja =
        renglon.some((b) => b.destacar === "franja") &&
        !renglon.some((b) => b.tipo === "barras" || b.tipo === "logo");
      return { html, franja };
    })
    .filter(({ html }) => html);
  const ultimo = renglones.length - 1;
  const conFranja = (i: number) => Boolean(renglones[i]?.franja);
  const cuerpo = renglones.map(({ html, franja }, i) => {
    if (franja)
      return `<div class="franja${i === 0 ? " primera" : i === ultimo ? " ultima" : ""}">${html}</div>`;
    // Lo que queda entre la franja y el borde se centra en su lugar.
    const clases = [
      i === ultimo && conFranja(0) && "tras-franja",
      i === 0 && conFranja(ultimo) && "ante-franja",
    ].filter(Boolean);
    return clases.length
      ? `<div class="${clases.join(" ")}">${html}</div>`
      : html;
  });
  return `<article>${cuerpo.join("")}${borde}</article>`;
}

/** Etiquetas de varios productos, una tras otra, en hojas A4 completas. */
export function etiquetasDeProductosHtml(
  productos: readonly (ProductoDeEtiqueta & { copias: number })[],
  tamano: TamanoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta = PLANTILLA_INICIAL,
  negocio: NegocioDeEtiqueta = {},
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
  const { columnas, ancho, alto, margen, separacion } = medidasDeEtiqueta(
    tamano,
    plantilla,
  );
  const cada = porHoja(tamano, plantilla);
  if (!cada) throw new Error("La etiqueta a medida no entra en la hoja A4.");
  const borde = bordeDeEtiqueta(tamano, plantilla);
  const etiquetas = productos.flatMap((p) => {
    const una = dibujarEtiqueta(p, plantilla, negocio, borde, tamano);
    return Array.from({ length: p.copias }, () => una);
  });
  const hojas = Array.from(
    { length: Math.ceil(total / cada) },
    (_, i) =>
      `<section class="hoja">${etiquetas.slice(i * cada, (i + 1) * cada).join("")}</section>`,
  ).join("");
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiquetas de códigos internos</title><style>@page{size:A4 portrait;margin:0}${estiloDeEtiquetas(tamano, plantilla, negocio)}.hoja{display:grid;grid-template-columns:repeat(${columnas},${ancho}mm);grid-auto-rows:${alto}mm;gap:${separacion}mm;align-content:start;justify-content:center;width:210mm;height:296.5mm;padding:${margen}mm 0;overflow:hidden;break-after:page}.hoja:last-child{break-after:auto}@media screen{.hoja+.hoja{margin-top:24px}}</style></head><body>${hojas}</body></html>`;
}

/** Un nombre que ocupa todos sus renglones y un precio largo. */
const LA_MAS_LLENA: ProductoDeEtiqueta = {
  nombre: "Producto con un nombre muy largo ".repeat(12),
  codigo: "SG000000000000",
  presentacion: "x 100 comprimidos",
  marca: "Laboratorio",
  precioMinor: "125999950",
};

/**
 * Una sola etiqueta agrandada, para verla mientras se configura. La segunda, que
 * no se ve, lleva los datos más largos: con ella se sabe si todo entra.
 */
export function muestraDeEtiquetaHtml(
  producto: ProductoDeEtiqueta,
  tamano: TamanoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta,
  negocio: NegocioDeEtiqueta,
  aumento: number,
) {
  const borde = bordeDeEtiqueta(tamano, plantilla);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiqueta</title><style>${estiloDeEtiquetas(tamano, plantilla, negocio)}html,body{height:100%;overflow:hidden}body{display:grid;place-items:center;zoom:${+aumento.toFixed(3)}}.llena{position:absolute;left:0;top:0;visibility:hidden}</style></head><body>${dibujarEtiqueta(producto, plantilla, negocio, borde, tamano)}<div class="llena">${dibujarEtiqueta({ ...LA_MAS_LLENA }, plantilla, negocio, borde, tamano)}</div></body></html>`;
}

/** Si lo más largo no entra en la etiqueta (con la muestra ya dibujada). */
export function seSaleDeLaEtiqueta(documento: Document) {
  const etiqueta = documento.querySelector<HTMLElement>(".llena article");
  if (!etiqueta) return false;
  const caja = etiqueta.getBoundingClientRect();
  const estilo = documento.defaultView!.getComputedStyle(etiqueta);
  // Adentro de la forma, no del rectángulo que la contiene.
  const arriba = caja.top + Number.parseFloat(estilo.paddingTop);
  const abajo = caja.bottom - Number.parseFloat(estilo.paddingBottom);
  return (
    [...etiqueta.children].some((pieza) => {
      if (pieza.matches(".forma")) return false;
      const { top, bottom } = pieza.getBoundingClientRect();
      return (
        (!pieza.matches(".primera") && top < arriba - 1) ||
        (!pieza.matches(".ultima") && bottom > abajo + 1)
      );
    }) ||
    [
      ...etiqueta.querySelectorAll<HTMLElement>(
        ".precio,.codigo,.pastilla>span",
      ),
    ].some((pieza) => pieza.scrollWidth > pieza.clientWidth + 1)
  );
}

/** Milímetros de la barra más fina; con menos de 0,25 muchos lectores fallan. */
export function barraMasFina(
  tamano: TamanoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta,
) {
  const renglon = renglonesDe(plantilla.bloques).find((r) =>
    r.some((b) => b.tipo === "barras"),
  );
  if (!renglon) return undefined;
  const modulos = barrasDelCodigo("SG000000000000").length + 20;
  const { ancho, alto } = medidasDeEtiqueta(tamano, plantilla);
  const { izquierda, derecha } = margenesDeForma(plantilla.forma, ancho, alto);
  return (ancho - izquierda - derecha) / renglon.length / modulos;
}
