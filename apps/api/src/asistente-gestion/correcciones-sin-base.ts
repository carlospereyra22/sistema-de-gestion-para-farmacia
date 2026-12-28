import type { TurnoAsistenteGestion } from "@gestion/contracts";

import {
  hablaDeCompras,
  pedidoPorReglas,
  preguntaComoSeHace,
  ventaPorReglas,
  type Interpretacion,
} from "./asistente-gestion-ia";
import { accionPorReglas } from "./acciones-sin-ia";
import { altaPorReglas, modificacionPorReglas } from "./alta-sin-ia";
import {
  esAgradecimiento,
  esSaludo,
  estadosDelMensaje,
  normalizado,
  pideLaAyuda,
  type Periodo,
} from "./asistente-gestion-reglas";
import {
  esPreguntaDeReporte,
  periodoPorReglas,
  pideUnRanking,
} from "./consultas-reportes";
import { seccionesParaLaPregunta } from "./guia-del-sistema";
import { HERRAMIENTAS, type ModulosDeLaFarmacia } from "./herramientas";

/**
 * Correcciones a lo que entendió la IA que se hacen sólo con el mensaje, sin
 * consultar la base (SISTEMA-146). Las usa el servicio y también la prueba con
 * la IA real (`prueba-ia-real.spec.ts`), para medir lo mismo que contesta el
 * asistente.
 */

const HACEN_ALGO = new Set<string>(
  HERRAMIENTAS.filter((h) => h.haceAlgo).map((h) => h.nombre),
);

const comoHago = (mensaje: string): Interpretacion => ({
  intencion: "como_hago",
  tema: mensaje.replace(/[¿?]/g, "").trim().slice(0, 100),
});

/**
 * «¿Qué pedidos están pendientes?» es la lista de pedidos, no Reportes: la IA
 * a veces lo manda ahí (SISTEMA-137, prueba con la IA real). El estado lo lee
 * el sistema.
 */
export function siPreguntaPorPedidos(
  interpretacion: Interpretacion | null,
  mensaje: string,
): Interpretacion | null {
  const estados = estadosDelMensaje(mensaje);
  let resultado = interpretacion;
  if (
    /\bpedidos?\b/i.test(mensaje) &&
    estados &&
    (!resultado ||
      ["reporte", "ventas", "desconocida", "ayuda"].includes(
        resultado.intencion,
      ))
  )
    resultado = { intencion: "pedidos" };
  if (resultado?.intencion === "pedidos" && !resultado.numero && estados)
    resultado = { ...resultado, estados };
  return resultado;
}

/**
 * «¿Qué cliente me debe más?» es de Reportes: la IA a veces lo toma como lo que
 * se les debe a los proveedores (SISTEMA-215, prueba con la IA real).
 */
export function siDebenLosClientes(
  interpretacion: Interpretacion | null,
  mensaje: string,
): Interpretacion | null {
  if (
    interpretacion?.intencion !== "deuda_proveedor" ||
    interpretacion.proveedor ||
    !/\b(clientes?|me deben?|nos deben?)\b/.test(normalizado(mensaje)) ||
    /\bproveedor(es)?\b/.test(normalizado(mensaje))
  )
    return interpretacion;
  return {
    intencion: "reporte",
    temas: ["clientes"],
    periodo: periodoPorReglas(mensaje) ?? "ultimos_30",
  };
}

/**
 * «¿Cómo creo un cliente?» se explica, no se hace (DRO-47): la IA lo tomó
 * como un alta con nombre «Como creo un nuevo cliente». Las consultas
 * (saldos, stock, reportes…) quedan como las entendió.
 */
export function siPreguntaComoSeHace(
  interpretacion: Interpretacion | null,
  mensaje: string,
): Interpretacion | null {
  if (!preguntaComoSeHace(mensaje)) return interpretacion;
  if (
    !interpretacion ||
    HACEN_ALGO.has(interpretacion.intencion) ||
    interpretacion.intencion === "desconocida" ||
    // La IA a veces lo toma como «ayuda» (SISTEMA-135: «¿cómo abro la caja?»
    // daba la ayuda general) o como la lista (SISTEMA-137: «¿cómo cargo una
    // compra?» no son las compras recientes).
    interpretacion.intencion === "ayuda" ||
    interpretacion.intencion === "compras" ||
    interpretacion.intencion === "pedidos"
  )
    return comoHago(mensaje);
  return interpretacion;
}

/**
 * La IA a veces llama «ayuda» (o no entiende) una pregunta de verdad:
 * «necesito cargar un proveedor nuevo, ¿me enseñás?» recibía el saludo
 * (SISTEMA-146). El saludo va sólo a un saludo; «gracias» es un cierre; un
 * alta pedida es un alta; y si la guía del sistema habla del tema, contesta
 * la guía.
 */
export function siNoQuedoClaro(
  interpretacion: Interpretacion,
  mensaje: string,
  modulos?: ModulosDeLaFarmacia,
): Interpretacion | "de_nada" {
  // «¿Para qué servís?» pregunta por el asistente, no es otro tema.
  if (interpretacion.intencion === "fuera_de_tema" && pideSoloAyuda(mensaje))
    return { intencion: "ayuda" };
  const ayudaDeMas =
    interpretacion.intencion === "ayuda" &&
    !pideLaAyuda(mensaje) &&
    !esSaludo(mensaje);
  if (!ayudaDeMas && interpretacion.intencion !== "desconocida")
    return interpretacion;
  if (esAgradecimiento(mensaje)) return "de_nada";
  // «Quiero crear un cliente»: la IA lo llamaba «ayuda»; es un alta, que
  // pregunta los datos que faltan (prueba con la IA real, SISTEMA-146).
  const alta = preguntaComoSeHace(mensaje) ? null : altaPorReglas(mensaje);
  if (alta) return alta;
  if (seccionesParaLaPregunta(mensaje, 1, modulos).length)
    return comoHago(mensaje);
  return { intencion: "desconocida" };
}

/** «Ayuda», «¿qué podés hacer?»: nada más que eso. */
const pideSoloAyuda = (mensaje: string) =>
  pideLaAyuda(mensaje) && normalizado(mensaje).split(" ").length <= 4;

/** Lo que queda de un nombre después de sacarle el relleno del final. */
function nombreLimpio(resto: string | undefined) {
  const nombre = (resto ?? "")
    .replace(/[¿?¡!.,;:]+/g, " ")
    .replace(/\b(hoy|ahora|por favor|porfa|che)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return nombre.length >= 2 ? nombre : null;
}

/**
 * Las consultas más comunes leídas sin IA (SISTEMA-146): cuando los servicios
 * de IA no contestan o devuelven algo roto (pasa con los gratuitos), el
 * asistente igual contesta «¿cuánto debe Juan Pérez?», «últimas ventas», «la
 * caja», «precio del actron». Null si no es una de ésas.
 */
export function consultaPorReglas(mensaje: string): Interpretacion | null {
  // «¿Cómo abro la caja?» se explica: no es la caja de hoy.
  if (preguntaComoSeHace(mensaje)) return null;
  const texto = normalizado(mensaje);
  // Los nombres se toman del mensaje como lo escribió (con mayúsculas y
  // tildes), sin el principio que ya se leyó.
  const original = mensaje
    .replace(/[¿?¡!]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const resto = (patron: RegExp) =>
    nombreLimpio(original.replace(patron, "").trim());

  const suCuenta =
    /^(?:a )?(.+?) (?:tiene|debe|se le vencio) (?:algo|algun\w*|facturas?|deudas?)\b.*$/.exec(
      texto,
    );
  if (suCuenta && /\b(vencid|vencio|deuda|debe)/.test(texto)) {
    const cliente = nombreLimpio(
      original
        .replace(/^a\s+/i, "")
        .replace(/\s+(tiene|debe|se le venci[oó])(?=\s).*$/i, ""),
    );
    if (cliente && !/^(el|la|los|las|que|quien|algun)\b/i.test(cliente))
      return { intencion: "saldo_cliente", cliente };
  }
  if (/^cuanto (le |me )?(fio|fie|fiamos)\s+\S/.test(texto)) {
    const cliente = resto(/^.*?\bfi(?:[oóeé]|amos)\s+(a\s+)?/i);
    if (cliente) return { intencion: "saldo_cliente", cliente };
  }
  if (
    /\bdeudas?\b.*\bproveedor(es)?\b/.test(texto) ||
    /^que (tengo|tenemos|hay) que pagar\b/.test(texto)
  )
    return { intencion: "deuda_proveedor" };
  const ultimaCompra = /\bultim[oa]s? compras? (a|de|en) /.test(texto)
    ? resto(/^.*?\bcompras?\s+(a|de|en)\s+(la\s+|el\s+)?/i)
    : null;
  if (ultimaCompra) return { intencion: "compras", proveedor: ultimaCompra };
  const anuladas = /\bventas? anulad|\banulad\w* .*\bventas?\b/.test(texto);
  const orden = /\bventas? mas (chica|baja|barata)\b/.test(texto)
    ? "menor"
    : /\bventas? mas (grande|alta|cara)\b/.test(texto)
      ? "mayor"
      : null;
  if (anuladas || orden) {
    const periodo = periodoPorReglas(mensaje);
    return {
      intencion: "ultimas_ventas",
      cantidad: anuladas ? 10 : 1,
      orden: orden ?? "reciente",
      ...(anuladas ? { anuladas } : {}),
      ...(periodo && esPeriodo(periodo) ? { periodo } : {}),
    };
  }
  if (/\bultim[oa]s?\b.*\bventas?\b|\bventas?\b.*\bultim[oa]s?\b/.test(texto))
    return { intencion: "ultimas_ventas", cantidad: 5, orden: "reciente" };
  if (/\bcaja\b/.test(texto) && !/\bcajas? (x|por|de) ?\d/.test(texto))
    return { intencion: "caja" };
  if (
    /\bofertas?\b/.test(texto) &&
    /\b(hay|activ|vigent|tengo|tenemos|que|cuales)/.test(texto)
  )
    return { intencion: "ofertas" };
  if (/^(cuanto|que) (le )?(debemos|debo|le debemos|le debo)\b/.test(texto)) {
    const proveedor = resto(/^.*?\b(debemos|debo)\s+(a\s+|al\s+|con\s+)?/i);
    return {
      intencion: "deuda_proveedor",
      ...(proveedor ? { proveedor } : {}),
    };
  }
  const saldo =
    /^(cuanto (me )?debe|saldo de|que debe|cuenta (corriente )?de)\s+(.+)$/.exec(
      texto,
    );
  if (saldo) {
    const cliente = resto(
      /^.*?\b(debe|saldo de|cuenta corriente de|cuenta de)\s+/i,
    );
    if (cliente) return { intencion: "saldo_cliente", cliente };
  }
  const puntos = /^cuantos puntos tiene\s+(.+)$/.exec(texto);
  if (puntos) {
    const cliente = resto(/^.*?\btiene\s+/i);
    if (cliente) return { intencion: "puntos_cliente", cliente };
  }
  if (
    /\b(vence|vencen|vencimientos?|por vencer)\b/.test(texto) &&
    !/\b(debe|factura|deuda|cuenta)\b/.test(texto)
  )
    return { intencion: "vencimientos" };
  if (
    /^((cuanto|que) (se )?(vendi|vendimos|vendio|vendieron)|ventas? (de|del))\b/.test(
      texto,
    ) &&
    !pideUnRanking(mensaje)
  )
    return { intencion: "ventas", periodo: periodoPorReglas(mensaje) ?? "hoy" };
  // Un producto puntual: «precio del tafirol», «hay stock de ibuprofeno».
  const producto = (inicio: RegExp) => {
    if (!inicio.test(texto)) return null;
    const nombre = resto(
      /^.*?\b(salen?|cuestan?|est[aá]n?|precio|stock|hay|tenemos|tienen|ten[eé]s|queda|quedan)\s+(stock\s+)?(del?\s+)?((el|la|los|las)\s+)?/i,
    );
    return nombre
      ? ({ intencion: "producto", producto: nombre } as const)
      : null;
  };
  const puntual = producto(
    /^(cuanto (sale|salen|cuesta|cuestan|esta|estan)|precio|stock|hay stock|tenemos stock)\s+\S/,
  );
  if (puntual) return puntual;
  // «Actron 600 precio», «cuánto PVP tiene el Amoxidal 500».
  const alReves =
    /^(.+?)\s+(?:precio|stock|pvp)$/i.exec(original)?.[1] ??
    /^(?:cu[aá]nto|qu[eé])\s+(?:pvp|precio|stock)\s+tiene\s+(?:el\s+|la\s+)?(.+)$/i.exec(
      original,
    )?.[1];
  if (
    alReves &&
    !/^(que|qué|el|la|los|las|mi|como|cómo|tengo|tenemos|hay|ver|sin|poco)\b/i.test(
      alReves,
    )
  )
    return { intencion: "producto", producto: alReves };
  if (esPreguntaDeReporte(mensaje))
    return {
      intencion: "reporte",
      temas: [],
      periodo: periodoPorReglas(mensaje) ?? "ultimos_30",
    };
  if (hablaDeCompras(mensaje) && !/\d/.test(texto))
    return { intencion: "compras" };
  return producto(/^(hay|tenemos|tienen|tenes|queda|quedan)\s+\S/);
}

const esPeriodo = (valor: string): valor is Periodo =>
  ["hoy", "ayer", "semana", "mes", "mes_pasado"].includes(valor);

/** «Buenas, ¿cuánto debe Juan?» → «cuánto debe Juan?». */
const sinPreambulo = (mensaje: string) =>
  mensaje
    .replace(
      /^\s*[¿¡]?\s*(?:(?:hola|buenas(?: tardes| noches)?|buen d[ií]a|buenos d[ií]as|che|por favor|porfa)(?=[\s,.!])[\s,.!]*)+/i,
      "",
    )
    .replace(
      /^\s*(?:(?:necesito|quiero|quisiera|me gustar[ií]a) saber|me dec[ií]s|decime)\s+(?:el\s+|la\s+)?/i,
      "",
    )
    .trim();

/**
 * Preguntas de uso que no empiezan con «cómo»: «no me deja publicar», «¿qué
 * hago si se corta internet?», «¿para qué sirve Inventario?». Sólo si la guía
 * habla del tema (SISTEMA-215).
 */
function explicacionPorReglas(mensaje: string): Interpretacion | null {
  const texto = normalizado(mensaje);
  return (preguntaComoSeHace(mensaje) ||
    /\b(no me deja|que hago|para que sirve|explica\w*|como (es|la|lo|se)|por que (no|mis?|me|dice|sale)|en el banco)\b/.test(
      texto,
    )) &&
    seccionesParaLaPregunta(mensaje, 1).length
    ? comoHago(mensaje)
    : null;
}

/**
 * Sin IA (no contestó o devolvió algo roto), el mensaje se lee igual con
 * reglas: un pedido o una venta escritos, un alta o un cambio de datos, y las
 * consultas más comunes (SISTEMA-146). Null si no es nada de eso.
 */
export function entenderSinIa(
  mensaje: string,
  charla: readonly TurnoAsistenteGestion[] = [],
): Interpretacion | null {
  // Un saludo o un «gracias» se contestan aunque la IA no ande: los termina
  // de resolver `siNoQuedoClaro` (SISTEMA-215).
  if (esSaludo(mensaje) || esAgradecimiento(mensaje) || pideSoloAyuda(mensaje))
    return { intencion: "ayuda" };
  const pedido = sinPreambulo(mensaje) || mensaje;
  return (
    explicacionPorReglas(pedido) ??
    accionPorReglas(pedido) ??
    ventaPorReglas(pedido) ??
    pedidoPorReglas(pedido) ??
    modificacionPorReglas(pedido) ??
    altaPorReglas(mensaje, charla) ??
    consultaPorReglas(pedido)
  );
}
