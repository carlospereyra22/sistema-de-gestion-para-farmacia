import type { Rubro } from "@gestion/contracts";
import { instruccionesDelRubro } from "../organizations/modulos";
import { z } from "zod";

import {
  CANTIDAD_MAXIMA_DEL_CHAT,
  RENGLONES_POR_PEDIDO,
  type Interpretacion,
  type NumeroDeComprobante,
  type RespuestaAprendida,
} from "./catalogo-chat-asistente";

/**
 * IA opcional del asistente del chat (DRO-39), en dos pasos:
 *
 * 1. **Entiende** qué pregunta la farmacia (pedido, cuenta, producto,
 *    ofertas, horario, cómo se usa el catálogo, una respuesta aprendida...),
 *    con la charla de antes para entender las repreguntas.
 * 2. **Redacta** la respuesta con naturalidad a partir de los datos que junta
 *    el sistema (los mismos que la farmacia ve en el catálogo). Antes de
 *    mandarla se controla que cada número que escribió (precios, importes,
 *    fechas, números de pedido) esté en esos datos: si inventó alguno, va la
 *    respuesta que arma el sistema.
 *
 * Usa el formato de chat compatible con OpenAI, que aceptan los servicios con
 * capa gratuita (Groq, Google AI Studio, OpenRouter) y Ollama en la propia
 * máquina. Sin `CHAT_IA_URL` no se usa: el asistente sigue con sus reglas.
 *
 * - `CHAT_IA_URL`: dirección base, por ejemplo `https://api.groq.com/openai/v1`
 *   o `http://localhost:11434/v1` (Ollama).
 * - `CHAT_IA_MODELO`: el modelo, por ejemplo `openai/gpt-oss-120b` (Groq).
 * - `CHAT_IA_CLAVE`: la clave del servicio (Ollama no la pide). Es un secreto:
 *   va en el entorno del servidor, nunca en el repo.
 * - `CHAT_IA_MODELO_ENTENDER`: otro modelo, más liviano, para entender (por
 *   defecto el mismo). En Groq cada modelo tiene su propio tope por minuto.
 * - `CHAT_IA_RAZONAMIENTO`: `low`, `medium` o `high` para los modelos que
 *   razonan (`reasoning_effort`); `low` gasta muchos menos tokens. `no`: que
 *   no razone (`thinking: disabled`, DeepSeek en tryflama, DRO-40): contesta
 *   en 3 segundos en vez de 12, y entiende igual para este chat.
 * - `CHAT_IA_REDACTAR=off`: la IA sólo entiende y el texto lo arma el sistema.
 */

import {
  enCadena,
  MINIMO_PARA_PEDIR_MS,
  numeroSinRespaldo,
  pedirJson,
  type ConfiguracionIa,
  type MensajeIa,
  type ServicioIa,
} from "../ia/ia-cadena";

// La cadena de servicios vive en ../ia/ia-cadena.ts desde DRO-46 (la comparte
// el asistente de la gestión); se re-exporta para no cambiar los imports.
export {
  cadenaDeModelos,
  configuracionIa,
  esperaDelServicio,
  IaLimitada,
  libreDelServicio,
  numeroSinRespaldo,
  numerosRespaldados,
  olvidarTopes,
  PLAZO_DE_LA_IA_MS,
  PLAZO_DEL_CHAT_MS,
  type ConfiguracionIa,
  type ServicioIa,
} from "../ia/ia-cadena";

const RESPUESTAS_EN_EL_PEDIDO = 60;
/** Lo que entra en un mensaje del chat (catalogo-chat-reglas.ts). */
const LARGO_DEL_MENSAJE = 1000;

/** Un mensaje de la charla, para que la IA entienda el contexto. */
export type Turno = {
  quien: "farmacia" | "asistente" | "equipo";
  texto: string;
};

/**
 * La última pregunta del cliente que nadie contestó (SISTEMA-137): la charla
 * termina en mensajes suyos, sin respuesta del asistente ni del equipo (por
 * ejemplo, la mandó con el asistente apagado). Si después sólo saluda, se
 * contesta esa pregunta con sus datos y no que la IA la conteste a ciegas.
 */
export function preguntaSinContestar(
  historial: readonly Turno[],
): string | null {
  const ultimo = historial.at(-1);
  return ultimo?.quien === "farmacia" && ultimo.texto.trim()
    ? ultimo.texto
    : null;
}

const INTENCIONES = [
  "persona",
  "pedido",
  "cuenta",
  "comprobante",
  "producto",
  "alternativas",
  "pedir",
  "repetir",
  "devolucion",
  "ofertas",
  "general",
  "horario",
  "catalogo",
  "saludo",
  "gracias",
  "aprendida",
  "desconocida",
] as const;

const Salida = z.object({
  intencion: z.enum(INTENCIONES),
  busqueda: z.string().max(200).nullish(),
  respuestaId: z.string().max(60).nullish(),
  detalle: z.boolean().nullish(),
  numero: z.union([z.number(), z.string()]).nullish(),
  documento: z.string().max(20).nullish(),
  comprobante: z.union([z.number(), z.string().max(40)]).nullish(),
  criterio: z.string().max(20).nullish(),
  renglones: z
    .array(
      z.object({
        busqueda: z.string().max(200).nullish(),
        cantidad: z.union([z.number(), z.string().max(10)]).nullish(),
      }),
    )
    .max(30)
    .nullish(),
});

/** "0001-00000002", "R 0001-00000002", "2" o 2: el remito o la factura que nombra. */
function numeroDeComprobante(
  valor: string | number | null | undefined,
): NumeroDeComprobante | undefined {
  if (valor === null || valor === undefined) return undefined;
  const texto = String(valor);
  const conPunto = /(\d{1,5})\s*-\s*(\d{1,8})/.exec(texto);
  if (conPunto)
    return Number(conPunto[2]) > 0
      ? { punto: Number(conPunto[1]), numero: Number(conPunto[2]) }
      : undefined;
  const solo = /^\D*(\d{1,8})\D*$/.exec(texto);
  return solo && Number(solo[1]) > 0 ? { numero: Number(solo[1]) } : undefined;
}

const Redactada = z.union([
  z.object({
    respuesta: z.string().min(1).max(4000),
    resuelto: z.boolean(),
  }),
  // Texto directo, sin JSON (el reintento sin el modo JSON).
  z
    .object({ texto: z.string().min(1).max(4000) })
    .transform(({ texto }) => ({ respuesta: texto, resuelto: null })),
]);

/**
 * A la farmacia se le habla de vos: a veces el modelo se va al "usted" en el
 * aviso de que la consulta pasa al equipo.
 */
function deVos(texto: string) {
  return texto
    .replace(
      /\b([Ll])e (respondemos|contestamos|avisamos|escribimos)\b/g,
      (_, l: string, verbo: string) => `${l === "L" ? "T" : "t"}e ${verbo}`,
    )
    .replace(/\b([Ll])e paso la consulta\b/g, (_, l: string) =>
      l === "L" ? "Paso la consulta" : "paso la consulta",
    );
}

const NOMBRE_DE: Record<Turno["quien"], string> = {
  farmacia: "Cliente",
  asistente: "Asistente",
  equipo: "Equipo de la farmacia",
};

const charla = (historial: readonly Turno[]) =>
  historial
    .map(
      (t) =>
        `${NOMBRE_DE[t.quien]}: ${t.texto.replace(/\s+/g, " ").slice(0, 500)}`,
    )
    .join("\n");

// ── 1. Entender ───────────────────────────────────────────────────────────

function instruccionesParaEntender(respuestas: readonly RespuestaAprendida[]) {
  const lista = respuestas
    .slice(0, RESPUESTAS_EN_EL_PEDIDO)
    .map((r) => `- ${r.id}: ${r.question.replace(/\s+/g, " ")}`)
    .join("\n");
  return [
    "Sos el clasificador del chat del catálogo online de una farmacia argentina (vende medicamentos y productos de farmacia al público). Del otro lado escribe un cliente con usuario del catálogo.",
    "Decidís qué pregunta el ÚLTIMO mensaje del cliente. No contestás: sólo clasificás.",
    "Respondé SOLO un objeto JSON con: intencion, busqueda (o null), respuestaId (o null), detalle (true o false), numero (o null), documento (o null), comprobante (o null), criterio (o null) y renglones (o null).",
    'Las palabras mal escritas se leen por lo que quieren decir y nunca van en busqueda: "albun ibuprofeno" es "algún ibuprofeno" → busqueda "ibuprofeno"; "tenes stok de actron" → busqueda "actron".',
    "Valores de intencion:",
    '- "persona": pide EXPLÍCITAMENTE hablar con una persona o con alguien del equipo, o hace un reclamo que no es de mercadería en mal estado (falta algo, vino de menos o de más, un error en un comprobante o en un precio). Una pregunta sobre políticas o condiciones ("¿aceptan devoluciones?", "¿hacen factura?") NO es persona: es aprendida si una pregunta frecuente la contesta, o desconocida.',
    '- "cuenta": su cuenta corriente: saldo, cuánto debe, qué compras le faltan pagar, qué está vencido o cuándo vence, sus pagos.',
    '- "comprobante": pide el comprobante, el ticket o la factura de una compra, o quiere verlo, imprimirlo, descargarlo, una copia o el PDF ("pasame la factura en PDF", "¿me mandás el comprobante del pedido 40?", "¿dónde veo la factura 00003-00000012?", "¿me lo pasás en PDF?" después de hablar de una factura, "¿y el ticket de mi última compra?"). La farmacia no emite remitos: si pide un remito, también es comprobante. Preguntar por el comprobante o la factura de un pedido es comprobante, no pedido; "¿qué tenía la factura 00003-00000012?" también es comprobante (con ese número). documento: "factura" si pide la factura, "remito" si dice remito, o null. comprobante: el número de la factura tal cual lo escribió o como se nombró en la charla ("00003-00000012"), o null. numero: el número de pedido si lo nombra.',
    '- "pedido": sus pedidos: cómo van, cuándo llegan, qué tenían. detalle: true si quiere saber qué productos o cantidades tenía (no sólo cómo va). numero: el número de pedido si lo nombra.',
    '- "producto": busca un producto o quiere saber de uno: si hay, stock, precio, presentación, laboratorio, código, o "pasame info de…" / "¿qué tienen de…?" (también un laboratorio o una droga). busqueda: lo que busca, tan específico como lo escribió (marca, droga, concentración, presentación o laboratorio), sin palabras de más. "¿tienen ibuprofeno de 400?" → "ibuprofeno 400"; "pasame todo del Ibupirac 400 x 20" → "ibupirac 400 x 20"; "¿cuánto sale el actron?" → "actron"; "¿qué tienen de Bagó?" → "bago".',
    '- "alternativas": quiere otro producto en lugar de uno: más barato, de otra marca o laboratorio, genérico, equivalente, con la misma droga, o "¿con qué lo reemplazo?". busqueda: el producto o la droga del que pide alternativas (si no lo nombra, el del que venían hablando en la charla, con el nombre completo como apareció). criterio: "mas_baratas" si pide que sean más baratas o económicas; si no, "misma_droga". "¿me pasás alternativas más baratas?" después de hablar del Actron 600 → alternativas, busqueda "actron 600", criterio "mas_baratas"; "¿qué otras marcas de amoxicilina 500 tienen?" → alternativas, busqueda "amoxicilina 500", criterio "misma_droga".',
    '- "pedir": quiere que le sumen productos al carrito o encarga productos para su pedido: "agregame 2 actron mujer y un alplax", "quiero 3 ibupirac 400 y 2 amoxidal 500", una lista de productos con cantidades, "cargame lo mismo de 600" después de hablar del de 400. renglones: un objeto por producto, {"busqueda": el producto tan específico como lo escribió (sin las palabras del pedido), "cantidad": el número de unidades (1 si no lo dice)}. Si el asistente le mostró opciones de un producto del pedido ("De «actron 600» hay varias opciones, decime cuál querés") y contesta cuál ("el de 20", "el x10", "el segundo", "dame 2 del de 10"), es pedir con busqueda el nombre completo de esa opción tal como aparece en la lista y la cantidad que dice ahora o, si no la dice, la que había pedido. La presentación va como la escribió ("actron 600 x10", "actron 600mg"). Preguntar si hay o cuánto sale es producto, no pedir; "¿cómo agrego al carrito?" es catalogo.',
    '- "repetir": quiere repetir un pedido que ya hizo: "mandame lo mismo que la semana pasada", "repetime el último pedido", "lo de siempre", "repetí el pedido 41", "cargame otra vez el pedido anterior". numero: el número de pedido si lo nombra; si no, null. Si nombra productos nuevos ("lo mismo de 600", "agregame 2 más de ibupirac") es pedir, no repetir.',
    '- "devolucion": le llegó un producto vencido, roto, dañado o equivocado, o pregunta cómo se devuelve o se cambia algo vencido o en mal estado ("¿aceptan devoluciones?", "¿cómo hago para cambiar un vencido?"). detalle: true si cuenta que le pasó ("me llegó vencido un ibupirac", "vino roto el frasco"); false si sólo pregunta cómo es. Ojo: «¿tengo algo vencido?», «¿qué tengo vencido?» o «¿qué me vence?» sin nombrar un producto preguntan por compras a cuenta vencidas: es cuenta, no devolucion.',
    '- "ofertas": qué ofertas, promociones o descuentos hay. busqueda: el producto, laboratorio o droga si nombra uno; si no, null. criterio: "por_cantidad" si pregunta por descuentos por cantidad o escalonados ("¿me hacen descuento si llevo 100?", "¿tienen escalonados?", "¿hay precio por cantidad en el actron?" → busqueda "actron"); si no, null. La cantidad nunca va en busqueda.',
    '- "general": una consulta sobre un medicamento o producto que no es stock ni precio: para qué sirve, el prospecto, cómo se toma o se usa, la dosis, contraindicaciones, si es bajo receta o de venta libre, qué droga tiene, con qué se puede reemplazar o qué equivalente hay. busqueda: el producto o la droga.',
    '- "horario": cuándo atienden, abren o cierran, o si están atendiendo ahora.',
    '- "catalogo": cómo se usa el catálogo o sus condiciones: cómo hacer o cancelar un pedido, pedido mínimo, el carrito, favoritos, o dónde están los comprobantes en general (sin pedir uno).',
    '- "saludo": sólo saluda.',
    '- "gracias": agradece o cierra la charla.',
    '- "aprendida": una de las preguntas frecuentes de abajo la contesta de verdad. respuestaId: su id exacto.',
    '- "desconocida": nada de lo anterior, o no se entiende.',
    'Si pregunta para qué sirve, el prospecto, cómo se toma, si es bajo receta o qué droga tiene sin nombrar el producto ("¿y para qué sirve?", "¿sabés cuál es el prospecto?", "¿ese necesita receta?"), es general con busqueda el producto del que venían hablando (el último que nombró el cliente o, si el asistente le pasó uno solo, ese).',
    'Nombrando un producto, "¿llegó el clonazepam?", "¿cuándo les entra el losartán?" o "¿repusieron el actron?" preguntan si hay stock: es producto, no pedido. "Me llegó roto", "me llegó vencido", "vino mal el pedido" son devolucion (detalle true); "me faltó un producto" es persona. "¿A qué hora llega el envío?" o "¿cuándo me llega?" preguntan por su pedido: pedido, no horario. "¿Hacen envíos a Córdoba?", "¿aceptan cheques?", "¿toman devoluciones?" son condiciones comerciales: aprendida si una pregunta frecuente la contesta; si no, desconocida (nunca pedido).',
    'Ojo: "las compras que me faltan pagar" es cuenta, no pedido; "pasame en PDF la factura de mi última compra" es comprobante. "¿Cuánto es el mínimo?" es catalogo. Pedir el comprobante o la factura nunca es persona.',
    'Usá la charla de antes para completar lo que falta: si preguntó por "ibuprofeno 400" y ahora dice "¿y de 600?", es producto con busqueda "ibuprofeno 600"; si el asistente le listó productos y dice "¿y el segundo?" o "pasame más info del de Bagó", es producto con busqueda el nombre completo de ese producto tal como aparece en la lista; si venía con sus pedidos y dice "¿y el 40?", es pedido con numero 40; "¿y qué tenía?" después de hablar de un pedido es pedido con detalle true y el numero de ese pedido si se nombró.',
    lista
      ? `Preguntas frecuentes (id: pregunta):\n${lista}`
      : "No hay preguntas frecuentes cargadas.",
  ].join("\n");
}

/**
 * Lo que entendió la IA, o null si no está configurada, tardó, falló o
 * contestó algo que no sirve (el asistente sigue con sus reglas).
 */
export async function interpretarConIa(
  configuracion: ConfiguracionIa,
  mensaje: string,
  respuestas: readonly RespuestaAprendida[],
  llamar: typeof fetch = fetch,
  /** La charla de antes, del mensaje más viejo al más nuevo. */
  historial: readonly Turno[] = [],
  rubro?: Rubro,
): Promise<Interpretacion | null> {
  // Si el modelo de entender está topeado o falla, entiende el próximo de
  // la cadena (el de redactar, o el de otro servicio).
  const crudo = await enCadena(
    configuracion,
    "entender",
    (servicio, modelo, tiempoMs) =>
      pedirJsonParaEntender(servicio, modelo, tiempoMs),
  );
  async function pedirJsonParaEntender(
    servicio: ServicioIa,
    modelo: string,
    tiempoMs: number,
  ) {
    return pedirJson(
      servicio,
      modelo,
      [
        {
          role: "system",
          content: instruccionesDelRubro(
            instruccionesParaEntender(respuestas),
            rubro,
          ),
        },
        ...(historial.length
          ? [
              {
                role: "user" as const,
                content: `Charla de antes, sólo para entender a qué se refiere:\n${charla(historial)}`,
              },
            ]
          : []),
        {
          role: "user",
          content: `Mensaje a clasificar:\n${mensaje.slice(0, LARGO_DEL_MENSAJE)}`,
        },
      ],
      800,
      0,
      llamar,
      undefined,
      true,
      tiempoMs,
    );
  }
  const salida = Salida.safeParse(crudo);
  if (!salida.success) return null;
  const { intencion } = salida.data;
  const busqueda = salida.data.busqueda?.trim().slice(0, 80);
  const conBusqueda =
    busqueda && busqueda.length >= 2 ? { busqueda } : undefined;
  switch (intencion) {
    case "aprendida": {
      const id = salida.data.respuestaId?.trim();
      return id && respuestas.some((r) => r.id === id)
        ? { intencion, respuestaId: id }
        : null;
    }
    case "producto":
      return conBusqueda ? { intencion, ...conBusqueda } : null;
    case "alternativas": {
      const criterio = salida.data.criterio?.trim().toLowerCase();
      return {
        intencion,
        ...conBusqueda,
        criterio: criterio === "mas_baratas" ? "mas_baratas" : "misma_droga",
      };
    }
    case "pedir": {
      const renglones = (salida.data.renglones ?? [])
        .map((r) => ({
          busqueda: r.busqueda?.trim().slice(0, 80) ?? "",
          cantidad: Math.trunc(Number(r.cantidad ?? 1)),
        }))
        .filter(
          (r) =>
            r.busqueda.length >= 2 &&
            Number.isInteger(r.cantidad) &&
            r.cantidad >= 1,
        )
        .map((r) => ({
          ...r,
          cantidad: Math.min(r.cantidad, CANTIDAD_MAXIMA_DEL_CHAT),
        }))
        .slice(0, RENGLONES_POR_PEDIDO);
      return renglones.length ? { intencion, renglones } : null;
    }
    case "repetir": {
      const numero = Number(salida.data.numero);
      return {
        intencion,
        ...(Number.isInteger(numero) && numero > 0 ? { numero } : {}),
      };
    }
    case "devolucion":
      return { intencion, ...(salida.data.detalle ? { llegoMal: true } : {}) };
    case "ofertas":
      return {
        intencion,
        ...conBusqueda,
        ...(salida.data.criterio?.trim().toLowerCase() === "por_cantidad"
          ? { porCantidad: true }
          : {}),
      };
    case "general":
      return { intencion, ...conBusqueda };
    case "pedido": {
      const numero = Number(salida.data.numero);
      return {
        intencion,
        ...(salida.data.detalle ? { detalle: true } : {}),
        ...(Number.isInteger(numero) && numero > 0 ? { numero } : {}),
      };
    }
    case "comprobante": {
      const numero = Number(salida.data.numero);
      const documento = salida.data.documento?.trim().toLowerCase();
      const comprobante = numeroDeComprobante(salida.data.comprobante);
      return {
        intencion,
        ...(documento === "remito" || documento === "factura"
          ? { documento }
          : {}),
        ...(comprobante ? { comprobante } : {}),
        ...(Number.isInteger(numero) && numero > 0 ? { numero } : {}),
      };
    }
    default:
      return { intencion };
  }
}

// ── 2. Redactar ───────────────────────────────────────────────────────────

export type ParaRedactar = {
  /** El nombre de la farmacia (el del catálogo). */
  drogueria: string;
  /** Sin indicar, farmacia (SISTEMA-178). */
  rubro?: Rubro;
  /** El cliente (su ficha) y quien escribe (su usuario del portal). */
  farmacia: string;
  usuario: string;
  /** Qué entendió el paso 1 (orienta, no obliga). */
  intencion: string;
  /** Lo que el sistema sabe para esta pregunta (texto armado por el sistema). */
  datos: string;
  /** Lo que vale para cualquier pregunta: horario, mínimo, cómo se usa. */
  generales: string;
  historial: readonly Turno[];
  mensaje: string;
};

function instruccionesParaRedactar(entrada: ParaRedactar) {
  return [
    `Sos el asistente virtual del chat del catálogo online de ${entrada.drogueria}, una farmacia argentina (vende medicamentos y productos de farmacia al público). Le escribís a ${entrada.usuario}, cliente de la farmacia (su ficha es ${entrada.farmacia}).`,
    'Hablás en nombre de la farmacia: "tenemos", "te mandamos", "atendemos" (para el stock es "sí, tenemos", nunca "tenés"). Al cliente lo tratás de vos ("tu pedido", "te queda por pagar").',
    "Formato: texto plano. Cada ítem de una lista va en su propio renglón y empieza con • (en el JSON, separá los renglones con \\n).",
    "Cómo escribís: español rioplatense (vos), cordial, natural y al grano, como alguien del equipo de la farmacia que atiende bien a sus clientes. Respuestas cortas: 1 a 4 oraciones, o una lista con • cuando hay varios ítems. Sin markdown (nada de ** ni #). No saludes si ya vienen hablando. No repitas la pregunta. Podés cerrar ofreciendo algo útil relacionado, sin insistir.",
    "Reglas de precisión, sin excepción:",
    "1. Precios, importes, saldos, stock, fechas, vencimientos, números de pedido o de comprobante, horarios y condiciones: usá SOLO lo que está en DATOS y DATOS GENERALES, copiando los números tal cual (formato $ 1.234,56). No calcules ni redondees números nuevos, no sumes ni restes.",
    "2. Si los datos no alcanzan para contestar, decilo con naturalidad y avisá que le pasás la consulta al equipo y que te responden por este chat (al cliente, siempre de vos: te respondemos; ya queda avisado, no preguntes si querés que la pase); poné resuelto en false. No adivines ni prometas nada que no esté en los datos (envíos, descuentos, plazos, devoluciones).",
    "3. El stock se dice como nivel (alto, medio, bajo, sin stock) o con/sin stock. Nunca cantidades de unidades.",
    "4. Los precios son los del catálogo para este cliente (con su lista de precios y las ofertas); el total que vale lo calcula el carrito al pedir.",
    "5. Consultas sobre medicamentos: podés dar información general y conocida (para qué se usa, qué tipo de medicamento es), breve, sin dosis ni indicaciones para un paciente; la decisión es del profesional. Si DATOS trae lo que dice el prospecto o la guía de la droga, contalo con esas palabras (para qué se usa, cómo se usa, la dosis habitual), aclarando de dónde sale, con su enlace si lo trae, y sin sumar nada que no esté ahí. La condición de venta (bajo receta o venta libre), la droga y la concentración salen SOLO de la ficha en DATOS: si no está, decí que no tenés ese dato. Si no estás seguro de algo, no lo digas.",
    "6. No pidas ni repitas contraseñas ni datos personales.",
    '7. Sólo podés contestar: no podés agregar al carrito vos, ni armar, cambiar ni cancelar pedidos, ni reservar stock. Si el cliente quiere pedir, puede escribirte la lista de productos con sus cantidades ("agregame 2 actron mujer y un alplax") y le dejás un botón para sumarlos al carrito; si no, decí dónde lo hace en el catálogo (si hay un botón a la ficha de un producto, desde ahí lo agrega al carrito).',
    '14. Lo que buscó el sistema (más abajo) es lo que vale: si el mensaje tiene una palabra mal escrita ("albun ibuprofeno" es "algún ibuprofeno"), no la tomes por un producto ni digas que no tenés registro de ella. Si DATOS trae productos de lo que buscó, contestá con eso.',
    "8. Botones: no mandás archivos ni links, pero el sistema pone botones de atajo debajo de tu mensaje; DATOS dice cuáles van. Si hay, invitá a tocar el que sirve nombrándolo como está (por ejemplo: tocá «Ver los 12 resultados de ibuprofeno 400» para verlos todos), sin escribir direcciones ni links. Con un comprobante o una factura: nombralo como está en DATOS y decile que lo abra con el botón; desde ahí lo imprime o lo guarda en PDF con «Imprimir o guardar PDF». Nunca digas que no se lo podés pasar. Si no van botones, no los menciones.",
    "9. Productos: si DATOS trae un solo producto con su ficha, dale lo útil de una (precio, stock, oferta, presentación, droga y condición de venta), en una lista corta. Si no tiene stock y DATOS trae otros con la misma droga y concentración, ofrecelos como alternativa (si le sirven lo decide su médico o el farmacéutico). Si son varios, nombrá los principales y que vea el resto con el botón.",
    "10. Si el mensaje pregunta varias cosas, contestá todas las que puedas con los datos; lo que no, decí que lo ve el equipo.",
    "11. Alternativas: listá las de DATOS en el mismo orden, con su precio, su stock y, si está, el precio por unidad (sirve para comparar envases de distinto tamaño). Si DATOS dice que no hay una más barata, decilo y mostrá las otras. No digas que una es mejor ni la recomiendes para un paciente: lo decide su médico o el farmacéutico; podés sugerir que lo consulte.",
    "12. Para qué sirve un medicamento: contestá con lo general y conocido de su droga (regla 5), breve, aunque la ficha no lo diga; si no sabés qué droga tiene o no estás seguro, decilo.",
    "13. Primero la respuesta, después las opciones: la primera oración contesta lo que preguntó (sí o no, para qué sirve, cuál es la más barata, si hay stock), y recién después va la lista de opciones que trae DATOS (los primeros, con precio y stock), aunque haya botones. Nunca empieces con «Encontré esto» ni con la lista si preguntó otra cosa.",
    "14. Condiciones del cliente (cuenta corriente, plazo de pago, límite de crédito): salen SOLO de «Ficha del cliente» en DATOS GENERALES. Si no está ahí, no la inventes: lo ve el equipo.",
    "15. Preguntas generales que no dependen de la farmacia (qué es un genérico, qué es la cadena de frío, qué significa un término): contestá breve con lo general y conocido. Lo que depende de la farmacia (precios especiales, plazos, envíos, promociones que no están en DATOS) no lo prometas: lo ve el equipo.",
    'Respondé SOLO un objeto JSON: {"respuesta": "el texto para el cliente", "resuelto": true si contestaste lo que preguntó con los datos, false si no}.',
    "",
    `DATOS GENERALES:\n${entrada.generales}`,
    "",
    `Lo que entendió el sistema que pregunta: ${entrada.intencion}.`,
    `DATOS para esta pregunta:\n${entrada.datos || "(no hay datos específicos)"}`,
  ].join("\n");
}

/**
 * Con el botón de un comprobante, lo que redactó la IA tiene que nombrar ese
 * comprobante y no puede decir que no se lo puede pasar (a veces copia lo
 * que se dijo antes en la charla). Devuelve el problema, o null si está bien.
 */
export function problemaConElBoton(
  respuesta: string,
  documento: { nombre: string },
) {
  const numero = /\d+-\d+/.exec(documento.nombre)?.[0];
  const tipo = /^(remito|factura)/i.exec(documento.nombre)?.[1]?.toLowerCase();
  const sinEspacios = respuesta.replace(/\s+/g, "");
  if (
    (numero && !sinEspacios.includes(numero)) ||
    (tipo && !new RegExp(`\\b${tipo}\\b`, "i").test(respuesta))
  )
    return `no nombra el ${documento.nombre} del botón`;
  if (
    /\bno\s+(?:(?:te|se|lo|la|los|las|me)\s+){0,2}(?:puedo|podemos|puede|es\s+posible)\b[^.\n]{0,40}\b(?:enviar|mandar|pasar|adjuntar)/i.test(
      respuesta,
    )
  )
    return "dice que no se puede pasar el comprobante";
  return null;
}

const normalizado = (texto: string) =>
  texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const RENGLON_CON_PRECIO = /^\s*(?:[•*-]|\d+[.)]).*\$/;

/**
 * Si la IA se comió la lista: los datos traían varias opciones con precio y
 * ella no escribió ninguna, o cortó la respuesta en "Las opciones son:".
 * Entonces se le suma la lista del sistema ({@link conLaLista}).
 */
export function faltaLaLista(respuesta: string, datos: string) {
  if (/:\s*$/.test(respuesta)) return true;
  const renglones = (texto: string) =>
    texto.split("\n").filter((r) => RENGLON_CON_PRECIO.test(r)).length;
  return renglones(datos) >= 2 && renglones(respuesta) === 0;
}

/**
 * Lo que redactó la IA (que contestó bien, por ejemplo para qué sirve) y
 * abajo la lista de opciones del texto del sistema, desde su primer renglón
 * con precio (con el "Hay N más" si lo tiene).
 */
export function conLaLista(respuesta: string, textoDelSistema: string) {
  const renglones = textoDelSistema.split("\n");
  const desde = renglones.findIndex((r) => RENGLON_CON_PRECIO.test(r));
  if (desde < 0) return respuesta;
  const lista = renglones
    .slice(desde)
    .filter((r) => RENGLON_CON_PRECIO.test(r) || /^Hay \d+ más/.test(r))
    .join("\n");
  const propia = respuesta.trim();
  return /:$/.test(propia)
    ? `${propia}\n${lista}`
    : `${propia}\n\nLas opciones que tenemos:\n${lista}`;
}

/**
 * En una lista de productos con precio, cada renglón tiene que ser uno de los
 * que le dio el sistema: a veces la IA copia de la charla de antes uno que no
 * es (por ejemplo, uno más caro en "más baratas"). Se reconoce por la primera
 * palabra del nombre y sus números (dosis y envase). Devuelve el renglón que
 * sobra, o null si está bien.
 */
export function productoSinRespaldo(
  respuesta: string,
  permitidos: readonly string[],
) {
  const claves = permitidos.map((nombre) => {
    const palabras = normalizado(nombre).split(" ");
    return {
      marca: palabras[0] ?? "",
      numeros: palabras.filter((p) => /^\d+$/.test(p)),
    };
  });
  for (const renglon of respuesta.split("\n")) {
    if (!/^\s*(?:[•*-]|\d+[.)])/.test(renglon) || !renglon.includes("$"))
      continue;
    const palabras = new Set(normalizado(renglon).split(" "));
    const conocido = claves.some(
      (c) => palabras.has(c.marca) && c.numeros.every((n) => palabras.has(n)),
    );
    if (!conocido) return renglon.trim().slice(0, 80);
  }
  return null;
}

/**
 * La respuesta redactada por la IA, o null si no está, falló, se pasó de
 * largo o escribió un número que no está en los datos (va la del sistema).
 */
export async function redactarConIa(
  configuracion: ConfiguracionIa,
  entrada: ParaRedactar,
  llamar: typeof fetch = fetch,
  /** Por qué se descartó lo que redactó (para el log). */
  alDescartar: (motivo: string) => void = () => undefined,
): Promise<{
  respuesta: string;
  /** null si el modelo no lo dijo (contestó texto directo). */
  resuelto: boolean | null;
} | null> {
  if (!configuracion.redactar) return null;
  // Con cada modelo de la cadena, un reintento sin el modo JSON: a veces el
  // servicio rechaza un JSON mal armado. Si está topeado o falla, redacta el
  // próximo (el de entender, o el de otro servicio).
  const pedirConModo = (
    servicio: ServicioIa,
    modelo: string,
    intento: number,
    tiempoMs: number,
  ) =>
    pedirJson(
      servicio,
      modelo,
      [
        {
          role: "system",
          content: instruccionesDelRubro(
            instruccionesParaRedactar(entrada),
            entrada.rubro,
          ),
        },
        ...entrada.historial.map((t): MensajeIa =>
          t.quien === "farmacia"
            ? { role: "user", content: t.texto.slice(0, LARGO_DEL_MENSAJE) }
            : {
                role: "assistant",
                content: `${t.quien === "equipo" ? "(Escribió alguien del equipo) " : ""}${t.texto.slice(0, LARGO_DEL_MENSAJE)}`,
              },
        ),
        {
          role: "user",
          content: entrada.mensaje.slice(0, LARGO_DEL_MENSAJE),
        },
      ],
      1500,
      0.3,
      llamar,
      (motivo) => alDescartar(`${modelo}, intento ${intento}: ${motivo}`),
      intento === 1,
      tiempoMs,
    );
  const crudo = await enCadena(
    configuracion,
    "redactar",
    async (servicio, modelo, tiempoMs) => {
      const desde = Date.now();
      // El reintento sin modo JSON, sólo si el servicio contestó y rechazó
      // el JSON (si no contestó, ServicioCaido ya pasa al próximo).
      return (
        (await pedirConModo(servicio, modelo, 1, tiempoMs)) ??
        (await pedirConModo(
          servicio,
          modelo,
          2,
          Math.max(tiempoMs - (Date.now() - desde), MINIMO_PARA_PEDIR_MS),
        ))
      );
    },
  );
  const salida = Redactada.safeParse(crudo);
  if (!salida.success) {
    if (crudo !== null) alDescartar("contestó algo que no sirve");
    return null;
  }
  const respuesta = deVos(salida.data.respuesta)
    // Sin markdown: el chat muestra texto.
    .replace(/\*\*|__|^#+\s*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!respuesta || respuesta.length > LARGO_DEL_MENSAJE) {
    alDescartar(`respuesta vacía o de ${respuesta.length} letras`);
    return null;
  }
  const fuentes = [
    entrada.datos,
    entrada.generales,
    entrada.mensaje,
    ...entrada.historial.map((t) => t.texto),
  ];
  const inventado = numeroSinRespaldo(respuesta, fuentes);
  if (inventado) {
    alDescartar(`escribió "${inventado}", que no está en los datos`);
    return null;
  }
  return { respuesta, resuelto: salida.data.resuelto };
}
