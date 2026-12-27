import { conSaltos, escapar } from "./formato";
import { aclarar, acentoSeguro, logoSeguro, type Plantilla } from "./plantilla";

/**
 * La hoja A4 común de todos los documentos (SISTEMA-124, pedido del usuario del
 * 27/11/2026: "el mismo estilo de remito y factura o comprobante en todos
 * lados"). Encabezado con la letra al centro, recuadros de cliente y
 * operación, detalle, totales, datos fiscales, firmas y pie. Cada documento
 * (remito, factura, nota, recibo...) sólo arma sus datos; el dibujo es éste.
 */

export type ParDeDatos = readonly [
  etiqueta: string,
  valor: string | null | undefined,
];

export type Recuadro = {
  titulo: string;
  /** Primera línea en negrita (el nombre del cliente). */
  destacado?: string | null;
  /** El destacado al lado del título, para ahorrar un renglón (SISTEMA-211). */
  enLinea?: boolean;
  filas: readonly ParDeDatos[];
};

export type Columna = {
  titulo: string;
  /**
   * "num": a la derecha; "codigo": chica y gris; "completar": en blanco para
   * escribir a mano (pedido de cotización, SISTEMA-178), con guías punteadas.
   */
  tipo?: "num" | "codigo" | "fecha" | "texto" | "completar";
  /** Ancho en % (opcional). */
  ancho?: number;
};

/** Una celda: texto (se escapa) o con una segunda línea chica. */
export type Celda =
  string | { texto: string; detalle?: string | null; fuerte?: boolean };

export type FilaDeDetalle =
  | { tipo?: "fila"; celdas: readonly Celda[] }
  | { tipo: "grupo"; titulo: string }
  /** Total de lo de arriba: los valores van en las últimas columnas. */
  | { tipo: "total"; titulo: string; valores: readonly string[] };

export type DatosDeHoja = {
  /** Marca de agua: "Anulado", "Prueba". */
  marca?: string | null;
  emisor: { nombre: string; lineas: readonly (string | null | undefined)[] };
  /** Sin letra (pedido de cotización, SISTEMA-178) no se dibuja el recuadro. */
  letra?: string | null;
  /** Debajo de la letra: "Documento no válido como factura", "Cód. 001". */
  leyendaLetra?: string | null;
  /** Título grande ("Factura", "Remito"); sin él, sólo el número (SISTEMA-178). */
  tipo?: string | null;
  /** Un informe (movimientos de caja, SISTEMA-211) no lleva número. */
  numero?: string | null;
  /** Datos del comprobante debajo del número (fecha, CUIT, IIBB...). */
  datos: readonly ParDeDatos[];
  copia?: string | null;
  aviso?: { texto: string; tono: "mal" | "aviso" } | null;
  recuadros: readonly Recuadro[];
  /** "7 renglones · 41 unidades". */
  resumen?: string | null;
  columnas: readonly Columna[];
  filas: readonly FilaDeDetalle[];
  /** Observaciones y otros datos a la izquierda de los totales (HTML ya armado). */
  notas?: readonly string[];
  totales: readonly {
    etiqueta: string;
    valor: string;
    fuerte?: boolean;
  }[];
  fiscal?: {
    qrSvg?: string | null;
    titulo: string;
    filas: readonly ParDeDatos[];
    advertencia?: string | null;
  } | null;
  firmas?: readonly string[];
  /** Sin leyenda ni leyenda derecha no hay pie. */
  leyenda?: string | null;
  leyendaDerecha?: string | null;
};

const par = ([etiqueta, valor]: ParDeDatos) =>
  valor
    ? `<p><span class="etq">${escapar(etiqueta)}:</span> ${escapar(valor)}</p>`
    : "";

function celda(c: Celda, columna: Columna | undefined) {
  const clase =
    columna?.tipo === "num"
      ? "num"
      : columna?.tipo === "codigo"
        ? "codigo"
        : columna?.tipo === "fecha"
          ? "sinCorte"
          : columna?.tipo === "completar"
            ? "completar"
            : "";
  if (typeof c === "string")
    return `<td${clase ? ` class="${clase}"` : ""}>${escapar(c)}</td>`;
  return `<td${clase ? ` class="${clase}"` : ""}><div class="${c.fuerte ? "fuerte" : "prod"}">${escapar(c.texto)}</div>${c.detalle ? `<div class="sub">${conSaltos(c.detalle)}</div>` : ""}</td>`;
}

/** Una hoja A4 (un `<main>`) con los datos del documento. */
export function hojaHtml(d: DatosDeHoja, plantilla: Plantilla = {}): string {
  const logo = logoSeguro(plantilla.logo);
  const pie = plantilla.footerText?.trim();
  const columnas = d.columnas;
  const cuerpo = d.filas
    .map((f) =>
      f.tipo === "grupo"
        ? `<tr class="grupo"><td colspan="${columnas.length}">${escapar(f.titulo)}</td></tr>`
        : f.tipo === "total"
          ? `<tr class="totalGrupo"><td colspan="${columnas.length - f.valores.length}">${escapar(f.titulo)}</td>${f.valores.map((v) => `<td class="num">${escapar(v)}</td>`).join("")}</tr>`
          : `<tr>${f.celdas.map((c, i) => celda(c, columnas[i])).join("")}</tr>`,
    )
    .join("");
  const anchos = columnas.some((c) => c.ancho)
    ? `<colgroup>${columnas.map((c) => `<col${c.ancho ? ` style="width:${c.ancho}%"` : ""}>`).join("")}</colgroup>`
    : "";
  const encabezados = columnas
    .map(
      (c) =>
        `<th${c.tipo === "num" ? ' class="num"' : c.tipo === "completar" ? ' class="completar"' : ""}>${escapar(c.titulo)}</th>`,
    )
    .join("");
  return `<main class="hoja">${d.marca ? `<div class="marca" aria-hidden="true">${escapar(d.marca)}</div>` : ""}
<header class="cabecera">
<div class="emisor">${logo ? `<img src="${logo}" alt="">` : ""}<div class="emisor-nombre">${escapar(d.emisor.nombre)}</div>${d.emisor.lineas
    .filter(Boolean)
    .map((l) => `<p>${escapar(l)}</p>`)
    .join("")}</div>
${d.letra ? `<div class="letra"><strong>${escapar(d.letra)}</strong><small>${escapar(d.leyendaLetra ?? "")}</small></div>` : "<div></div>"}
<div class="comprobante">${d.tipo ? `<div class="tipo">${escapar(d.tipo)}</div>` : ""}${d.numero ? `<div class="numero">N° ${escapar(d.numero)}</div>` : ""}${d.datos.map(par).join("")}${d.copia ? `<div class="copia">${escapar(d.copia)}</div>` : ""}</div>
</header>
${d.aviso ? `<p class="aviso ${d.aviso.tono}">${escapar(d.aviso.texto)}</p>` : ""}
${
  d.recuadros.length
    ? `<section class="recuadros${d.recuadros.length === 1 ? " uno" : ""}">${d.recuadros
        .map(
          (r) =>
            `<div class="recuadro${r.enLinea ? " en-linea" : ""}"><div class="recuadro-titulo">${escapar(r.titulo)}</div>${r.destacado ? `<p class="destacado">${escapar(r.destacado)}</p>` : ""}${r.filas.map(par).join("")}</div>`,
        )
        .join("")}</section>`
    : ""
}
${d.resumen ? `<p class="resumen">${escapar(d.resumen)}</p>` : ""}
<div class="detalle-envoltorio"><table class="detalle">${anchos}<thead><tr>${encabezados}</tr></thead><tbody>${cuerpo}</tbody></table></div>
<section class="cierre"><div class="notas">${(d.notas ?? []).join("")}</div><div class="totales">${d.totales
    .map(
      (t) =>
        `<p class="${t.fuerte ? "total" : "subtotal"}"><span>${escapar(t.etiqueta)}</span><b>${escapar(t.valor)}</b></p>`,
    )
    .join("")}</div></section>
${d.fiscal ? `<section class="fiscal">${d.fiscal.qrSvg ? `<div class="qr">${d.fiscal.qrSvg}</div>` : ""}<div><p class="fiscal-titulo">${escapar(d.fiscal.titulo)}</p>${d.fiscal.filas.map(par).join("")}${d.fiscal.advertencia ? `<p class="advertencia">${escapar(d.fiscal.advertencia)}</p>` : ""}</div></section>` : ""}
${d.firmas?.length ? `<section class="firmas">${d.firmas.map((f) => `<div class="firma"><b>${escapar(f)}</b> firma / aclaración</div>`).join("")}</section>` : ""}
${pie ? `<div class="pie">${conSaltos(pie)}</div>` : ""}
${d.leyenda || d.leyendaDerecha ? `<footer class="leyenda"><span>${escapar(d.leyenda ?? "")}</span>${d.leyendaDerecha ? `<strong>${escapar(d.leyendaDerecha)}</strong>` : ""}</footer>` : ""}
</main>`;
}

/** Familia de letra de los documentos: Inter, la misma de la pantalla. */
export const FAMILIA_DOCUMENTOS =
  '"Inter Variable",Inter,"Segoe UI",Arial,sans-serif';

/**
 * Documento HTML completo con una o varias hojas. `fuente` es el @font-face
 * de Inter que pasa cada sitio (el archivo viene con la web: anda sin
 * internet). Se ve igual en la gestión y en el catálogo.
 */
export function documentoHtml(opciones: {
  titulo: string;
  hojas: readonly string[];
  plantilla?: Plantilla;
  fuente?: string;
}): string {
  const acento = acentoSeguro(opciones.plantilla?.accentColor);
  const suave = aclarar(acento, 0.9);
  const muySuave = aclarar(acento, 0.96);
  return `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(opciones.titulo)}</title><style>
${opciones.fuente ?? ""}
*{box-sizing:border-box}html,body{margin:0;background:#eef2f4;color:#0f172a;font-family:${FAMILIA_DOCUMENTOS};font-size:12px;line-height:1.4;-webkit-font-smoothing:antialiased}
p{margin:0}
.hoja{position:relative;width:794px;min-height:1123px;margin:0 auto 24px;padding:34px 40px 26px;background:#fff;display:flex;flex-direction:column;border-top:5px solid ${acento};break-after:page;page-break-after:always}
.hoja:last-child{break-after:auto;page-break-after:auto}
.marca{position:absolute;top:380px;left:0;right:0;text-align:center;font-size:84px;font-weight:900;letter-spacing:8px;text-transform:uppercase;color:rgba(225,29,72,.14);transform:rotate(-22deg);pointer-events:none}
.cabecera{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:18px;align-items:start;padding-bottom:16px;border-bottom:2px solid #0f172a}
.emisor img{display:block;max-height:44px;max-width:150px;object-fit:contain;margin-bottom:6px}
.emisor-nombre{font-size:17px;font-weight:800;letter-spacing:-.3px;line-height:1.2}
.emisor p{color:#475569;font-size:11px;margin-top:2px}
.letra{display:flex;flex-direction:column;align-items:center;max-width:150px;text-align:center}
.letra strong{display:flex;align-items:center;justify-content:center;width:56px;height:56px;border:2px solid #0f172a;font-size:36px;font-weight:900;line-height:1}
.letra small{margin-top:5px;font-size:9.5px;color:#475569;line-height:1.25}
.comprobante{text-align:right}.tipo{font-size:20px;font-weight:900;letter-spacing:.5px;text-transform:uppercase}
.numero{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:2px}
.comprobante p{font-size:11px;color:#334155;margin-top:2px}.etq{color:#64748b}
.copia{display:inline-block;margin-top:6px;font-size:9px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;border:1px solid #0f172a;border-radius:4px;padding:1px 6px}
.aviso{margin-top:12px;padding:8px 12px;border-radius:6px;font-weight:700}.aviso.mal{background:#fff1f2;color:#9f1239}.aviso.aviso{background:#fffbeb;color:#92400e}
.recuadros{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}.recuadros.uno{grid-template-columns:1fr}
.recuadro{border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;font-size:11.5px}
.recuadro p{margin-top:2px}.recuadro-titulo{font-size:9.5px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:${acento};margin-bottom:4px}
.destacado{font-size:13px;font-weight:700}
.en-linea .recuadro-titulo,.en-linea .destacado{display:inline-block;margin:0 8px 2px 0}
.resumen{margin-top:12px;font-size:10.5px;color:#64748b;text-align:right}
.detalle{width:100%;border-collapse:collapse;margin-top:8px;table-layout:auto}.detalle thead{display:table-header-group}
.detalle th{background:${suave};text-align:left;font-size:9.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;padding:8px;border-top:1.5px solid #0f172a;border-bottom:1.5px solid #0f172a}
.detalle td{padding:7px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top;font-size:11.5px;overflow-wrap:anywhere}
.detalle tbody tr{break-inside:avoid;page-break-inside:avoid}
.detalle tbody tr.grupo{break-after:avoid;page-break-after:avoid}
.detalle tr.grupo td{background:${muySuave};font-size:9.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:${acento};padding:5px 8px}
.detalle tbody tr.totalGrupo{break-before:avoid;page-break-before:avoid}
.detalle tr.totalGrupo td{background:${acento};border-bottom:0;font-weight:800;color:#fff}
.num{text-align:right!important;white-space:nowrap;font-variant-numeric:tabular-nums}.codigo{font-size:10px;color:#64748b;white-space:nowrap}.sinCorte{white-space:nowrap}
.prod{font-weight:600}.fuerte{font-weight:800}.sub{margin-top:2px;font-size:10px;color:#64748b}
td.num:last-child{font-weight:700}
.detalle th.completar{text-align:center}.detalle td.completar{border-left:1px dashed #cbd5e1;background:${muySuave}}
.cierre{display:grid;grid-template-columns:1fr 260px;gap:24px;margin-top:14px;break-inside:avoid;page-break-inside:avoid}
.notas{font-size:11px;color:#475569}.notas p{margin-bottom:4px}.notas strong{color:#0f172a}
.totales p{display:flex;justify-content:space-between;gap:12px;padding:3px 0}.subtotal{color:#475569}.subtotal b{font-weight:600;color:#1e293b}
.total{margin-top:4px;padding-top:8px!important;border-top:2px solid #0f172a;font-size:15px;font-weight:900}.total b{color:${acento};font-weight:900}
.fiscal{display:flex;gap:16px;align-items:center;margin-top:18px;padding-top:14px;border-top:1px solid #cbd5e1;break-inside:avoid;page-break-inside:avoid}
.qr svg{display:block;width:110px;height:110px}.fiscal-titulo{font-weight:800;margin-bottom:2px}.advertencia{margin-top:4px;font-weight:700;color:#b45309}
.firmas{display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:64px;break-inside:avoid;page-break-inside:avoid}
.firma{border-top:1px solid #94a3b8;padding-top:6px;font-size:10.5px;color:#64748b}.firma b{color:#334155}
.pie{margin-top:auto;padding-top:16px;font-size:10.5px;color:#475569;text-align:center;white-space:pre-line;overflow-wrap:anywhere}
.leyenda{display:flex;justify-content:space-between;gap:16px;margin-top:auto;padding-top:8px;border-top:1px solid #e2e8f0;font-size:9.5px;color:#64748b}.pie+.leyenda{margin-top:8px}
.leyenda strong{white-space:nowrap;color:#475569}
@media screen and (max-width:793px){body{background:#fff}.hoja{width:auto;min-height:0;margin:0;padding:20px 16px;border-top-width:4px}.cabecera{grid-template-columns:1fr auto;}.emisor{grid-column:1/-1}.cierre{grid-template-columns:1fr}.detalle-envoltorio{overflow-x:auto}.detalle{min-width:640px}.firmas{gap:24px}}
@page{size:A4;margin:0}
@media screen and (max-width:560px){.recuadros{grid-template-columns:1fr}}
@media print{html,body{background:#fff}.hoja{width:auto;min-height:calc(297mm - 1mm);margin:0;padding:10mm 12mm 12mm;-webkit-box-decoration-break:clone;box-decoration-break:clone;border-top-width:4px}*{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}}
</style></head><body>${opciones.hojas.join("")}</body></html>`;
}
