import type { DireccionDeAjuste, ModoIngresoStock } from "@gestion/contracts";

import { aCentavos, normalizado } from "./asistente-gestion-reglas";

/**
 * Documentos que se suben al asistente de la gestión (DRO-46): una factura
 * de proveedor (va a Compras), la lista de productos de un cliente (va a
 * Ventas o a un pedido de preventa) o la lista de precios de un
 * proveedor (se compara con lo que hay y se avisa, sin cambiar nada), o
 * mercadería que hay que sumar al stock (ajuste o recepción en Inventario).
 */

export type TipoDeDocumento =
  "factura_proveedor" | "pedido_cliente" | "lista_precios" | "ingreso_stock";

export const NOMBRE_DEL_DOCUMENTO: Record<TipoDeDocumento, string> = {
  factura_proveedor: "una factura de proveedor",
  pedido_cliente: "una lista de productos de un cliente (venta o pedido)",
  lista_precios: "una lista de precios de un proveedor",
  ingreso_stock: "mercadería para sumar o sacar del stock",
};

/** Las primeras filas, como texto, para mirar el documento (y para la IA). */
export const muestraDelDocumento = (
  filas: readonly (readonly string[])[],
  maximo = 40,
) =>
  filas
    .slice(0, maximo)
    .map((f) => f.filter(Boolean).join(" | "))
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);

/**
 * Mercadería que llegó a la droguería («llegó mercadería», «sumar al stock»,
 * «ingreso de mercadería», «ajuste de stock»): va a Inventario, como ajuste
 * o como recepción. Una factura sigue yendo a Compras.
 */
const ES_INGRESO =
  /\b(sum|agreg|carg|ingres|met|pon)\w*\b.*\b(stock|inventario|deposito)\b|\bal (stock|inventario)\b|\b(llego|llegaron|entro|entraron|recibimos|recibi|vino|vinieron)\b|\bmercaderia\b.*\b(ingreso|recepcion)\b|\b(ingreso|recepcion)\b.*\bmercaderia\b|\bajust\w*\b|\b(sac|rest|descont|quit)\w*\b.*\b(stock|inventario|deposito)\b|\bdel (stock|inventario)\b/;
/** «Me llegó este pedido de Belgrano», «ajustá los precios»: no es stock. */
const OTRO_DOCUMENTO = /\b(pedido|ventas?|facturas?|compras?|precios?)\b/;
const esIngreso = (texto: string) =>
  ES_INGRESO.test(texto) && !OTRO_DOCUMENTO.test(texto);

/**
 * Lo que el usuario escribió que es («cargalo en compras», «sumalo al
 * stock»): manda sobre la IA y sobre el nombre o el contenido del archivo.
 */
export function tipoDicho(mensaje: string): TipoDeDocumento | null {
  const dijo = normalizado(mensaje);
  if (esIngreso(dijo)) return "ingreso_stock";
  if (/\b(facturas?|compras?|comprobantes?)\b/.test(dijo))
    return "factura_proveedor";
  if (
    /\blista de precios?\b|\bprecios? del (proveedor|laboratorio)\b/.test(dijo)
  )
    return "lista_precios";
  if (/\b(pedido|preventa|ventas?|vendele)\b/.test(dijo))
    return "pedido_cliente";
  return null;
}

/**
 * Qué documento es, sin IA: lo que dijo el usuario manda; si no, el nombre y
 * el contenido. Null si no se sabe (se pregunta).
 */
export function tipoPorReglas(
  nombre: string,
  mensaje: string,
  muestra: string,
): TipoDeDocumento | null {
  const dicho = tipoDicho(mensaje);
  if (dicho) return dicho;
  const texto = normalizado(`${nombre} ${muestra}`);
  if (/\b(factura|cae|cbte|comprobante|nota de credito)\b/.test(texto))
    return "factura_proveedor";
  // En el archivo, sólo frases claras (un producto puede ser «ajustable»).
  if (
    /\b(sum\w*|agreg\w*|carg\w*) (al |el )?stock\b|\bllego mercaderia\b|\bajuste de (stock|inventario)\b/.test(
      texto,
    )
  )
    return "ingreso_stock";
  if (/\blista de precios?\b|\bprecio (de )?lista\b/.test(texto))
    return "lista_precios";
  if (/\b(pedido)\b/.test(texto)) return "pedido_cliente";
  return null;
}

/** Los CUIT que aparecen en el texto (11 dígitos, con o sin guiones). */
export function cuitsDelTexto(texto: string) {
  return [
    ...new Set(
      [...texto.matchAll(/\b(\d{2})[-\s.]?(\d{8})[-\s.]?(\d)\b/g)].map(
        (m) => `${m[1]}${m[2]}${m[3]}`,
      ),
    ),
  ];
}

export type RenglonDeLista = {
  codigo: string | null;
  nombre: string;
  precioMinor: string;
};

const COLUMNA_PRECIO =
  /^(precio|precios|costo|importe|valor|p\.? ?unit\w*|precio unit\w*|precio de lista|lista|neto|precio neto|pvf|precio drogueria)\.?$/;
const COLUMNA_NOMBRE =
  /^(producto|productos|descripcion|detalle|articulo|nombre|item|medicamento)$/;
const COLUMNA_CODIGO =
  /^(codigo|cod|ean|codigo de barras|barras|troquel|gtin)\.?$/;
const CODIGO = /^\d{8,14}$/;
/** Un importe: «1.234,56», «1234.56», «$ 1.234». */
const IMPORTE =
  /^\$?\s?\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\$?\s?\d+([.,]\d{1,2})?$/;

/**
 * Lo que trae una lista de precios: código (si hay), nombre y precio. Con
 * encabezado («Producto | Precio»), sus columnas; sin él, el código es el
 * número de 8 a 14 dígitos, el nombre la celda con más letras y el precio el
 * último importe de la fila.
 */
export function renglonesDeLista(
  filas: readonly (readonly string[])[],
  maximo = 300,
): RenglonDeLista[] {
  let columnas: { precio?: number; nombre?: number; codigo?: number } | null =
    null;
  const salida: RenglonDeLista[] = [];
  for (const crudas of filas) {
    if (salida.length >= maximo) break;
    const fila = crudas.map((c) => c.trim());
    if (!fila.some(Boolean)) continue;
    if (!columnas) {
      const encontradas: { precio?: number; nombre?: number; codigo?: number } =
        {};
      fila.forEach((celda, i) => {
        const t = normalizado(celda);
        if (COLUMNA_PRECIO.test(t)) encontradas.precio ??= i;
        else if (COLUMNA_NOMBRE.test(t)) encontradas.nombre ??= i;
        else if (COLUMNA_CODIGO.test(t)) encontradas.codigo ??= i;
      });
      if (encontradas.precio !== undefined) {
        columnas = encontradas;
        continue;
      }
    }
    const celdaDePrecio =
      columnas?.precio !== undefined
        ? fila[columnas.precio]
        : [...fila].reverse().find((c) => IMPORTE.test(c) && !CODIGO.test(c));
    const precioMinor = celdaDePrecio
      ? aCentavos(celdaDePrecio.replace(/\$/g, ""))
      : null;
    if (!precioMinor) continue;
    const codigo =
      (columnas?.codigo !== undefined &&
      CODIGO.test(fila[columnas.codigo] ?? "")
        ? fila[columnas.codigo]!
        : null) ??
      fila.find((c) => CODIGO.test(c)) ??
      null;
    const nombre =
      (columnas?.nombre !== undefined ? fila[columnas.nombre] : undefined) ||
      [...fila]
        .filter((c) => /[a-záéíóúñ]{3,}/i.test(c))
        .sort((a, b) => b.length - a.length)[0] ||
      "";
    if (!codigo && !/[a-záéíóúñ]{3,}/i.test(nombre)) continue;
    salida.push({ codigo, nombre: nombre.slice(0, 120), precioMinor });
  }
  return salida;
}

/** «+12,5 %» o «-3 %» entre dos importes en centavos. */
export function variacion(antes: bigint, despues: bigint) {
  if (antes <= 0n) return null;
  const milesimas = Number(((despues - antes) * 10000n) / antes) / 100;
  const texto = Math.abs(milesimas).toLocaleString("es-AR", {
    maximumFractionDigits: 1,
  });
  return `${milesimas > 0 ? "+" : milesimas < 0 ? "-" : ""}${texto} %`;
}

/** Un renglón de mercadería para sumar al stock (DRO-46). */
export type RenglonDeStock = {
  /** El nombre o el código de barras, para buscar el producto. */
  busqueda: string;
  /** Con código y nombre: el nombre, si el código no se encuentra. */
  otraBusqueda?: string;
  cantidad: number;
  lote: string | null;
  /** AAAA-MM-DD. */
  vence: string | null;
  costoMinor: string | null;
};

// Encabezados con variantes («Cant. recibida», «Nro. de lote», «Fecha de
// vencimiento», «Descripción del producto»). Las demás columnas (laboratorio,
// troquel, precio de venta, total...) se ignoran.
const STOCK_CANTIDAD =
  /^(cant|cantidad|cantidades|unidades|unid|uds|qty)\b|^(u|un|stock|ingreso|a sumar)$/;
const STOCK_LOTE = /\blote\b|^(partida|batch)\b/;
const STOCK_VENCE =
  /^(vto|vtos|venc|vence|vencimiento|vencimientos|vencim)\b|^fecha (de )?(vto|venc\w*)\b/;
const STOCK_COSTO =
  /^(costo|costos)\b|^(precio|p) (de )?costo\b|^(precio|p) unit\w*\b|^(precio|p) (de )?compra\b/;
const STOCK_NOMBRE =
  /^(producto|productos|descripcion|detalle|articulo|articulos|nombre|item|medicamento|medicamentos)\b/;
const STOCK_CODIGO =
  /^(codigo de barras|cod de barras|codigo|cod|ean|gtin|barras|cb)\b/;
/** Cuántos renglones se leen como mucho. */
const RENGLONES_DE_STOCK = 200;
const CANTIDAD_DE_STOCK_MAXIMA = 100_000;

type ColumnasDeStock = {
  nombre?: number;
  codigo?: number;
  cantidad?: number;
  lote?: number;
  vence?: number;
  costo?: number;
};

function columnasDeStock(fila: readonly string[]): ColumnasDeStock | null {
  const c: ColumnasDeStock = {};
  fila.forEach((celda, i) => {
    const t = normalizado(celda);
    if (!t) return;
    if (STOCK_LOTE.test(t)) c.lote ??= i;
    else if (STOCK_VENCE.test(t)) c.vence ??= i;
    else if (STOCK_COSTO.test(t)) c.costo ??= i;
    else if (STOCK_CANTIDAD.test(t)) c.cantidad ??= i;
    else if (STOCK_CODIGO.test(t)) c.codigo ??= i;
    else if (STOCK_NOMBRE.test(t)) c.nombre ??= i;
  });
  // Un encabezado: el producto (o el código) y la cantidad.
  return (c.nombre !== undefined || c.codigo !== undefined) &&
    c.cantidad !== undefined
    ? c
    : null;
}

/** «37», «37,00», «1.200»: unidades enteras; null si no es una cantidad. */
export function cantidadDeStock(celda: string | undefined) {
  const texto = (celda ?? "")
    .trim()
    .replace(/\s*(u|un|unid|unidades)\.?$/i, "");
  if (!/^\d{1,3}(\.\d{3})*([.,]0+)?$|^\d+([.,]0+)?$/.test(texto)) return null;
  const n = Number(texto.replace(/[.,]0+$/, "").replace(/\./g, ""));
  return Number.isInteger(n) && n >= 1 && n <= CANTIDAD_DE_STOCK_MAXIMA
    ? n
    : null;
}

const fechaValida = (a: number, m: number, d: number) => {
  const fecha = new Date(Date.UTC(a, m - 1, d));
  return fecha.getUTCFullYear() === a &&
    fecha.getUTCMonth() === m - 1 &&
    fecha.getUTCDate() === d
    ? `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    : null;
};

/**
 * El vencimiento como AAAA-MM-DD: «31/05/2027», «31-05-27», «2027-05-31» o
 * sólo mes y año («05/2027», «5/27»: el último día del mes).
 */
export function venceDeLaCelda(celda: string | undefined): string | null {
  const texto = (celda ?? "").trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(texto);
  if (m) return fechaValida(Number(m[1]), Number(m[2]), Number(m[3]));
  const anio = (a: string) => (a.length === 2 ? 2000 + Number(a) : Number(a));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(texto);
  if (m) return fechaValida(anio(m[3]!), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[/.-](\d{2}|\d{4})$/.exec(texto);
  if (m) {
    const a = anio(m[2]!);
    const mes = Number(m[1]);
    if (mes < 1 || mes > 12) return null;
    return fechaValida(a, mes, new Date(Date.UTC(a, mes, 0)).getUTCDate());
  }
  return null;
}

/** Un renglón escrito: «- 37 apitena 5 mg x 60» o «apitena 5 mg - 37». */
function renglonEscrito(linea: string): RenglonDeStock | null {
  const texto = linea.replace(/^[\s\-*•·]+/, "").trim();
  const adelante =
    /^(\d{1,3}(?:\.\d{3})*|\d+)\s*(?:u\.?|un\.?|unid\.?|unidades|x)?\s+(.*[a-zñ]{3,}.*)$/i.exec(
      texto,
    );
  const atras =
    /^(.*[a-zñ]{3,}.*?)\s+[-:=]\s*(\d+)\s*(?:u\.?|un\.?|unidades)?$/i.exec(
      texto,
    );
  const cantidad = adelante
    ? cantidadDeStock(adelante[1])
    : atras
      ? cantidadDeStock(atras[2])
      : null;
  const nombre = (adelante ? adelante[2] : atras?.[1])?.trim();
  if (!cantidad || !nombre) return null;
  return {
    busqueda: nombre.slice(0, 120),
    cantidad,
    lote: null,
    vence: null,
    costoMinor: null,
  };
}

type CampoEtiquetado = "nombre" | "cantidad" | "lote" | "vence" | "costo";

const ETIQUETA =
  /(?:^|[\s,;|·-])(producto|articulo|medicamento|descripcion|descripción|artículo|codigo|código|cod|ean|cantidad|cant|unidades|lote|nro de lote|n de lote|numero de lote|número de lote|vencimiento|vence|vto|venc|costo unitario|costo)\s*[:=]\s*/gi;

/**
 * Un renglón con etiquetas: «Producto: apitena 5 mg, Cantidad: 37, Lote: A1,
 * Vence: 05/2027, Costo: 1250». También sirven de a una por renglón.
 */
function camposEtiquetados(
  linea: string,
): Partial<Record<CampoEtiquetado, string>> | null {
  const marcas = [...linea.matchAll(ETIQUETA)];
  if (!marcas.length) return null;
  const campos: Partial<Record<CampoEtiquetado, string>> = {};
  marcas.forEach((m, i) => {
    const desde = m.index + m[0].length;
    const hasta = marcas[i + 1]?.index ?? linea.length;
    const valor = linea
      .slice(desde, hasta)
      .replace(/[\s,;|·-]+$/, "")
      .trim();
    const etiqueta = normalizado(m[1]!);
    const campo: CampoEtiquetado = /^(cantidad|cant|unidades)$/.test(etiqueta)
      ? "cantidad"
      : /lote/.test(etiqueta)
        ? "lote"
        : /^(vencimiento|vence|vto|venc)$/.test(etiqueta)
          ? "vence"
          : /costo/.test(etiqueta)
            ? "costo"
            : "nombre";
    if (valor) campos[campo] ??= valor;
  });
  return Object.keys(campos).length ? campos : null;
}

/**
 * Lo que trae un archivo de mercadería para sumar al stock. Con encabezado
 * («Producto | Cantidad | Lote | Vencimiento | Costo»), cada columna; sin
 * encabezado, los renglones con etiquetas («Producto: …, Cantidad: …») o
 * escritos con la cantidad adelante o al final («37 apitena 5 mg», «apitena
 * 5 mg - 37»). El resto (saludos, notas) se ignora.
 */
export function renglonesDeStock(
  filas: readonly (readonly string[])[],
): RenglonDeStock[] {
  let columnas: ColumnasDeStock | null = null;
  const salida: RenglonDeStock[] = [];
  // Etiquetas de a una por renglón: se juntan hasta el próximo producto.
  let pendiente: Partial<Record<CampoEtiquetado, string>> = {};
  const cerrarPendiente = () => {
    const cantidad = cantidadDeStock(pendiente.cantidad);
    const nombre = pendiente.nombre ?? "";
    if (cantidad && (CODIGO.test(nombre) || /[a-zñ]{3,}/i.test(nombre)))
      salida.push({
        busqueda: nombre.slice(0, 120),
        cantidad,
        lote: pendiente.lote?.slice(0, 100) || null,
        vence: venceDeLaCelda(pendiente.vence),
        costoMinor: pendiente.costo
          ? aCentavos(pendiente.costo.replace(/\$/g, ""))
          : null,
      });
    pendiente = {};
  };
  for (const crudas of filas) {
    if (salida.length >= RENGLONES_DE_STOCK) break;
    const fila = crudas.map((c) => c.trim());
    if (!fila.some(Boolean)) continue;
    if (!columnas) {
      columnas = columnasDeStock(fila);
      if (columnas) {
        cerrarPendiente();
        continue;
      }
      const llenas = fila.filter(Boolean);
      const etiquetados = camposEtiquetados(llenas.join(" | "));
      if (etiquetados) {
        if (etiquetados.nombre && pendiente.nombre) cerrarPendiente();
        pendiente = { ...pendiente, ...etiquetados };
        continue;
      }
      if (llenas.length === 1) {
        const escrito = renglonEscrito(llenas[0]!);
        if (escrito) {
          cerrarPendiente();
          salida.push(escrito);
        }
      }
      continue;
    }
    const celda = (i: number | undefined) =>
      i === undefined ? "" : (fila[i] ?? "");
    const cantidad = cantidadDeStock(celda(columnas.cantidad));
    const nombre = celda(columnas.nombre);
    // El código, en su columna o escrito en la del producto.
    const codigo =
      [celda(columnas.codigo), nombre].find((c) => CODIGO.test(c)) ?? null;
    if (!cantidad || (!codigo && !/[a-zñ]{3,}/i.test(nombre))) continue;
    if (/^(sub ?total|total|totales)\b/.test(normalizado(nombre))) continue;
    const lote = celda(columnas.lote).slice(0, 100) || null;
    salida.push({
      busqueda: (codigo ?? nombre).slice(0, 120),
      ...(codigo && /[a-zñ]{3,}/i.test(nombre)
        ? { otraBusqueda: nombre.slice(0, 120) }
        : {}),
      cantidad,
      lote,
      vence: venceDeLaCelda(celda(columnas.vence)),
      costoMinor:
        columnas.costo !== undefined
          ? aCentavos(celda(columnas.costo).replace(/\$/g, ""))
          : null,
    });
  }
  cerrarPendiente();
  return salida.slice(0, RENGLONES_DE_STOCK);
}

/** Si el usuario ya dijo si es un ajuste o una recepción. */
export function modoDeIngresoDicho(mensaje: string): ModoIngresoStock | null {
  const dijo = normalizado(mensaje);
  if (/\bajust\w*\b/.test(dijo)) return "ajuste";
  if (/\b(recepcion|recibir|recibi|lotes? nuevos?)\b/.test(dijo))
    return "recepcion";
  return null;
}

/**
 * Si el usuario ya dijo si el ajuste suma o saca unidades (DRO-47): «sumá»,
 * «agregá», «entraron» suman; «sacá», «restá», «descontá», «se rompieron»
 * sacan. Null si no lo dijo (se pregunta con dos botones).
 */
export function direccionDicha(mensaje: string): DireccionDeAjuste | null {
  const dijo = normalizado(mensaje);
  const saca =
    /\b(sac\w*|rest\w*|descont\w*|quit\w*|baj\w*|dar de baja|vencid\w*|rot[oa]s?|romp\w*|perd\w*|falt\w*)\b/.test(
      dijo,
    );
  const suma =
    /\b(sum\w*|agreg\w*|carg\w*|ingres\w*|entr(o|aron)|lleg\w*|recib\w*|sobr\w*|aument\w*)\b/.test(
      dijo,
    );
  if (saca === suma) return null;
  return saca ? "sacar" : "sumar";
}
