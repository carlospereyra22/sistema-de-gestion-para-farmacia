import type {
  AjustesDeOptica,
  FichaDeTrabajo,
  GraduacionDeOjo,
  GraduacionDeReceta,
  LibroRecetario,
  RecetaDeOptica,
  UsoDeReceta,
} from "@gestion/contracts";

import { fechaCorta, fechaYHora, hoyArgentina, pesos } from "./finanzas";
import { fuenteDocumentos } from "./fuente-documentos";
import { e, ESTILO } from "./mascotas-imprimir";
import {
  aCargoDelCliente,
  DE_ANTEOJOS,
  DE_CONTACTO,
  esferaDeCerca,
  medida,
  MEDIDAS,
  MENOS_USADAS,
  nombreDeBase,
  nombreDeTipoDeTrabajo,
  nombreDeUso,
  ojoEnTexto,
  type CampoDeOjo,
} from "./optica";

/** Hojas A4 de una óptica (SISTEMA-206). */
export type HojaDeOptica = "orden" | "retiro" | "receta";

export const TITULO_DE_HOJA: Record<HojaDeOptica, string> = {
  orden: "Orden para el laboratorio",
  retiro: "Comprobante de retiro",
  receta: "Receta",
};

const APARTE = `.medidas th,.medidas td{text-align:center;padding:8px 6px}.medidas th:first-child,.medidas td:first-child{text-align:left;font-weight:600}
.numero{font-size:26px;font-weight:700;text-align:right}.importe{text-align:right;white-space:nowrap}
.totales{margin:14px 0 0 auto;width:320px}.totales div{display:flex;justify-content:space-between;padding:3px 0}
.resto{border-top:1px solid #64748b;font-size:15px;font-weight:700}`;

/** El día de un instante, en Argentina. */
const fechaDe = (instante: string) =>
  fechaCorta(hoyArgentina(new Date(instante)));

const armar = (
  titulo: string,
  cuerpo: string,
  estilo = "",
) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${e(titulo)}</title><style>${fuenteDocumentos()}${ESTILO}${APARTE}${estilo}</style></head><body><main class="hoja">
${cuerpo}
</main></body></html>`;

const encabezado = (
  titulo: string,
  empresa: string,
  fecha: string,
  numero?: number,
) =>
  `<header><div><h1>${titulo}</h1><div class="gris">${fecha}</div></div><div class="empresa">${e(empresa)}${numero ? `<div class="numero">N° ${numero}</div>` : ""}</div></header>`;

const datos = (lista: readonly (readonly [string, string | null])[]) =>
  `<div class="datos">${lista
    .filter((d): d is [string, string] => Boolean(d[1]))
    .map(
      ([que, valor]) =>
        `<div><span class="gris">${que}:</span> ${e(valor)}</div>`,
    )
    .join("")}</div>`;

const parrafo = (titulo: string, texto: string | null) =>
  texto ? `<h2>${titulo}</h2><p>${e(texto)}</p>` : "";

const firma = (tecnico: AjustesDeOptica) =>
  `<div class="firma">${tecnico.tecnicoNombre ? `${e(tecnico.tecnicoNombre)}<br>` : ""}<span class="gris">Óptico técnico${tecnico.tecnicoMatricula ? ` · Mat. ${e(tecnico.tecnicoMatricula)}` : ""}</span></div>`;

/** Sólo las columnas con algo cargado, además de esfera, cilindro y eje. */
export function columnasConDatos(
  g: GraduacionDeReceta,
  uso: UsoDeReceta,
): CampoDeOjo[] {
  const todas: readonly CampoDeOjo[] =
    uso === "CONTACTO" ? DE_CONTACTO : [...DE_ANTEOJOS, ...MENOS_USADAS];
  return todas.filter(
    (campo, i) => i < 3 || g.od[campo] !== null || g.oi[campo] !== null,
  );
}

function tablaDeGraduacion(g: GraduacionDeReceta, uso: UsoDeReceta) {
  const columnas = columnasConDatos(g, uso);
  const celda = (ojo: GraduacionDeOjo, campo: CampoDeOjo) =>
    `${medida(campo, ojo[campo])}${campo === "prisma" && ojo.base ? ` ${nombreDeBase(ojo.base).toLocaleLowerCase("es")}` : ""}`;
  const fila = (nombre: string, ojo: GraduacionDeOjo) =>
    `<tr><td>${nombre}</td>${columnas.map((campo) => `<td>${celda(ojo, campo)}</td>`).join("")}</tr>`;
  const deCerca = [
    ["OD", esferaDeCerca(g.od)] as const,
    ["OI", esferaDeCerca(g.oi)] as const,
  ].filter((d): d is readonly ["OD" | "OI", number] => d[1] !== null);
  return `<table class="medidas"><thead><tr><th></th>${columnas.map((campo) => `<th style="text-align:center">${MEDIDAS[campo].titulo}</th>`).join("")}</tr></thead><tbody>${fila("Ojo derecho", g.od)}${fila("Ojo izquierdo", g.oi)}</tbody></table>${datos(
    [
      [
        "Distancia entre pupilas",
        g.distanciaTotal === null
          ? null
          : `${medida("distancia", g.distanciaTotal)} mm`,
      ],
      [
        "Esfera de cerca",
        deCerca
          .map(([ojo, valor]) => `${ojo} ${medida("esfera", valor)}`)
          .join(" · ") || null,
      ],
      ["Color", g.colorDeContacto],
    ],
  )}`;
}

const laReceta = (r: RecetaDeOptica) =>
  `<h2>Receta · ${nombreDeUso(r.uso)}</h2>${datos([
    ["Fecha", fechaCorta(r.fecha)],
    [
      "Médico",
      r.medico
        ? `${r.medico}${r.matricula ? ` · Mat. ${r.matricula}` : ""}`
        : null,
    ],
  ])}${tablaDeGraduacion(r.graduacion, r.uso)}`;

/** Lo que va al laboratorio: sin precios ni teléfono del cliente. */
export const hojaDeOrden = (t: FichaDeTrabajo, empresa: string) =>
  armar(
    `${TITULO_DE_HOJA.orden} N° ${t.numero}`,
    `${encabezado(TITULO_DE_HOJA.orden, empresa, fechaDe(t.creadoEn), t.numero)}
${datos([
  ["Trabajo", nombreDeTipoDeTrabajo(t.tipo)],
  ["Para", t.cliente.name],
  ["Laboratorio", t.laboratorio?.name ?? null],
  ["Lo necesitamos para el", t.prometidoPara && fechaCorta(t.prometidoPara)],
])}
${t.receta ? laReceta(t.receta) : ""}
<h2>Qué lleva</h2><table><tbody>${t.renglones.map((r) => `<tr><td>${r.cantidad > 1 ? `${r.cantidad} x ` : ""}${e(r.descripcion)}</td></tr>`).join("")}</tbody></table>
${datos([
  ["Cristal", t.tipoDeCristal],
  ["Material", t.material],
  ["Tratamientos", t.tratamientos.join(", ") || null],
  ["Medidas del armazón", t.medidas],
])}
${parrafo("Indicaciones", t.indicaciones)}`,
  );

/** Lo que se lleva el cliente para venir a buscarlo. */
export function hojaDeRetiro(t: FichaDeTrabajo, empresa: string) {
  const suyo = aCargoDelCliente(t);
  const aCuenta = BigInt(t.cobro?.aCuentaMinor ?? 0);
  const renglon = (que: string, minor: bigint, clase = "") =>
    `<div class="${clase}"><span>${que}</span><span>${pesos(minor)}</span></div>`;
  return armar(
    `${TITULO_DE_HOJA.retiro} N° ${t.numero}`,
    `${encabezado(TITULO_DE_HOJA.retiro, empresa, fechaDe(t.creadoEn), t.numero)}
${datos([
  ["Cliente", t.cliente.name],
  ["Teléfono", t.cliente.phone],
  ["Trabajo", nombreDeTipoDeTrabajo(t.tipo)],
  ["Listo para el", t.prometidoPara && fechaCorta(t.prometidoPara)],
])}
<table><thead><tr><th>Qué lleva</th><th class="importe">Importe</th></tr></thead><tbody>${t.renglones
      .map(
        (r) =>
          `<tr><td>${r.cantidad > 1 ? `${r.cantidad} x ` : ""}${e(r.descripcion)}</td><td class="importe">${pesos(BigInt(r.precioMinor) * BigInt(r.cantidad))}</td></tr>`,
      )
      .join("")}</tbody></table>
<div class="totales">${renglon("Total", BigInt(t.totalMinor))}${
      BigInt(t.coberturaMinor)
        ? renglon(
            `Cubre ${e(t.obraSocial?.name ?? "la obra social")}`,
            BigInt(t.coberturaMinor),
          )
        : ""
    }${t.cobro ? renglon("Pagado", suyo - aCuenta) : ""}${renglon("Resta pagar", t.cobro ? aCuenta : suyo, "resto")}</div>
<p class="gris" style="margin-top:40px">Traé esta hoja cuando vengas a buscarlo. No es una factura.</p>`,
  );
}

export const hojaDeReceta = (
  r: RecetaDeOptica,
  empresa: string,
  tecnico?: AjustesDeOptica,
) =>
  armar(
    `Receta de ${r.cliente.name}`,
    `${encabezado("Copia de la receta", empresa, fechaCorta(r.fecha))}
${datos([["Cliente", r.cliente.name]])}
${laReceta(r)}
${parrafo("Notas", r.notas)}
<p class="gris" style="margin-top:28px">Es una copia de lo que se cargó de la receta. La original es la del médico.</p>
${tecnico?.tecnicoNombre ? firma(tecnico) : ""}`,
  );

/** El libro recetario del período, apaisado y con lugar para la firma. */
export const hojaDelLibro = (
  libro: LibroRecetario,
  empresa: string,
  sucursal: string,
) =>
  armar(
    "Libro recetario",
    `${encabezado("Libro recetario", empresa, `${fechaCorta(libro.desde)} al ${fechaCorta(libro.hasta)}${sucursal ? ` · ${e(sucursal)}` : ""}`)}
<table><thead><tr><th>N°</th><th>Fecha</th><th>Paciente y domicilio</th><th>Receta</th><th>Corrección</th><th>Dist. pupilar</th><th>Entregado</th></tr></thead><tbody>${libro.asientos
      .map((a) => {
        const { graduacion: g } = a;
        const aparte = [
          g.od.curvaBase || g.oi.curvaBase
            ? `Curva ${medida("curvaBase", g.od.curvaBase)} / ${medida("curvaBase", g.oi.curvaBase)}`
            : null,
          g.od.diametro || g.oi.diametro
            ? `Diámetro ${medida("diametro", g.od.diametro)} / ${medida("diametro", g.oi.diametro)}`
            : null,
          g.colorDeContacto ? `Color ${e(g.colorDeContacto)}` : null,
        ].filter(Boolean);
        return `<tr${a.anulado ? ' class="gris"' : ""}><td><strong>${a.numero}</strong></td><td>${fechaCorta(a.fecha)}</td><td>${e(a.paciente)}${a.domicilio ? `<br><span class="gris">${e(a.domicilio)}</span>` : ""}</td><td>${fechaCorta(a.fechaDeReceta)}${a.medico ? `<br>${e(a.medico)}` : ""}${a.matricula ? `<br><span class="gris">Mat. ${e(a.matricula)}</span>` : ""}</td><td>${nombreDeUso(a.uso)}<br>OD ${ojoEnTexto(g.od)}<br>OI ${ojoEnTexto(g.oi)}${aparte.length ? `<br><span class="gris">${aparte.join(" · ")}</span>` : ""}</td><td>${distancias(g)}</td><td>${a.anulado ? "Anulado" : a.entregado ? fechaCorta(a.entregado) : "Pendiente"}</td></tr>`;
      })
      .join("")}</tbody></table>
${libro.asientos.length ? "" : `<p class="gris">Sin trabajos con receta en esas fechas.</p>`}
${firma(libro.tecnico)}`,
    `.hoja{width:1123px;min-height:794px;padding:40px 44px}body{font-size:11.5px}@page{size:A4 landscape;margin:12mm 0}@media print{.hoja{min-height:0;padding:0 44px}}`,
  );

const distancias = (g: GraduacionDeReceta) =>
  g.distanciaTotal !== null
    ? medida("distancia", g.distanciaTotal)
    : g.od.distancia !== null || g.oi.distancia !== null
      ? `${medida("distancia", g.od.distancia)} / ${medida("distancia", g.oi.distancia)}`
      : "—";

/** El pedido en texto, para pegarlo en el WhatsApp o el mail del laboratorio. */
export function ordenEnTexto(t: FichaDeTrabajo, empresa: string): string {
  const { receta: r } = t;
  const conMedidas = (ojo: GraduacionDeOjo) =>
    [
      ojoEnTexto(ojo),
      ...(["distancia", "altura", "curvaBase", "diametro"] as const).flatMap(
        (campo) =>
          ojo[campo] === null
            ? []
            : `${MEDIDAS[campo].nombre} ${medida(campo, ojo[campo])}`,
      ),
      ojo.prisma
        ? `Prisma ${medida("prisma", ojo.prisma)}${ojo.base ? ` base ${nombreDeBase(ojo.base).toLocaleLowerCase("es")}` : ""}`
        : null,
    ]
      .filter(Boolean)
      .join(", ");
  return [
    `*${empresa}* · Trabajo N° ${t.numero} · ${t.cliente.name}`,
    r ? `OD: ${conMedidas(r.graduacion.od)}` : null,
    r ? `OI: ${conMedidas(r.graduacion.oi)}` : null,
    r?.graduacion.distanciaTotal
      ? `Distancia entre pupilas: ${medida("distancia", r.graduacion.distanciaTotal)}`
      : null,
    r?.graduacion.colorDeContacto
      ? `Color: ${r.graduacion.colorDeContacto}`
      : null,
    `Lleva: ${t.renglones.map((x) => `${x.cantidad > 1 ? `${x.cantidad} x ` : ""}${x.descripcion}`).join(" + ")}`,
    t.medidas ? `Armazón: ${t.medidas}` : null,
    t.indicaciones ? `Indicaciones: ${t.indicaciones}` : null,
    t.prometidoPara
      ? `Lo necesitamos para el ${fechaCorta(t.prometidoPara)}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

/** «Pagó $ 10.000 el 26/12/2026 10:12 · Queda a cuenta $ 5.000». */
export function comoSeCobro(cobro: NonNullable<FichaDeTrabajo["cobro"]>) {
  const aCuenta = BigInt(cobro.aCuentaMinor);
  const pagado = BigInt(cobro.totalMinor) - aCuenta;
  return [
    pagado > 0n ? `Pagó ${pesos(pagado)}` : null,
    aCuenta > 0n ? `${pesos(aCuenta)} a cuenta` : null,
    cobro.fecha ? `el ${fechaYHora(cobro.fecha)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
