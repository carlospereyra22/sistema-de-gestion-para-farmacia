import { nombreDelLote } from "./lote-interno";
import type { ColaDeInventarioAsistente } from "@gestion/contracts";

import { importeAMinor } from "./importes-asistente";

/**
 * Lo que el asistente leyó de un archivo para mover el stock (DRO-47): se
 * carga en Inventario, en «Ajustar» o «Recibir», de a un producto. Al
 * registrar uno pasa al siguiente. Nada se registra solo.
 */
export type RenglonDeLaCola = ColaDeInventarioAsistente["renglones"][number];

/** La lista abierta: cuál es y qué producto se está cargando. */
export type ColaDelAsistente = {
  id: string;
  cola: ColaDeInventarioAsistente;
  posicion: number;
};

/** Un dato del chat ya puesto en su renglón (para llenar el formulario). */
export type DatoDeLaColaAplicado = {
  id: string;
  posicion: number;
  dato: DatoParaLaCola;
  renglon: RenglonDeLaCola;
};

/** El renglón que toca cargar, o null si ya no quedan. */
export function renglonDeLaCola(
  cola: ColaDeInventarioAsistente,
  posicion: number,
): RenglonDeLaCola | null {
  return cola.renglones[posicion] ?? null;
}

/** La posición que sigue, o null si era el último. */
export function siguienteDeLaCola(
  cola: ColaDeInventarioAsistente,
  posicion: number,
): number | null {
  return posicion + 1 < cola.renglones.length ? posicion + 1 : null;
}

/**
 * Cómo se carga este renglón: un ajuste a un lote que ya existe o una
 * recepción en un lote nuevo («Lote nuevo» en el chat, o no tenía lotes).
 */
export function modoDelRenglon(
  cola: ColaDeInventarioAsistente,
  renglon: RenglonDeLaCola,
): ColaDeInventarioAsistente["modo"] {
  return renglon.nuevo ? "recepcion" : cola.modo;
}

/** «Ajustar (restar)», «Ajustar (sumar)» o «Recibir», como en la pantalla. */
export function accionDeLaCola(
  cola: ColaDeInventarioAsistente,
  renglon?: RenglonDeLaCola | null,
) {
  const modo = renglon ? modoDelRenglon(cola, renglon) : cola.modo;
  if (modo === "recepcion") return "Recibir";
  return cola.direccion === "sacar" ? "Ajustar (restar)" : "Ajustar (sumar)";
}

/** «1 de 2 · 37 u. de APITENA 5 mg x 60». */
export function textoDelPaso(
  cola: ColaDeInventarioAsistente,
  posicion: number,
) {
  const renglon = renglonDeLaCola(cola, posicion);
  if (!renglon) return "";
  return `${posicion + 1} de ${cola.renglones.length} · ${renglon.cantidad} u. de ${renglon.nombre}`;
}

/** Lo que falta elegir para este renglón (vacío: nada). */
export function faltaEnElPaso(
  cola: ColaDeInventarioAsistente,
  renglon: RenglonDeLaCola,
): string {
  if (!renglon.productId)
    return `Elegí el producto: «${renglon.nombre}» tiene varias presentaciones.`;
  const modo = modoDelRenglon(cola, renglon);
  if (modo === "ajuste" && !renglon.lotId)
    return "Elegí el lote acá o contestá en el chat a qué lote va.";
  if (modo === "recepcion" && !renglon.lote && !renglon.sinLote)
    return "Escribí el número de lote (o contestalo en el chat).";
  return "";
}

/**
 * Un dato que el usuario completa por el chat mientras carga la lista en
 * Inventario (DRO-47): «para el producto 1 el lote es L-123», «vence
 * 05/2027», «costo 1.250», o el lote elegido con un botón. Sin número de
 * producto, va al que se está cargando.
 */
export type DatoParaLaCola = {
  /** Índice en la lista (desde 0); null: el que se está cargando. */
  posicion: number | null;
  /** Número de lote (nuevo) o el que se busca entre los que ya existen. */
  lote?: string;
  /** Un lote que ya existe, elegido con un botón del chat. */
  lotId?: string;
  /** «Lote nuevo»: el renglón va a «Recibir». */
  nuevo?: boolean;
  /** AAAA-MM-DD. */
  vence?: string;
  costoMinor?: string;
  cantidad?: number;
};

const ORDINALES = [
  "primer",
  "segund",
  "tercer",
  "cuart",
  "quint",
  "sext",
  "septim",
  "octav",
  "noven",
  "decim",
];

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "");

const comparable = (texto: string) =>
  sinTildes(texto).toLowerCase().replace(/\s+/g, "");

/** «31/05/2027», «31-05-27» o «05/2027» (último día del mes). */
function fechaDelTexto(texto: string): string | undefined {
  const completa = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(texto);
  const mes = /^(\d{1,2})[/.-](\d{4})$/.exec(texto);
  let dia: number, numeroMes: number, anio: number;
  if (completa) {
    dia = Number(completa[1]);
    numeroMes = Number(completa[2]);
    anio = Number(completa[3]!.length === 2 ? `20${completa[3]}` : completa[3]);
  } else if (mes) {
    numeroMes = Number(mes[1]);
    anio = Number(mes[2]);
    dia = new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate();
  } else return undefined;
  const fecha = new Date(Date.UTC(anio, numeroMes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== numeroMes - 1 ||
    fecha.getUTCDate() !== dia
  )
    return undefined;
  return fecha.toISOString().slice(0, 10);
}

/** «2027-05-31» → «31/05/2027». */
const fechaCorta = (fecha: string) => fecha.split("-").reverse().join("/");

/** Lo que el mensaje completa de la lista, o null si no es eso. */
export function datoParaLaCola(mensaje: string): DatoParaLaCola | null {
  const texto = mensaje.replace(/\s+/g, " ").trim();
  const plano = sinTildes(texto).toLowerCase();
  // Una pregunta («¿cómo cargo el lote?») no es un dato.
  if (/^[¿?]|^(como|donde|que|cual|por que)\b/.test(plano)) return null;
  const dato: DatoParaLaCola = { posicion: null };
  const numero =
    /\b(?:producto|renglon|item|articulo|fila)\s*(?:n(?:ro|°|º)?\.?\s*)?#?\s*(\d{1,3})\b/.exec(
      plano,
    );
  const ordinal = new RegExp(`\\b(${ORDINALES.join("|")})(o|a|er)?\\b`).exec(
    plano,
  );
  if (numero) dato.posicion = Number(numero[1]) - 1;
  else if (ordinal) dato.posicion = ORDINALES.indexOf(ordinal[1]!);
  // Lo que viene después de «lote» hasta otro dato o el final, tal cual se
  // escribió (sin «es», «:», «nro»).
  const lote =
    /\blote\b\s*(?:es\b|:|=|n(?:ro|°|º)?\.?)?\s*:?\s*(.+?)(?=\s*(?:[,;]|\by\b\s+(?:vence|venc|costo|cantidad)|\bvence|\bvencimiento|\bcosto|$))/i.exec(
      sinTildes(texto),
    );
  if (lote?.[1]) {
    const inicio = sinTildes(texto).indexOf(lote[1]);
    const valor = texto
      .slice(inicio, inicio + lote[1].length)
      .replace(/[.!]+$/, "")
      .trim();
    if (/^nuevo$/i.test(valor)) dato.nuevo = true;
    else if (valor && valor.length <= 60) dato.lote = valor;
  }
  const vence =
    /\b(?:vence|vencimiento|venc\.?)\s*(?:el|es|:)?\s*:?\s*(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{1,2}[/.-]\d{4})\b/.exec(
      plano,
    );
  const fecha = vence?.[1] ? fechaDelTexto(vence[1]) : undefined;
  if (fecha) dato.vence = fecha;
  const costo = /\bcosto\s*(?:de|es|:)?\s*:?\s*\$?\s*([\d.,]+)/.exec(plano);
  const centavos = costo?.[1] ? importeAMinor(costo[1]) : null;
  if (centavos !== null && centavos > 0) dato.costoMinor = String(centavos);
  const cantidad =
    /\b(?:cantidad\s*(?:es|de|:)?\s*:?\s*(\d{1,6})|son\s+(\d{1,6})\s*(?:u\b|unidades))/.exec(
      plano,
    );
  const unidades = Number(cantidad?.[1] ?? cantidad?.[2]);
  if (Number.isInteger(unidades) && unidades >= 1) dato.cantidad = unidades;
  return dato.lote ||
    dato.nuevo ||
    dato.vence ||
    dato.costoMinor ||
    dato.cantidad
    ? dato
    : null;
}

/**
 * La lista con el dato puesto en su renglón; null si ese renglón no existe.
 * En el ajuste, el lote se busca por número entre los del producto; «Lote
 * nuevo» pasa el renglón a «Recibir».
 */
export function completarLaCola(
  cola: ColaDeInventarioAsistente,
  posicion: number,
  dato: DatoParaLaCola,
  lotesDelProducto: readonly { id: string; number: string }[] = [],
): { cola: ColaDeInventarioAsistente; error?: string } | null {
  const renglon = cola.renglones[posicion];
  if (!renglon) return null;
  const nuevo = { ...renglon };
  let error: string | undefined;
  if (dato.nuevo) {
    if (cola.direccion === "sacar")
      error = "Para restar tiene que ser un lote que ya tenés.";
    else {
      nuevo.nuevo = true;
      nuevo.lotId = null;
    }
  } else if (dato.lotId) {
    nuevo.nuevo = false;
    nuevo.lotId = dato.lotId;
  } else if (dato.lote) {
    if (modoDelRenglon(cola, nuevo) === "recepcion") nuevo.lote = dato.lote;
    else {
      const buscado = comparable(dato.lote);
      const lote =
        renglon.lotes.find((l) => comparable(l.numero) === buscado) ??
        lotesDelProducto
          .map((l) => ({ id: l.id, numero: l.number }))
          .find((l) => comparable(l.numero) === buscado);
      if (lote) nuevo.lotId = lote.id;
      else
        error = `${renglon.nombre} no tiene un lote «${dato.lote}» en esta sucursal.${cola.direccion === "sumar" ? " Si es un lote nuevo, contestá «lote nuevo»." : ""}`;
    }
  }
  if (dato.vence) nuevo.vence = dato.vence;
  if (dato.costoMinor) nuevo.costoMinor = dato.costoMinor;
  if (dato.cantidad) nuevo.cantidad = dato.cantidad;
  return {
    cola: {
      ...cola,
      renglones: cola.renglones.map((r, i) => (i === posicion ? nuevo : r)),
    },
    ...(error ? { error } : {}),
  };
}

/** «el lote «L-1» y el vencimiento 31/05/2027», para contestar en el chat. */
export function textoDelDato(dato: DatoParaLaCola): string {
  const partes = [
    ...(dato.nuevo ? ["que va en un lote nuevo"] : []),
    ...(dato.lote ? [`el lote «${dato.lote}»`] : []),
    ...(dato.vence ? [`el vencimiento ${fechaCorta(dato.vence)}`] : []),
    ...(dato.costoMinor ? ["el costo"] : []),
    ...(dato.cantidad ? [`la cantidad (${dato.cantidad})`] : []),
  ];
  return partes.length > 1
    ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`
    : (partes[0] ?? "");
}

/** El producto que se está cargando en Inventario, para el chat (DRO-47). */
export type PasoDeLaCola = {
  /** De qué lista es (cada «Ir a Inventario» abre una nueva). */
  id: string;
  posicion: number;
  total: number;
  modo: ColaDeInventarioAsistente["modo"];
  direccion: ColaDeInventarioAsistente["direccion"];
  renglon: RenglonDeLaCola;
};

/**
 * Lo que el chat le pregunta al usuario de cada producto: a qué lote que ya
 * existe va (ajuste), o el número y el vencimiento del lote nuevo.
 */
export type CampoQueSePide = "lote_existente" | "lote" | "vence";

/**
 * Lo que falta preguntar del producto que se está cargando (pedido del
 * usuario: que el chat lo pregunte). En el ajuste, a qué lote va si no se
 * sabe; en la recepción (o «Lote nuevo»), el número de lote y el
 * vencimiento. `salteados` tiene «posición:campo» de lo que el usuario dijo
 * que no tiene.
 */
export function campoQueFalta(
  paso: PasoDeLaCola,
  salteados: ReadonlySet<string>,
): CampoQueSePide | null {
  const { renglon } = paso;
  if (!renglon.productId) return null;
  const recepcion = paso.modo === "recepcion" || renglon.nuevo;
  if (!recepcion)
    return !renglon.lotId && renglon.lotes.length ? "lote_existente" : null;
  // Lo que el producto no lleva no se pregunta (SISTEMA-183).
  if (!renglon.lote && !renglon.sinLote) return "lote";
  if (renglon.sinVencimiento) return null;
  if (!renglon.vence && !salteados.has(`${paso.posicion}:vence`))
    return "vence";
  return null;
}

/** La pregunta del chat para ese dato. */
export function preguntaDelCampo(paso: PasoDeLaCola, campo: CampoQueSePide) {
  const { renglon } = paso;
  const producto = `Producto ${paso.posicion + 1} de ${paso.total}: ${renglon.nombre} (${renglon.cantidad} u.).`;
  if (campo === "lote_existente")
    return paso.direccion === "sacar"
      ? `${producto} ¿De qué lote lo resto?`
      : `${producto} ¿A qué lote lo sumo? Elegí uno que ya tenés o «Lote nuevo».`;
  if (campo === "lote")
    return renglon.nuevo && paso.modo === "ajuste"
      ? `${producto} Va en un lote nuevo: ¿cuál es el número de lote?`
      : `${producto} ¿Cuál es el número de lote?`;
  return `${renglon.sinLote ? `${producto} ¿Cuál es el vencimiento?` : `¿Y el vencimiento del lote «${renglon.lote}»?`} Escribilo como 31/05/2027 o 05/2027 (o «no tiene»).`;
}

/**
 * Los botones para elegir el lote en el chat: los que ya tiene el producto
 * (número, vencimiento y stock) y, si se suma, «Lote nuevo».
 */
export function opcionesDeLote(
  paso: PasoDeLaCola,
): { dato: DatoParaLaCola; texto: string }[] {
  return [
    ...paso.renglon.lotes.map((l) => ({
      dato: { posicion: paso.posicion, lotId: l.id, lote: l.numero },
      texto: `${nombreDelLote(l.numero)}${l.vence ? ` · vence ${fechaCorta(l.vence)}` : ""} · ${l.stock} u.`,
    })),
    ...(paso.direccion === "sumar"
      ? [
          {
            dato: { posicion: paso.posicion, nuevo: true },
            texto: "Lote nuevo",
          },
        ]
      : []),
  ];
}

/**
 * Lo que contestó el usuario a la pregunta del chat: el dato, que no tiene
 * (sólo el vencimiento), o un error para volver a preguntar. Null si no
 * parece una respuesta (una pregunta o un pedido largo): va al asistente.
 */
export function respuestaDelCampo(
  campo: CampoQueSePide,
  mensaje: string,
): { dato: DatoParaLaCola } | { salteado: true } | { error: string } | null {
  const texto = mensaje
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!]+$/, "");
  const plano = sinTildes(texto).toLowerCase();
  if (!texto || /^[¿?]|^(como|donde|que|cual|por que)\b|\?$/.test(plano))
    return null;
  if (campo === "lote_existente") {
    if (/\bnuevo\b/.test(plano))
      return { dato: { posicion: null, nuevo: true } };
    // El número de un lote que ya existe («L-2309», «lote A»).
    if (texto.length > 40 || texto.split(" ").length > 6) return null;
    return {
      dato: { posicion: null, lote: texto.replace(/^lote\s+/i, "") },
    };
  }
  if (campo === "lote") {
    // Lo que escribió es el lote, tal cual («Lote test 1», «L-2309»).
    if (texto.length > 40 || texto.split(" ").length > 6) return null;
    return { dato: { posicion: null, lote: texto } };
  }
  // «lote 123» mientras se pregunta el vencimiento: es otro dato.
  if (/^lote\b/.test(plano)) return null;
  if (/^(no|sin)\b/.test(plano)) return { salteado: true };
  const fecha =
    /(?<!\d)(\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})|\d{1,2}[/.-]\d{4})(?!\d)/.exec(
      plano,
    );
  const vence = fecha?.[1] ? fechaDelTexto(fecha[1]) : undefined;
  if (vence) return { dato: { posicion: null, vence } };
  if (/\d/.test(plano) && texto.length <= 30)
    return {
      error:
        "No entendí la fecha. Escribila como 31/05/2027 o 05/2027 (o «no tiene»).",
    };
  return null;
}
