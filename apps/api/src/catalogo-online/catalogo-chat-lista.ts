import { dirname } from "node:path";

import readXlsxFile from "read-excel-file/node";

import {
  CANTIDAD_MAXIMA_DEL_CHAT,
  normalizar,
  renglonesDelPedido,
  RENGLONES_DEL_ARCHIVO,
  type RenglonPedido,
} from "./catalogo-chat-asistente";

/**
 * La lista de productos que la farmacia manda en un archivo por el chat
 * (DRO-40): Excel, CSV, TXT o PDF. Se lee cada fila y el asistente la busca
 * como si la hubiera escrito.
 */

const XLSX =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
/** Los archivos de los que el asistente lee una lista de productos. */
export const TIPOS_CON_LISTA: ReadonlySet<string> = new Set([
  "text/plain",
  "text/csv",
  XLSX,
  "application/pdf",
]);

/** Páginas de un PDF que se leen (una lista no pasa de esto). */
const PAGINAS_DEL_PDF = 10;
/** Filas que se leen como mucho (las de más, se ignoran). */
const FILAS_MAXIMAS = 500;

/** UTF-8 o, si no lo es (Excel en Windows guarda en Latin-1), Latin-1. */
export function textoDelArchivo(contenido: Buffer) {
  // Sin la marca BOM del principio; U+FFFD: un byte que no es UTF-8.
  const utf8 = contenido.toString("utf8").replace(/^\uFEFF/, "");
  return utf8.includes("\uFFFD") ? contenido.toString("latin1") : utf8;
}

/** Una línea de CSV en celdas, con comillas ("Alplax 0,5"; "2"). */
function celdasDeCsv(linea: string, separador: string) {
  const celdas: string[] = [];
  let actual = "";
  let entreComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]!;
    if (c === '"') {
      if (entreComillas && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else entreComillas = !entreComillas;
    } else if (c === separador && !entreComillas) {
      celdas.push(actual);
      actual = "";
    } else actual += c;
  }
  celdas.push(actual);
  return celdas;
}

/**
 * Las filas de un texto: en un CSV, sus columnas (con ; o tabulador; con
 * coma sólo si no hay otro, para no partir "0,5"); en un TXT, cada renglón
 * entero, salvo que use tabuladores, ";" o "|" para separar las columnas.
 */
export function filasDelTexto(texto: string, csv: boolean): string[][] {
  const lineas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, FILAS_MAXIMAS);
  const todo = lineas.join("\n");
  const separador = todo.includes("\t")
    ? "\t"
    : todo.includes(";")
      ? ";"
      : // «Producto | Cantidad | Lote» (DRO-46).
        todo.includes("|")
        ? "|"
        : csv
          ? ","
          : null;
  return lineas.map((l) => (separador ? celdasDeCsv(l, separador) : [l]));
}

async function filasDelExcel(contenido: Buffer): Promise<string[][]> {
  // La primera hoja con algo escrito.
  const hojas = await readXlsxFile(contenido);
  const filas = hojas.find((h) => h.data.length)?.data ?? [];
  return filas.slice(0, FILAS_MAXIMAS).map((fila) =>
    fila.map((celda) =>
      celda === null || celda === undefined
        ? ""
        : celda instanceof Date
          ? // Un vencimiento (DRO-46): AAAA-MM-DD.
            celda.toISOString().slice(0, 10)
          : String(celda),
    ),
  );
}

type TextoDePdf = { str?: string; transform?: number[] };

/**
 * pdfjs es sólo ESM y la API se compila a CommonJS: `import()` de verdad
 * (TypeScript lo cambiaría por `require`).
 */
const importarEsm = new Function("modulo", "return import(modulo)") as (
  modulo: string,
) => Promise<unknown>;

/** Los renglones de un PDF con texto (no escaneado): por altura en la página. */
async function filasDelPdf(contenido: Buffer): Promise<string[][]> {
  const pdfjs = (await importarEsm("pdfjs-dist/legacy/build/pdf.mjs")) as {
    getDocument: (opciones: Record<string, unknown>) => {
      promise: Promise<{
        numPages: number;
        getPage: (n: number) => Promise<{
          getTextContent: () => Promise<{ items: TextoDePdf[] }>;
        }>;
      }>;
      destroy: () => Promise<void>;
    };
  };
  const carga = pdfjs.getDocument({
    data: new Uint8Array(contenido),
    isEvalSupported: false,
    useSystemFonts: false,
    // Las fuentes estándar del PDF (Helvetica...), de la propia librería.
    standardFontDataUrl: `${dirname(require.resolve("pdfjs-dist/package.json"))}/standard_fonts/`,
  });
  const documento = await carga.promise;
  try {
    const filas: string[][] = [];
    for (let n = 1; n <= Math.min(documento.numPages, PAGINAS_DEL_PDF); n++) {
      const pagina = await documento.getPage(n);
      const { items } = await pagina.getTextContent();
      // Los pedazos de texto a la misma altura son un renglón; separados por
      // un espacio grande, son columnas.
      const renglones = new Map<number, { x: number; texto: string }[]>();
      for (const item of items) {
        if (!item.str?.trim() || !item.transform) continue;
        const y = Math.round(item.transform[5]! / 3);
        const x = item.transform[4]!;
        renglones.set(y, [
          ...(renglones.get(y) ?? []),
          { x, texto: item.str.trim() },
        ]);
      }
      for (const y of [...renglones.keys()].sort((a, b) => b - a))
        filas.push(
          renglones
            .get(y)!
            .sort((a, b) => a.x - b.x)
            .map((p) => p.texto),
        );
    }
    return filas.slice(0, FILAS_MAXIMAS);
  } finally {
    await carga.destroy();
  }
}

/** Las filas del archivo, o null si no es de los que tienen una lista. */
export async function filasDelArchivo(
  tipo: string,
  contenido: Buffer,
): Promise<string[][] | null> {
  switch (tipo) {
    case "text/plain":
      return filasDelTexto(textoDelArchivo(contenido), false);
    case "text/csv":
      return filasDelTexto(textoDelArchivo(contenido), true);
    case XLSX:
      return filasDelExcel(contenido);
    case "application/pdf":
      return filasDelPdf(contenido);
    default:
      return null;
  }
}

const COLUMNA_CANTIDAD =
  /^(cant|cantidad|cantidades|unidades|unid|uds|u|qty|pedido|pedir)\.?$/;
const COLUMNA_PRODUCTO =
  /^(producto|productos|descripcion|detalle|articulo|articulos|medicamento|medicamentos|nombre|item)$/;
const COLUMNA_CODIGO = /^(codigo|cod|ean|codigo de barras|barras|troquel)\.?$/;
/** Un código de barras (EAN-8 a EAN-14): se busca por código. */
const CODIGO = /^\d{8,14}$/;
const CANTIDAD = /^\d{1,3}([.,]0+)?$/;
/** Renglones de la planilla que no son productos: totales, fecha, firma. */
const SIN_PRODUCTO =
  /^(sub ?total|total|importe|fecha|firma|observaciones?|notas?|farmacia|cliente|pagina)\b/;

type Columnas = { producto?: number; cantidad?: number; codigo?: number };

/** Si la fila es el encabezado ("Producto | Cantidad"), dónde está cada cosa. */
function columnasDelEncabezado(fila: readonly string[]): Columnas | null {
  const columnas: Columnas = {};
  fila.forEach((celda, i) => {
    const texto = normalizar(celda);
    if (COLUMNA_CANTIDAD.test(texto)) columnas.cantidad ??= i;
    else if (COLUMNA_PRODUCTO.test(texto)) columnas.producto ??= i;
    else if (COLUMNA_CODIGO.test(texto)) columnas.codigo ??= i;
  });
  return columnas.producto !== undefined || columnas.cantidad !== undefined
    ? columnas
    : null;
}

const cantidadDe = (celda: string | undefined) => {
  const texto = celda?.trim() ?? "";
  return CANTIDAD.test(texto)
    ? Math.trunc(Number(texto.replace(",", ".")))
    : null;
};

/**
 * Lo que pide cada fila. Con encabezado, sus columnas; sin él, la cantidad es
 * la celda con un número chico, el producto la celda con más letras y, si hay
 * un código de barras, se busca por él. Una sola celda se lee como un renglón
 * escrito ("2 actron 600", "actron 600 x10 - 3").
 */
export function renglonesDeFilas(
  filas: readonly (readonly string[])[],
): RenglonPedido[] {
  let columnas: Columnas | null = null;
  const renglones: RenglonPedido[] = [];
  const sumar = (renglon: RenglonPedido) => {
    const igual = renglones.find(
      (r) => normalizar(r.busqueda) === normalizar(renglon.busqueda),
    );
    if (igual)
      igual.cantidad = Math.min(
        igual.cantidad + renglon.cantidad,
        CANTIDAD_MAXIMA_DEL_CHAT,
      );
    else renglones.push(renglon);
  };
  for (const crudas of filas) {
    if (renglones.length >= RENGLONES_DEL_ARCHIVO) break;
    const fila = crudas.map((c) => c.trim());
    if (!fila.some(Boolean)) continue;
    if (!columnas) {
      const encabezado = columnasDelEncabezado(fila);
      if (encabezado) {
        columnas = encabezado;
        continue;
      }
    }
    if (SIN_PRODUCTO.test(normalizar(fila.find(Boolean) ?? ""))) continue;
    const conTexto = fila.filter((c) => /[a-zñ]{2,}/i.test(c));
    // Una sola celda con texto: un renglón escrito ("2 actron 600").
    if (fila.filter(Boolean).length === 1 && conTexto.length === 1) {
      const escrito = conTexto[0]!.replace(
        /\s+[-:]\s+(\d{1,3})$/,
        " x $1 unidades",
      );
      for (const r of renglonesDelPedido(escrito).slice(0, 1)) sumar(r);
      continue;
    }
    const codigo =
      (columnas?.codigo !== undefined &&
      CODIGO.test(fila[columnas.codigo] ?? "")
        ? fila[columnas.codigo]
        : undefined) ?? fila.find((c) => CODIGO.test(c));
    const producto =
      (columnas?.producto !== undefined
        ? fila[columnas.producto]
        : undefined) || [...conTexto].sort((a, b) => b.length - a.length)[0];
    const cantidad =
      (columnas?.cantidad !== undefined
        ? cantidadDe(fila[columnas.cantidad])
        : null) ??
      fila.map(cantidadDe).find((n) => n !== null) ??
      1;
    if (cantidad < 1) continue;
    const busqueda = (codigo ?? producto ?? "").trim().slice(0, 80);
    if (!codigo && !/[a-zñ]{3,}/i.test(busqueda)) continue;
    // El nombre del producto, sin la cantidad si la tenía pegada.
    const escrito = renglonesDelPedido(busqueda)[0];
    sumar({
      busqueda: codigo ?? escrito?.busqueda ?? busqueda.toLowerCase(),
      cantidad: Math.min(cantidad, CANTIDAD_MAXIMA_DEL_CHAT),
    });
  }
  return renglones;
}
