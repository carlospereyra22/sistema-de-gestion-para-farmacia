import JsBarcode from "jsbarcode";
import type {
  BloqueDeEtiqueta,
  EstiloDeBloque,
  PlantillaDeEtiqueta,
  TamanoDeEtiquetaInterna,
} from "@gestion/contracts";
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
      barras: Math.max(4, 8 + (medida.alto - 17.5) * 0.533),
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
export type NegocioDeEtiqueta = { nombre?: string; logo?: string | null };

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
const BORDE: Record<PlantillaDeEtiqueta["borde"], string> = {
  corte: "outline:.1mm dashed #bbb",
  linea: "border:.2mm solid #000",
  redondeado: "border:.2mm solid #000;border-radius:1.5mm",
  ninguno: "",
};
const ALINEAR = { izquierda: "left", centro: "center", derecha: "right" };
/** El logo va una sola vez, en el estilo: repetido pesaría megas. */
const esLogo = (logo?: string | null): logo is string =>
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(logo ?? "");

function estiloDeEtiquetas(
  tamano: TamanoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta,
  negocio: NegocioDeEtiqueta,
) {
  const { letra } = medidasDeEtiqueta(tamano, plantilla);
  const mm = (valor: number) => `${+valor.toFixed(2)}mm`;
  const deBloque = ({ tipo, letra: por, negrita, alinear }: EstiloDeBloque) => {
    if (tipo === "barras") {
      const alto = (letra.barras * por) / 100;
      return `.barras{height:${mm(alto)};min-height:${mm(Math.min(5, alto))}}`;
    }
    if (tipo === "logo")
      return esLogo(negocio.logo)
        ? `.logo{height:${mm((letra.barras * 0.6 * por) / 100)};margin:0 1.5mm;background:url(${negocio.logo}) ${ALINEAR[alinear]} center/contain no-repeat;print-color-adjust:exact;-webkit-print-color-adjust:exact}`
        : "";
    const base =
      tipo === "codigo" ? letra.codigo : letra.nombre * (PROPORCION[tipo] ?? 1);
    return `.${tipo}{font-size:${+((base * por) / 100).toFixed(2)}pt;text-align:${ALINEAR[alinear]}${negrita ? ";font-weight:700" : ""}}`;
  };
  return `*{box-sizing:border-box}body{margin:0;background:white;color:black;font-family:${TIPOGRAFIA[plantilla.tipografia]}}article{${BORDE[plantilla.borde]};padding:.6mm 0;overflow:hidden;display:flex;flex-direction:column;align-items:stretch;justify-content:center}article>*{flex-shrink:0;width:100%}.dato{padding:0 1.5mm;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nombre{white-space:normal;overflow-wrap:anywhere;max-height:${+(plantilla.renglones * 1.1).toFixed(1)}em;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${plantilla.renglones}}svg{display:block;width:100%;margin:.5mm 0}article>svg{flex-shrink:1}.codigo{font-family:monospace;line-height:1}.precio{text-overflow:clip}.par{display:flex;align-items:center}.par>*{flex:1 1 0;min-width:0}${plantilla.bloques
    .filter((b) => b.visible)
    .map(deBloque)
    .join("")}`;
}

function dibujarEtiqueta(
  producto: ProductoDeEtiqueta,
  plantilla: PlantillaDeEtiqueta,
  negocio: NegocioDeEtiqueta,
) {
  const dibujar = ({ tipo }: EstiloDeBloque) => {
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
    return texto ? `<div class="dato ${tipo}">${escape(texto)}</div>` : "";
  };
  const renglones = renglonesDe(plantilla.bloques).map((renglon) => {
    const piezas = renglon.map(dibujar).filter(Boolean);
    return piezas.length > 1
      ? `<div class="par">${piezas.join("")}</div>`
      : piezas.join("");
  });
  return `<article>${renglones.join("")}</article>`;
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
  const etiquetas = productos.flatMap((p) => {
    const una = dibujarEtiqueta(p, plantilla, negocio);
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
  precioMinor: "10000000",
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
  const { ancho, alto } = medidasDeEtiqueta(tamano, plantilla);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Etiqueta</title><style>${estiloDeEtiquetas(tamano, plantilla, negocio)}html,body{height:100%;overflow:hidden}body{display:grid;place-items:center;zoom:${+aumento.toFixed(3)}}article{width:${ancho}mm;height:${alto}mm}.llena{position:absolute;left:0;top:0;visibility:hidden}</style></head><body>${dibujarEtiqueta(producto, plantilla, negocio)}<div class="llena">${dibujarEtiqueta(LA_MAS_LLENA, plantilla, negocio)}</div></body></html>`;
}

/** Si lo más largo no entra en la etiqueta (con la muestra ya dibujada). */
export function seSaleDeLaEtiqueta(documento: Document) {
  const etiqueta = documento.querySelector<HTMLElement>(".llena article");
  if (!etiqueta) return false;
  const caja = etiqueta.getBoundingClientRect();
  return (
    [...etiqueta.children].some((pieza) => {
      const { top, bottom } = pieza.getBoundingClientRect();
      return top < caja.top - 1 || bottom > caja.bottom + 1;
    }) ||
    [...etiqueta.querySelectorAll<HTMLElement>(".precio,.codigo")].some(
      (pieza) => pieza.scrollWidth > pieza.clientWidth + 1,
    )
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
  return medidasDeEtiqueta(tamano, plantilla).ancho / renglon.length / modulos;
}
