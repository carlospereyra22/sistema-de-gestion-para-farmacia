import type { AtencionDeMascota, Mascota } from "@gestion/contracts";

import { fechaCorta } from "./ficha-cliente";
import { FAMILIA_DOCUMENTOS, fuenteDocumentos } from "./fuente-documentos";
import {
  descripcion,
  nombreDeTipo,
  pesoEnKilos,
  temperatura,
} from "./mascotas";

/** Hojas A4 de una veterinaria (SISTEMA-202). Lo anulado nunca se imprime. */
export type QueImprimir =
  | { que: "libreta" }
  | { que: "historia" }
  | { que: "indicaciones"; atencion: AtencionDeMascota };

/** Para poner un texto de la persona adentro de una hoja. */
export const e = (texto: string) =>
  texto.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

export const ESTILO = `*{box-sizing:border-box}body{margin:0;color:#1e293b;font:13px/1.5 ${FAMILIA_DOCUMENTOS}}
.hoja{width:794px;min-height:1123px;padding:56px 60px;background:#fff}
header{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #0f766e;padding-bottom:14px}
h1{margin:0;font-size:21px}h2{margin:26px 0 8px;font-size:15px}
.empresa{font-weight:600;text-align:right}.gris{color:#64748b}
.datos{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin:18px 0}
.cuidado{border:1px solid #e11d48;color:#be123c;border-radius:6px;padding:8px 12px;font-weight:600}
table{width:100%;border-collapse:collapse}th{text-align:left;font-size:11px;color:#64748b;font-weight:600}
th,td{padding:7px 8px 7px 0;border-bottom:1px solid #e2e8f0;vertical-align:top}tr,article{break-inside:avoid}
article{border-bottom:1px solid #e2e8f0;padding:12px 0}article h3{margin:0;font-size:14px}
p{margin:4px 0;white-space:pre-wrap;overflow-wrap:anywhere}.grande{font-size:15px;line-height:1.7}
.firma{margin:90px 0 0 auto;width:260px;border-top:1px solid #64748b;padding-top:6px;text-align:center}
@page{size:A4;margin:14mm 0}@media print{.hoja{min-height:0;padding:0 60px}}`;

export const TITULO: Record<QueImprimir["que"], string> = {
  libreta: "Libreta sanitaria",
  historia: "Historia clínica",
  indicaciones: "Indicaciones",
};

export function hojaDeMascota(
  hoja: QueImprimir,
  {
    empresa,
    mascota: m,
    atenciones,
    hoy,
  }: {
    empresa: string;
    mascota: Mascota;
    atenciones: readonly AtencionDeMascota[];
    hoy: string;
  },
) {
  const validas = atenciones.filter((a) => !a.anulada);
  const titulo = TITULO[hoja.que];
  const datos = [
    ["Dueño", m.dueno.name],
    ["Teléfono", m.dueno.phone],
    ["Nacimiento", m.nacimiento ? fechaCorta(m.nacimiento) : null],
    ["Señas", m.color],
    ["Microchip", m.microchip],
  ].filter((d): d is [string, string] => Boolean(d[1]));
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${e(`${titulo} de ${m.name}`)}</title><style>${fuenteDocumentos()}${ESTILO}</style></head><body><main class="hoja">
<header><div><h1>${titulo}</h1><div class="gris">${fechaCorta("atencion" in hoja ? hoja.atencion.fecha : hoy)}</div></div><div class="empresa">${e(empresa)}</div></header>
<div class="datos"><div style="grid-column:1/-1;font-size:17px"><strong>${e(m.name)}</strong> <span class="gris" style="font-size:13px">${e(descripcion(m, hoy))}</span></div>${datos.map(([que, valor]) => `<div><span class="gris">${que}:</span> ${e(valor)}</div>`).join("")}</div>
${m.alergias ? `<div class="cuidado">Cuidado: ${e(m.alergias)}</div>` : ""}
${hoja.que === "libreta" ? libreta(validas) : hoja.que === "historia" ? historia(validas) : indicaciones(hoja.atencion)}
</main></body></html>`;
}

function libreta(atenciones: readonly AtencionDeMascota[]) {
  const tabla = (titulo: string, tipo: AtencionDeMascota["tipo"]) => {
    // Como en la de papel: de la primera a la última.
    const filas = atenciones.filter((a) => a.tipo === tipo).reverse();
    return `<h2>${titulo}</h2>${
      filas.length
        ? `<table><thead><tr><th>Fecha</th><th>Nombre</th><th>Marca y lote</th><th>Peso</th><th>Profesional</th><th>Próxima</th></tr></thead><tbody>${filas
            .map(
              (a) =>
                `<tr><td>${fechaCorta(a.fecha)}</td><td>${e(a.titulo)}</td><td>${e(a.lote ?? "")}</td><td>${a.pesoGramos ? pesoEnKilos(a.pesoGramos) : ""}</td><td>${e(a.profesional ?? "")}</td><td>${a.proximaFecha ? fechaCorta(a.proximaFecha) : ""}</td></tr>`,
            )
            .join("")}</tbody></table>`
        : `<p class="gris">Sin registros.</p>`
    }`;
  };
  return (
    tabla("Vacunas", "VACUNA") + tabla("Antiparasitarios", "DESPARASITACION")
  );
}

function historia(atenciones: readonly AtencionDeMascota[]) {
  if (!atenciones.length) return `<p class="gris">Sin atenciones.</p>`;
  return atenciones
    .map((a) => {
      const datos = [
        a.pesoGramos ? pesoEnKilos(a.pesoGramos) : null,
        a.temperaturaDecimas ? temperatura(a.temperaturaDecimas) : null,
        a.lote ? `Marca y lote: ${a.lote}` : null,
        a.profesional ? `Atendió ${a.profesional}` : null,
        a.proximaFecha ? `Próxima fecha: ${fechaCorta(a.proximaFecha)}` : null,
      ].filter(Boolean);
      return `<article><div class="gris">${fechaCorta(a.fecha)} · ${nombreDeTipo(a.tipo)}</div><h3>${e(a.titulo)}</h3>${datos.length ? `<div class="gris">${e(datos.join(" · "))}</div>` : ""}${a.detalle ? `<p>${e(a.detalle)}</p>` : ""}${a.indicaciones ? `<p><strong>Indicaciones:</strong> ${e(a.indicaciones)}</p>` : ""}</article>`;
    })
    .join("");
}

const indicaciones = (a: AtencionDeMascota) =>
  `<h2>${e(a.titulo)}</h2><p class="grande">${e(a.indicaciones ?? "")}</p>${
    a.proximaFecha
      ? `<p><strong>Volver el ${fechaCorta(a.proximaFecha)}.</strong></p>`
      : ""
  }<div class="firma">${a.profesional ? `${e(a.profesional)}<br>` : ""}<span class="gris">Firma y matrícula</span></div>`;
