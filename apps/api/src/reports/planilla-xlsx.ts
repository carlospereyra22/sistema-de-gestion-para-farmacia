import { crc32, deflateRawSync } from "node:zlib";

/**
 * Archivo de Excel (.xlsx) de los reportes (SISTEMA-217): una hoja por tabla,
 * con los importes y las fechas como números y fechas de verdad. Un .xlsx es un
 * ZIP con XML adentro; Node trae todo lo que hace falta. Los textos van como
 * texto: un nombre que empiece con «=» no se ejecuta como fórmula.
 */

export type TipoDeCelda =
  "texto" | "importe" | "entero" | "decimal" | "porcentaje" | "fecha";
export type Celda = {
  tipo: TipoDeCelda;
  /**
   * Importe: centavos enteros. Fecha: «AAAA-MM-DD» civil. Porcentaje: 31.9.
   * null: celda vacía.
   */
  valor: string | number | null;
};
export type Hoja = { nombre: string; titulos: string[]; filas: Celda[][] };

/** Excel no abre una hoja más larga. */
const MAX_FILAS = 1_048_575;
const DIA = 86_400_000;

// El orden es el de `cellXfs` en `ESTILOS`.
const ESTILO: Record<TipoDeCelda | "titulo", number> = {
  texto: 0,
  titulo: 1,
  importe: 2,
  entero: 3,
  decimal: 4,
  porcentaje: 5,
  fecha: 6,
};
const ESTILOS = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.0&quot; %&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7">${[
  '<xf numFmtId="0"/>',
  '<xf numFmtId="0" fontId="1" applyFont="1"/>',
  ...[4, 3, 2, 164, 165].map(
    (formato) => `<xf numFmtId="${formato}" applyNumberFormat="1"/>`,
  ),
].join("")}</cellXfs></styleSheet>`;

const CABEZA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const xml = (texto: string) =>
  texto
    // Los caracteres de control no entran en un XML.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** 0 → A, 25 → Z, 26 → AA. */
export function letraDeColumna(indice: number): string {
  let letras = "";
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26))
    letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras;
  return letras;
}

/** Centavos enteros a «1234.56», sin pasar por decimales. */
function pesos(centavos: string | number): string {
  const total = BigInt(centavos);
  const absoluto = total < 0n ? -total : total;
  return `${total < 0n ? "-" : ""}${absoluto / 100n}.${(absoluto % 100n).toString().padStart(2, "0")}`;
}

/** Excel cuenta los días desde el 30/12/1899. */
const serie = (fecha: string) =>
  (Date.parse(`${fecha}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / DIA;

function celdaXml(celda: Celda, referencia: string): string {
  const { tipo, valor } = celda;
  if (valor === null || valor === "") return "";
  if (tipo === "texto") return textoXml(String(valor), referencia, 0);
  const numero =
    tipo === "importe"
      ? pesos(valor)
      : tipo === "fecha"
        ? serie(String(valor))
        : Number(valor);
  if (typeof numero === "number" && !Number.isFinite(numero))
    return textoXml(String(valor), referencia, 0);
  return `<c r="${referencia}" s="${ESTILO[tipo]}"><v>${numero}</v></c>`;
}

const textoXml = (texto: string, referencia: string, estilo: number) =>
  `<c r="${referencia}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${xml(texto)}</t></is></c>`;

function hojaXml(hoja: Hoja): string {
  const filas = hoja.filas.slice(0, MAX_FILAS);
  const anchos = hoja.titulos.map((titulo, columna) => {
    const largo = filas.slice(0, 200).reduce((maximo, fila) => {
      const celda = fila[columna];
      return celda?.tipo === "texto"
        ? Math.max(maximo, String(celda.valor ?? "").length)
        : maximo;
    }, titulo.length);
    return Math.min(60, Math.max(12, largo + 2));
  });
  return `${CABEZA}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${anchos
    .map(
      (ancho, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${ancho}" customWidth="1"/>`,
    )
    .join("")}</cols><sheetData><row r="1">${hoja.titulos
    .map((titulo, i) =>
      textoXml(titulo, `${letraDeColumna(i)}1`, ESTILO.titulo),
    )
    .join("")}</row>${filas
    .map(
      (fila, indice) =>
        `<row r="${indice + 2}">${fila
          .map((celda, i) =>
            celdaXml(celda, `${letraDeColumna(i)}${indice + 2}`),
          )
          .join("")}</row>`,
    )
    .join("")}</sheetData></worksheet>`;
}

/** Hasta 31 letras, sin los signos que Excel no admite y sin repetirse. */
export function nombresDeHojas(nombres: readonly string[]): string[] {
  const usados = new Set<string>();
  return nombres.map((nombre) => {
    const base =
      nombre
        .replace(/[[\]:*?/\\]/g, " ")
        .trim()
        .slice(0, 31) || "Hoja";
    let libre = base;
    for (let n = 2; usados.has(libre.toLowerCase()); n += 1)
      libre = `${base.slice(0, 28)} ${n}`;
    usados.add(libre.toLowerCase());
    return libre;
  });
}

/** ZIP mínimo: cada archivo comprimido, y el índice al final. */
function zip(archivos: readonly { nombre: string; texto: string }[]): Buffer {
  const partes: Buffer[] = [];
  const indice: Buffer[] = [];
  let desde = 0;
  for (const { nombre, texto } of archivos) {
    const contenido = Buffer.from(texto, "utf8");
    const comprimido = deflateRawSync(contenido);
    const ruta = Buffer.from(nombre, "utf8");
    // Lo que se repite en la cabecera del archivo y en el índice.
    const datos = Buffer.alloc(26);
    datos.writeUInt16LE(20, 0);
    datos.writeUInt16LE(0x0800, 2);
    datos.writeUInt16LE(8, 4);
    // Fecha fija (1/1/1980): el mismo reporte da el mismo archivo.
    datos.writeUInt16LE(0x21, 8);
    datos.writeUInt32LE(crc32(contenido), 10);
    datos.writeUInt32LE(comprimido.length, 14);
    datos.writeUInt32LE(contenido.length, 18);
    datos.writeUInt16LE(ruta.length, 22);
    partes.push(Buffer.from([0x50, 0x4b, 3, 4]), datos, ruta, comprimido);
    const cola = Buffer.alloc(14);
    cola.writeUInt32LE(desde, 10);
    indice.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), datos, cola, ruta);
    desde += 4 + datos.length + ruta.length + comprimido.length;
  }
  const tabla = Buffer.concat(indice);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(tabla.length, 12);
  fin.writeUInt32LE(desde, 16);
  return Buffer.concat([...partes, tabla, fin]);
}

const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006";
const PAQUETE = "http://schemas.openxmlformats.org/package/2006";
const TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml";
export const TIPO_XLSX = `${TIPO}.sheet`;

export function planillaXlsx(hojas: readonly Hoja[]): Buffer {
  const nombres = nombresDeHojas(hojas.map((hoja) => hoja.nombre));
  const relacion = (id: string, tipo: string, destino: string) =>
    `<Relationship Id="${id}" Type="${OFFICE}/relationships/${tipo}" Target="${destino}"/>`;
  return zip([
    {
      nombre: "[Content_Types].xml",
      texto: `${CABEZA}<Types xmlns="${PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/>${hojas
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TIPO}.worksheet+xml"/>`,
        )
        .join("")}</Types>`,
    },
    {
      nombre: "_rels/.rels",
      texto: `${CABEZA}<Relationships xmlns="${PAQUETE}/relationships">${relacion("rId1", "officeDocument", "xl/workbook.xml")}</Relationships>`,
    },
    {
      nombre: "xl/workbook.xml",
      texto: `${CABEZA}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${OFFICE}/relationships"><sheets>${nombres
        .map(
          (nombre, i) =>
            `<sheet name="${xml(nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join("")}</sheets></workbook>`,
    },
    {
      nombre: "xl/_rels/workbook.xml.rels",
      texto: `${CABEZA}<Relationships xmlns="${PAQUETE}/relationships">${hojas
        .map((_, i) =>
          relacion(`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`),
        )
        .join(
          "",
        )}${relacion("rIdEstilos", "styles", "styles.xml")}</Relationships>`,
    },
    { nombre: "xl/styles.xml", texto: CABEZA + ESTILOS },
    ...hojas.map((hoja, i) => ({
      nombre: `xl/worksheets/sheet${i + 1}.xml`,
      texto: hojaXml(hoja),
    })),
  ]);
}
