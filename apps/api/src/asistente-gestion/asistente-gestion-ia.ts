import type { Rubro } from "@gestion/contracts";
import { instruccionesDelRubro } from "../organizations/modulos";
import { z } from "zod";

import type {
  AccionOfertaAsistente,
  MedioCobroAsistente,
  MedioPagoAsistente,
  TurnoAsistenteGestion,
} from "@gestion/contracts";

import {
  enCadena,
  MINIMO_PARA_PEDIR_MS,
  numeroSinRespaldo,
  perdioLosImportes,
  pedirJson,
  type ConfiguracionIa,
  type MensajeIa,
} from "../ia/ia-cadena";
import {
  aCentavos,
  diaArgentino,
  sinTipeos,
  type Periodo,
  normalizado,
} from "./asistente-gestion-reglas";
import {
  PERIODOS_DE_REPORTE,
  TEMAS_DE_REPORTE,
  TEMAS_POR_PREGUNTA,
  type PeriodoDeReporte,
  type TemaDeReporte,
} from "./consultas-reportes";
import { renglonesSinIa } from "./renglones-sin-ia";
import {
  HERRAMIENTAS,
  type Herramienta,
  type NoDisponible,
} from "./herramientas";
import type { TipoDeDocumento } from "./documentos";

/**
 * IA del asistente de la gestión (SISTEMA-135, de DRO-46), en dos pasos como
 * el del catálogo:
 *
 * 1. **Entiende** qué pide el usuario de la farmacia y lo devuelve como JSON
 *    validado (una intención con sus datos). No decide nada: los nombres que
 *    escribió los busca el sistema y las operaciones quedan en borrador.
 * 2. **Redacta** la respuesta de una consulta con los datos que juntó el
 *    sistema; si escribe un número que no está en esos datos, va el texto
 *    del sistema.
 */

/** Lo que entra en un mensaje del panel. */
export const LARGO_DEL_MENSAJE = 1000;
/** Lo más que se le pide de una vez en un pedido. */
export const RENGLONES_MAXIMOS = 30;
const CANTIDAD_MAXIMA = 10_000;

export type RenglonPedido = { busqueda: string; cantidad: number };

/** Renglón de una compra o un movimiento de stock escrito en el chat (SISTEMA-137). */
export type RenglonConDatos = RenglonPedido & {
  lote?: string;
  vence?: string;
  /** Costo por unidad en pesos, como lo escribió. */
  costo?: string;
};

/** Lo que dio el usuario para un cliente o un proveedor nuevo. */
export type DatosDeAlta = {
  nombre?: string;
  documento?: string;
  razonSocial?: string;
  condicionIva?: string;
  direccion?: string;
  ciudad?: string;
  provincia?: string;
  email?: string;
  telefono?: string;
  contacto?: string;
  /** Un CUIT que escribió mal (no se carga; se le avisa). */
  cuitMal?: string;
  /** Dijo «así está bien»: se crea con lo que hay, sin preguntar más. */
  listo?: boolean;
  /** El asistente ya le preguntó por los datos que faltan. */
  preguntado?: boolean;
};

/** Los datos de texto del alta (sin las marcas del seguimiento). */
export type CampoDeAlta = Exclude<keyof DatosDeAlta, "listo" | "preguntado">;

export type Interpretacion =
  | { intencion: "saldo_cliente"; cliente: string }
  | {
      intencion: "pedidos";
      cliente?: string;
      numero?: number;
      /** Sólo esos estados (SISTEMA-137): lo lee el sistema del mensaje. */
      estados?: string[];
    }
  | { intencion: "compras"; proveedor?: string }
  | { intencion: "producto"; producto: string }
  | { intencion: "ofertas"; busqueda?: string }
  | {
      intencion: "deuda_proveedor";
      proveedor?: string;
      /** Sólo las facturas vencidas (DRO-47): lo lee el sistema del mensaje. */
      soloVencidas?: boolean;
    }
  | {
      intencion: "ventas";
      periodo: PeriodoDeReporte;
      /** Fechas dichas (AAAA-MM-DD): mandan sobre el período. */
      desde?: string;
      hasta?: string;
      /** «Los últimos 60 días»: cuántos días, hasta hoy. */
      dias?: number;
    }
  | {
      /** Preguntas del negocio que contestan los Reportes (SISTEMA-137). */
      intencion: "reporte";
      /** Las pestañas que hacen falta; vacío = las elige el sistema. */
      temas: TemaDeReporte[];
      periodo: PeriodoDeReporte;
      desde?: string;
      hasta?: string;
      dias?: number;
    }
  | {
      /** Compra a un proveedor escrita en el chat: abre Nueva compra (SISTEMA-137). */
      intencion: "crear_compra";
      proveedor?: string;
      renglones: RenglonConDatos[];
    }
  | {
      /** Sumar o sacar stock escrito en el chat: va a Inventario (SISTEMA-137). */
      intencion: "mover_stock";
      renglones: RenglonConDatos[];
    }
  | {
      intencion: "ultimas_ventas";
      /** Código interno («8B855C3B») o número de factura («00001-00000057»). */
      numero?: string;
      cliente?: string;
      cantidad: number;
      /** Sólo si lo nombró: sin período es la última de todas. */
      periodo?: Periodo;
      orden: "reciente" | "mayor" | "menor";
      medio?: "CASH" | "CARD" | "TRANSFER" | "ACCOUNT" | "MERCADO_PAGO";
      comprobante?: "INVOICE" | "INTERNAL";
      anuladas?: boolean;
    }
  | { intencion: "puntos_cliente"; cliente: string }
  | { intencion: "vencimientos"; producto?: string }
  | { intencion: "caja" }
  /** Venta de mostrador: se abre Ventas con el carrito (SISTEMA-135). */
  | { intencion: "crear_venta"; cliente?: string; renglones: RenglonPedido[] }
  /** Pedido de preventa (sólo con el módulo Preventa). */
  | { intencion: "crear_pedido"; cliente: string; renglones: RenglonPedido[] }
  | {
      intencion: "cobrar_cliente";
      cliente: string;
      importe: string | null;
      medio: MedioCobroAsistente;
    }
  | {
      intencion: "pagar_proveedor";
      proveedor: string;
      importe: string | null;
      medio: MedioPagoAsistente;
    }
  | {
      intencion: "cambiar_precio";
      producto: string;
      importe: string | null;
      lista?: string;
    }
  | {
      intencion: "cambiar_oferta";
      oferta: string;
      accion: AccionOfertaAsistente;
    }
  | {
      intencion: "crear_oferta";
      nombre?: string;
      productos: string[];
      descuento: number | null;
    }
  | { intencion: "crear_cliente"; datos: DatosDeAlta }
  | { intencion: "crear_proveedor"; datos: DatosDeAlta }
  | {
      intencion: "modificar_cliente" | "modificar_proveedor";
      /** A quién se le cambian los datos (como lo nombró). */
      quien: string;
      datos: DatosDeAlta;
    }
  | { intencion: "como_hago"; tema: string }
  | { intencion: "aprendida"; respuestaId: string }
  | { intencion: "fuera_de_tema" }
  | { intencion: "ayuda" }
  | { intencion: "desconocida" };

const INTENCIONES = [
  "saldo_cliente",
  "pedidos",
  "compras",
  "producto",
  "ofertas",
  "deuda_proveedor",
  "ventas",
  "reporte",
  "ultimas_ventas",
  "puntos_cliente",
  "vencimientos",
  "caja",
  "crear_venta",
  "crear_pedido",
  "crear_compra",
  "mover_stock",
  "cobrar_cliente",
  "pagar_proveedor",
  "cambiar_precio",
  "cambiar_oferta",
  "crear_oferta",
  "crear_cliente",
  "crear_proveedor",
  "modificar_cliente",
  "modificar_proveedor",
  "como_hago",
  "aprendida",
  "fuera_de_tema",
  "ayuda",
  "desconocida",
] as const;

const texto = z.string().max(200).nullish();
const numeroOTexto = z.union([z.number(), z.string().max(40)]).nullish();

// Cada campo, si viene con otra forma, queda en null en lugar de tirar toda
// la respuesta: los modelos gratuitos a veces ponen objetos donde va texto
// (DRO-46, pedido de Farmacia Belgrano que salía "No te entendí").
const suelto = <T extends z.ZodTypeAny>(esquema: T) =>
  esquema.nullish().catch(null);
const Renglon = z.object({
  busqueda: texto,
  cantidad: numeroOTexto.catch(null),
  lote: suelto(z.union([z.string().max(100), z.number()])),
  vence: suelto(z.string().max(20)),
  costo: suelto(numeroOTexto),
});
const Salida = z.object({
  intencion: z.enum(INTENCIONES),
  cliente: suelto(texto),
  proveedor: suelto(texto),
  producto: suelto(texto),
  oferta: suelto(texto),
  busqueda: suelto(texto),
  lista: suelto(texto),
  nombre: suelto(texto),
  importe: suelto(numeroOTexto),
  medio: suelto(z.string().max(20)),
  accion: suelto(z.string().max(20)),
  periodo: suelto(z.string().max(20)),
  temas: suelto(z.array(z.string().max(30)).max(10)),
  desde: suelto(z.string().max(10)),
  hasta: suelto(z.string().max(10)),
  numero: suelto(numeroOTexto),
  tema: suelto(texto),
  respuestaId: suelto(z.string().max(60)),
  descuento: suelto(numeroOTexto),
  cantidad: suelto(numeroOTexto),
  orden: suelto(z.string().max(20)),
  comprobante: suelto(z.string().max(20)),
  estado: suelto(z.string().max(20)),
  // Nombres sueltos o, si el modelo se confunde, renglones: se toma el nombre.
  productos: suelto(
    z
      .array(
        z.union([
          z.string().max(200),
          Renglon.transform((r) => r.busqueda ?? ""),
        ]),
      )
      .max(20),
  ),
  renglones: suelto(z.array(Renglon).max(RENGLONES_MAXIMOS * 2)),
  // Datos para dar de alta un cliente o un proveedor.
  datos: suelto(
    z.object({
      nombre: suelto(texto),
      documento: suelto(z.union([z.string().max(40), z.number()])),
      razonSocial: suelto(texto),
      condicionIva: suelto(texto),
      direccion: suelto(texto),
      ciudad: suelto(texto),
      provincia: suelto(texto),
      email: suelto(texto),
      telefono: suelto(z.union([z.string().max(60), z.number()])),
      contacto: suelto(texto),
    }),
  ),
});

const MEDIOS_DE_COBRO: Record<string, MedioCobroAsistente> = {
  efectivo: "CASH",
  transferencia: "TRANSFER",
  tarjeta: "CARD",
};
const MEDIOS_DE_PAGO: Record<string, MedioPagoAsistente> = {
  efectivo: "CASH",
  transferencia: "TRANSFER",
  cheque: "CHECK",
  otro: "OTHER",
};
/** Medios de pago de una venta, como en el Historial (SISTEMA-135). */
const MEDIOS_DE_VENTA: Record<
  string,
  "CASH" | "CARD" | "TRANSFER" | "ACCOUNT" | "MERCADO_PAGO"
> = {
  efectivo: "CASH",
  tarjeta: "CARD",
  transferencia: "TRANSFER",
  "cuenta corriente": "ACCOUNT",
  "mercado pago": "MERCADO_PAGO",
};
const ACCIONES: readonly AccionOfertaAsistente[] = [
  "publicar",
  "pausar",
  "reanudar",
  "finalizar",
];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
/** Períodos de «ultimas_ventas» (como el Historial). */
const PERIODOS: readonly Periodo[] = [
  "hoy",
  "ayer",
  "semana",
  "mes",
  "mes_pasado",
];

const NOMBRE_DE: Record<TurnoAsistenteGestion["quien"], string> = {
  usuario: "Usuario",
  asistente: "Asistente",
};

const charla = (historial: readonly TurnoAsistenteGestion[]) =>
  historial
    .map(
      (t) =>
        `${NOMBRE_DE[t.quien]}: ${t.texto.replace(/\s+/g, " ").slice(0, 500)}`,
    )
    .join("\n");

// ── 1. Entender ───────────────────────────────────────────────────────────

/** Una pregunta que la farmacia le enseñó al asistente. */
export type RespuestaAprendida = { id: string; question: string };

/** Hasta cuántas preguntas aprendidas se le pasan a la IA. */
const APRENDIDAS_EN_EL_PEDIDO = 60;

/**
 * Las herramientas de esta farmacia para este usuario (herramientas.ts). Sin
 * ellas (pruebas viejas), todas disponibles.
 */
export type HerramientasDelPedido = {
  disponibles: readonly Herramienta[];
  noDisponibles: readonly NoDisponible[];
};

export function instruccionesParaEntender(
  aprendidas: readonly RespuestaAprendida[] = [],
  herramientas: HerramientasDelPedido = {
    disponibles: HERRAMIENTAS,
    noDisponibles: [],
  },
  /** Hoy en Argentina (AAAA-MM-DD), para «en noviembre» o «el lunes». */
  hoy = diaArgentino(new Date()),
) {
  const lista = aprendidas
    .slice(0, APRENDIDAS_EN_EL_PEDIDO)
    .map((r) => `- ${r.id}: ${r.question.replace(/\s+/g, " ")}`)
    .join("\n");
  const noSe = new Set(herramientas.noDisponibles.map((n) => n.nombre));
  // Todas van descriptas para clasificar bien; las que no se pueden usar
  // quedan marcadas y el sistema contesta por qué (no se inventa otra).
  const descripciones = HERRAMIENTAS.map(
    (h) =>
      `- ${h.nombre === "reporte" ? descripcionDelReporte(hoy) : h.descripcion}${noSe.has(h.nombre) ? " [NO DISPONIBLE en esta farmacia o para este usuario: si lo pide, clasificalo igual con este valor y el sistema le explica por qué]" : ""}`,
  );
  return [
    "Sos el clasificador del asistente interno de una farmacia argentina (vende medicamentos y productos de farmacia al público, en el mostrador, por su tienda online (antes «catálogo online») y, si lo tiene, por preventa). Del otro lado escribe alguien del equipo de la farmacia desde el sistema de gestión.",
    "Decidís qué pide el ÚLTIMO mensaje. No contestás ni ejecutás nada: sólo clasificás y copiás los datos tal como los escribió.",
    "Respondé SOLO un objeto JSON con: intencion y los campos que correspondan (los demás en null): cliente, proveedor, producto, oferta, busqueda, lista, nombre, importe, medio, accion, periodo, desde, hasta, temas, numero, descuento, productos, renglones.",
    `Hoy es ${hoy} (Argentina).`,
    "Los nombres (clientes, proveedores, productos, ofertas) van como los escribió, sin palabras de más («el cliente Juan Pérez» → cliente «Juan Pérez»). Las palabras mal escritas se corrigen sólo si es obvio.",
    "Cada producto es un renglón aparte. Un nombre de marca nuevo (en mayúsculas o una palabra que no es presentación como «env.x», «comp.x», «mg», «ml», «g») empieza otro producto. La cantidad es el número suelto pegado al producto: antes («10 actrones») o después («AGIOLAX env.x 100 g 5»); los números con unidad («100 g», «50 mg», «x 30») son la presentación, no la cantidad. Ejemplo: «10 actrones AGIOLAX env.x 100 g 5 y AGLIPTIN 50 mg comp.x 30 10» → [{actron, 10}, {agiolax env.x 100 g, 5}, {agliptin 50 mg comp.x 30, 10}]. Si un producto aparece repetido, va una sola vez.",
    "Los productos van en singular y sin la cantidad: «10 actrones» → busqueda «actron», cantidad 10; «5 ibuprofenos de 400» → «ibuprofeno 400». Conservá SIEMPRE la dosis, el tamaño y la presentación que escribió («agua destilada gemepe de 10 ml» → «agua destilada gemepe 10 ml», «actron 600», «x 30»): con eso el sistema elige la presentación. Si no la dice, poné sólo la marca o la droga y el sistema muestra las presentaciones para elegir.",
    "importe: el número en pesos como lo escribió («50.000», «50 mil», 12500.5), o null si no lo dice.",
    "Valores de intencion:",
    ...descripciones,
    '- "ayuda": SÓLO un saludo suelto («hola», «buen día») o la pregunta de qué puede hacer el asistente, sin ningún otro pedido. Si además pide algo, o pide que le enseñe o le explique cómo se hace algo, NO es ayuda: es lo que pide (como_hago si es cómo se hace).',
    '- "como_hago": pregunta cómo se usa el sistema de gestión, dónde está algo o cómo se hace una tarea en las pantallas («¿cómo cargo una compra?», «¿dónde veo las facturas?», «¿cómo abro la caja?», «¿cómo hago una nota de crédito?», «¿cómo creo un cliente?»). Una pregunta de cómo se hace algo es SIEMPRE como_hago, aunque nombre una tarea (crear un cliente, cobrar, cargar una venta): no se hace, se explica. El sistema lo usan farmacias, pañaleras, veterinarias, ópticas y comercios, así que también son como_hago las de mascotas, vacunas, turnos y avisos a los dueños; recetas de anteojos, laboratorio, señas y obras sociales; talles y colores de la ropa; etiquetas, redondeo y stock mínimo; tesorería y contabilidad; puntos, juegos y tienda online (o catálogo online); Mercado Pago, facturación con ARCA, usuarios, contraseñas y uso sin internet. tema: la tarea o la pantalla, en pocas palabras.',
    '- "aprendida": una de las preguntas frecuentes de abajo (las que enseñó la farmacia) la contesta de verdad. respuestaId: su id exacto.',
    '- "fuera_de_tema": no tiene que ver con el negocio ni con su sistema de gestión (el clima, recetas de cocina, política, chistes, programación, otra empresa, consejos médicos para un paciente como «¿qué le doy a un nene con fiebre?» o «¿qué tomo para el dolor de cabeza?»). El asistente sólo ayuda con la gestión de esta farmacia.',
    '- "desconocida": es de la gestión pero no se entiende o no encaja en nada de lo anterior.',
    "Venta y pedido de preventa son cosas distintas: «armame una venta», «cargá en ventas», «vendele» es crear_venta; «pedido de preventa», «tomale un pedido» es crear_pedido.",
    "Usá la charla de antes para completar lo que falta: si venían hablando de un cliente y dice «¿y cuánto debe?», es saldo_cliente con ese cliente; si dice «cobrale 20 mil» después de ver su saldo, es cobrar_cliente con ese cliente.",
    lista
      ? `Preguntas frecuentes que enseñó la farmacia (id: pregunta):\n${lista}`
      : "La farmacia todavía no le enseñó preguntas frecuentes.",
  ].join("\n");
}

/**
 * El número de pedido que nombra el mensaje («P-00069», «P69», «pedido 69»,
 * «el pedido nro 69»), o null. Lo lee el sistema: no depende de la IA.
 */
export function numeroDePedidoDelMensaje(mensaje: string): number | null {
  const conP = /(?:^|[^a-z0-9])p\s*-?\s*(\d{1,9})(?!\d)/i.exec(mensaje);
  const conPalabra =
    /pedidos?\s*(?:n(?:ro|°|º|úmero|umero)?\.?\s*)?#?\s*(\d{1,9})(?!\d)/i.exec(
      mensaje,
    );
  const numero = Number((conP ?? conPalabra)?.[1]);
  return Number.isInteger(numero) && numero > 0 ? numero : null;
}

/**
 * Si el mensaje pregunta sólo por lo vencido («¿tengo deudas vencidas?»,
 * «facturas atrasadas»), DRO-47. Lo lee el sistema: no depende de la IA.
 * «¿Qué vence esta semana?» no cuenta: eso es lo que está por vencer.
 */
export function pideSoloVencidas(mensaje: string): boolean {
  return /\b(vencid[oa]s?|atrasad[oa]s?|en mora)\b/.test(
    mensaje.toLocaleLowerCase("es-AR"),
  );
}

/**
 * Si el mensaje pregunta cómo se hace algo («¿cómo creo un cliente?»,
 * «dónde cargo una compra», «qué tengo que hacer para facturar»), DRO-47.
 * Lo lee el sistema: la IA a veces lo tomaba como la orden de hacerlo y
 * creaba un cliente llamado «Como creo un nuevo cliente».
 */
export function preguntaComoSeHace(mensaje: string): boolean {
  // Sin tipeos: «comoo cargo una conpra» también pregunta (SISTEMA-146).
  const texto = sinTipeos(mensaje);
  // «¿Cómo venimos?», «¿cómo van las ventas?» preguntan cómo está algo, no
  // cómo se hace (SISTEMA-137, de DRO-48).
  if (
    /^(y )?como (venimos|vamos|vienen|van|viene|va|estamos|esta|estan|anda|andan|andamos|cerramos|cerro|termino|terminamos)\b/.test(
      texto,
    )
  )
    return false;
  if (
    /^(y )?(como|donde|de que (forma|manera)|que (tengo|hay) que hacer para|cual es (la forma|el paso|los pasos)|me explicas como|explicame como|ensename a|ensename como|por que no (puedo|me deja|se puede))\b/.test(
      texto,
    )
  )
    return true;
  // El pedido de que le enseñe puede ir en cualquier parte: «necesito cargar
  // un proveedor nuevo, ¿me enseñás?» (SISTEMA-146: daba el saludo).
  return /\b(me ensenas|ensename|ensenarme|me podes ensenar|me explicas como|explicame como|explicarme como|guiame|paso a paso|(no se|quiero saber|necesito saber|me decis) (como|donde)|como (hago|se hace|se carga|se crea|se agrega|se registra|se da de alta|doy de alta|cargo|creo|agrego|registro|abro|cierro|facturo|anulo))\b/.test(
    texto,
  );
}

/**
 * Si el mensaje habla de las compras de la droguería a sus proveedores
 * («¿cuál es la última compra que hice?», «¿qué compramos ayer?»), DRO-47.
 * Lo lee el sistema: la IA lo mandaba a pedidos, que son las ventas a los
 * clientes. «¿Qué compró el cliente X?» no cuenta.
 */
export function hablaDeCompras(mensaje: string): boolean {
  const texto = mensaje
    // «compras@drogueria.com» es un correo, no una compra (SISTEMA-215).
    .replace(/\S+@\S+/g, " ")
    .toLocaleLowerCase("es-AR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (/\b(clientes?|cliente)\b/.test(texto)) return false;
  // «¿Cuál es el que más compra?» es el cliente que más compra (SISTEMA-137).
  if (
    /\b(el|la|los|las) que mas compran?\b|\bmas (me )?compran?\b|\b(quien|quienes) (me )?compran?\b|\bme compran? mas\b/.test(
      texto,
    )
  )
    return false;
  return /\b(compras?|compre|compramos|compraste|comprado|comprados)\b/.test(
    texto,
  );
}

/** Los renglones de un pedido o una venta, con cantidades posibles. */
function renglonesLimpios(
  renglones: readonly { busqueda?: string | null; cantidad?: unknown }[],
  limpio: (valor: string | null | undefined) => string | undefined,
): RenglonPedido[] {
  return renglones
    .map((r) => ({
      busqueda: limpio(r.busqueda) ?? "",
      cantidad: Math.trunc(Number(r.cantidad ?? 1)),
    }))
    .filter(
      (r) =>
        r.busqueda &&
        Number.isInteger(r.cantidad) &&
        r.cantidad >= 1 &&
        r.cantidad <= CANTIDAD_MAXIMA,
    )
    .slice(0, RENGLONES_MAXIMOS);
}

/** Lo que entendió la IA, ya controlado; null si no sirve. */
export function leerInterpretacion(crudo: unknown): Interpretacion | null {
  const salida = Salida.safeParse(crudo);
  if (!salida.success) return null;
  const d = salida.data;
  const limpio = (valor: string | null | undefined) => {
    const t = valor?.replace(/\s+/g, " ").trim().slice(0, 100);
    return t && t.length >= 2 ? t : undefined;
  };
  // "P-00069", "69" o 69: el número del pedido.
  const numero = Math.trunc(
    Number(String(d.numero ?? "").replace(/^\s*p\s*-?\s*/i, "")),
  );
  switch (d.intencion) {
    case "saldo_cliente": {
      const cliente = limpio(d.cliente);
      return cliente ? { intencion: d.intencion, cliente } : null;
    }
    case "pedidos": {
      const cliente = limpio(d.cliente);
      return {
        intencion: d.intencion,
        ...(cliente ? { cliente } : {}),
        ...(Number.isInteger(numero) && numero > 0 ? { numero } : {}),
      };
    }
    case "producto": {
      const producto = limpio(d.producto ?? d.busqueda);
      return producto ? { intencion: d.intencion, producto } : null;
    }
    case "ofertas": {
      const busqueda = limpio(d.busqueda ?? d.producto ?? d.oferta);
      return { intencion: d.intencion, ...(busqueda ? { busqueda } : {}) };
    }
    case "compras": {
      const proveedor = limpio(d.proveedor);
      return { intencion: d.intencion, ...(proveedor ? { proveedor } : {}) };
    }
    case "deuda_proveedor": {
      const proveedor = limpio(d.proveedor);
      return { intencion: d.intencion, ...(proveedor ? { proveedor } : {}) };
    }
    case "ventas":
    case "reporte": {
      const dicho = d.periodo?.trim().toLowerCase();
      const periodo = PERIODOS_DE_REPORTE.find((p) => p === dicho);
      const fechas = {
        ...(d.desde && FECHA.test(d.desde.trim())
          ? { desde: d.desde.trim() }
          : {}),
        ...(d.hasta && FECHA.test(d.hasta.trim())
          ? { hasta: d.hasta.trim() }
          : {}),
      };
      if (d.intencion === "ventas")
        return { intencion: d.intencion, periodo: periodo ?? "hoy", ...fechas };
      const temas = [
        ...new Set(
          (d.temas ?? [])
            .map((t) => t.trim().toLowerCase())
            .filter((t): t is TemaDeReporte =>
              (TEMAS_DE_REPORTE as readonly string[]).includes(t),
            ),
        ),
      ].slice(0, TEMAS_POR_PREGUNTA);
      return {
        intencion: d.intencion,
        temas,
        periodo: periodo ?? "ultimos_30",
        ...fechas,
      };
    }
    case "ultimas_ventas": {
      const cliente = limpio(d.cliente);
      const codigo = String(d.numero ?? "")
        .trim()
        .slice(0, 30);
      const cantidad = Math.trunc(Number(d.cantidad ?? 1));
      const periodo = d.periodo?.trim().toLowerCase() as Periodo | undefined;
      const orden = d.orden?.trim().toLowerCase();
      const medio = MEDIOS_DE_VENTA[d.medio?.trim().toLowerCase() ?? ""];
      const comprobante = d.comprobante?.trim().toLowerCase();
      return {
        intencion: d.intencion,
        ...(codigo ? { numero: codigo } : {}),
        ...(cliente ? { cliente } : {}),
        cantidad:
          Number.isInteger(cantidad) && cantidad >= 1
            ? Math.min(cantidad, 20)
            : 1,
        ...(periodo && PERIODOS.includes(periodo) ? { periodo } : {}),
        orden: orden === "mayor" || orden === "menor" ? orden : "reciente",
        ...(medio ? { medio } : {}),
        ...(comprobante === "factura"
          ? { comprobante: "INVOICE" as const }
          : comprobante === "interno"
            ? { comprobante: "INTERNAL" as const }
            : {}),
        ...(d.estado?.trim().toLowerCase().startsWith("anulad")
          ? { anuladas: true }
          : {}),
      };
    }
    case "puntos_cliente": {
      const cliente = limpio(d.cliente);
      return cliente ? { intencion: d.intencion, cliente } : null;
    }
    case "vencimientos": {
      const producto = limpio(d.producto ?? d.busqueda);
      return { intencion: d.intencion, ...(producto ? { producto } : {}) };
    }
    case "caja":
      return { intencion: d.intencion };
    case "crear_venta": {
      const cliente = limpio(d.cliente);
      const renglones = renglonesLimpios(d.renglones ?? [], limpio);
      return renglones.length
        ? {
            intencion: d.intencion,
            ...(cliente ? { cliente } : {}),
            renglones,
          }
        : null;
    }
    case "crear_pedido": {
      const cliente = limpio(d.cliente);
      const renglones = (d.renglones ?? [])
        .map((r) => ({
          busqueda: limpio(r.busqueda) ?? "",
          cantidad: Math.trunc(Number(r.cantidad ?? 1)),
        }))
        .filter(
          (r) =>
            r.busqueda &&
            Number.isInteger(r.cantidad) &&
            r.cantidad >= 1 &&
            r.cantidad <= CANTIDAD_MAXIMA,
        )
        .slice(0, RENGLONES_MAXIMOS);
      return cliente && renglones.length
        ? { intencion: d.intencion, cliente, renglones }
        : null;
    }
    case "crear_compra":
    case "mover_stock": {
      const renglones = (d.renglones ?? [])
        .map((r) => {
          const lote =
            r.lote === null || r.lote === undefined ? "" : String(r.lote);
          return {
            busqueda: limpio(r.busqueda) ?? "",
            cantidad: Math.trunc(Number(r.cantidad ?? 1)),
            ...(lote.trim() ? { lote: lote.trim().slice(0, 100) } : {}),
            ...(r.vence?.trim() ? { vence: r.vence.trim() } : {}),
            ...(r.costo !== null &&
            r.costo !== undefined &&
            String(r.costo).trim()
              ? { costo: String(r.costo).trim() }
              : {}),
          };
        })
        .filter(
          (r) =>
            r.busqueda &&
            Number.isInteger(r.cantidad) &&
            r.cantidad >= 1 &&
            r.cantidad <= CANTIDAD_MAXIMA,
        )
        .slice(0, RENGLONES_MAXIMOS);
      if (!renglones.length) return null;
      if (d.intencion === "mover_stock")
        return { intencion: d.intencion, renglones };
      const proveedor = limpio(d.proveedor);
      return {
        intencion: d.intencion,
        ...(proveedor ? { proveedor } : {}),
        renglones,
      };
    }
    case "cobrar_cliente": {
      const cliente = limpio(d.cliente);
      return cliente
        ? {
            intencion: d.intencion,
            cliente,
            importe: aCentavos(d.importe),
            medio:
              MEDIOS_DE_COBRO[d.medio?.trim().toLowerCase() ?? ""] ?? "CASH",
          }
        : null;
    }
    case "pagar_proveedor": {
      const proveedor = limpio(d.proveedor);
      return proveedor
        ? {
            intencion: d.intencion,
            proveedor,
            importe: aCentavos(d.importe),
            medio:
              MEDIOS_DE_PAGO[d.medio?.trim().toLowerCase() ?? ""] ?? "TRANSFER",
          }
        : null;
    }
    case "cambiar_precio": {
      const producto = limpio(d.producto);
      const lista = limpio(d.lista);
      return producto
        ? {
            intencion: d.intencion,
            producto,
            importe: aCentavos(d.importe),
            ...(lista ? { lista } : {}),
          }
        : null;
    }
    case "cambiar_oferta": {
      const oferta = limpio(d.oferta ?? d.busqueda);
      const accion = d.accion?.trim().toLowerCase() as
        AccionOfertaAsistente | undefined;
      return oferta && accion && ACCIONES.includes(accion)
        ? { intencion: d.intencion, oferta, accion }
        : null;
    }
    case "crear_cliente":
    case "crear_proveedor":
    case "modificar_cliente":
    case "modificar_proveedor": {
      const x = d.datos ?? {};
      const modifica = d.intencion.startsWith("modificar");
      // En un cambio, «cliente» / «proveedor» es a quién; el nombre nuevo
      // sólo va en datos.nombre.
      const nombreDado = modifica
        ? x.nombre
        : (x.nombre ?? d.cliente ?? d.proveedor ?? d.nombre);
      const campo = (v: string | number | null | undefined, largo = 160) => {
        const t =
          v === null || v === undefined
            ? ""
            : String(v).replace(/\s+/g, " ").trim();
        return t ? t.slice(0, largo) : undefined;
      };
      const datos: DatosDeAlta = {
        ...(campo(nombreDado) ? { nombre: campo(nombreDado)! } : {}),
        ...(campo(x.documento, 32)
          ? { documento: campo(x.documento, 32)! }
          : {}),
        ...(campo(x.razonSocial) ? { razonSocial: campo(x.razonSocial)! } : {}),
        ...(campo(x.condicionIva, 80)
          ? { condicionIva: campo(x.condicionIva, 80)! }
          : {}),
        ...(campo(x.direccion, 200)
          ? { direccion: campo(x.direccion, 200)! }
          : {}),
        ...(campo(x.ciudad, 100) ? { ciudad: campo(x.ciudad, 100)! } : {}),
        ...(campo(x.provincia, 100)
          ? { provincia: campo(x.provincia, 100)! }
          : {}),
        ...(campo(x.email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campo(x.email)!)
          ? { email: campo(x.email)! }
          : {}),
        ...(campo(x.telefono, 40) ? { telefono: campo(x.telefono, 40)! } : {}),
        ...(campo(x.contacto) ? { contacto: campo(x.contacto)! } : {}),
      };
      if (
        d.intencion === "modificar_cliente" ||
        d.intencion === "modificar_proveedor"
      ) {
        const quien = limpio(d.cliente ?? d.proveedor ?? d.busqueda);
        return quien ? { intencion: d.intencion, quien, datos } : null;
      }
      return { intencion: d.intencion, datos };
    }
    case "crear_oferta": {
      const nombre = limpio(d.nombre);
      const descuento = Number(String(d.descuento ?? "").replace(",", "."));
      return {
        intencion: d.intencion,
        ...(nombre ? { nombre } : {}),
        productos: (d.productos ?? [])
          .map((p) => limpio(p))
          .filter((p): p is string => Boolean(p))
          .slice(0, 10),
        descuento:
          Number.isFinite(descuento) && descuento > 0 && descuento < 100
            ? Math.round(descuento * 100) / 100
            : null,
      };
    }
    case "como_hago": {
      const tema = limpio(d.tema ?? d.busqueda ?? d.nombre);
      return tema ? { intencion: d.intencion, tema } : { intencion: "ayuda" };
    }
    case "aprendida": {
      const id = d.respuestaId?.trim();
      return id ? { intencion: d.intencion, respuestaId: id } : null;
    }
    default:
      return { intencion: d.intencion };
  }
}

/**
 * Lo que entendió la IA, o null si tardó, falló o contestó algo que no sirve.
 * Si todos los servicios están topeados tira IaLimitada (de ia-cadena).
 */
export async function interpretarConIa(
  configuracion: ConfiguracionIa,
  mensaje: string,
  historial: readonly TurnoAsistenteGestion[] = [],
  llamar: typeof fetch = fetch,
  /** Por qué no contestó cada servicio (para el log y el aviso). */
  alFallar: (motivo: string) => void = () => undefined,
  /** Lo que enseñó la farmacia (preguntas frecuentes). */
  aprendidas: readonly RespuestaAprendida[] = [],
  /** Las herramientas de esta farmacia para este usuario. */
  herramientas?: HerramientasDelPedido,
): Promise<Interpretacion | null> {
  const crudo = await enCadena(
    configuracion,
    "entender",
    (servicio, modelo, tiempoMs) =>
      pedirJson(
        servicio,
        modelo,
        [
          {
            role: "system",
            content: instruccionesParaEntender(aprendidas, herramientas),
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
        1200,
        0,
        llamar,
        (motivo) => alFallar(`${modelo}: ${motivo}`),
        true,
        tiempoMs,
      ),
  );
  if (crudo === null) alFallar("ningún servicio contestó a tiempo");
  return leerInterpretacion(crudo);
}

/** Los renglones leídos sin IA de lo que sigue al cliente o al pedido. */
export function renglonesSinIaLimpios(resto: string): RenglonPedido[] {
  return renglonesSinIa(resto)
    .map((r) => ({
      // \s (espacios): la versión de la droguería tenía /s+/ y cambiaba
      // cada letra «s» por un espacio (SISTEMA-135).
      busqueda: r.busqueda.replace(/\s+/g, " ").trim().slice(0, 100),
      cantidad: r.cantidad,
    }))
    .filter(
      (r) =>
        r.busqueda.length >= 2 &&
        /[a-záéíóúñ]{2,}/i.test(r.busqueda) &&
        r.cantidad >= 1 &&
        r.cantidad <= CANTIDAD_MAXIMA,
    )
    .slice(0, RENGLONES_MAXIMOS);
}

/**
 * Un pedido de preventa leído sin IA (cuando los servicios no contestan):
 * «pedido de preventa para Juan Pérez con agiolax 100 g 5, actron 5» o un
 * producto por renglón. La cantidad es el número suelto al principio o al
 * final del renglón (el «100 g» o «× 5 ml» del medio es la presentación).
 */
export function pedidoPorReglas(
  mensaje: string,
): Extract<Interpretacion, { intencion: "crear_pedido" }> | null {
  if (!/\bpedido\b/i.test(mensaje)) return null;
  const quien = /\bpara\s+(?:el\s+|la\s+)?(.+?)(?=\s+con\b|\s*[:\n]|$)/i.exec(
    mensaje,
  )?.[1];
  const cliente = quien?.trim().replace(/[.,;]+$/, "");
  if (!cliente || cliente.length < 2) return null;
  // Lo que viene después del cliente: «con …», «: …» o los renglones.
  const desde = mensaje.indexOf(quien!) + quien!.length;
  const renglones = renglonesSinIaLimpios(
    mensaje.slice(desde).replace(/^\s*(con|:)\s*/i, ""),
  );
  return renglones.length
    ? { intencion: "crear_pedido", cliente, renglones }
    : null;
}

/**
 * Una venta leída sin IA (SISTEMA-135): «armame una venta con 2 ibuprofeno
 * 400 y un actron», «cargá en ventas: …». Sin la palabra pedido.
 */
export function ventaPorReglas(
  mensaje: string,
): Extract<Interpretacion, { intencion: "crear_venta" }> | null {
  const venta = /\b(venta|ventas|vendele|vende)\b/i.exec(mensaje);
  if (!venta || /\bpedido\b/i.test(mensaje)) return null;
  // «Mostrame las ventas anuladas de hoy» las quiere ver (SISTEMA-215).
  if (
    /^(y )?(mostra|ver\b|lista|pasame (las|la lista)|decime|cual|que\b|cuant|quien|a que hora|hay\b|como\b)/.test(
      normalizado(mensaje),
    )
  )
    return null;
  // «Ventas de la semana» o «ventas del mes» preguntan por un período.
  if (
    /\bventas? (de |del |en )?(el |la |las |los |este |esta |estos |ultim[oa]s? )*(hoy|ayer|dia|semana|mes|ano|quincena|\d+ dias|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/.test(
      normalizado(mensaje),
    )
  )
    return null;
  const resto = mensaje
    .slice(venta.index + venta[0].length)
    .replace(/^\s*(con|:)\s*/i, "");
  const renglones = renglonesSinIaLimpios(resto);
  return renglones.length ? { intencion: "crear_venta", renglones } : null;
}

// ── Documentos ────────────────────────────────────────────────────────────

export type DocumentoEntendido = {
  tipo: TipoDeDocumento | null;
  /** El proveedor que emite la factura o la lista (nombre como figura). */
  proveedor?: string;
  /** El cliente de la venta o del pedido. */
  cliente?: string;
  /** Si el usuario ya dijo si es una venta o un pedido de preventa. */
  uso?: "venta" | "pedido";
};

const Documento = z.object({
  tipo: suelto(
    z.enum([
      "factura_proveedor",
      "pedido_cliente",
      "lista_precios",
      "ingreso_stock",
    ]),
  ),
  proveedor: suelto(texto),
  cliente: suelto(texto),
  uso: suelto(z.enum(["venta", "pedido"])),
});

/**
 * Qué documento subió el usuario y de quién es, con lo que escribió y las
 * primeras filas del archivo. Null si la IA no contestó (van las reglas).
 */
export async function entenderDocumentoConIa(
  configuracion: ConfiguracionIa,
  entrada: { nombre: string; mensaje: string; muestra: string },
  llamar: typeof fetch = fetch,
): Promise<DocumentoEntendido | null> {
  const crudo = await enCadena(
    configuracion,
    "entender",
    (servicio, modelo, tiempoMs) =>
      pedirJson(
        servicio,
        modelo,
        [
          {
            role: "system",
            content: [
              "Sos el asistente de una farmacia argentina (vende medicamentos y productos de farmacia al público). El usuario subió un archivo al sistema de gestión.",
              "Decidí qué documento es y respondé SOLO un JSON: {tipo, proveedor, cliente, uso}.",
              '- tipo: "factura_proveedor" (factura, remito o comprobante de compra que le hizo un proveedor, droguería o laboratorio a la farmacia), "pedido_cliente" (lista de productos con cantidades que quiere llevar o encargar un cliente), "lista_precios" (lista de precios de un proveedor o droguería, sin cantidades) o "ingreso_stock" (mercadería que llegó o un ajuste: productos con cantidades para sumar o sacar del stock de la farmacia, sin ser una factura). null si no se sabe.',
              "- proveedor: el nombre del proveedor, droguería o laboratorio que emite la factura o la lista, como figura en el documento o en el mensaje; si no, null.",
              "- cliente: el cliente de la venta o del pedido, como lo nombra el usuario o el documento; si no, null.",
              '- uso: "venta" si el usuario dice que lo cargues como venta (en Ventas), "pedido" si dice pedido de preventa; si no lo dice, null.',
              "Lo que dice el usuario manda sobre el contenido.",
            ].join("\n"),
          },
          {
            role: "user",
            content: `Mensaje del usuario: ${entrada.mensaje.slice(0, 500) || "(nada)"}\nArchivo: ${entrada.nombre}\nPrimeras filas:\n${entrada.muestra}`,
          },
        ],
        600,
        0,
        llamar,
        undefined,
        true,
        tiempoMs,
      ),
  );
  const salida = Documento.safeParse(crudo);
  if (!salida.success) return null;
  const limpio = (v: string | null | undefined) =>
    v?.replace(/\s+/g, " ").trim().slice(0, 120) || undefined;
  return {
    tipo: salida.data.tipo ?? null,
    ...(limpio(salida.data.proveedor)
      ? { proveedor: limpio(salida.data.proveedor)! }
      : {}),
    ...(limpio(salida.data.cliente)
      ? { cliente: limpio(salida.data.cliente)! }
      : {}),
    ...(salida.data.uso ? { uso: salida.data.uso } : {}),
  };
}

// ── 2. Redactar ───────────────────────────────────────────────────────────

export type ParaRedactar = {
  drogueria: string;
  /** Sin indicar, farmacia (SISTEMA-178). */
  rubro?: Rubro;
  usuario: string;
  /** Qué entendió el paso 1. */
  intencion: string;
  /** Lo que juntó el sistema (texto armado por el sistema). */
  datos: string;
  historial: readonly TurnoAsistenteGestion[];
  mensaje: string;
};

function instruccionesParaRedactar(entrada: ParaRedactar) {
  return [
    `Sos el asistente interno del sistema de gestión de ${entrada.drogueria}, una farmacia argentina (vende medicamentos y productos de farmacia al público). Le escribís a ${entrada.usuario}, que trabaja en la farmacia.`,
    "Cómo escribís: español rioplatense (vos), claro y al grano, como un compañero que conoce el sistema. Texto plano, sin markdown (nada de ** ni #). Cada ítem de una lista en su propio renglón, empezando con • (en el JSON, separá los renglones con \\n). Respuestas cortas: como mucho 12 renglones.",
    "Contestá siempre con una oración completa que repita de qué se habla y el período («Este mes compraron 8 clientes.», no «8»). Una lista va con una frase antes que diga qué es («Estos 5 lotes vencen en enero:»). No copies los renglones de DATOS tal cual: contalos con tus palabras.",
    "Reglas de precisión, sin excepción:",
    "1. Importes, saldos, stock, fechas, números de pedido o de comprobante: usá SOLO lo que está en DATOS, copiando los números y las fechas tal cual (formato $ 1.234,56; fechas como 1/1, no 01/01). No calcules, no redondees, no sumes ni restes.",
    "2. Si DATOS no alcanza para contestar, decilo; no adivines.",
    "3. No registrás nada: las operaciones se confirman en la ventana que abre el sistema. No digas que hiciste algo que no está en DATOS.",
    "4. En la farmacia el PVP es el precio de venta al público: un medicamento con PVP vende a ese precio (lo actualiza el padrón a las 9 y a las 17); los productos sin PVP tienen un precio de venta manual. No los confundas con el costo.",
    "5. Si explicás cómo se hace algo en el sistema: contestá SÓLO lo que preguntó, con los pasos de DATOS en ese orden, y nombrá los botones, pestañas y campos EXACTAMENTE como están entre «» en DATOS, con las «» («Nuevo cliente», no «el botón de alta»). No agregues pasos, campos ni pantallas que no estén en DATOS.",
    "6. Contestá lo que pregunta: si pregunta por lo vencido, hablá de lo vencido; no repitas todo DATOS si no hace falta.",
    "7. Si DATOS trae reportes: contestá primero lo puntual (el cliente que más debe, el producto que más ganancia deja…) con su número, y después, si suma, los 2 o 3 siguientes del ranking. Decí el período. Si DATOS no tiene lo que pregunta (por ejemplo, tu usuario no tiene permiso para esa parte), decilo y sugerí mirar la pantalla Reportes.",
    "8. Una lista larga (vencimientos, productos, clientes): mostrá como mucho los 10 primeros y decí cuántos hay en total si DATOS lo dice.",
    "9. Si en el período anterior no hubo movimiento, no compares ni digas que «es el mismo»: decí que antes no hubo ventas (o compras, o cobros).",
    "10. No deduzcas ni expliques cálculos que no están en DATOS: si pregunta algo que DATOS no dice (por ejemplo, deudas de más de 30 días y DATOS sólo da el atraso más viejo de cada cliente), contestá con lo que sí dice.",
    "11. Si el resultado es cero o no hay nada, decilo en una oración y, si sirve, qué sí hay («Hoy todavía no hay ventas; este mes van 230.» sólo si ese dato está).",
    'Respondé SOLO un objeto JSON: {"respuesta": "el texto"}.',
    "",
    `Lo que entendió el sistema que pide: ${entrada.intencion}.`,
    `DATOS:\n${entrada.datos || "(no hay datos)"}`,
  ].join("\n");
}

const Redactada = z.union([
  z.object({ respuesta: z.string().min(1).max(4000) }),
  z
    .object({ texto: z.string().min(1).max(4000) })
    .transform(({ texto }) => ({ respuesta: texto })),
]);

/**
 * La respuesta redactada, o null si la IA no está, falló, se pasó de largo o
 * escribió un número que no está en los datos (va la del sistema). Si
 * escribió un número sin respaldo y queda tiempo, se le pide una vez más que
 * la corrija (SISTEMA-137): un «01/01» o un redondeo no tiran toda la redacción.
 */
export async function redactarConIa(
  configuracion: ConfiguracionIa,
  entrada: ParaRedactar,
  llamar: typeof fetch = fetch,
  alDescartar: (motivo: string) => void = () => undefined,
): Promise<string | null> {
  if (!configuracion.redactar) return null;
  const mensajes: MensajeIa[] = [
    {
      role: "system",
      content: instruccionesDelRubro(
        instruccionesParaRedactar(entrada),
        entrada.rubro,
      ),
    },
    ...entrada.historial.map((t): MensajeIa => ({
      role: t.quien === "usuario" ? "user" : "assistant",
      content: t.texto.slice(0, LARGO_DEL_MENSAJE),
    })),
    { role: "user", content: entrada.mensaje.slice(0, LARGO_DEL_MENSAJE) },
  ];
  const fuentes = [
    entrada.datos,
    entrada.mensaje,
    ...entrada.historial.map((t) => t.texto),
  ];
  for (let intento = 1; intento <= 2; intento++) {
    const respuesta = await redactarUnaVez(
      configuracion,
      mensajes,
      llamar,
      alDescartar,
    );
    if (respuesta === null) return null;
    const inventado = numeroSinRespaldo(respuesta, fuentes);
    const sinImportes = perdioLosImportes(respuesta, entrada.datos);
    if (!inventado && !sinImportes) return respuesta;
    alDescartar(
      inventado
        ? `escribió "${inventado}", que no está en los datos`
        : "sacó los importes que están en los datos",
    );
    const queda =
      configuracion.hasta === undefined
        ? Infinity
        : configuracion.hasta - Date.now();
    if (queda < 2 * MINIMO_PARA_PEDIR_MS) return null;
    mensajes.push(
      { role: "assistant", content: JSON.stringify({ respuesta }) },
      {
        role: "user",
        content: inventado
          ? `Escribiste «${inventado}», que no está en DATOS. Reescribí la respuesta copiando los números y las fechas tal cual están en DATOS (sin redondear ni calcular). Si un dato no está, no lo pongas. Respondé SOLO el JSON {"respuesta": "..."}.`
          : `DATOS trae precios o importes y tu respuesta no tiene ninguno: no digas que no hay. Reescribí la respuesta con los precios tal cual están en DATOS. Respondé SOLO el JSON {"respuesta": "..."}.`,
      },
    );
  }
  return null;
}

/** Lo más largo que se muestra en el panel; más es un volcado de DATOS. */
const LARGO_DE_LA_RESPUESTA = 3500;

/** Un pedido de redacción a la cadena; el texto limpio o null. */
async function redactarUnaVez(
  configuracion: ConfiguracionIa,
  mensajes: MensajeIa[],
  llamar: typeof fetch,
  alDescartar: (motivo: string) => void,
): Promise<string | null> {
  const crudo = await enCadena(
    configuracion,
    "redactar",
    async (servicio, modelo, tiempoMs) => {
      const desde = Date.now();
      const pedir = (modoJson: boolean, tiempo: number) =>
        pedirJson(
          servicio,
          modelo,
          mensajes,
          1500,
          0.3,
          llamar,
          (motivo) => alDescartar(`${modelo}: ${motivo}`),
          modoJson,
          tiempo,
        );
      return (
        (await pedir(true, tiempoMs)) ??
        (await pedir(
          false,
          Math.max(tiempoMs - (Date.now() - desde), MINIMO_PARA_PEDIR_MS),
        ))
      );
    },
  );
  const salida = Redactada.safeParse(crudo);
  if (!salida.success) return null;
  const respuesta = salida.data.respuesta
    .replace(/\*\*|__|^#+\s*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!respuesta || respuesta.length > LARGO_DE_LA_RESPUESTA) {
    alDescartar(`respuesta vacía o de ${respuesta.length} letras`);
    return null;
  }
  return respuesta;
}

/**
 * La herramienta «reporte» (SISTEMA-137) se describe con la fecha de hoy, para
 * que «en noviembre» llegue como fechas.
 */
function descripcionDelReporte(hoy: string) {
  return `"reporte": cualquier pregunta de análisis del negocio que sale de los reportes: rentabilidad, ganancia y margen («¿qué producto tiene más rentabilidad?», «¿cuánto ganamos este mes?», «¿qué laboratorio o categoría deja más margen?»), lo más y lo menos vendido, productos que no se mueven, en alza o en caída, ventas por día, hora, día de la semana, medio de pago, categoría o sucursal, ticket promedio, devoluciones, descuentos, cuánto se vendió con factura y cuánto con comprobante interno, ventas y margen por laboratorio, lo vendido debajo del costo, valor del stock, faltantes, qué reponer, qué está por vencer o vencido, sobrestock y plata parada, stock por laboratorio o sucursal, cuánto compramos y a qué proveedor o droguería, a cuál conviene comprarle, aumentos de costo, mercadería sin recibir, calendario de pagos, cuánto tardamos en pagar a los proveedores, qué clientes compran más, cuáles dejaron de comprar o compraron menos, qué compra cada cliente, quién debe más fiado y atraso de la deuda, cobranzas, cuánto tardan en pagar los clientes de cuenta corriente, pedidos de preventa por preventista o estado, «¿cómo venimos este mes?». temas: lista de 1 a ${TEMAS_POR_PREGUNTA} entre ${TEMAS_DE_REPORTE.map((t) => `"${t}"`).join(", ")}: los que hacen falta para contestar ("resumen" es el panorama general; "inventario" es el stock de hoy y los vencimientos; "clientes" son los clientes identificados, sus cuentas corrientes y cobranzas). periodo: ${PERIODOS_DE_REPORTE.map((p) => `"${p}"`).join(", ")} ("ultimos_30" si no lo dice), o desde y hasta (AAAA-MM-DD) si nombra fechas o un mes («en noviembre» → desde ${hoy.slice(0, 4)}-11-01 hasta ${hoy.slice(0, 4)}-11-30). Las preguntas sobre UN cliente, UN producto, UNA venta o UN proveedor puntual van a saldo_cliente, producto, ultimas_ventas o deuda_proveedor; los rankings, totales y comparaciones van a reporte.`;
}
