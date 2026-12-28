import type {
  AccionOfertaAsistente,
  MedioCobroAsistente,
  MedioPagoAsistente,
} from "@gestion/contracts";

import {
  renglonesSinIaLimpios,
  type Interpretacion,
  type RenglonConDatos,
} from "./asistente-gestion-ia";
import { aCentavos, normalizado } from "./asistente-gestion-reglas";

/**
 * Las tareas más pedidas leídas sin IA (SISTEMA-215): cuando los servicios se
 * saturan, «cobrale 50 mil a Juan Pérez» se entiende igual. Cada regla exige la
 * forma completa del pedido y, si duda, devuelve null. Como con la IA, sale un
 * borrador que el usuario confirma: nada se guarda acá.
 */

const IMPORTE = /\$?\s*(\d[\d.]*(?:,\d{1,2})?)(\s*(?:mil|k))?(?![\d%]|\s*%)/i;

/** Una pregunta («¿cuánto le cobré a…?») no es una orden. */
const PREGUNTA =
  /^(y )?(cuanto|cuanta|cuantos|cuantas|cual|cuales|que|quien|quienes|como|donde|cuando|por que|hay|tengo|mostra|decime|a que)\b/;

const limpio = (texto: string) =>
  texto
    .replace(/[¿?¡!,;:]+/g, " ")
    .replace(/\.(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Sin el relleno de adelante y de atrás; null si no queda un nombre. */
function nombre(texto: string | undefined) {
  const solo = limpio(texto ?? "")
    .replace(/^((a|al|de|del|la|el|los|las|cliente|proveedor)\s+)+/i, "")
    .replace(/(\s+(a|al|de|del|por|con|en|hoy|ahora|por favor|porfa))+$/i, "")
    .trim();
  return solo.length >= 2 && !/\d/.test(solo) && /\p{L}{2}/u.test(solo)
    ? solo.slice(0, 100)
    : null;
}

function importeDe(texto: string) {
  const m = IMPORTE.exec(texto);
  if (!m) return { importe: null, resto: texto };
  return {
    importe: aCentavos(`${m[1]!.replace(/\.$/, "")}${m[2] ? "mil" : ""}`),
    resto: `${texto.slice(0, m.index)} ${texto.slice(m.index + m[0].length)}`,
  };
}

const MEDIO =
  /\s*\b(?:en|con|por)\s+(efectivo|transferencia|transfer|tarjeta(?: de (?:credito|crédito|debito|débito))?|debito|débito|credito|crédito|cheque)\b/i;

function medioDe(texto: string) {
  const m = MEDIO.exec(texto);
  const dicho = normalizado(m?.[1] ?? "");
  return {
    medio: !dicho
      ? null
      : dicho === "efectivo"
        ? ("CASH" as const)
        : dicho.startsWith("transfer")
          ? ("TRANSFER" as const)
          : dicho === "cheque"
            ? ("CHECK" as const)
            : ("CARD" as const),
    resto: m ? texto.replace(m[0], " ") : texto,
  };
}

function cobroOPago(mensaje: string): Interpretacion | null {
  const texto = normalizado(mensaje);
  if (PREGUNTA.test(texto)) return null;
  const paga =
    /^(pagale|pagarle|abonale|paga|pagar|registra (un |el )?pago a)\b/.test(
      texto,
    );
  const cobra =
    /^(cobrale|cobrarle|cobrame|cobra|cobrar|anota|registra|carga)\b.*\b(cobr\w*|pago|pagos)\b|^(cobrale|cobrarle|cobrame|cobra|cobrar)\b|^me pago\b|\b(vino a pagar|pago su cuenta|me pago)\b/.test(
      texto,
    ) && !/\b(proveedor|drogueria|laboratorio)\b/.test(texto);
  if (!paga && !cobra) return null;
  const conMedio = medioDe(mensaje);
  const conImporte = importeDe(conMedio.resto);
  const quien = nombre(
    limpio(conImporte.resto)
      .replace(
        /^(cobr[aá](?:le|rle|me|r)?|pag[aá](?:le|rle|r)?|abonale|me pag[oó]|(?:registr[aá]|anot[aá]|carg[aá])(?:me)?\s+(?:un |el )?(?:pago|cobro))(?=\s|$)/i,
        " ",
      )
      .replace(
        /\b(vino a pagar|pag[oó] su cuenta|me pag[oó]|todo lo que (?:me )?debe|toda la deuda|la deuda|pesos)(?=\s|$)/gi,
        " ",
      ),
  );
  if (!quien) return null;
  if (paga)
    return {
      intencion: "pagar_proveedor",
      proveedor: quien,
      importe: conImporte.importe,
      medio: (conMedio.medio === "CARD"
        ? "OTHER"
        : (conMedio.medio ?? "TRANSFER")) satisfies MedioPagoAsistente,
    };
  // Un cobro con cheque no lo prepara el asistente.
  if (conMedio.medio === "CHECK") return null;
  return {
    intencion: "cobrar_cliente",
    cliente: quien,
    importe: conImporte.importe,
    medio: (conMedio.medio ?? "CASH") satisfies MedioCobroAsistente,
  };
}

function precio(mensaje: string): Interpretacion | null {
  const m =
    /^(pon[eé](?:le|me)?|cambi[aá](?:le|me)?|sub[ií](?:le|me)?|baj[aá](?:le|me)?|actualiz[aá]|dej[aá])\s+(.+?)\s+(?:a|en)\s+\$?\s*(\d[\d.]*(?:,\d{1,2})?(?:\s*mil)?)\s*(?:pesos)?$/i.exec(
      limpio(mensaje.replace(/(\d),(\d)/g, "$1‚$2")).replace(/‚/g, ","),
    );
  if (!m) return null;
  const dicho = /\bprecio\b/i.test(m[2]!);
  const producto = m[2]!
    .replace(/^(?:el\s+)?precio\s+(?:de |del |a |al )?/i, "")
    .replace(/^(?:el|la|los|las|al|a)\s+/i, "")
    .trim();
  // «Poneme 2 actron…» es una venta, y un teléfono no es un precio.
  if (!dicho && /^\d/.test(producto)) return null;
  if (
    /\b(telefono|tel|celular|mail|email|correo|cuit|dni|direccion|minimo|stock|descuento)\b/.test(
      normalizado(producto),
    ) ||
    !/\p{L}{3}/u.test(producto)
  )
    return null;
  const importe = aCentavos(m[3]!);
  return importe ? { intencion: "cambiar_precio", producto, importe } : null;
}

const ACCION_DE_OFERTA: [RegExp, AccionOfertaAsistente][] = [
  [/^(pausa|frena|para)/, "pausar"],
  [/^(reanuda|reactiva|segui)/, "reanudar"],
  [/^(publica|activa)/, "publicar"],
  [/^(termina|finaliza|cerra|corta)/, "finalizar"],
];

function oferta(mensaje: string): Interpretacion | null {
  const texto = limpio(mensaje);
  const cambio =
    /^(\p{L}+)\s+(?:la |el )?(?:ofertas?|promo|promoci[oó]n)\s+(.+)$/iu.exec(
      texto,
    );
  const accion =
    cambio &&
    ACCION_DE_OFERTA.find(([r]) => r.test(normalizado(cambio[1]!)))?.[1];
  if (cambio && accion)
    return {
      intencion: "cambiar_oferta",
      oferta: cambio[2]!.replace(/^(de |del )?(la |el |los |las )?/i, ""),
      accion,
    };
  const nueva =
    /^(?:arm[aá]|cre[aá]|hac[eé]|pon[eé]|agreg[aá]|carg[aá])(?:me)?\s+.*?(\d{1,2})\s*%.*?\s(?:en|para|a)\s+(.+)$/iu.exec(
      texto,
    );
  if (!nueva || !/\b(ofertas?|promo\w*|descuento)\b/i.test(texto)) return null;
  const que = nueva[2]!
    .replace(/^(tod[oa]s?\s+)?((la|el|los|las)\s+)?/i, "")
    .trim();
  const descuento = Number(nueva[1]);
  return que.length >= 3 && descuento > 0
    ? { intencion: "crear_oferta", productos: [que.slice(0, 100)], descuento }
    : null;
}

/** «10 ibuprofeno 400 a 1500»: el producto y su costo. */
function renglonesConCosto(texto: string): RenglonConDatos[] {
  return texto.split(/,\s+|\n|\s+y\s+(?=\d)/).flatMap((parte) => {
    const m = /^(.*?)\s+a\s+\$?\s*(\d[\d.,]*)\s*(?:cada uno|c\/u)?\s*$/i.exec(
      parte.trim(),
    );
    return renglonesSinIaLimpios(m ? m[1]! : parte).map((r) => ({
      ...r,
      ...(m ? { costo: m[2]! } : {}),
    }));
  });
}

function compra(mensaje: string): Interpretacion | null {
  const texto = mensaje.replace(/\s+/g, " ").trim();
  const dictada =
    /^(?:carg[aá]|registr[aá]|anot[aá]|hac[eé])(?:me)?\s+(?:una |la )?compra\s+(?:a|de|en)\s+(.+?)(?:\s*:\s*|\s+(?:con|de)\s+(?=\d))(.+)$/i.exec(
      texto,
    );
  // «Le compramos 50 tafirol a Monroe a 900 cada uno».
  const contada =
    /^(?:le )?compr(?:amos|[eé])\s+(\d+\s+.+?)\s+a\s+(\D+?)\s+a\s+(\$?\s*\d[\d.,]*)(?:\s+(?:cada uno|c\/u))?(?:[\s,]+(?:carg|registr|anot)\S*)?$/i.exec(
      texto,
    );
  const proveedor = nombre(dictada?.[1] ?? contada?.[2]);
  const renglones = dictada
    ? renglonesConCosto(dictada[2]!)
    : contada
      ? renglonesConCosto(`${contada[1]!} a ${contada[3]!}`)
      : [];
  return proveedor && renglones.length
    ? { intencion: "crear_compra", proveedor, renglones }
    : null;
}

function stock(mensaje: string): Interpretacion | null {
  if (/\?/.test(mensaje)) return null;
  const texto = limpio(mensaje);
  const entra =
    /^(?:me |nos )?(?:lleg(?:aron|[oó])|entr(?:aron|[oó])|ingres(?:aron|[oó])|recib(?:imos|[ií]))\s+(?=\d)/i;
  const sale = /^(?:sac[aá]|descont[aá]|rest[aá])(?:me|le)?\s+(?=\d)/i;
  const falta = /^(?:me |nos )?faltan?\s+(?=\d)/i;
  const inicio =
    entra.exec(texto) ??
    sale.exec(texto) ??
    (/\b(descont|sac[aá]l)/i.test(texto) ? falta.exec(texto) : null);
  if (!inicio) return null;
  const resto = texto
    .slice(inicio[0].length)
    .replace(
      /\s+(que se \p{L}+|porque .*|en el (estante|dep[oó]sito)|del (estante|dep[oó]sito)|del stock|al stock|descont\p{L}*|sac[aá]l\p{L}*)(?=\s|$)/giu,
      " ",
    );
  // Con proveedor o precio es una compra, y ésa la carga una persona.
  if (/\s(a \$?\d|de (la )?(drogueria|droguería|proveedor))/i.test(resto))
    return null;
  const renglones = renglonesSinIaLimpios(resto);
  return renglones.length ? { intencion: "mover_stock", renglones } : null;
}

/** La tarea que pide el mensaje, o null si no tiene una forma conocida. */
export function accionPorReglas(mensaje: string): Interpretacion | null {
  return (
    compra(mensaje) ??
    oferta(mensaje) ??
    precio(mensaje) ??
    stock(mensaje) ??
    cobroOPago(mensaje)
  );
}
