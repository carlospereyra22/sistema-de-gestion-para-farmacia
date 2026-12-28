import {
  compararDosis,
  dosisDe,
  formaDePresentacion,
  unidadesDe,
} from "../catalog/equivalentes";
import type { DiaEspecial, FranjaHorario } from "./catalogo-chat-reglas";
import { sumarDias } from "./catalogo-chat-reglas";

/**
 * Asistente automático del chat del catálogo (DRO-39). Reglas puras: qué
 * pregunta la farmacia, qué respuesta aprendida le sirve y el texto de cada
 * respuesta. Los datos (pedidos, precios, stock) los pone el servicio con lo
 * mismo que la farmacia ve en el catálogo: el asistente nunca inventa un
 * precio ni un stock.
 */

export type ModoAsistente = "FUERA_DE_HORARIO" | "SIEMPRE";
export const MODOS_ASISTENTE: readonly ModoAsistente[] = [
  "FUERA_DE_HORARIO",
  "SIEMPRE",
];

export type Intencion =
  | "persona"
  | "pedido"
  | "cuenta"
  | "comprobante"
  | "ofertas"
  | "catalogo"
  | "general"
  | "producto"
  | "alternativas"
  | "pedir"
  | "repetir"
  | "devolucion"
  | "horario"
  | "saludo"
  | "gracias"
  | "aprendida"
  | "desconocida";

export type Interpretacion = {
  intencion: Intencion;
  /** Qué producto busca (intenciones "producto", "ofertas" y "general"). */
  busqueda?: string;
  /** La respuesta aprendida que contesta (intención "aprendida"). */
  respuestaId?: string;
  /** Intención "pedido": quiere saber qué productos tenía, no sólo cómo va. */
  detalle?: boolean;
  /** Intenciones "pedido" y "comprobante": el número del pedido que nombra. */
  numero?: number;
  /** Intención "comprobante": si pide el remito o la factura. */
  documento?: TipoDeDocumento;
  /** Intención "comprobante": el número del remito o de la factura que nombra. */
  comprobante?: NumeroDeComprobante;
  /**
   * Intención "alternativas": si las quiere más baratas o sólo otras con la
   * misma droga.
   */
  criterio?: CriterioDeAlternativas;
  /**
   * Intención "pedir" (DRO-40): lo que quiere sumar al carrito, cada producto
   * con su cantidad ("2 actron mujer y un alplax").
   */
  renglones?: RenglonPedido[];
  /**
   * Intención "devolucion" (DRO-40): cuenta que le llegó algo vencido o en
   * mal estado (no sólo pregunta cómo se devuelve).
   */
  llegoMal?: boolean;
  /**
   * Intención "ofertas" (DRO-40): pregunta por descuentos por cantidad
   * ("¿me hacen precio si llevo 100?"), las ofertas escalonadas.
   */
  porCantidad?: boolean;
};

/** Un producto que la farmacia pide por el chat, como lo escribió. */
export type RenglonPedido = { busqueda: string; cantidad: number };

export type CriterioDeAlternativas = "mas_baratas" | "misma_droga";

/**
 * Lo que pide el cliente ("remito" sólo se entiende: farmacias no los emite)
 * y lo que abre el botón: la factura de ARCA o el comprobante interno de la
 * compra (SISTEMA-135).
 */
export type TipoDeDocumento = "remito" | "factura" | "interno";
/** "0001-00000002" es punto 1 y número 2; "el remito 2", sólo el número. */
export type NumeroDeComprobante = { punto?: number; numero: number };

export type RespuestaAprendida = { id: string; question: string };

/** Topes de las respuestas aprendidas. */
export const LARGO_PREGUNTA = 300;
export const LARGO_RESPUESTA = 1000;
export const MAX_RESPUESTAS = 200;
/** Si el equipo escribió hace menos que esto, con "siempre" el asistente no se mete. */
export const SILENCIO_SI_EL_EQUIPO_ESCRIBIO_MS = 15 * 60_000;
/** Pedir una persona lo calla hasta que conteste el equipo o pase esto. */
export const PAUSA_POR_PERSONA_MS = 24 * 60 * 60_000;
/** Un mensaje que esperó más que esto ya no se contesta solo (worker caído). */
export const PENDIENTE_VENCE_MS = 10 * 60_000;

/** Minúsculas, sin tildes ni signos, espacios simples. */
export function normalizar(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PALABRAS_VACIAS = new Set(
  (
    "a al algo algun alguna algunos ante con como cual cuales de del el en es esa ese eso esta este esto hay la las le les lo los me mi mis muy necesito necesitaria no nos o para pero por que quiero quisiera se si sin sobre su sus te tenes tengo tienen tiene tu tus un una unas uno unos y ya yo " +
    "hola buenas buen buenos dia dias tarde tardes noche noches gracias porfa favor saber consulta consultar pregunta preguntar puedo podes podrian podria " +
    "precio precios cuanto cuesta cuestan sale salen vale valen stock busco buscando disponible disponibles queda quedan tenemos venden vendes " +
    "oferta ofertas promo promos promocion promociones descuento descuentos sirve sirven para usa usan " +
    "pvp publico cuando entra entran ingresa ingresan reponen repusieron consiguen les"
  ).split(" "),
);

/** Las palabras que importan de un texto (sin las vacías ni las cortas). */
export function palabrasClave(texto: string) {
  return normalizar(texto)
    .split(" ")
    .filter((p) => p.length > 2 && !PALABRAS_VACIAS.has(p));
}

const PERSONA =
  /\b(persona|humano|humana|alguien|operador|operadora|vendedor|vendedora|asesor|asesora|empleado)\b|hablar con/;
/**
 * La cuenta corriente: saldo, lo que debe, lo vencido. Va antes que pedido:
 * "los remitos que me faltan pagar" es de la cuenta, no del pedido.
 */
const CUENTA = new RegExp(
  [
    String.raw`\b(saldo|saldos|debo|debemos|deuda|deudas|adeudo|adeudado|adeudada|impagos?|impagas?|cuenta corriente|resumen de cuenta|estado de cuenta|mi cuenta)\b`,
    String.raw`\b(falta|faltan|queda|quedan|resta|restan)\b[a-z\s]{0,20}\b(pagar|abonar)\b`,
    String.raw`\b(por|sin|a) (pagar|abonar)\b`,
    String.raw`\bpendientes? de pago\b`,
    // "facturas vencidas", "remitos pendientes" (no "¿cuándo vence el ibuprofeno?").
    String.raw`\b(facturas?|remitos?|comprobantes?)\b[a-z\s]{0,30}\b(vencid[oa]s?|vencen|vence|pendientes?|adeudad[oa]s?)\b`,
    String.raw`\b(vencid[oa]s?|pendientes?)\b[a-z\s]{0,20}\b(facturas?|remitos?|comprobantes?)\b`,
    String.raw`\b(tengo|tenemos) (algo )?vencid[oa]s?\b`,
  ].join("|"),
);
/** Nombra un remito o una factura. */
const DOCUMENTO = /\b(remitos?|facturas?|comprobantes?)\b/;
/** Lo quiere en papel o en archivo: con esto es el comprobante, no la cuenta. */
const COMO_ARCHIVO =
  /\b(pdf|imprimir|imprimo|imprimirlo|imprimirla|descargar|descargarlo|descargarla|descargo|bajar|bajarlo|bajarla|copia|duplicado|archivo|digital)\b/;
/** Lo pide, lo quiere ver o pregunta dónde está. */
const LO_PIDE =
  /\b(pasa|pasas|pasame|pasar|pasarme|pasarias|pasarmelo|pasarmela|pasamelo|pasamela|podes pasar|manda|mandas|mandame|mandar|mandarme|mandarias|mandamelo|mandamela|envia|envias|enviame|enviar|enviarme|enviarias|reenvia|reenviar|reenviame|ver|veo|verlo|verla|abrir|abro|donde|necesito|necesitaria|quiero|quisiera|busco|conseguir|consigo|sacar|saco|detalle)\b/;

/** Cómo se usa el catálogo y sus condiciones (mínimo, cancelar, carrito). */
const CATALOGO = new RegExp(
  [
    String.raw`\b(pedido minimo|monto minimo|compra minima|minimo de compra|minimo para)\b`,
    String.raw`\bcomo (hago|hacer|armo|cargo|mando|realizo|hago para hacer) (un |el |mi )?pedido\b`,
    String.raw`\bcomo (pido|compro|cancelo|anulo)\b`,
    String.raw`\b(cancelar|anular) (el |un |mi |este |ese )?pedido\b`,
    String.raw`\b(carrito|favoritos)\b`,
  ].join("|"),
);
const OFERTAS =
  /\b(ofertas?|promos?|promociones?|descuentos?|bonificaciones?|liquidacion)\b/;
const PEDIDO =
  /\b(pedido|pedidos|pedi|envio|envios|llega|llegan|llego|entrega|entregan|despacho|reparto|demora|demoran)\b/;
const HORARIO =
  /\b(horario|horarios|abren|abierto|abiertos|cierran|cerrado|cerrados|atienden|atendiendo|atencion|sabado|sabados|domingo|domingos|feriado|feriados)\b/;
const PRODUCTO =
  /\b(tienen|tenes|tenian|hay|stock|precio|precios|cuanto|cuesta|cuestan|sale|salen|vale|valen|busco|venden|vendes|queda|quedan|disponible|pvp|entra|entran|ingresa|ingresan|reponen|repusieron|necesito|necesitaria|consiguen)\b/;
/** Otro producto en lugar de uno: más barato, de otra marca, con la misma droga. */
const ALTERNATIVAS =
  /\b(alternativas?|equivalentes?|reemplazos?|reemplazar|reemplazarlo|reemplazarla|similar|similares|parecidos?|parecidas?|genericos?|genericas?|otras? marcas?|otros? laboratorios?|misma droga|mismo principio activo|mas barat[oa]s?|mas economic[oa]s?|menor precio|mas conveniente)\b/;
const MAS_BARATO =
  /\b(barat[oa]s?|economic[oa]s?|menor precio|mas conveniente)\b/;
/** Una duda sobre el medicamento, no su stock ni su precio. */
const SOBRE_EL_MEDICAMENTO =
  /\b(para que (sirve|es|se usa|se toma|lo usan|se indica)|que es|prospectos?|posologia|(que|la|cual es la) dosis|dosis (habitual|recomendada|maxima|diaria|para)|modo de uso|como se (toma|usa|aplica|administra)|cada cuanto|indicacion|indicaciones|contraindicaciones?|efectos? (adversos?|secundarios?)|bajo receta|venta libre|lleva receta|necesita receta|que droga|principio activo|que contiene|composicion|psicotropicos?|controlad[oa]s?|refrigerad[oa]s?|heladera|cadena de frio)\b/;
/** Las palabras de la consulta, que no son del producto. */
const PALABRAS_DE_LA_CONSULTA = new Set(
  (
    "alternativa alternativas equivalente equivalentes reemplazo reemplazos reemplazar reemplazarlo reemplazarla similar similares parecido parecida parecidos parecidas generico genericos generica genericas " +
    "otra otras otro otros marca marcas laboratorio laboratorios mas menos barato barata baratos baratas economico economica economicos economicas menor conveniente misma mismo droga principio activo " +
    "sirve es usa toma usan indica indicacion indicaciones contraindicacion contraindicaciones efecto efectos adverso adversos secundario secundarios receta libre venta lleva necesita contiene composicion " +
    "prospecto prospectos posologia dosis modo como cual cuanto cada administra aplica sabes sabe " +
    "info informacion datos ficha pasame pasas pasa dame decime contame mostrame mandame tenes tienen hay alguno alguna algo cosa"
  ).split(" "),
);

/**
 * El producto que nombra el mensaje, sin las palabras de la consulta: "¿hay
 * algo más barato que el actron 600?" → "actron 600". Null si no nombra uno.
 */
export function productoDelMensaje(mensaje: string) {
  const palabras = (busquedaDelMensaje(mensaje) ?? "")
    .split(" ")
    .filter((p) => p && !PALABRAS_DE_LA_CONSULTA.has(p));
  const busqueda = palabras.join(" ").trim();
  return busqueda.length >= 3 ? busqueda : null;
}

/**
 * El último producto por el que preguntó la farmacia, para "¿y para qué
 * sirve?" o "¿hay algo más barato?" sin nombrarlo. Mensajes del más viejo al
 * más nuevo.
 */
export function productoDeLaCharla(anteriores: readonly string[]) {
  for (const mensaje of [...anteriores].reverse()) {
    const texto = normalizar(mensaje);
    if (
      !PRODUCTO.test(texto) &&
      !ALTERNATIVAS.test(texto) &&
      !SOBRE_EL_MEDICAMENTO.test(texto)
    )
      continue;
    const producto = productoDelMensaje(mensaje);
    if (producto) return producto;
  }
  return null;
}

const SALUDO =
  /^(hola|holis|buenas|buen dia|buenos dias|buenas tardes|buenas noches)\b/;
const GRACIAS =
  /^(gracias|muchas gracias|mil gracias|genial|perfecto|dale|ok|listo|barbaro)\b/;

/** Qué tan bien una pregunta aprendida cubre lo que escribió la farmacia (0 a 1). */
export function parecido(mensaje: string, pregunta: string) {
  const delMensaje = new Set(palabrasClave(mensaje));
  const deLaPregunta = palabrasClave(pregunta);
  if (!delMensaje.size || !deLaPregunta.length) return 0;
  const comunes = deLaPregunta.filter((p) =>
    [...delMensaje].some(
      (m) =>
        m === p ||
        (p.length > 4 && m.length > 4 && m.slice(0, 5) === p.slice(0, 5)),
    ),
  ).length;
  // Cuánto de la pregunta aparece y cuánto del mensaje queda explicado.
  return Math.min(
    comunes / deLaPregunta.length,
    comunes / delMensaje.size + 0.25,
  );
}

/** La respuesta aprendida que mejor contesta, si alcanza el umbral. */
export function mejorAprendida(
  mensaje: string,
  respuestas: readonly RespuestaAprendida[],
  umbral: number,
) {
  let mejor: { id: string; puntaje: number } | null = null;
  for (const r of respuestas) {
    const puntaje = parecido(mensaje, r.question);
    if (puntaje >= umbral && (!mejor || puntaje > mejor.puntaje))
      mejor = { id: r.id, puntaje };
  }
  return mejor?.id ?? null;
}

/** Lo que busca en "¿tienen ibuprofeno 400?": "ibuprofeno 400". */
export function busquedaDelMensaje(mensaje: string) {
  const palabras = normalizar(mensaje)
    .split(" ")
    .filter((p) => p && !PALABRAS_VACIAS.has(p));
  const busqueda = palabras.join(" ").slice(0, 80).trim();
  return busqueda.length >= 3 ? busqueda : null;
}

// ── Pedir por el chat (DRO-40) ──────────────────────────────────────────

/** Pide que se lo sumen al carrito: "agregame 2 actron", "cargame…", "al carrito". */
const PEDIR =
  /\b(al carrito|agrega|agregame|agregamelo|agregamela|agregalos|agregalas|agregar|agregarme|agregas|suma|sumame|sumamelo|sumar|sumarme|carga|cargame|cargamelo|cargar|cargarme|cargas|anota|anotame|anotar|anotarme|poneme|ponemelo|encargame|encargar)\b/;
/** "Quiero 2 actron y un alplax": pide, si nombra cantidades o varios productos. */
const QUIERO_PEDIR =
  /\b(quiero|quisiera|necesito|necesitaria|necesitamos|mandame|mandanos|pedime|pido|pedimos|llevo|llevamos)\b/;
/** "¿Cómo agrego al carrito?" es una duda del catálogo, no un pedido. */
const COMO_SE_HACE = /\b(como|donde|se puede|puedo)\b/;

/** Palabras del pedido que no son del producto. */
const PALABRAS_DEL_PEDIDO = new Set(
  (
    "agrega agregame agregamelo agregamela agregalos agregalas agregar agregarme agregas suma sumame sumamelo sumar sumarme carga cargame cargamelo cargar cargarme cargas anota anotame anotar anotarme pone poneme ponemelo poner encargame encargar " +
    "quiero quisiera necesito necesitaria necesitamos mandame mandanos pedime pido pedimos pedir llevo llevamos " +
    "carrito pedido tambien ademas mas otro otra otros otras unidad unidades u un una uno cajas caja cajita cajitas por favor porfa " +
    "dale ok listo gracias hola buenas buen dia tarde noche"
  ).split(" "),
);
const NUMEROS_EN_LETRAS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  doce: 12,
  docena: 12,
  quince: 15,
  veinte: 20,
};

/**
 * Como `normalizar`, pero con la coma o el punto decimal ("alplax 0,5"):
 * sin eso la búsqueda tendría "0" y "5" sueltos.
 */
function normalizarConDecimales(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ.,\s]/g, " ")
    .replace(/(?<!\d)[.,]|[.,](?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "2 actron mujer", "actron mujer x 2 unidades", "dos alplax": la cantidad y el producto. */
function renglonDelPedido(parte: string): RenglonPedido | null {
  let palabras = normalizarConDecimales(parte).split(" ").filter(Boolean);
  // Las palabras del pedido del principio ("agregame", "quiero", "al").
  const deRelleno = (p: string) =>
    PALABRAS_DEL_PEDIDO.has(p) ||
    (PALABRAS_VACIAS.has(p) && !NUMEROS_EN_LETRAS[p]);
  while (palabras.length && deRelleno(palabras[0]!))
    palabras = palabras.slice(1);
  let cantidad = 1;
  const primera = palabras[0] ?? "";
  const enLetras = NUMEROS_EN_LETRAS[primera];
  if (/^\d{1,3}$/.test(primera) && palabras.length > 1) {
    cantidad = Number(primera);
    palabras = palabras.slice(1);
    // "2 x actron", "3 de alplax", "2 cajas de actron".
    while (
      palabras.length > 1 &&
      /^(x|de|del|u|unid|unidades|unidad|cajas?|cajitas?)$/.test(palabras[0]!)
    )
      palabras = palabras.slice(1);
  } else if (enLetras && palabras.length > 1) {
    cantidad = enLetras;
    palabras = palabras.slice(1);
  } else {
    // Al final: "actron mujer, 3 unidades", "alplax x 2 cajas".
    const fin = palabras.join(" ");
    const alFinal =
      /^(.+?)\s+(?:x\s*)?(\d{1,3})\s+(?:u|unid|unidades|unidad|cajas?)$/.exec(
        fin,
      );
    if (alFinal) {
      cantidad = Number(alFinal[2]);
      palabras = alFinal[1]!.split(" ");
    }
  }
  const busqueda = palabras
    .filter((p) => !PALABRAS_DEL_PEDIDO.has(p) && !PALABRAS_VACIAS.has(p))
    .join(" ")
    .slice(0, 80)
    .trim();
  // El producto tiene que tener una palabra: "el 41" no es un producto.
  if (!/[a-zñ]{3,}/.test(busqueda) || cantidad < 1) return null;
  return {
    busqueda,
    cantidad: Math.min(cantidad, CANTIDAD_MAXIMA_DEL_CHAT),
  };
}

/**
 * Los productos de un pedido escrito en el chat, uno por renglón, coma, "y"
 * o "+" ("quiero 2 actron mujer, alplax 0,5 y un ibupirac"). La coma entre
 * números es decimal y no separa.
 */
export function renglonesDelPedido(mensaje: string): RenglonPedido[] {
  const renglones: RenglonPedido[] = [];
  for (const parte of mensaje.split(
    /\n|;|(?<!\d),|,(?!\d)|\s\+\s|\s+y\s+|\s+e\s+/i,
  )) {
    const renglon = renglonDelPedido(parte);
    if (!renglon) continue;
    const igual = renglones.find(
      (r) => normalizar(r.busqueda) === normalizar(renglon.busqueda),
    );
    if (igual)
      igual.cantidad = Math.min(
        igual.cantidad + renglon.cantidad,
        CANTIDAD_MAXIMA_DEL_CHAT,
      );
    else renglones.push(renglon);
    if (renglones.length >= RENGLONES_POR_PEDIDO) break;
  }
  return renglones;
}

/**
 * Si el mensaje pide productos para el carrito, la lista; si no, null.
 * "Agregame 2 actron" pide siempre; "quiero…" o "necesito…", sólo si nombra
 * una cantidad o varios productos ("necesito ibuprofeno" es una consulta).
 */
export function pedidoDelMensaje(mensaje: string): RenglonPedido[] | null {
  const texto = normalizar(mensaje);
  if (COMO_SE_HACE.test(texto)) return null;
  const pide = PEDIR.test(texto);
  // "2 actron 600 / 3 ibupirac 400": varios renglones con su cantidad.
  const lista =
    mensaje
      .split("\n")
      .filter((l) => /^\s*\d{1,3}\s*(x\s*)?[a-zA-ZñÑáéíóú]/.test(l)).length >=
    2;
  if (!pide && !lista && !QUIERO_PEDIR.test(texto)) return null;
  const renglones = renglonesDelPedido(mensaje);
  if (!renglones.length) return null;
  const conCantidad =
    /(^|\s)\d{1,3}\s+[a-z]/.test(texto) ||
    Object.keys(NUMEROS_EN_LETRAS).some((n) =>
      new RegExp(`\\b${n}\\s+[a-z]{3,}`).test(texto),
    );
  return pide || lista || renglones.length > 1 || conCantidad
    ? renglones
    : null;
}

/**
 * La presentación como la busca el catálogo: "x 10" → "x10" y "600 mg" →
 * "600mg" (juntas, encuentran "x 10", "x10", "600 mg" y "600mg"). Separadas,
 * "x" y "10" encontrarían cualquier cosa con una x y un 10.
 */
export function juntarPresentacion(busqueda: string) {
  return busqueda
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\bx\s+(\d)/g, "x$1")
    .replace(/(\d)\s+(mg|mcg|gr|g|ml|ui)\b/g, "$1$2");
}

const UNIDAD = /(\d)(mg|mcg|gr|g|ml|ui)\b/g;
const FORMA =
  /\b(comprimidos?|comp|capsulas?|caps|tabletas?|tab|grageas?|sobres?|unidades|u)\b\.?/g;

/**
 * Otras formas de lo que escribió la farmacia, de la más parecida a la más
 * amplia, para cuando así no encuentra nada: sin la unidad ("actron 600mg"
 * → "actron 600", el nombre suele no tenerla), sin la forma ("x10
 * comprimidos" → "x10", el catálogo dice "comp.") y sin las dos.
 */
export function variantesDeBusqueda(busqueda: string): string[] {
  const juntada = juntarPresentacion(busqueda);
  const limpiar = (texto: string) => texto.replace(/\s+/g, " ").trim();
  const sinUnidad = limpiar(juntada.replace(UNIDAD, "$1"));
  const sinForma = limpiar(juntada.replace(FORMA, " "));
  const sinNada = limpiar(sinUnidad.replace(FORMA, " "));
  return [...new Set([juntada, sinUnidad, sinForma, sinNada])].filter((v) =>
    /[a-zñ]{3,}/.test(v),
  );
}

/** Un producto encontrado para el pedido, con lo que necesita el carrito. */
export type ProductoDelPedido = ProductoParaElAsistente & {
  id: string;
  hasImage: boolean;
  imageVersion: string | null;
};

/** Cómo quedó cada producto que pidió la farmacia por el chat. */
export type ResultadoDelPedido = {
  /** Encontrados sin dudas y que se pueden pedir: van al botón. */
  listos: { producto: ProductoDelPedido; cantidad: number }[];
  /** Encontrados pero sin stock (y no se puede pedir sin stock). */
  sinStock: { producto: ProductoDelPedido; cantidad: number }[];
  /** Varios posibles: la farmacia elige. */
  dudas: {
    busqueda: string;
    opciones: ProductoParaElAsistente[];
    total: number;
  }[];
  noEncontrados: string[];
};

/** Opciones que se listan de un producto con varias presentaciones. */
const OPCIONES_POR_DUDA = 3;

const etiquetaDelPedido = (listos: number) =>
  listos === 1 ? "Agregar al carrito" : `Agregar los ${listos} al carrito`;

/** Un mensaje del chat va hasta 1000 letras: la respuesta, con margen. */
const LARGO_DEL_PEDIDO = 950;

/** «a», «b», «c» y 4 más. */
function nombres(lista: readonly string[], maximo = 6) {
  const vistos = lista.slice(0, maximo).map((n) => `«${n}»`);
  const mas = lista.length - vistos.length;
  return `${vistos.join(", ")}${mas > 0 ? ` y ${mas} más` : ""}`;
}

const cierreDelPedido = (listos: number) =>
  listos
    ? `Tocá «${etiquetaDelPedido(listos)}» para sumar${listos === 1 ? "lo" : "los"}; antes de confirmar el pedido revisás las cantidades en el carrito.`
    : "";

/**
 * La respuesta a un pedido por el chat: lo que está listo para sumar al
 * carrito (con el botón), lo que hay que elegir y lo que no está. El
 * asistente no agrega nada: la farmacia lo confirma con el botón. Si no
 * entra en un mensaje (una lista larga, de un archivo), va resumida.
 * `intro`: "Leí 12 productos de «lista.xlsx»." si vino en un archivo.
 */
export function textoDelPedido(r: ResultadoDelPedido, intro = "") {
  const partes: string[] = intro ? [intro] : [];
  if (r.listos.length)
    partes.push(
      `${r.listos.length === 1 ? "Te lo dejo listo" : "Te los dejo listos"} para sumar al carrito:\n${r.listos
        .map(
          ({ producto, cantidad }) =>
            `• ${cantidad} × ${renglonDeProducto(producto).slice(2)}`,
        )
        .join("\n")}`,
    );
  for (const duda of r.dudas) {
    const mas =
      duda.total > OPCIONES_POR_DUDA
        ? `\nHay ${duda.total - OPCIONES_POR_DUDA} más con el botón «Ver las opciones de ${duda.busqueda}».`
        : "";
    partes.push(
      `De «${duda.busqueda}» hay varias opciones, decime cuál querés:\n${duda.opciones
        .slice(0, OPCIONES_POR_DUDA)
        .map(renglonDeProducto)
        .join("\n")}${mas}`,
    );
  }
  if (r.sinStock.length)
    partes.push(
      `Sin stock por ahora, no ${r.sinStock.length === 1 ? "lo sumo" : "los sumo"}:\n${r.sinStock
        .map(({ producto }) => `• ${nombreDeProducto(producto)}`)
        .join("\n")}`,
    );
  if (r.noEncontrados.length)
    partes.push(
      `No encontré ${r.noEncontrados.map((b) => `«${b}»`).join(", ")} en el catálogo. Probá con otro nombre o con la droga.`,
    );
  if (r.listos.length) partes.push(cierreDelPedido(r.listos.length));
  const completo = partes.join("\n\n");
  return completo.length <= LARGO_DEL_PEDIDO
    ? completo
    : textoDelPedidoResumido(r, intro);
}

/**
 * Sin precios ni las opciones de cada uno, y los listos que entren (todos van
 * en el botón).
 */
function textoDelPedidoResumido(r: ResultadoDelPedido, intro: string) {
  const otras = [
    r.dudas.length
      ? `Con varias presentaciones (decime cuál de cada uno): ${nombres(r.dudas.map((d) => d.busqueda))}.`
      : "",
    r.sinStock.length
      ? `Sin stock por ahora, no los sumo: ${nombres(r.sinStock.map(({ producto }) => nombreDeProducto(producto)))}.`
      : "",
    r.noEncontrados.length
      ? `No encontré en el catálogo: ${nombres(r.noEncontrados)}.`
      : "",
  ].filter(Boolean);
  const lineas = r.listos.map(
    ({ producto, cantidad }) => `• ${cantidad} × ${nombreDeProducto(producto)}`,
  );
  const armar = (cuantas: number) => {
    const resto = lineas.length - cuantas;
    const listos = lineas.length
      ? `Listos para sumar al carrito (${lineas.length}):\n${[
          ...lineas.slice(0, cuantas),
          ...(resto > 0 ? [`• …y ${resto} más (van todos en el botón)`] : []),
        ].join("\n")}`
      : "";
    return [intro, listos, ...otras, cierreDelPedido(lineas.length)]
      .filter(Boolean)
      .join("\n\n");
  };
  for (let cuantas = lineas.length; cuantas >= 0; cuantas--) {
    const texto = armar(cuantas);
    if (texto.length <= LARGO_DEL_PEDIDO) return texto;
  }
  return armar(0).slice(0, LARGO_DEL_PEDIDO);
}

/** El botón que suma lo listo al carrito y los de las dudas. */
export function atajosDelPedido(r: ResultadoDelPedido): Atajo[] {
  const atajos: Atajo[] = [];
  if (r.listos.length)
    atajos.push({
      tipo: "agregar",
      etiqueta: etiquetaDelPedido(r.listos.length),
      renglones: r.listos.map(({ producto, cantidad }) => ({
        productId: producto.id,
        cantidad,
        name: producto.name,
        presentation: producto.presentation,
        priceMinor: producto.priceMinor,
        hasImage: producto.hasImage,
        imageVersion: producto.imageVersion,
      })),
    });
  for (const duda of r.dudas) {
    if (atajos.length >= ATAJOS_POR_MENSAJE) break;
    const q = duda.busqueda.slice(0, LARGO_BUSQUEDA);
    atajos.push({
      tipo: "busqueda",
      q,
      etiqueta: corto(`Ver las opciones de ${q}`),
    });
  }
  return atajos;
}

/** Un reclamo de lo que llegó: lo ve el equipo. */
/**
 * "Me llegó vencido un Ibupirac", "vinieron rotas 2 cajas", "tengo unos
 * vencidos para devolver": se cambia con foto y remito (DRO-40).
 */
const LLEGO_MAL = new RegExp(
  [
    String.raw`\b(llego|llegaron|vino|vinieron|recibi|recibimos|mandaron|enviaron)\b[a-z0-9\s]{0,30}\b(rot[oa]s?|mal|vencid[oa]s?|abiert[oa]s?|equivocad[oa]s?|cambiad[oa]s?|danad[oa]s?|golpead[oa]s?|fallad[oa]s?|pinchad[oa]s?|aplastad[oa]s?)\b`,
    String.raw`\b(esta|estan|tengo|tenemos)\b[a-z0-9\s]{0,30}\b(rot[oa]s?|vencid[oa]s?|danad[oa]s?|golpead[oa]s?|fallad[oa]s?|en mal estado)\b`,
    String.raw`\b(rot[oa]s?|vencid[oa]s?|danad[oa]s?|golpead[oa]s?|fallad[oa]s?|mal estado)\b[a-z0-9\s]{0,30}\b(llego|llegaron|vino|vinieron|me mandaron|nos mandaron)\b`,
  ].join("|"),
);
/** "¿Aceptan devoluciones?", "¿cómo devuelvo un vencido?": la política. */
const DEVOLUCION = new RegExp(
  [
    String.raw`\b(devolucion|devoluciones|devolver|devuelvo|devolvemos|devolverles|devolverlo|devolverla|devolverlos|devolverlas)\b`,
    String.raw`\b(cambio|cambios|cambian|cambiar|cambiarlo|cambiarla|cambiarlos|cambiarlas|cambien)\b[a-z0-9\s]{0,30}\b(vencid[oa]s?|rot[oa]s?|mal estado|danad[oa]s?|golpead[oa]s?|fallad[oa]s?|vencimiento|vencimientos)\b`,
    String.raw`\b(vencid[oa]s?|rot[oa]s?|mal estado|danad[oa]s?|fallad[oa]s?)\b[a-z0-9\s]{0,30}\b(cambian|cambio|cambiar|cambien|reponen|reponer)\b`,
  ].join("|"),
);
/**
 * "Mandame lo mismo que la semana pasada", "repetime el último pedido",
 * "repetí el pedido 41" (DRO-40).
 */
const REPETIR = new RegExp(
  [
    String.raw`\b(repeti|repetime|repetimelo|repetir|repetirme|repetirlo|repetis|repetirias|repetilo|repite|repetinos|repetimos)\b`,
    String.raw`\blo mismo que\b[a-z0-9\s]{0,30}\b(pasad[oa]|ultim[oa]|anterior|antes|siempre)\b`,
    String.raw`\b(el mismo pedido|mismo pedido que|igual que el ultimo|igual al ultimo|igual que la vez pasada|el pedido de siempre|lo de siempre|lo mismo de siempre)\b`,
    String.raw`\b(otra vez|de nuevo|nuevamente)\b[a-z\s]{0,10}\b(el|mi)\s+(ultimo\s+)?pedido\b`,
    String.raw`\b(el|mi)\s+(ultimo\s+)?pedido\b[a-z0-9\s]{0,10}\b(otra vez|de nuevo|nuevamente)\b`,
  ].join("|"),
);
/**
 * "¿Me hacen descuento si llevo 100?", "¿tienen escalonados?", "¿hay precio
 * por cantidad?": las ofertas escalonadas (DRO-40).
 */
const POR_CANTIDAD = new RegExp(
  [
    String.raw`\b(escalonad[oa]s?|escalas?|por cantidad|por volumen|por bulto|por mayor)\b`,
    String.raw`\b(si|cuando)\s+(llevo|llevamos|compro|compramos|pido|pedimos|cargo|encargo|encargamos)\b[a-z0-9\s]{0,30}\b(descuentos?|precio|precios|mejor precio|bonificacion|bonifican|rebaja|ofertas?|promos?|me hacen|nos hacen|hacen algo)\b`,
    String.raw`\b(descuentos?|precio especial|mejor precio|bonificacion|bonifican|rebaja|ofertas?|promos?|me hacen|nos hacen|hacen algo)\b[a-z0-9\s]{0,30}\b(si|cuando)\s+(llevo|llevamos|compro|compramos|pido|pedimos|cargo|encargo|encargamos)\b`,
  ].join("|"),
);
/** Lo que no es el producto en "¿me hacen descuento si llevo 100 cajas de Actron?". */
const SIN_LA_CONDICION =
  /\b(si|cuando)\s+(llevo|llevamos|compro|compramos|pido|pedimos|cargo|encargo|encargamos)\b(\s+(mas de|arriba de|desde))?(\s+\d+)?(\s+(cajas?|unidades?|cajas de|unidades de|de))*|\b(me|nos)?\s*(hacen|hacen algo|haces)\b|\b(escalonad[oa]s?|escalas?|por cantidad|por volumen|por bulto|por mayor|precio especial|mejor precio|bonificacion|bonifican|rebaja)\b/g;
const RECLAMO = new RegExp(
  [
    String.raw`\b(me|nos)\s+(falto|faltaron|faltan|falta)\b[a-z\s]{0,30}\b(pedido|productos?|remito|caja|cajas|unidades?|bulto)\b`,
    String.raw`\b(reclamo|reclamar|queja)\b`,
  ].join("|"),
);
/** "¿Dónde veo mis facturas?", "¿dónde están los remitos?". */
const DONDE_ESTAN_LOS_COMPROBANTES =
  /\bdonde\b[a-z\s]{0,20}\b(facturas|remitos|comprobantes)\b/;
/** Condiciones de envío: las contesta el equipo (o lo que enseñó). */
const CONDICION_DE_ENVIO =
  /\b(hacen|tienen|realizan) envios?\b|\benvian (a|al|hasta)\b|\bllegan (a|al|hasta)\b|\bcosto de(l)? envio\b/;

/**
 * "¿Y de 600?", "¿y el de 20?" después de preguntar por un producto: el mismo
 * producto con lo nuevo (sin los números de antes). Null si no es eso.
 */
export function repreguntaDeProducto(
  texto: string,
  anteriores: readonly string[],
) {
  const nuevo =
    /^y\s+(?:de\s+|el\s+de\s+|del\s+|en\s+|el\s+|la\s+)?(.{1,30})$/.exec(
      texto,
    )?.[1];
  if (!nuevo || !/\d/.test(nuevo)) return null;
  const antes = productoDeLaCharla(anteriores);
  if (!antes) return null;
  const sinNumeros = antes
    .split(" ")
    .filter((p) => !/\d/.test(p) && p !== "x")
    .join(" ");
  return sinNumeros ? `${sinNumeros} ${nuevo}`.trim() : null;
}

const ORDINALES: Record<string, number> = {
  primero: 1,
  primer: 1,
  primera: 1,
  segundo: 2,
  segunda: 2,
  tercero: 3,
  tercer: 3,
  tercera: 3,
};

/**
 * "El de 20", "el segundo", "dame 2 del x10" después de que el asistente le
 * mostró las opciones de un producto ("decime cuál querés"): esa opción, con
 * la cantidad si la dice. Null si no eligió una sola.
 */
export function opcionElegida(
  mensaje: string,
  ultimoDelAsistente: string,
): RenglonPedido | null {
  if (!/decime cual queres/.test(normalizar(ultimoDelAsistente))) return null;
  const opciones = ultimoDelAsistente
    .split("\n")
    .filter((l) => l.trimStart().startsWith("•") && l.includes("$"))
    .map((l) =>
      l
        .replace(/^\s*•\s*/, "")
        .split(" — ")[0]!
        .trim(),
    );
  if (!opciones.length) return null;
  const texto = normalizarConDecimales(mensaje);
  if (texto.split(" ").length > 8) return null;
  const cantidad =
    /\b(?:dame|mandame|agregame|sumame|quiero)?\s*(\d{1,3})\s+(?:del|de|x)\b/.exec(
      texto,
    )?.[1];
  const ordinal = Object.entries(ORDINALES).find(([palabra]) =>
    new RegExp(`\\b${palabra}\\b`).test(texto),
  )?.[1];
  let elegida: string | undefined;
  if (ordinal) elegida = opciones[ordinal - 1];
  else {
    // Los números del mensaje que no son la cantidad ("el de 20", "el x10").
    const numeros = [...texto.matchAll(/\d+(?:[.,]\d+)?/g)]
      .map((m) => m[0])
      .filter((n, i) => !(cantidad && i === 0 && n === cantidad));
    if (!numeros.length) return null;
    const coinciden = opciones.filter((o) => {
      const deLaOpcion = normalizarConDecimales(o).replace(
        /\bx\s+(\d)/g,
        "x$1",
      );
      return numeros.every((n) =>
        new RegExp(`(^|[^\\d.,])${n.replace(".", "\\.")}(?![\\d])`).test(
          deLaOpcion,
        ),
      );
    });
    if (coinciden.length === 1) elegida = coinciden[0];
  }
  if (!elegida) return null;
  return {
    busqueda: normalizarConDecimales(elegida).slice(0, 80),
    cantidad: cantidad
      ? Math.min(Number(cantidad), CANTIDAD_MAXIMA_DEL_CHAT)
      : 1,
  };
}

/** Qué productos tenía el pedido (no sólo cómo va). */
const DETALLE =
  /\b(productos?|que (habia|hay|tenia|tiene|traia|trae|lleva|llevaba|pedi|pedimos|encargue)|detalle|items?|articulos?|renglones|unidades|cuantos|cuantas|medicamentos?|remedios?)\b/;
/** "pedido 41", "pedido n 41", "el nro 41", "#41". */
const NUMERO_DE_PEDIDO =
  /\b(?:pedido|nro|numero|n|no)\s+(?:n\s+|nro\s+|numero\s+|no\s+)?(\d{1,7})\b/;

/** "0001-00000002", "R 0001-00000002", "A 00003-00000012" (en el texto sin normalizar). */
const PUNTO_Y_NUMERO = /(?<!\d)(\d{1,5})\s*-\s*(\d{1,8})(?!\d)/g;
/** "remito 2", "factura n 12", "factura a 12", "comprobante nro 7" (texto normalizado). */
const NUMERO_DEL_DOCUMENTO =
  /\b(?:remito|factura|comprobante)\s+(?:[abc]\s+)?(?:r\s+)?(?:n|nro|numero|no)?\s*(\d{1,8})\b/;

/** "del pedido 40", "pedido n 40" (sólo con la palabra pedido). */
const DEL_PEDIDO = /\bpedido\s+(?:n\s+|nro\s+|numero\s+|no\s+)?(\d{1,7})\b/;

/**
 * Qué remito o factura nombra un texto: el tipo, el número y el pedido. Sin
 * número, `comprobante` queda vacío. Si nombra más de uno distinto, tampoco:
 * no se adivina cuál.
 */
export function delComprobante(
  mensaje: string,
): Pick<Interpretacion, "documento" | "comprobante" | "numero"> {
  const texto = normalizar(mensaje);
  const factura = /\bfacturas?\b/.test(texto);
  const remito = /\bremitos?\b/.test(texto);
  const documento: TipoDeDocumento | undefined =
    factura && !remito ? "factura" : remito && !factura ? "remito" : undefined;
  const conPunto = [...mensaje.matchAll(PUNTO_Y_NUMERO)].map((m) => ({
    punto: Number(m[1]),
    numero: Number(m[2]),
  }));
  const distintos = new Set(conPunto.map((c) => `${c.punto}-${c.numero}`));
  let comprobante: NumeroDeComprobante | undefined =
    distintos.size === 1 ? conPunto[0] : undefined;
  if (!conPunto.length) {
    const solo = NUMERO_DEL_DOCUMENTO.exec(texto)?.[1];
    if (solo && Number(solo) > 0) comprobante = { numero: Number(solo) };
  }
  const pedido = DEL_PEDIDO.exec(texto)?.[1];
  return {
    ...(documento ? { documento } : {}),
    ...(comprobante && comprobante.numero > 0 ? { comprobante } : {}),
    ...(pedido ? { numero: Number(pedido) } : {}),
  };
}

/** Mensajes de la charla en los que se busca de qué comprobante venían hablando. */
const TURNOS_PARA_EL_COMPROBANTE = 4;

/**
 * El remito o la factura de la que venían hablando ("¿me lo pasás en PDF?"):
 * el último que se nombró solo. Si el último mensaje que nombra comprobantes
 * nombra varios (la lista de lo que debe), no se adivina: null.
 */
export function comprobanteDeLaCharla(
  textos: readonly string[],
): Pick<Interpretacion, "documento" | "comprobante" | "numero"> | null {
  for (const texto of textos.slice(-TURNOS_PARA_EL_COMPROBANTE).reverse()) {
    const conPunto = new Set(
      [...texto.matchAll(PUNTO_Y_NUMERO)].map(
        (m) => `${Number(m[1])}-${Number(m[2])}`,
      ),
    );
    if (conPunto.size > 1) return null;
    const nombrado = delComprobante(texto);
    if (nombrado.comprobante) return nombrado;
    if (nombrado.numero !== undefined && DOCUMENTO.test(normalizar(texto)))
      return nombrado;
  }
  return null;
}

/** Una repregunta corta sobre un pedido: "y el 40?", "el 41". */
const REPREGUNTA_DE_PEDIDO = /^(?:y\s+)?(?:el\s+|del\s+|en el\s+)?(\d{1,7})$/;

function delPedido(texto: string): Pick<Interpretacion, "detalle" | "numero"> {
  const numero = NUMERO_DE_PEDIDO.exec(texto)?.[1];
  return {
    ...(DETALLE.test(texto) ? { detalle: true } : {}),
    ...(numero ? { numero: Number(numero) } : {}),
  };
}

/**
 * Qué pregunta la farmacia, sin IA: por palabras. Una respuesta aprendida
 * muy parecida gana; si no, pedido, horario y producto; al final una
 * aprendida más o menos parecida.
 */
export function interpretarPorReglas(
  mensaje: string,
  respuestas: readonly RespuestaAprendida[],
  /** Los mensajes anteriores de la farmacia, del más viejo al más nuevo. */
  anteriores: readonly string[] = [],
  /**
   * Los últimos mensajes de la charla, de cualquiera: "¿me lo pasás en PDF?"
   * después de que el asistente nombró un remito.
   */
  charla: readonly string[] = anteriores,
): Interpretacion {
  const texto = normalizar(mensaje);
  if (!texto) return { intencion: "desconocida" };
  if (PERSONA.test(texto)) return { intencion: "persona" };
  const aprendida = mejorAprendida(mensaje, respuestas, 0.75);
  if (aprendida) return { intencion: "aprendida", respuestaId: aprendida };
  const nombraDocumento = DOCUMENTO.test(texto);
  // "Pasame el remito en PDF" pide el comprobante, aunque diga "pagar".
  if (nombraDocumento && COMO_ARCHIVO.test(texto))
    return { intencion: "comprobante", ...delComprobante(mensaje) };
  if (CUENTA.test(texto)) return { intencion: "cuenta" };
  // "Me llegó vencido un Ibupirac": se cambia con foto y remito; "¿aceptan
  // devoluciones?": la misma política, sin pausar (DRO-40).
  if (LLEGO_MAL.test(texto)) return { intencion: "devolucion", llegoMal: true };
  if (DEVOLUCION.test(texto)) return { intencion: "devolucion" };
  // "Me faltó un producto", "vino de menos": un reclamo lo ve el equipo.
  if (RECLAMO.test(texto)) return { intencion: "persona" };
  // "Mandame lo mismo que la semana pasada", "repetí el pedido 41".
  if (REPETIR.test(texto)) {
    const { numero } = delPedido(texto);
    return { intencion: "repetir", ...(numero ? { numero } : {}) };
  }
  // "¿Me hacen descuento si llevo 100?": antes que el pedido ("100 ...").
  if (POR_CANTIDAD.test(texto)) {
    const busqueda = busquedaDelMensaje(
      texto.replace(SIN_LA_CONDICION, " ").replace(/\s+/g, " ").trim(),
    );
    return {
      intencion: "ofertas",
      porCantidad: true,
      ...(busqueda ? { busqueda } : {}),
    };
  }
  // "¿Dónde veo mis facturas?": dónde están, no uno en particular.
  if (
    DONDE_ESTAN_LOS_COMPROBANTES.test(texto) &&
    !delComprobante(mensaje).comprobante &&
    delComprobante(mensaje).numero === undefined
  )
    return { intencion: "catalogo" };
  if (nombraDocumento) {
    // "¿Y la factura del pedido 41?", "el remito 0001-00000010": con un
    // número también lo está pidiendo.
    const nombrado = delComprobante(mensaje);
    if (
      LO_PIDE.test(texto) ||
      nombrado.comprobante ||
      nombrado.numero !== undefined
    )
      return { intencion: "comprobante", ...nombrado };
  }
  // "¿Me lo pasás en PDF?" justo después de hablar de un remito o una factura.
  const ultimo = charla.length ? normalizar(charla[charla.length - 1]!) : "";
  if (COMO_ARCHIVO.test(texto) && DOCUMENTO.test(ultimo))
    return { intencion: "comprobante" };
  // "Agregame 2 actron mujer y un alplax" (DRO-40): antes que catálogo,
  // que reconoce "carrito".
  const renglones = pedidoDelMensaje(mensaje);
  if (renglones) return { intencion: "pedir", renglones };
  // "El de 20", "el segundo": eligió una de las opciones que le mostró.
  const elegida = opcionElegida(mensaje, charla[charla.length - 1] ?? "");
  if (elegida) return { intencion: "pedir", renglones: [elegida] };
  if (CATALOGO.test(texto)) return { intencion: "catalogo" };
  if (OFERTAS.test(texto)) {
    const busqueda = busquedaDelMensaje(mensaje);
    return { intencion: "ofertas", ...(busqueda ? { busqueda } : {}) };
  }
  // "¿Hacen envíos a Córdoba?": una condición que contesta el equipo o una
  // respuesta enseñada, no el estado de un pedido.
  if (CONDICION_DE_ENVIO.test(texto)) return { intencion: "desconocida" };
  if (PEDIDO.test(texto)) return { intencion: "pedido", ...delPedido(texto) };
  // Venía preguntando por pedidos: "y el 40?" o "qué productos tenía?".
  const previo = anteriores.length
    ? normalizar(anteriores[anteriores.length - 1]!)
    : "";
  if (previo && PEDIDO.test(previo)) {
    const numero = REPREGUNTA_DE_PEDIDO.exec(texto)?.[1];
    if (numero) return { intencion: "pedido", numero: Number(numero) };
    if (DETALLE.test(texto) && !PRODUCTO.test(texto))
      return { intencion: "pedido", ...delPedido(texto), detalle: true };
  }
  if (HORARIO.test(texto)) return { intencion: "horario" };
  // "¿Hay algo más barato?", "¿otras con la misma droga?": del producto que
  // nombra o, si no nombra ninguno, del que venía preguntando.
  if (ALTERNATIVAS.test(texto)) {
    const busqueda =
      productoDelMensaje(mensaje) ?? productoDeLaCharla(anteriores);
    return {
      intencion: "alternativas",
      criterio: MAS_BARATO.test(texto) ? "mas_baratas" : "misma_droga",
      ...(busqueda ? { busqueda } : {}),
    };
  }
  if (SOBRE_EL_MEDICAMENTO.test(texto)) {
    const busqueda =
      productoDelMensaje(mensaje) ?? productoDeLaCharla(anteriores);
    return { intencion: "general", ...(busqueda ? { busqueda } : {}) };
  }
  if (PRODUCTO.test(texto)) {
    const busqueda = busquedaDelMensaje(mensaje);
    if (busqueda) return { intencion: "producto", busqueda };
  }
  // "¿Y de 600?" después de preguntar por el ibuprofeno 400.
  const otraPresentacion = repreguntaDeProducto(texto, anteriores);
  if (otraPresentacion)
    return { intencion: "producto", busqueda: otraPresentacion };
  const palabras = texto.split(" ").length;
  if (SALUDO.test(texto) && palabras <= 4) return { intencion: "saludo" };
  if (GRACIAS.test(texto) && palabras <= 4) return { intencion: "gracias" };
  const parecida = mejorAprendida(mensaje, respuestas, 0.5);
  if (parecida) return { intencion: "aprendida", respuestaId: parecida };
  return { intencion: "desconocida" };
}

/**
 * Si lo que entendieron las reglas no deja dudas y no hace falta gastar el
 * cupo de la IA en entenderlo (con muchas droguerías y farmacias, cada
 * pedido a la IA cuenta):
 * - Saludo o gracias cortos ("hola", "buen día", "gracias!").
 * - Un remito o una factura con su número.
 * - "¿Hay algo más barato que el Amixen?": alternativas de un producto.
 * Pedir una persona no entra: "¿hay alguien?" puede ser otra cosa.
 */
export function sinDudasPorReglas(interpretacion: Interpretacion) {
  switch (interpretacion.intencion) {
    case "saludo":
    case "gracias":
      return true;
    // "Me llegó vencido...": la respuesta es fija (DRO-40).
    case "devolucion":
      return Boolean(interpretacion.llegoMal);
    case "comprobante":
      return (
        interpretacion.comprobante !== undefined ||
        interpretacion.numero !== undefined
      );
    case "alternativas":
      return Boolean(interpretacion.busqueda);
    default:
      return false;
  }
}

/**
 * Los mensajes tomados, agrupados por conversación (en el orden en que
 * llegaron): las conversaciones se contestan a la vez, pero los mensajes de
 * una misma conversación de a uno, para que cada respuesta vea la anterior.
 */
export function tandasPorConversacion(
  tomados: readonly { id: string; chatId: string }[],
): string[][] {
  const porChat = new Map<string, string[]>();
  for (const { id, chatId } of tomados) {
    const tanda = porChat.get(chatId);
    if (tanda) tanda.push(id);
    else porChat.set(chatId, [id]);
  }
  return [...porChat.values()];
}

/**
 * Si el asistente contesta este mensaje. Con "fuera de horario" sólo cuando
 * la droguería no atiende (sin horario cargado, nunca); con "siempre", salvo
 * que alguien del equipo haya escrito hace poco. Pedir una persona lo calla.
 */
export function debeContestar(datos: {
  activo: boolean;
  modo: string;
  fueraDeHorario: boolean;
  pausadoDesde: Date | null;
  ultimoDelEquipo: Date | null;
  ahora: Date;
  /** Cuánto se calla después de que escribe el equipo (0: no se calla). */
  silencioMs?: number;
}) {
  if (!datos.activo) return false;
  if (
    datos.pausadoDesde &&
    datos.ahora.getTime() - datos.pausadoDesde.getTime() < PAUSA_POR_PERSONA_MS
  )
    return false;
  // Si alguien del equipo escribió hace poco, se calla para no pisarlo, en
  // los dos modos (DRO-40: también fuera de horario).
  const elEquipoEscribio =
    datos.ultimoDelEquipo !== null &&
    datos.ahora.getTime() - datos.ultimoDelEquipo.getTime() <
      (datos.silencioMs ?? SILENCIO_SI_EL_EQUIPO_ESCRIBIO_MS);
  if (elEquipoEscribio) return false;
  if (datos.modo === "SIEMPRE") return true;
  return datos.fueraDeHorario;
}

// ── Textos ────────────────────────────────────────────────────────────────

/** "$ 12.345,60" desde centavos en texto (sin pasar por números con coma). */
export function pesos(minor: string) {
  const negativo = minor.startsWith("-");
  const digitos = (negativo ? minor.slice(1) : minor).padStart(3, "0");
  const enteros = digitos
    .slice(0, -2)
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  // Espacio que no corta: "$" y el número quedan en la misma línea.
  return `${negativo ? "-" : ""}$\u00a0${enteros},${digitos.slice(-2)}`;
}

const fechaCorta = (iso: string) =>
  `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/** Los estados como los ve el cliente en Mis pedidos (lib/carrito.ts del catálogo). */
const ESTADOS: Record<string, string> = {
  RECEIVED: "Recibido",
  CONFIRMED: "Confirmado",
  REJECTED: "Rechazado",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

export type PedidoParaElAsistente = {
  /** Para el botón que abre el pedido en Mis pedidos. */
  id?: string;
  number: number | null;
  status: string;
  createdAt: string;
  /** Farmacias no tiene fecha de entrega en los pedidos del catálogo. */
  deliveryDate?: string | null;
  totalMinor: string;
  /** Con puntos apartados, lo que se paga (SISTEMA-216). */
  pagoConPuntos?: { aCobrarMinor: string } | null;
  items?: readonly {
    productName: string;
    quantity: number;
    totalMinor: string;
  }[];
};

const totalDelPedido = (p: PedidoParaElAsistente) =>
  pesos(p.pagoConPuntos?.aCobrarMinor ?? p.totalMinor);

/** Renglones del detalle de un pedido que se muestran en el chat. */
export const RENGLONES_DEL_DETALLE = 10;

const estadoDelPedido = (p: PedidoParaElAsistente) => {
  const llega =
    p.deliveryDate && !["DELIVERED", "CANCELLED", "REJECTED"].includes(p.status)
      ? `, llega el ${fechaCorta(p.deliveryDate)}`
      : "";
  return `${ESTADOS[p.status] ?? p.status}${llega}`;
};

export const nombreDelPedido = (p: PedidoParaElAsistente) =>
  `${p.number ? `N.º ${p.number}` : "Pedido"} del ${fechaCorta(p.createdAt)}`;

/** Qué productos tenía un pedido, con cantidades e importes. */
function textoDelDetalle(p: PedidoParaElAsistente) {
  const items = p.items ?? [];
  if (!items.length)
    return `${nombreDelPedido(p)}: ${estadoDelPedido(p)}. No tiene productos cargados.`;
  const renglones = items
    .slice(0, RENGLONES_DEL_DETALLE)
    .map((i) => `• ${i.quantity} × ${i.productName} — ${pesos(i.totalMinor)}`);
  const resto = items.length - RENGLONES_DEL_DETALLE;
  if (resto > 0)
    renglones.push(
      `y ${resto} ${resto === 1 ? "producto más" : "productos más"} (están en Mis pedidos).`,
    );
  return `${nombreDelPedido(p)} (${estadoDelPedido(p)}):\n${renglones.join("\n")}\nTotal: ${totalDelPedido(p)}${p.pagoConPuntos ? " (con tus puntos)" : ""}`;
}

/**
 * Cómo van los pedidos (los últimos 3) o, si pregunta qué tenía o nombra uno,
 * los productos de ese pedido (el último si no dice cuál).
 */
export function textoDePedidos(
  pedidos: readonly PedidoParaElAsistente[],
  pregunta: Pick<Interpretacion, "detalle" | "numero"> = {},
) {
  if (!pedidos.length)
    return "No vemos pedidos tuyos en el catálogo todavía. Cuando hagas uno, te cuento por acá cómo va.";
  if (pregunta.numero !== undefined) {
    const elegido = pedidos.find((p) => p.number === pregunta.numero);
    return elegido
      ? textoDelDetalle(elegido)
      : `No encontré el pedido N.º ${pregunta.numero} entre tus últimos pedidos. Fijate en Mis pedidos o preguntame por el último.`;
  }
  if (pregunta.detalle) return textoDelDetalle(pedidos[0]!);
  const renglones = pedidos
    .slice(0, 3)
    .map(
      (p) =>
        `• ${nombreDelPedido(p)}: ${estadoDelPedido(p)} (${totalDelPedido(p)})`,
    );
  return `${pedidos.length === 1 ? "Tu último pedido" : "Tus últimos pedidos"}:\n${renglones.join("\n")}\nSi querés saber qué productos tenía uno, preguntame por su número.`;
}

/** El botón de un pedido, si se sabe su id. */
const atajoDelPedido = (p: PedidoParaElAsistente): Atajo[] =>
  p.id
    ? [
        {
          tipo: "pedido",
          orderId: p.id,
          etiqueta: p.number
            ? `Ver el pedido N.º ${p.number}`
            : "Ver el pedido",
        },
      ]
    : [];

/** El pedido del que habla (el que nombra o el último) y Mis pedidos. */
export function atajosDePedidos(
  pedidos: readonly PedidoParaElAsistente[],
  pregunta: Pick<Interpretacion, "detalle" | "numero"> = {},
): Atajo[] {
  const todos: Atajo = { tipo: "pedidos", etiqueta: "Ir a Mis pedidos" };
  if (!pedidos.length) return [];
  const elegido =
    pregunta.numero !== undefined
      ? pedidos.find((p) => p.number === pregunta.numero)
      : pedidos[0];
  return [...(elegido ? atajoDelPedido(elegido) : []), todos];
}

export const ATAJOS_DE_LA_CUENTA: readonly Atajo[] = [
  { tipo: "cuenta", seccion: "cuenta", etiqueta: "Ver mi cuenta corriente" },
  { tipo: "cuenta", seccion: "todos", etiqueta: "Ver todos mis movimientos" },
];

/** El apartado Ofertas (con lo que buscaba) y la ficha de las primeras. */
export function atajosDeOfertas(
  productos: readonly ProductoParaElAsistente[],
  busqueda?: string,
): Atajo[] {
  const conOferta = productos.filter((p) => p.ofertas.length);
  if (!conOferta.length) return [];
  const q = busqueda?.trim().slice(0, LARGO_BUSQUEDA);
  return [
    {
      tipo: "ofertas",
      ...(q ? { q } : {}),
      etiqueta: corto(q ? `Ver ofertas de ${q}` : "Ver todas las ofertas"),
    },
    ...conOferta.slice(0, ATAJOS_POR_MENSAJE - 1).flatMap((p): Atajo[] =>
      p.id
        ? [
            {
              tipo: "producto",
              productId: p.id,
              etiqueta: corto(nombreDeProducto(p)),
            },
          ]
        : [],
    ),
  ];
}

/**
 * Para las dudas de cómo se usa el catálogo: el lugar donde se hace lo que
 * pregunta (el carrito para pedir, Mis pedidos para cancelar...).
 */
export function atajosDelCatalogo(
  mensaje: string,
  hayOfertas: boolean,
): Atajo[] {
  const texto = normalizar(mensaje);
  const atajos: Atajo[] = [];
  if (
    /\b(como (hago|hacer|pido|compro|armo|cargo)|carrito|confirm|minim[oa])/.test(
      texto,
    )
  )
    atajos.push({ tipo: "carrito", etiqueta: "Ir al carrito" });
  if (/\b(cancel|anul|estado|seguimiento|mis pedidos)/.test(texto))
    atajos.push({ tipo: "pedidos", etiqueta: "Ir a Mis pedidos" });
  if (/\b(remito|factura|comprobante|saldo|pago|cuenta)/.test(texto))
    atajos.push(...ATAJOS_DE_LA_CUENTA);
  if (hayOfertas && /\b(oferta|promo|descuento)/.test(texto))
    atajos.push({ tipo: "ofertas", etiqueta: "Ver todas las ofertas" });
  return atajos;
}

/** Al saludar: lo que más se busca. */
export function atajosDelSaludo(hayOfertas: boolean): Atajo[] {
  return [
    ...(hayOfertas
      ? [{ tipo: "ofertas", etiqueta: "Ver las ofertas" } as const]
      : []),
    { tipo: "pedidos", etiqueta: "Mis pedidos" },
    { tipo: "cuenta", seccion: "cuenta", etiqueta: "Mi cuenta" },
  ];
}

/** Lo que usa el asistente de "Mi cuenta" (cuenta-portal.ts). */
export type CuentaParaElAsistente = {
  saldoMinor: string;
  porPagarMinor: string;
  vencidoMinor: string;
  pendientes: readonly {
    comprobante: string;
    pedido: { numero: number } | null;
    /** "YYYY-MM-DD" o null. */
    vence: string | null;
    estado: string;
    dias: number | null;
    saldoMinor: string;
  }[];
};

/** Comprobantes por pagar que se listan en el chat. */
export const COMPROBANTES_EN_EL_CHAT = 10;

const cuandoVence = (c: CuentaParaElAsistente["pendientes"][number]) => {
  if (!c.vence || c.dias === null) return "";
  if (c.dias < 0)
    return ` · venció el ${fechaCorta(c.vence)} (hace ${-c.dias} ${c.dias === -1 ? "día" : "días"})`;
  if (c.dias === 0) return " · vence hoy";
  if (c.dias === 1) return " · vence mañana";
  return ` · vence el ${fechaCorta(c.vence)}`;
};

/**
 * Lo que la farmacia tiene por pagar, comprobante por comprobante, con los
 * mismos números que "Mi cuenta". Lo vencido primero (ya vienen ordenados por
 * vencimiento).
 */
export function textoDeCuenta(cuenta: CuentaParaElAsistente) {
  const pendientes = cuenta.pendientes.filter((c) => BigInt(c.saldoMinor) > 0n);
  if (!pendientes.length) {
    const saldo = BigInt(cuenta.saldoMinor);
    return saldo < 0n
      ? `No tenés nada por pagar. Tenés ${pesos((-saldo).toString())} a favor.`
      : "No tenés nada por pagar: tu cuenta está al día.";
  }
  const vencido = BigInt(cuenta.vencidoMinor);
  const cantidad =
    pendientes.length === 1
      ? "1 comprobante"
      : `${pendientes.length} comprobantes`;
  const encabezado = `Tenés ${pesos(cuenta.porPagarMinor)} por pagar en ${cantidad}${vencido > 0n ? ` (${pesos(cuenta.vencidoMinor)} vencido)` : ""}:`;
  const renglones = pendientes.slice(0, COMPROBANTES_EN_EL_CHAT).map((c) => {
    const pedido = c.pedido ? ` (pedido N.º ${c.pedido.numero})` : "";
    return `• ${c.comprobante}${pedido} — ${pesos(c.saldoMinor)}${cuandoVence(c)}`;
  });
  const resto = pendientes.length - COMPROBANTES_EN_EL_CHAT;
  if (resto > 0)
    renglones.push(
      `y ${resto} ${resto === 1 ? "comprobante más" : "comprobantes más"}.`,
    );
  return `${encabezado}\n${renglones.join("\n")}\nLos comprobantes de tus compras, para ver o imprimir, están en Mi cuenta.`;
}

/** Un comprobante de la farmacia que el asistente puede pasar. */
export type ComprobanteParaElAsistente = {
  saleId: string;
  /** "YYYY-MM-DD" (la fecha más nueva entre el remito y la factura). */
  fecha: string;
  remito: { punto: number; numero: number; anulado: boolean } | null;
  /** "Factura A 00003-00000012". */
  factura: { nombre: string; punto: number; numero: number } | null;
  pedidoNumero: number | null;
};

/** Un renglón de un remito (su foto fija), para decir qué tenía. */
export type RenglonDelComprobante = {
  productId: string | null;
  descripcion: string;
  presentacion: string | null;
  cantidad: number;
  importeMinor: string;
};

/** "¿Qué tenía el remito 0001-00000002?", "el detalle de la factura". */
export const pideElContenido = (mensaje: string) =>
  DETALLE.test(normalizar(mensaje));

const RENGLONES_DEL_COMPROBANTE = 15;

/**
 * Qué tenía un remito o una factura: un renglón por producto (el remito
 * tiene uno por lote; se juntan) con su cantidad y su importe, y el total.
 */
export function textoDelContenido(
  nombre: string,
  renglones: readonly RenglonDelComprobante[],
  totalMinor: string,
) {
  const porProducto = new Map<
    string,
    { texto: string; cantidad: number; importe: bigint }
  >();
  for (const r of renglones) {
    // La descripción a veces ya trae la presentación: no repetirla.
    const texto =
      r.presentacion &&
      !normalizar(r.descripcion).includes(normalizar(r.presentacion))
        ? `${r.descripcion} ${r.presentacion}`.trim()
        : r.descripcion.trim();
    const clave = r.productId ?? texto;
    const previo = porProducto.get(clave);
    if (previo) {
      previo.cantidad += r.cantidad;
      previo.importe += BigInt(r.importeMinor);
    } else
      porProducto.set(clave, {
        texto,
        cantidad: r.cantidad,
        importe: BigInt(r.importeMinor),
      });
  }
  const productos = [...porProducto.values()];
  if (!productos.length) return `El ${nombre} no tiene productos.`;
  const lineas = productos
    .slice(0, RENGLONES_DEL_COMPROBANTE)
    .map(
      (p) => `• ${p.cantidad} × ${p.texto} — ${pesos(p.importe.toString())}`,
    );
  const mas =
    productos.length > lineas.length
      ? `\ny ${productos.length - lineas.length} productos más (están todos en el comprobante).`
      : "";
  return `El ${nombre} tenía:\n${lineas.join("\n")}${mas}\nTotal: ${pesos(totalMinor)}.`;
}

/** Lo que el asistente le pasa a la farmacia: un botón que abre el comprobante. */
export type DocumentoDelChat = {
  saleId: string;
  tipo: TipoDeDocumento;
  /** "Remito R 0001-00000002" o "Factura A 00003-00000012". */
  nombre: string;
};

/**
 * Un botón debajo del mensaje del asistente que lleva a la farmacia directo
 * a lo que buscaba en el catálogo, sin buscarlo por todos lados (DRO-39).
 * Lo arma el sistema, nunca la IA: sólo con ids y búsquedas reales.
 */
export type Atajo =
  | {
      tipo: "documento";
      saleId: string;
      documento: TipoDeDocumento;
      etiqueta: string;
    }
  /** El catálogo con esa búsqueda ("ibuprofeno 400"). */
  | { tipo: "busqueda"; q: string; etiqueta: string }
  /** La ficha de un producto, desde donde se agrega al carrito. */
  | { tipo: "producto"; productId: string; etiqueta: string }
  | { tipo: "ofertas"; q?: string; etiqueta: string }
  | { tipo: "pedido"; orderId: string; etiqueta: string }
  | { tipo: "pedidos"; etiqueta: string }
  | { tipo: "cuenta"; seccion: "cuenta" | "todos"; etiqueta: string }
  | { tipo: "carrito"; etiqueta: string }
  /**
   * Suma estos productos al carrito de la farmacia (DRO-40). La farmacia lo
   * toca: el asistente nunca agrega solo. Nombre, presentación y precio son
   * los que vio; el precio que vale lo calcula la API en el carrito.
   */
  | { tipo: "agregar"; renglones: RenglonParaElCarrito[]; etiqueta: string };

export type RenglonParaElCarrito = {
  productId: string;
  cantidad: number;
  name: string;
  presentation: string | null;
  priceMinor: string | null;
  hasImage: boolean;
  imageVersion: string | null;
};

/** Productos como mucho en un pedido por chat. */
export const RENGLONES_POR_PEDIDO = 10;
/** Productos como mucho de una lista mandada en un archivo. */
export const RENGLONES_DEL_ARCHIVO = 40;
/** Unidades como mucho de un producto (lo mismo que deja el carrito). */
export const CANTIDAD_MAXIMA_DEL_CHAT = 999;

export type TipoDeAtajo = Atajo["tipo"];

/** Botones como mucho por mensaje: más, y ya no son un atajo. */
export const ATAJOS_POR_MENSAJE = 4;
const LARGO_ETIQUETA = 60;
const LARGO_BUSQUEDA = 80;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const atajoDelDocumento = (d: DocumentoDelChat): Atajo => ({
  tipo: "documento",
  saleId: d.saleId,
  documento: d.tipo,
  etiqueta: d.nombre,
});

/** El comprobante que abre alguno de los botones, si hay. */
export function documentoDeLosAtajos(
  atajos: readonly Atajo[],
): DocumentoDelChat | null {
  const atajo = atajos.find((a) => a.tipo === "documento");
  return atajo?.tipo === "documento"
    ? { saleId: atajo.saleId, tipo: atajo.documento, nombre: atajo.etiqueta }
    : null;
}

const textoCorto = (valor: unknown, largo: number) =>
  typeof valor === "string" && valor.trim()
    ? valor.trim().slice(0, largo)
    : null;
const uuidValido = (valor: unknown) =>
  typeof valor === "string" && UUID.test(valor) ? valor : null;

/** Un atajo bien formado, o null (lo guardado viene de una columna JSON). */
function atajoValido(crudo: unknown): Atajo | null {
  if (!crudo || typeof crudo !== "object") return null;
  const a = crudo as Record<string, unknown>;
  const etiqueta = textoCorto(a.etiqueta, LARGO_ETIQUETA);
  if (!etiqueta) return null;
  switch (a.tipo) {
    case "documento": {
      const saleId = uuidValido(a.saleId);
      return saleId && (a.documento === "factura" || a.documento === "interno")
        ? { tipo: "documento", saleId, documento: a.documento, etiqueta }
        : null;
    }
    case "busqueda": {
      const q = textoCorto(a.q, LARGO_BUSQUEDA);
      return q ? { tipo: "busqueda", q, etiqueta } : null;
    }
    case "producto": {
      const productId = uuidValido(a.productId);
      return productId ? { tipo: "producto", productId, etiqueta } : null;
    }
    case "ofertas": {
      const q = textoCorto(a.q, LARGO_BUSQUEDA);
      return { tipo: "ofertas", ...(q ? { q } : {}), etiqueta };
    }
    case "pedido": {
      const orderId = uuidValido(a.orderId);
      return orderId ? { tipo: "pedido", orderId, etiqueta } : null;
    }
    case "pedidos":
      return { tipo: "pedidos", etiqueta };
    case "cuenta":
      return a.seccion === "cuenta" || a.seccion === "todos"
        ? { tipo: "cuenta", seccion: a.seccion, etiqueta }
        : null;
    case "carrito":
      return { tipo: "carrito", etiqueta };
    case "agregar": {
      if (!Array.isArray(a.renglones)) return null;
      const renglones = a.renglones
        .slice(0, RENGLONES_DEL_ARCHIVO)
        .map(renglonParaElCarritoValido);
      return renglones.length && renglones.every(Boolean)
        ? {
            tipo: "agregar",
            renglones: renglones as RenglonParaElCarrito[],
            etiqueta,
          }
        : null;
    }
    default:
      return null;
  }
}

function renglonParaElCarritoValido(
  crudo: unknown,
): RenglonParaElCarrito | null {
  if (!crudo || typeof crudo !== "object") return null;
  const r = crudo as Record<string, unknown>;
  const productId = uuidValido(r.productId);
  const name = textoCorto(r.name, 200);
  const cantidad = Number(r.cantidad);
  if (
    !productId ||
    !name ||
    !Number.isInteger(cantidad) ||
    cantidad < 1 ||
    cantidad > CANTIDAD_MAXIMA_DEL_CHAT
  )
    return null;
  const priceMinor =
    typeof r.priceMinor === "string" && /^\d{1,15}$/.test(r.priceMinor)
      ? r.priceMinor
      : null;
  return {
    productId,
    cantidad,
    name,
    presentation: textoCorto(r.presentation, 120),
    priceMinor,
    hasImage: r.hasImage === true,
    imageVersion: textoCorto(r.imageVersion, 40),
  };
}

/**
 * Los atajos que se pueden guardar y mostrar: bien formados, sin repetidos
 * (el mismo destino dos veces) y como mucho ATAJOS_POR_MENSAJE.
 */
export function atajosValidos(crudos: unknown): Atajo[] {
  if (!Array.isArray(crudos)) return [];
  const vistos = new Set<string>();
  const atajos: Atajo[] = [];
  for (const crudo of crudos) {
    const atajo = atajoValido(crudo);
    if (!atajo) continue;
    // El mismo destino con otra etiqueta es el mismo botón.
    const clave = JSON.stringify({ ...atajo, etiqueta: "" });
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    atajos.push(atajo);
    if (atajos.length >= ATAJOS_POR_MENSAJE) break;
  }
  return atajos;
}

/** Cómo se lo cuenta a la IA: qué botones van debajo de su mensaje. */
export function atajosParaLaIa(atajos: readonly Atajo[]) {
  if (!atajos.length) return "No va ningún botón debajo de tu mensaje.";
  return `Debajo de tu mensaje van estos botones (los pone el sistema): ${atajos
    .map((a) => `«${a.etiqueta}»`)
    .join(
      ", ",
    )}. Podés invitarla a tocarlos, sin escribir direcciones ni links.`;
}

const coincide = (
  doc: { punto: number; numero: number } | null,
  buscado: NumeroDeComprobante,
) =>
  Boolean(
    doc &&
    doc.numero === buscado.numero &&
    (buscado.punto === undefined || doc.punto === buscado.punto),
  );

/** El nombre dentro de una oración: «el comprobante interno de…». */
const enFrase = (nombre: string) =>
  nombre.startsWith("Comprobante") ? `c${nombre.slice(1)}` : nombre;

const nombreDelInterno = (c: ComprobanteParaElAsistente) =>
  `Comprobante interno de tu compra del ${fechaCorta(c.fecha)}`;

/**
 * Qué comprobante quiere el cliente y qué le contesta el asistente: el botón
 * para abrirlo (con la hoja se imprime o se guarda en PDF), o por qué no.
 * `comprobantes` viene del más nuevo al más viejo.
 *
 * Farmacias (SISTEMA-135) no emite remitos: cada compra tiene su comprobante
 * interno y, si se facturó en ARCA, su factura. Si pide un remito o un ticket,
 * se le pasa el comprobante de la compra.
 */
export function respuestaDeComprobante(
  comprobantes: readonly ComprobanteParaElAsistente[],
  pregunta: Pick<Interpretacion, "documento" | "comprobante" | "numero">,
): { texto: string; resuelto: boolean; documento: DocumentoDelChat | null } {
  const { documento: pide, comprobante: buscado, numero: pedido } = pregunta;
  const comoPdf =
    "Abrilo con el botón y tocá «Imprimir o guardar PDF» para descargarlo.";
  const enMiCuenta =
    "Los comprobantes de todas tus compras están en Mi cuenta.";
  if (!comprobantes.length)
    return {
      texto:
        "Todavía no tenés compras con nosotros. Cuando tengas, vas a ver sus comprobantes en Mi cuenta y te los paso por acá.",
      resuelto: true,
      documento: null,
    };

  let candidatos = comprobantes;
  let porQue = "";
  const elQuePide = pide === "factura" ? "la factura" : "el comprobante";
  if (buscado) {
    // Farmacias sólo numera las facturas de ARCA.
    candidatos = comprobantes.filter((c) => coincide(c.factura, buscado));
    const numero = buscado.punto
      ? `${String(buscado.punto).padStart(5, "0")}-${String(buscado.numero).padStart(8, "0")}`
      : `N.º ${buscado.numero}`;
    porQue = `la factura ${numero}`;
  } else if (pedido !== undefined) {
    candidatos = comprobantes.filter((c) => c.pedidoNumero === pedido);
    porQue = `${elQuePide} del pedido N.º ${pedido}`;
  } else if (pide === "factura") {
    candidatos = comprobantes.filter((c) => c.factura);
    // "La última factura" sin ninguna factura: se lo dice y le pasa el
    // comprobante de la última compra (es lo que va a querer).
    const ultima = comprobantes[0]!;
    if (!candidatos.length) {
      const nombre = nombreDelInterno(ultima);
      return {
        texto: `Tus compras no tienen factura electrónica. Te paso el ${enFrase(nombre)}: ${comoPdf.charAt(0).toLowerCase()}${comoPdf.slice(1)} Si necesitás factura, le paso la consulta al equipo y te responden por este chat.`,
        resuelto: false,
        documento: { saleId: ultima.saleId, tipo: "interno", nombre },
      };
    }
  }
  const elegido = candidatos[0];
  if (!elegido)
    return {
      texto: `No encontré ${porQue} entre tus compras. ${enMiCuenta} Si no lo ves ahí, le paso la consulta al equipo y te responden por este chat.`,
      resuelto: false,
      documento: null,
    };

  // Qué abre el botón: la factura si la tiene; si no, el comprobante interno.
  const tipo: TipoDeDocumento = elegido.factura ? "factura" : "interno";
  const nombre = elegido.factura
    ? elegido.factura.nombre
    : nombreDelInterno(elegido);
  const documento = { saleId: elegido.saleId, tipo, nombre };
  const delPedido = elegido.pedidoNumero
    ? ` (pedido N.º ${elegido.pedidoNumero})`
    : "";
  const sinRemitos =
    pide === "remito"
      ? " No emitimos remitos: cada compra tiene su comprobante."
      : "";
  // Pidió la factura de una compra que no se facturó.
  if (pide === "factura" && tipo === "interno")
    return {
      texto: `Esa compra${delPedido} no tiene factura electrónica. Te paso el ${enFrase(nombre)}: ${comoPdf.charAt(0).toLowerCase()}${comoPdf.slice(1)} Si necesitás factura, le paso la consulta al equipo y te responden por este chat.`,
      resuelto: false,
      documento,
    };
  const encabezado =
    buscado || pedido !== undefined
      ? `Acá tenés ${tipo === "factura" ? "la" : "el"} ${enFrase(nombre)}${delPedido}.`
      : `Tu última compra${pide === "factura" ? " facturada" : ""} tiene ${tipo === "factura" ? "la" : "el"} ${enFrase(nombre)}${delPedido}.`;
  return {
    texto: `${encabezado}${sinRemitos} ${comoPdf}${buscado || pedido !== undefined ? "" : ` Si buscabas otro, decime cuál. ${enMiCuenta}`}`,
    resuelto: true,
    documento,
  };
}

export type OfertaParaElAsistente = {
  /** El tipo de la oferta ("TIERED" es la escalonada). */
  tipo?: string;
  label?: string;
  detalle?: readonly string[];
  /** Precio por unidad con la oferta, si es por unidad. */
  precioOfertaMinor?: string | null;
  hasta?: Date | string | null;
};

export type ProductoParaElAsistente = {
  /** Para el botón que abre su ficha. */
  id?: string;
  name: string;
  presentation: string | null;
  priceMinor: string | null;
  inStock: boolean;
  stock?: string;
  laboratorio?: string | null;
  /** PVP de referencia (en farmacia el catálogo no lo manda: no se muestra). */
  pvpMinor?: string | null;
  ficha?: {
    droga?: string | null;
    concentracion?: string | null;
    forma?: string | null;
    categoria?: string | null;
    /** Condición de venta: bajo receta o venta libre. */
    bajoReceta?: boolean;
    /** Código de barras. */
    codigo?: string | null;
  };
  ofertas: readonly OfertaParaElAsistente[];
};

/** Productos que se listan en una respuesta. */
export const PRODUCTOS_EN_EL_CHAT = 5;

const NIVELES: Record<string, string> = {
  BAJO: "stock bajo",
  MEDIO: "stock medio",
  ALTO: "stock alto",
  SIN: "sin stock",
};

const isoDe = (fecha: Date | string) =>
  typeof fecha === "string" ? fecha : fecha.toISOString();

/** "20% de descuento ($ 987,60 c/u con la oferta, hasta el 31/12)". */
function textoDeOferta(o: OfertaParaElAsistente) {
  const que = o.detalle?.length ? o.detalle.join(", ") : (o.label ?? "");
  const extras = [
    o.precioOfertaMinor
      ? `${pesos(o.precioOfertaMinor)} c/u con la oferta`
      : "",
    o.hasta ? `hasta el ${fechaCorta(isoDe(o.hasta))}` : "",
  ].filter(Boolean);
  return `${que}${extras.length ? ` (${extras.join(", ")})` : ""}`.trim();
}

/** "Ibupirac 400 x 20 comp.", sin repetir la presentación si ya está en el nombre. */
export function nombreDeProducto(
  p: Pick<ProductoParaElAsistente, "name" | "presentation">,
) {
  const presentacion = p.presentation?.trim();
  return presentacion && !normalizar(p.name).includes(normalizar(presentacion))
    ? `${p.name} ${presentacion}`
    : p.name;
}

function renglonDeProducto(p: ProductoParaElAsistente) {
  const nombre = nombreDeProducto(p);
  const laboratorio =
    p.laboratorio && !nombre.toLowerCase().includes(p.laboratorio.toLowerCase())
      ? ` (${p.laboratorio})`
      : "";
  const precio = p.priceMinor ? ` — ${pesos(p.priceMinor)}` : "";
  const stock = p.stock
    ? (NIVELES[p.stock] ?? (p.inStock ? "con stock" : "sin stock"))
    : p.inStock
      ? "con stock"
      : "sin stock";
  const oferta = p.ofertas[0];
  const conOferta = oferta
    ? textoDeOferta(oferta)
      ? ` · oferta: ${textoDeOferta(oferta)}`
      : " · en oferta"
    : "";
  return `• ${nombre}${laboratorio}${precio} · ${stock}${conOferta}`;
}

/**
 * Un medicamento que la droguería no tiene, según la base de medicamentos
 * ("¿necesita receta el Amoxidal?" sin Amoxidal en el catálogo): su droga,
 * su condición de venta y para qué es (acción terapéutica).
 */
export type FichaDeLaBase = {
  nombre: string;
  droga: string;
  condiciones: string[];
  accion: string | null;
};

const masComun = (valores: readonly string[]) => {
  const cuenta = new Map<string, number>();
  for (const v of valores) if (v) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  return [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};

/** "AMOXIDAL" → "Amoxidal". */
const comoNombre = (texto: string) =>
  texto.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (l) => l.toUpperCase());

/**
 * La ficha de una marca en la base de medicamentos: la droga más común entre
 * sus presentaciones (las combinadas, como "Ibupirac Flex", tienen otra) y,
 * de las de esa droga, las condiciones de venta y la acción terapéutica.
 */
export function fichaDeLaBase(
  marca: string,
  presentaciones: readonly {
    activeIngredient: string;
    saleCondition: string;
    therapeuticAction: string;
  }[],
): FichaDeLaBase | null {
  const droga = masComun(presentaciones.map((p) => p.activeIngredient.trim()));
  if (!droga) return null;
  const deLaDroga = presentaciones.filter(
    (p) => p.activeIngredient.trim() === droga,
  );
  return {
    nombre: comoNombre(marca),
    droga: droga.toLowerCase(),
    condiciones: [
      ...new Set(
        deLaDroga
          .map((p) => p.saleCondition.trim().toLowerCase())
          .filter(Boolean),
      ),
    ],
    accion: masComun(deLaDroga.map((p) => p.therapeuticAction.trim())),
  };
}

/**
 * Lo que la base de medicamentos dice de un producto que no está en el
 * catálogo, y lo que la droguería tiene con la misma droga.
 */
export function textoDeLaBase(
  ficha: FichaDeLaBase,
  conLaDroga: readonly ProductoParaElAsistente[],
  total: number,
) {
  const condicion = ficha.condiciones.length
    ? ficha.condiciones.length === 1
      ? `es de ${ficha.condiciones[0]}`
      : `según la presentación es de ${ficha.condiciones.join(" o ")}`
    : null;
  const que = [
    `es ${ficha.droga}${ficha.accion ? ` (${ficha.accion.toLowerCase()})` : ""}`,
    condicion,
  ]
    .filter(Boolean)
    .join(" y ");
  const intro = `No tenemos ${ficha.nombre} en el catálogo. Según la base de medicamentos, ${ficha.nombre} ${que}.`;
  if (!conLaDroga.length)
    return `${intro}\n\nPor ahora tampoco tenemos otro con ${ficha.droga}.`;
  return `${intro}\n\n${textoDeProductos(
    ficha.droga,
    conLaDroga,
    total,
  ).replace(/^Encontré esto:/, `Con ${ficha.droga} tenemos:`)}`;
}

export function textoDeProductos(
  busqueda: string,
  productos: readonly ProductoParaElAsistente[],
  total: number,
) {
  if (!productos.length)
    return `No encontré «${busqueda}» en el catálogo. Probá con otro nombre o con la droga; si querés, alguien del equipo lo revisa.`;
  const renglones = productos
    .slice(0, PRODUCTOS_EN_EL_CHAT)
    .map(renglonDeProducto);
  const mas =
    total > renglones.length
      ? `\nHay ${total - renglones.length} más: los ves todos con el botón de abajo.`
      : "";
  return `Encontré esto:\n${renglones.join("\n")}${mas}`;
}

/**
 * Si la farmacia pregunta por un producto en particular: el único que
 * encontró la búsqueda, o el que se llama exactamente como lo escribió
 * ("ibupirac 400 x 20"). Null si hay varios para elegir.
 */
export function productoPuntual<P extends ProductoParaElAsistente>(
  busqueda: string,
  productos: readonly P[],
  total: number,
): P | null {
  if (total === 1 && productos.length === 1) return productos[0]!;
  const buscado = normalizar(busqueda);
  if (!buscado) return null;
  const iguales = productos.filter(
    (p) =>
      normalizar(nombreDeProducto(p)) === buscado ||
      normalizar(p.name) === buscado,
  );
  return iguales.length === 1 ? iguales[0]! : null;
}

const PREGUNTA_RECETA = /\b(receta|recetad[oa]|venta libre)\b/;
const PREGUNTA_DROGA =
  /\b(que droga|principio activo|que contiene|composicion|de que es)\b/;

/**
 * Lo que la ficha contesta de una duda sobre el medicamento, para ponerlo
 * primero (antes de la lista): si es bajo receta o qué droga tiene. Null si
 * pregunta otra cosa (para qué sirve: eso lo contesta la IA o el equipo).
 */
export function respuestaDeLaFicha(
  mensaje: string,
  de: string,
  productos: readonly ProductoParaElAsistente[],
) {
  const texto = normalizar(mensaje);
  const lista = productos.slice(0, PRODUCTOS_EN_EL_CHAT);
  if (!lista.length) return null;
  if (PREGUNTA_RECETA.test(texto)) {
    const conDato = lista.filter((p) => p.ficha?.bajoReceta !== undefined);
    if (!conDato.length) return null;
    const bajoReceta = conDato.filter((p) => p.ficha!.bajoReceta);
    const libres = conDato.filter((p) => !p.ficha!.bajoReceta);
    if (!libres.length)
      return `Sí, ${lista.length === 1 ? `${nombreDeProducto(lista[0]!)} es` : `${de} es`} de venta bajo receta.`;
    if (!bajoReceta.length)
      return `No, ${lista.length === 1 ? `${nombreDeProducto(lista[0]!)} figura` : `${de} figura`} como venta libre.`;
    return `Depende de la presentación: ${bajoReceta.map(nombreDeProducto).join(", ")} ${bajoReceta.length === 1 ? "es" : "son"} bajo receta, y ${libres.map(nombreDeProducto).join(", ")} ${libres.length === 1 ? "figura" : "figuran"} como venta libre.`;
  }
  if (PREGUNTA_DROGA.test(texto)) {
    const drogas = [
      ...new Set(
        lista
          .map((p) => p.ficha?.droga?.trim())
          .filter((d): d is string => Boolean(d)),
      ),
    ];
    if (drogas.length !== 1) return null;
    return `${lista.length === 1 ? nombreDeProducto(lista[0]!) : de} tiene ${drogas[0]}.`;
  }
  return null;
}

/** Todo lo que se sabe de un producto, para cuando pregunta por uno solo. */
export function textoDeUnProducto(p: ProductoParaElAsistente) {
  const nombre = nombreDeProducto(p);
  const laboratorio =
    p.laboratorio && !nombre.toLowerCase().includes(p.laboratorio.toLowerCase())
      ? ` (${p.laboratorio})`
      : "";
  const stock = p.stock
    ? (NIVELES[p.stock] ?? (p.inStock ? "con stock" : "sin stock"))
    : p.inStock
      ? "con stock"
      : "sin stock";
  const droga = [p.ficha?.droga, p.ficha?.concentracion, p.ficha?.forma]
    .filter(Boolean)
    .join(" · ");
  const renglones = [
    p.priceMinor
      ? `• Precio: ${pesos(p.priceMinor)}${p.pvpMinor ? ` (PVP de referencia ${pesos(p.pvpMinor)})` : ""}`
      : "",
    `• Stock: ${stock}`,
    ...p.ofertas.map((o) =>
      textoDeOferta(o) ? `• Oferta: ${textoDeOferta(o)}` : "• En oferta",
    ),
    droga ? `• Droga: ${droga}` : "",
    p.ficha?.bajoReceta === undefined
      ? ""
      : `• ${p.ficha.bajoReceta ? "Venta bajo receta" : "Venta libre"}`,
    p.ficha?.categoria ? `• Categoría: ${p.ficha.categoria}` : "",
    p.ficha?.codigo ? `• Código: ${p.ficha.codigo}` : "",
  ].filter(Boolean);
  return `${nombre}${laboratorio}:\n${renglones.join("\n")}`;
}

/**
 * Qué buscar para ofrecer otro en lugar de un producto: su droga (la
 * búsqueda trae todas las dosis y formas; después se filtra). Null si la
 * ficha no tiene la droga.
 */
export function busquedaDeEquivalentes(p: ProductoParaElAsistente) {
  const droga = p.ficha?.droga?.trim();
  return droga ? droga.slice(0, LARGO_BUSQUEDA) : null;
}

/** Los otros que sirven en su lugar (misma droga, dosis y forma) con stock. */
export function textoDeEquivalentes(
  pedido: ProductoParaElAsistente,
  equivalentes: readonly ProductoParaElAsistente[],
) {
  const conStock = equivalentes.filter((e) => e.inStock).slice(0, 3);
  if (!conStock.length) return "";
  return `Con la misma droga, dosis y forma que ${nombreDeProducto(pedido)}, tenemos:\n${conStock.map(renglonDeProducto).join("\n")}`;
}

/** Alternativas que se listan en una respuesta. */
export const ALTERNATIVAS_EN_EL_CHAT = 5;

const igual = (a?: string | null, b?: string | null) =>
  Boolean(a && b && normalizar(a) === normalizar(b));

/** Si tiene esa droga (como está cargada en la ficha). */
export const conLaDroga = (p: ProductoParaElAsistente, droga: string) =>
  igual(p.ficha?.droga, droga);

/**
 * La forma para comparar: comprimidos y cápsulas son lo mismo (sólidos por
 * boca); un jarabe o una crema, no. Vacío si no se reconoce.
 */
function grupoDeForma(p: ProductoParaElAsistente) {
  const forma = formaDePresentacion(
    `${p.ficha?.forma ?? ""} ${p.presentation ?? ""} ${p.name}`,
  );
  return /Cápsulas|Comprimidos/.test(forma) ? "oral sólido" : forma;
}

/**
 * Segundos componentes que suelen estar en el nombre aunque la ficha diga
 * sólo la droga principal ("AMOXICILINA CLAVULANICO" con droga
 * "amoxicilina"): con uno distinto, no es la misma droga.
 */
const OTROS_COMPONENTES =
  /\b(clavulanico|clavulanato|sulbactam|pseudoefedrina|fenilefrina|cafeina|codeina|tramadol|paracetamol|ibuprofeno|diclofenac|hidroclorotiazida|clorfeniramina|loratadina|dexametasona|betametasona)\b/g;
export function otroComponente(p: ProductoParaElAsistente) {
  const droga = normalizar(p.ficha?.droga ?? "");
  return [
    ...normalizar(`${p.name} ${p.presentation ?? ""}`).matchAll(
      OTROS_COMPONENTES,
    ),
  ]
    .map((c) => c[1]!)
    .filter((c) => !droga.includes(c))
    .sort()
    .join(" ");
}

/** La dosis: la de la ficha o, si no está cargada, la del nombre. */
function dosisDelProducto(p: ProductoParaElAsistente) {
  return p.ficha?.concentracion
    ? dosisDe(p.ficha.concentracion, "")
    : dosisDe(p.name, p.presentation ?? "");
}

/** "500 mg", "875/125 mg", o null si no se sabe. */
function textoDeDosis(p: ProductoParaElAsistente) {
  if (p.ficha?.concentracion) return p.ficha.concentracion;
  const dosis = dosisDelProducto(p);
  return dosis?.unidad ? `${dosis.valores.join("/")} ${dosis.unidad}` : null;
}

/**
 * Si `p` sirve en lugar de `referencia`: misma droga, misma forma y misma
 * dosis ("sin dato" si a alguno le falta la dosis: no se adivina).
 */
export function comoAlternativa(
  referencia: ProductoParaElAsistente,
  p: ProductoParaElAsistente,
): "igual" | "otra dosis" | "otra forma" | "otra droga" | "sin dato" {
  if (!referencia.ficha?.droga || !conLaDroga(p, referencia.ficha.droga))
    return "otra droga";
  if (otroComponente(referencia) !== otroComponente(p)) return "otra droga";
  const forma = grupoDeForma(referencia);
  const suya = grupoDeForma(p);
  if (forma && suya && forma !== suya) return "otra forma";
  const dosis = compararDosis(
    dosisDelProducto(referencia),
    dosisDelProducto(p),
    false,
  );
  return dosis === "igual"
    ? "igual"
    : dosis === "distinta"
      ? "otra dosis"
      : "sin dato";
}

/**
 * Precio por unidad del envase (comprimido, cápsula, sobre...), para comparar
 * un x 10 con un x 20. Null si no tiene precio o no se pueden contar las
 * unidades (un jarabe, una crema).
 */
export function precioPorUnidad(p: ProductoParaElAsistente): bigint | null {
  if (!p.priceMinor) return null;
  const unidades = unidadesDe(p.presentation?.trim() || p.name);
  if (!unidades || unidades <= 1) return null;
  const total = BigInt(p.priceMinor);
  return (total + BigInt(unidades) / 2n) / BigInt(unidades);
}

/** Con qué se compara el precio: por unidad si las dos se cuentan; si no, el envase. */
function masBarato(
  p: ProductoParaElAsistente,
  referencia: ProductoParaElAsistente,
) {
  if (!p.priceMinor || !referencia.priceMinor) return false;
  const deP = precioPorUnidad(p);
  const deLaReferencia = precioPorUnidad(referencia);
  return deP !== null && deLaReferencia !== null
    ? deP < deLaReferencia
    : BigInt(p.priceMinor) < BigInt(referencia.priceMinor);
}

/**
 * Para ordenar de más barato a más caro (los sin precio, al final): por
 * unidad si todos se pueden contar; si no (hay un jarabe), por envase, para
 * no comparar una unidad con un frasco.
 */
/**
 * "¿Algo más barato que el Amixen?" cuando la marca tiene varias
 * presentaciones: se compara con la más barata de las simples (sin
 * clavulánico ni otro componente). Así todo lo que se ofrece es más barato
 * que cualquier Amixen, y de la misma dosis y forma.
 */
export function referenciaDeLaMarca(
  presentaciones: readonly ProductoParaElAsistente[],
  /**
   * La droga de la marca: una presentación con otra ("Amoxidal Respiratorio",
   * con ambroxol) no sirve para comparar.
   */
  droga?: string,
): ProductoParaElAsistente | null {
  const simples = presentaciones.filter(
    (p) =>
      p.ficha?.droga &&
      (!droga || normalizar(p.ficha.droga) === normalizar(droga)) &&
      p.priceMinor &&
      !otroComponente(p),
  );
  return [...simples].sort(porPrecio(simples))[0] ?? null;
}

function porPrecio(lista: readonly ProductoParaElAsistente[]) {
  const porUnidad = lista.every((p) => precioPorUnidad(p) !== null);
  const clave = (p: ProductoParaElAsistente) =>
    porUnidad ? precioPorUnidad(p) : p.priceMinor ? BigInt(p.priceMinor) : null;
  return (a: ProductoParaElAsistente, b: ProductoParaElAsistente) => {
    const x = clave(a);
    const y = clave(b);
    if (x === null || y === null) return x === null ? (y === null ? 0 : 1) : -1;
    return x < y ? -1 : x > y ? 1 : 0;
  };
}

/** El renglón de una alternativa: el de siempre y, si se cuenta, por unidad. */
function renglonDeAlternativa(p: ProductoParaElAsistente) {
  const unidad = precioPorUnidad(p);
  return `${renglonDeProducto(p)}${unidad !== null ? ` · ${pesos(unidad.toString())} por unidad` : ""}`;
}

/**
 * Otros productos en lugar del que pide:
 * - Con un producto de referencia: los de su droga, su forma y su dosis; si
 *   no hay ninguno así, los de su droga y forma con otra dosis o sin la dosis
 *   escrita (con un aviso).
 * - Sin referencia (una marca o una droga): los candidatos de esa droga.
 * Más baratas, si lo pide; primero los que tienen stock y de más barato a más
 * caro. La farmacia decide si le sirven.
 */
export function alternativasDe(datos: {
  /** De qué pidió alternativas, como se lo nombra en la respuesta. */
  de: string;
  /** El producto puntual por el que pidió. */
  referencia: ProductoParaElAsistente | null;
  /** Sin referencia: la droga que tienen que tener (null: cualquiera). */
  droga: string | null;
  candidatos: readonly ProductoParaElAsistente[];
  criterio: CriterioDeAlternativas;
}): { texto: string; elegidos: ProductoParaElAsistente[] } {
  const { referencia, criterio, de } = datos;
  const droga = referencia?.ficha?.droga ?? datos.droga;
  const otros = datos.candidatos.filter(
    (p) => !referencia?.id || p.id !== referencia.id,
  );
  let posibles: ProductoParaElAsistente[];
  let aConfirmar = false;
  if (referencia) {
    const comparados = otros.map((p) => ({
      p,
      como: comoAlternativa(referencia, p),
    }));
    posibles = comparados.filter((c) => c.como === "igual").map((c) => c.p);
    if (!posibles.length) {
      posibles = comparados
        .filter((c) => c.como === "otra dosis" || c.como === "sin dato")
        .map((c) => c.p);
      aConfirmar = posibles.length > 0;
    }
  } else {
    posibles = droga ? otros.filter((p) => conLaDroga(p, droga)) : otros;
  }
  const precio = porPrecio(posibles);
  const ordenados = [...posibles].sort(
    (a, b) => Number(b.inStock) - Number(a.inStock) || precio(a, b),
  );
  const dosis = referencia ? textoDeDosis(referencia) : null;
  const queDroga = droga
    ? referencia && !aConfirmar
      ? `${droga}${dosis ? ` ${dosis}` : ""} en la misma forma`
      : droga
    : "";
  const unidadDeLaReferencia = referencia ? precioPorUnidad(referencia) : null;
  const precioDeLaReferencia = referencia?.priceMinor
    ? ` (${pesos(referencia.priceMinor)}${unidadDeLaReferencia !== null ? `, ${pesos(unidadDeLaReferencia.toString())} por unidad` : ""})`
    : "";
  if (!ordenados.length)
    return {
      texto: droga
        ? `No tenemos otro producto con ${referencia ? `${droga}${dosis ? ` ${dosis}` : ""} en la misma forma que ${de}` : droga} en el catálogo.`
        : `No encontré alternativas de «${de}» en el catálogo.`,
      elegidos: [],
    };
  const lista = (productos: readonly ProductoParaElAsistente[]) =>
    productos
      .slice(0, ALTERNATIVAS_EN_EL_CHAT)
      .map(renglonDeAlternativa)
      .join("\n");
  const aclaracion = aConfirmar
    ? `\nOjo: tienen ${droga}, pero no la misma dosis que ${de} (o no la tienen escrita): confirmá la concentración antes de cambiar.`
    : "";
  if (criterio === "mas_baratas") {
    const baratos = referencia
      ? ordenados.filter((p) => masBarato(p, referencia))
      : ordenados;
    const deMasBaratoACaro = [...baratos].sort(porPrecio(baratos));
    if (!deMasBaratoACaro.length)
      return {
        texto: `No tenemos una opción más barata que ${de}${precioDeLaReferencia}${queDroga ? ` con ${queDroga}` : ""}. Las otras que hay:\n${lista(ordenados)}${aclaracion}`,
        elegidos: ordenados.slice(0, ALTERNATIVAS_EN_EL_CHAT),
      };
    return {
      texto: `${referencia ? `Más baratas que ${de}${precioDeLaReferencia}` : `Lo más barato de «${de}»`}${queDroga ? `, con ${queDroga}` : ""}:\n${lista(deMasBaratoACaro)}${aclaracion}`,
      elegidos: deMasBaratoACaro.slice(0, ALTERNATIVAS_EN_EL_CHAT),
    };
  }
  return {
    texto: `${referencia ? `Con ${queDroga}, además de ${de}${precioDeLaReferencia}, tenemos` : queDroga ? `Con ${queDroga} (como ${de}) tenemos` : `Opciones de «${de}»`}:\n${lista(ordenados)}${aclaracion}`,
    elegidos: ordenados.slice(0, ALTERNATIVAS_EN_EL_CHAT),
  };
}

const corto = (etiqueta: string) =>
  etiqueta.length > LARGO_ETIQUETA
    ? `${etiqueta.slice(0, LARGO_ETIQUETA - 1).trimEnd()}…`
    : etiqueta;

/**
 * Los botones de una búsqueda de productos: la ficha del que pidió si es uno
 * solo; si son varios, el catálogo con esa búsqueda y la ficha de los
 * primeros, para agregarlos al carrito sin buscarlos.
 */
export function atajosDeProductos(
  busqueda: string,
  productos: readonly ProductoParaElAsistente[],
  total: number,
  puntual: ProductoParaElAsistente | null,
): Atajo[] {
  const ficha = (p: ProductoParaElAsistente, etiqueta: string): Atajo[] =>
    p.id
      ? [{ tipo: "producto", productId: p.id, etiqueta: corto(etiqueta) }]
      : [];
  if (puntual) return ficha(puntual, "Ver la ficha y agregar al carrito");
  if (!productos.length) return [];
  const q = busqueda.trim().slice(0, LARGO_BUSQUEDA);
  return [
    {
      tipo: "busqueda",
      q,
      etiqueta: corto(
        total > 1
          ? `Ver los ${total} resultados de ${q}`
          : `Ver ${q} en el catálogo`,
      ),
    },
    ...productos
      .slice(0, ATAJOS_POR_MENSAJE - 1)
      .flatMap((p) => ficha(p, nombreDeProducto(p))),
  ];
}

/**
 * Lo que la IA puede usar además del renglón de cada producto: droga,
 * concentración, forma y el PVP de referencia. Nunca unidades de stock.
 */
export function fichasDeProductos(
  productos: readonly ProductoParaElAsistente[],
) {
  return productos
    .slice(0, PRODUCTOS_EN_EL_CHAT)
    .map((p) => {
      const ficha = [
        p.ficha?.droga ? `droga: ${p.ficha.droga}` : "",
        p.ficha?.concentracion ? `concentración: ${p.ficha.concentracion}` : "",
        p.ficha?.forma ? `forma: ${p.ficha.forma}` : "",
        p.ficha?.categoria ? `categoría: ${p.ficha.categoria}` : "",
        p.ficha?.bajoReceta === undefined
          ? ""
          : p.ficha.bajoReceta
            ? "venta bajo receta"
            : "venta libre",
        p.pvpMinor
          ? `PVP de referencia (precio sugerido al público): ${pesos(p.pvpMinor)}`
          : "",
      ].filter(Boolean);
      return ficha.length ? `- ${p.name}: ${ficha.join("; ")}` : "";
    })
    .filter(Boolean)
    .join("\n");
}

/** Los productos en oferta (de lo que busca, o los primeros del apartado). */
/** Las ofertas que dependen de cuánto se lleva: escalonadas, NxM, la N.ª unidad. */
const OFERTAS_POR_CANTIDAD = new Set([
  "TIERED",
  "BUY_X_PAY_Y",
  "NTH_UNIT_PERCENT",
]);

export const esPorCantidad = (o: OfertaParaElAsistente) =>
  OFERTAS_POR_CANTIDAD.has(o.tipo ?? "");

/**
 * "¿Me hacen descuento si llevo 100?" (DRO-40): los productos con ofertas
 * escalonadas o por cantidad, sólo con esas ofertas.
 */
export function textoDeOfertasPorCantidad(
  productos: readonly ProductoParaElAsistente[],
  busqueda?: string,
) {
  const conEscalon = productos
    .map((p) => ({ ...p, ofertas: p.ofertas.filter(esPorCantidad) }))
    .filter((p) => p.ofertas.length);
  if (!conEscalon.length)
    return busqueda
      ? `Ahora «${busqueda}» no tiene descuento por cantidad cargado en el catálogo.`
      : "Ahora no hay descuentos por cantidad cargados en el catálogo.";
  const renglones = conEscalon
    .slice(0, PRODUCTOS_EN_EL_CHAT)
    .map(renglonDeProducto);
  const mas =
    conEscalon.length > renglones.length
      ? `\nHay ${conEscalon.length - renglones.length} más en el apartado Ofertas del catálogo.`
      : "";
  return `Descuentos por cantidad${busqueda ? ` de «${busqueda}»` : ""} (el precio baja solo en el carrito al llegar a la cantidad):\n${renglones.join("\n")}${mas}`;
}

export function textoDeOfertas(
  productos: readonly ProductoParaElAsistente[],
  total: number,
  busqueda?: string,
) {
  const conOferta = productos.filter((p) => p.ofertas.length);
  if (!conOferta.length)
    return busqueda
      ? `Ahora no hay ofertas de «${busqueda}». Las vigentes están en el apartado Ofertas del catálogo.`
      : "Ahora no hay ofertas vigentes.";
  const renglones = conOferta
    .slice(0, PRODUCTOS_EN_EL_CHAT)
    .map(renglonDeProducto);
  const mas =
    total > renglones.length
      ? `\nHay ${total - renglones.length} más en el apartado Ofertas del catálogo.`
      : "";
  return `${busqueda ? `Ofertas de «${busqueda}»` : "Algunas ofertas vigentes"}:\n${renglones.join("\n")}${mas}`;
}

/** Lo que dice la ficha del cliente en la farmacia (SISTEMA-135, de DRO-40). */
export type FichaDeLaFarmacia = {
  creditEnabled: boolean;
  creditLimitMinor: string | null;
  accountTermDays: number | null;
};

/**
 * Las condiciones del cliente, para que el asistente conteste "¿a cuántos
 * días tengo?" o "¿cuál es mi límite?" sin que se lo enseñen. Sólo lo que
 * está cargado en su ficha (farmacias no carga reparto ni remitos).
 */
export function textoDeLaFicha(f: FichaDeLaFarmacia) {
  const limite = f.creditLimitMinor ? BigInt(f.creditLimitMinor) : 0n;
  const cuenta = f.creditEnabled
    ? [
        "Cuenta corriente habilitada",
        f.accountTermDays
          ? `plazo de pago de ${f.accountTermDays} días`
          : "sin plazo de pago cargado",
        limite > 0n
          ? `límite de crédito de ${pesos(limite.toString())}`
          : "sin límite de crédito cargado",
      ].join(", ") + "."
    : "Cuenta corriente no habilitada (no compra a cuenta).";
  return cuenta;
}

/**
 * Lo que la IA sabe para cualquier pregunta: quién es quién, qué día y hora
 * es, si se está atendiendo, el horario, cómo funciona el catálogo y las
 * condiciones de la farmacia.
 */
export function datosGenerales(datos: {
  drogueria: string;
  farmacia: string;
  usuario: string;
  /** "YYYY-MM-DD", día 0-6 y minuto del día, en hora de Argentina. */
  momento: { fecha: string; dia: number; minuto: number };
  /** El aviso de fuera de horario, o null si se atiende (o no hay horario). */
  avisoFueraDeHorario: string | null;
  hayHorario: boolean;
  horario: string;
  catalogo: string;
  /** Las condiciones de la farmacia en su ficha (textoDeLaFicha). */
  ficha?: string;
}) {
  const { fecha, dia, minuto } = datos.momento;
  const hora = `${Math.floor(minuto / 60)}:${String(minuto % 60).padStart(2, "0")}`;
  const ahora = `${NOMBRES_DIA[dia]} ${fechaCorta(fecha)}, ${hora} (hora de Argentina)`;
  const atencion = !datos.hayHorario
    ? "No hay horario de atención cargado."
    : datos.avisoFueraDeHorario
      ? `Ahora no se está atendiendo. ${datos.avisoFueraDeHorario}`
      : "Ahora se está atendiendo.";
  return [
    `Farmacia: ${datos.drogueria}. Cliente: ${datos.farmacia}. Escribe: ${datos.usuario}.`,
    `Ahora es ${ahora}. ${atencion}`,
    `Horario de atención: ${datos.horario}`,
    `Cómo funciona el catálogo:\n${datos.catalogo}`,
    ...(datos.ficha ? [`Ficha del cliente: ${datos.ficha}`] : []),
    "El asistente puede contar cómo van los pedidos y qué tenían, la cuenta corriente (saldo y comprobantes por pagar), stock, precio y la ficha de los productos (droga, presentación, condición de venta), otros con la misma droga si uno no tiene stock, ofertas, el horario, cómo usar el catálogo y las condiciones del cliente (cuenta corriente, plazo, límite). Arma pedidos: el cliente escribe la lista o la manda en Excel, CSV, TXT o PDF, y el asistente le deja un botón para sumarla al carrito; también repite un pedido anterior («lo mismo que la semana pasada»). Descuentos por cantidad: son las ofertas escalonadas cargadas en el catálogo («Llevando N o más»), el precio baja solo en el carrito. Producto vencido o en mal estado: el cliente manda por este chat una foto del producto y una del comprobante de la compra, y el equipo lo revisa. Debajo de sus mensajes deja botones de atajo: el catálogo con lo que se buscó, la ficha de un producto (desde ahí se agrega al carrito), las ofertas, un pedido, Mi cuenta, el carrito o el comprobante o la factura de una compra (desde ahí se imprime o se guarda en PDF). No manda archivos. Lo demás lo resuelve el equipo de la farmacia por este mismo chat.",
  ].join("\n");
}

/**
 * De la guía del catálogo, sólo lo que pregunta (el mínimo, cancelar, cómo
 * pedir...). Si no se reconoce, la guía entera.
 */
export function parteDelCatalogo(guia: string, mensaje: string) {
  const texto = normalizar(mensaje);
  const temas: [RegExp, RegExp][] = [
    [/\bminim[oa]\b/, /mínimo/i],
    [/\b(cancel|anul)/, /cancelar/i],
    [
      /\b(como (hago|hacer|pido|compro|armo|cargo)|carrito|confirm)/,
      /^Para pedir/,
    ],
    [/\b(remito|factura|comprobante|saldo|pago)/, /^En Mi cuenta/],
    [/\bfavorit/, /favoritos/],
    [/\b(oferta|promo|descuento)/, /Ofertas/],
    [/\b(stock|semaforo)/, /semáforo/],
    [/\b(estado|seguimiento|mis pedidos)/, /^En Mis pedidos/],
  ];
  const renglones = guia.split("\n");
  const elegidos = renglones.filter((renglon) =>
    temas.some(
      ([pregunta, respuesta]) =>
        pregunta.test(texto) && respuesta.test(renglon),
    ),
  );
  return elegidos.length ? elegidos.join("\n") : guia;
}

/** Cómo se usa el catálogo, con las condiciones reales de esta farmacia. */
export function textoDelCatalogo(datos: {
  minimoMinor: string | null;
  /** El mínimo vale sólo para el envío a domicilio (retirando no). */
  minimoSoloEnvio: boolean;
  productosHabilitado: boolean;
  semaforoHabilitado: boolean;
}) {
  const minimo = datos.minimoMinor
    ? datos.minimoSoloEnvio
      ? `Pedido mínimo para el envío a domicilio: ${pesos(datos.minimoMinor)} (retirando en la farmacia no hay mínimo).`
      : `Pedido mínimo: ${pesos(datos.minimoMinor)}.`
    : "No hay pedido mínimo.";
  return [
    "Para pedir: buscás los productos en el catálogo, los agregás al carrito y confirmás el pedido desde el carrito.",
    minimo,
    "En Mis pedidos ves cada pedido con su estado y sus productos. Un pedido se puede cancelar desde ahí mientras esté Recibido; una vez confirmado, ya no.",
    "En Mi cuenta ves el saldo, lo que tenés por pagar y cuándo vence, tus pagos, y podés ver o imprimir el comprobante y la factura de cada compra.",
    "Las ofertas vigentes están en el apartado Ofertas.",
    datos.semaforoHabilitado
      ? "El stock se ve con un semáforo: alto, medio, bajo o sin stock."
      : "",
    datos.productosHabilitado
      ? "En la lista de Productos podés marcar favoritos para encontrarlos rápido."
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const NOMBRES_DIA = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];
const hora = (h: string) => `${Number(h.slice(0, 2))}:${h.slice(3)}`;
const franjasEnTexto = (franjas: readonly { from: string; to: string }[]) =>
  [...franjas]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((f) => `de ${hora(f.from)} a ${hora(f.to)}`)
    .join(" y ");

/** "Lunes a viernes de 8:00 a 17:00. Sábado de 9:00 a 13:00." */
export function textoDeHorario(
  horario: readonly FranjaHorario[],
  especiales: readonly DiaEspecial[],
  hoy: string,
) {
  if (!horario.length)
    return "No tenemos el horario cargado en el chat. Te responde alguien del equipo apenas pueda.";
  // De lunes a domingo, juntando los días seguidos con el mismo horario.
  const orden = [1, 2, 3, 4, 5, 6, 0];
  const grupos: { desde: number; hasta: number; texto: string }[] = [];
  for (const dia of orden) {
    const delDia = horario.filter((f) => f.day === dia);
    if (!delDia.length) continue;
    const texto = franjasEnTexto(delDia);
    const ultimo = grupos[grupos.length - 1];
    if (
      ultimo &&
      ultimo.texto === texto &&
      orden.indexOf(ultimo.hasta) === orden.indexOf(dia) - 1
    )
      ultimo.hasta = dia;
    else grupos.push({ desde: dia, hasta: dia, texto });
  }
  const semana = grupos
    .map((g) => {
      const dias =
        g.desde === g.hasta
          ? NOMBRES_DIA[g.desde]!
          : `${NOMBRES_DIA[g.desde]} a ${NOMBRES_DIA[g.hasta]}`;
      return `${dias.charAt(0).toUpperCase()}${dias.slice(1)} ${g.texto}.`;
    })
    .join(" ");
  const hasta = sumarDias(hoy, 14);
  const proximos = especiales
    .filter((d) => d.date >= hoy && d.date <= hasta)
    .slice(0, 3)
    .map((d) => {
      const motivo = d.name ? ` (${d.name})` : "";
      return d.mode === "cerrado"
        ? `el ${fechaCorta(d.date)} no atendemos${motivo}`
        : `el ${fechaCorta(d.date)} atendemos ${franjasEnTexto(d.hours)}${motivo}`;
    });
  return proximos.length
    ? `${semana} Atención: ${proximos.join("; ")}.`
    : semana;
}

export const textos = {
  saludo: (drogueria: string) =>
    `¡Hola! Soy el asistente de ${drogueria}. Te busco productos (stock, precio, ofertas y su ficha), te cuento cómo van tus pedidos y tu cuenta, te paso los comprobantes de tus compras y te armo el pedido (escribime la lista o mandámela en Excel, PDF o TXT), siempre con un botón para ir directo. ¿Qué necesitás?`,
  gracias: "¡De nada! Cualquier cosa, escribinos por acá.",
  archivoIlegible: (nombre: string) =>
    `No pude leer «${nombre}». Mandame la lista en Excel (.xlsx), CSV, TXT o un PDF con texto (no escaneado), un producto por renglón con su cantidad; si querés, alguien del equipo lo revisa.`,
  archivoSinLista: (nombre: string) =>
    `No encontré productos en «${nombre}». Mandame la lista con un producto por renglón y su cantidad (por ejemplo: «Actron 600 x10 | 2»), en Excel, CSV, TXT o PDF; si querés, alguien del equipo lo revisa.`,
  persona: "Listo, le aviso al equipo. Te responde una persona apenas pueda.",
  /**
   * Pregunta por su deuda o su saldo y no tiene cuenta corriente
   * (SISTEMA-137): no debe nada, paga cada compra en el momento.
   */
  sinCuentaCorriente: (drogueria: string) =>
    `No tenés cuenta corriente en ${drogueria}, así que no tenés deuda ni saldo pendiente: cada compra se paga en el momento. Si querés abrir una, preguntale al equipo.`,
  /**
   * Le llegó algo vencido o en mal estado (de DRO-40). En farmacia no se
   * promete el cambio (SISTEMA-135): lo revisa el equipo. Una farmacia con
   * otra política la carga como respuesta enseñada, que gana.
   */
  devolucionLlegoMal:
    "Uh, disculpá. Mandanos por este chat una foto del producto y una foto del comprobante de la compra, y el equipo lo revisa. Ya les aviso para que lo vean.",
  /** Pregunta cómo se devuelve (de DRO-40). */
  devolucionPolitica:
    "Si un producto te llega vencido o en mal estado, mandanos por este chat una foto del producto y una foto del comprobante de la compra, y el equipo lo revisa.",
  sinPedidoParaRepetir:
    "Todavía no tenés pedidos hechos por el catálogo para repetir. Escribime la lista de lo que necesitás y te la armo.",
  pedidoParaRepetirNoEsta: (numero: number) =>
    `No encontré el pedido N.º ${numero} entre tus últimos pedidos. Fijate el número en Mis pedidos o escribime la lista y te la armo.`,
  deQueProducto:
    "¿De qué producto? Decime el nombre o la droga (por ejemplo «ibuprofeno 400») y te cuento.",
  desconocida:
    "No estoy seguro de entenderte. Ya le pasé tu mensaje al equipo y te responden apenas puedan. Si es por un pedido, un producto o el horario, preguntame y te digo al momento.",
};
