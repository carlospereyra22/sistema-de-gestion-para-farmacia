import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";

import type { Rubro } from "@gestion/contracts";

import { MedicineCatalogService } from "../catalog/medicine-catalog.service";
import { MonografiasService } from "../catalog/monografias.service";
import { respuestaDelRubro } from "../organizations/modulos";
import { PrismaService } from "../prisma/prisma.service";
import {
  atajoDelDocumento,
  PRODUCTOS_EN_EL_CHAT,
  type ProductoParaElAsistente,
  ATAJOS_DE_LA_CUENTA,
  atajosDeOfertas,
  atajosDePedidos,
  atajosDeProductos,
  atajosDelCatalogo,
  atajosDelSaludo,
  atajosParaLaIa,
  alternativasDe,
  atajosValidos,
  busquedaDeEquivalentes,
  comprobanteDeLaCharla,
  comoAlternativa,
  datosGenerales,
  nombreDelPedido,
  RENGLONES_DEL_ARCHIVO,
  textoDeOfertasPorCantidad,
  esPorCantidad,
  textoDeLaFicha,
  documentoDeLosAtajos,
  fichaDeLaBase,
  fichasDeProductos,
  interpretarPorReglas,
  LARGO_PREGUNTA,
  LARGO_RESPUESTA,
  MAX_RESPUESTAS,
  nombreDeProducto,
  otroComponente,
  normalizar,
  parteDelCatalogo,
  pideElContenido,
  PENDIENTE_VENCE_MS,
  productoDeLaCharla,
  productoPuntual,
  referenciaDeLaMarca,
  respuestaDeLaFicha,
  respuestaDeComprobante,
  sinDudasPorReglas,
  tandasPorConversacion,
  textoDeCuenta,
  textoDelContenido,
  textoDeHorario,
  textoDeLaBase,
  textoDelCatalogo,
  textoDeOfertas,
  textoDeEquivalentes,
  textoDePedidos,
  textoDeProductos,
  textoDeUnProducto,
  textos,
  atajosDelPedido,
  CANTIDAD_MAXIMA_DEL_CHAT,
  textoDelPedido,
  juntarPresentacion,
  variantesDeBusqueda,
  type ResultadoDelPedido,
  type RenglonPedido,
  type Atajo,
  type CriterioDeAlternativas,
  type Intencion,
  type Interpretacion,
  type RespuestaAprendida,
} from "./catalogo-chat-asistente";
import {
  textoDelProspecto,
  type FichaPublicada,
} from "./catalogo-chat-prospecto";
import { filasDelArchivo, renglonesDeFilas } from "./catalogo-chat-lista";
import {
  configuracionIa,
  conLaLista,
  faltaLaLista,
  IaLimitada,
  interpretarConIa,
  PLAZO_DEL_CHAT_MS,
  preguntaSinContestar,
  problemaConElBoton,
  productoSinRespaldo,
  redactarConIa,
  type ConfiguracionIa,
  type Turno,
} from "./catalogo-chat-ia";
import {
  avisoFueraDeHorario,
  feriadosGuardados,
  horarioGuardado,
  momentoArgentino,
} from "./catalogo-chat-reglas";
import {
  CatalogoChatService,
  PERMISOS_MENSAJES,
} from "./catalogo-chat.service";
import { CatalogoOnlineService } from "./catalogo-online.service";
import {
  CatalogoPublicoService,
  minimoDelUsuario,
  type SesionPortal,
} from "./catalogo-publico.service";

/**
 * Si contestar un mensaje falla, cuándo se vuelve a intentar (DRO-42). Antes
 * quedaba tomado TOMADO_MS (2 minutos), pensado para un proceso que se corta.
 */
const REINTENTO_MS = 30_000;
/** Cada cuánto mira si hay mensajes para contestar. */
const CADA_MS = 2_000;
/** La charla de antes que se tiene en cuenta: últimos mensajes de las últimas horas. */
const MENSAJES_DE_CONTEXTO = 8;
const CONTEXTO_MS = 3 * 60 * 60_000;
/** Sin IA, las repreguntas se entienden con los últimos mensajes de la farmacia. */
const MENSAJES_DE_LA_FARMACIA = 3;

/**
 * "¿Y para qué sirve?", "¿hay algo más barato?": si no nombra el producto,
 * el que venía preguntando (lo que dijeron las reglas o, si no, el último
 * producto de la charla).
 */
function conBusquedaDeLaCharla(
  interpretacion: Interpretacion,
  porReglas: Interpretacion,
  anteriores: readonly string[],
): Interpretacion {
  if (
    !["general", "alternativas"].includes(interpretacion.intencion) ||
    interpretacion.busqueda
  )
    return interpretacion;
  const busqueda = porReglas.busqueda ?? productoDeLaCharla(anteriores);
  return busqueda ? { ...interpretacion, busqueda } : interpretacion;
}

/** La marca de lo que busca: su primera palabra sin números ("amoxidal 500"). */
const marcaDe = (busqueda: string) =>
  normalizar(busqueda)
    .split(" ")
    .find((p) => /^[a-z]{4,}$/.test(p)) ?? null;

/** Qué entendió el sistema, en palabras, para la IA que redacta. */
const DESCRIPCION_DE: Record<Intencion, string> = {
  persona: "quiere hablar con una persona",
  pedido: "sus pedidos",
  cuenta: "su cuenta corriente (saldo y comprobantes por pagar)",
  comprobante:
    "el comprobante o la factura de una compra para ver, imprimir o guardar en PDF",
  ofertas: "las ofertas",
  catalogo: "cómo se usa el catálogo o sus condiciones",
  general:
    "una consulta sobre un medicamento o producto (para qué sirve, el prospecto, cómo se toma, si es bajo receta, qué droga tiene)",
  producto: "stock, precio o la ficha de un producto",
  alternativas:
    "alternativas a un producto: otras con la misma droga, de otra marca o más baratas",
  pedir: "quiere sumar productos al carrito para su pedido",
  repetir: "quiere repetir un pedido anterior",
  devolucion:
    "le llegó mercadería vencida o en mal estado, o pregunta cómo devolverla",
  horario: "el horario de atención",
  saludo: "un saludo",
  gracias: "un agradecimiento",
  aprendida: "una pregunta frecuente que el equipo ya contestó",
  desconocida: "algo que el sistema no reconoce",
};
/** Deja terminar el arranque antes de la primera vuelta. */
const PRIMERA_VUELTA_MS = 10_000;
/** Cuánto tiempo tiene tomado un mensaje el worker antes de que otro lo reintente. */
const TOMADO_MS = 2 * 60_000;
/**
 * Cuántos mensajes toma por vuelta y cuántas conversaciones contesta a la
 * vez: con IA cada respuesta tarda unos segundos y, con muchas droguerías y
 * farmacias, de a uno se atrasarían. Dentro de una conversación, en orden.
 */
const POR_VUELTA = 40;
const CONVERSACIONES_A_LA_VEZ = 8;
/** Enseñarle al asistente es configurarlo: no alcanza con atender. */
const PERMISOS_ENSENAR = ["PREVENTA_MANAGE", "CATALOGO_ONLINE_MANAGE"] as const;
/** Hasta cuántas conversaciones se le piden al asistente de una vez. */
const PEDIDOS_AL_ASISTENTE = 200;

/** Lo que el sistema sabe para contestar un mensaje. */
type Hechos = {
  texto: string;
  datos: string;
  resuelto: boolean;
  aprendidaId?: string;
  atajos: Atajo[];
  /**
   * Los únicos productos que puede listar la IA con precio (alternativas:
   * no puede sumar uno de la charla de antes).
   */
  productos?: string[];
  /**
   * La respuesta va tal cual, sin que la redacte la IA: el prospecto (DRO-43).
   * Es información médica y la IA se comía la guía y decía "no lo tengo".
   */
  sinRedactar?: boolean;
};

export type RespuestaNueva = { question: string; answer: string };
export type CambioRespuesta = {
  question?: string;
  answer?: string;
  active?: boolean;
};

const limpio = (texto: string) => texto.replace(/\s+/g, " ").trim();

/**
 * Asistente automático del chat del catálogo (DRO-39). Los mensajes que le
 * tocan quedan pendientes en la base (`botPendingAt`) y este proceso los
 * contesta en el worker: con dos copias de la API, o si se corta, nadie
 * contesta dos veces ni se pierde un pendiente. Se apaga con
 * CATALOG_CHAT_BOT_WORKER=off.
 */
@Injectable()
export class CatalogoChatAsistenteService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger("AsistenteChat");
  private timer: NodeJS.Timeout | undefined;
  private corriendo = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: CatalogoChatService,
    private readonly publico: CatalogoPublicoService,
    private readonly gestion: CatalogoOnlineService,
    // El prospecto de cada marca y la guía por droga (DRO-42).
    private readonly monografias: MonografiasService,
    private readonly medicamentos: MedicineCatalogService,
  ) {}

  onModuleInit() {
    if (process.env.CATALOG_CHAT_BOT_WORKER === "off") return;
    this.timer = setTimeout(() => void this.vuelta(), PRIMERA_VUELTA_MS);
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }

  private async vuelta() {
    try {
      await this.procesarPendientes();
    } catch (cause) {
      this.logger.error(
        "No se pudieron contestar los mensajes pendientes del chat.",
        cause instanceof Error ? cause.stack : undefined,
      );
    }
    this.timer = setTimeout(() => void this.vuelta(), CADA_MS);
  }

  /** Una vuelta: toma los pendientes (sin pisarse con otra copia) y los contesta. */
  async procesarPendientes(llamar: typeof fetch = fetch) {
    if (this.corriendo) return 0;
    this.corriendo = true;
    try {
      // Tomarlos corre su marca hacia adelante: si este proceso se corta,
      // otra vuelta los vuelve a tomar después de TOMADO_MS. Con la hora de la
      // API, la misma con que se marcan: el reloj de la base puede estar unos
      // milisegundos atrás y el mensaje recién marcado quedaba para después.
      const ahora = new Date();
      const tomados = await this.prisma.$queryRaw<
        { id: string; chatId: string }[]
      >`
        UPDATE "CatalogChatMessage"
        SET "botPendingAt" = ${new Date(ahora.getTime() + TOMADO_MS)}
        WHERE id IN (
          SELECT id FROM "CatalogChatMessage"
          WHERE "botPendingAt" IS NOT NULL AND "botPendingAt" <= ${ahora}
          ORDER BY "botPendingAt"
          LIMIT ${POR_VUELTA}
          FOR UPDATE SKIP LOCKED
        )
        RETURNING id, "chatId"`;
      const tandas = tandasPorConversacion(tomados);
      // Varias conversaciones a la vez; los mensajes de cada una, en orden.
      const contestarTanda = async (ids: readonly string[]) => {
        for (const id of ids) {
          try {
            await this.contestar(id, llamar);
          } catch (cause) {
            this.logger.warn(
              `No se pudo contestar el mensaje ${id}; se reintenta.`,
            );
            this.logger.debug(cause instanceof Error ? cause.stack : cause);
            await this.reintentarEnUnRato(id);
          }
        }
      };
      let siguiente = 0;
      await Promise.all(
        Array.from(
          { length: Math.min(CONVERSACIONES_A_LA_VEZ, tandas.length) },
          async () => {
            while (siguiente < tandas.length)
              await contestarTanda(tandas[siguiente++]!);
          },
        ),
      );
      return tomados.length;
    } finally {
      this.corriendo = false;
    }
  }

  /** Si sigue pendiente, se vuelve a intentar en {@link REINTENTO_MS}. */
  private async reintentarEnUnRato(messageId: string) {
    try {
      await this.prisma.catalogChatMessage.updateMany({
        where: { id: messageId, botPendingAt: { not: null } },
        data: { botPendingAt: new Date(Date.now() + REINTENTO_MS) },
      });
    } catch {
      // Sin base: queda tomado y se reintenta a los TOMADO_MS.
    }
  }

  private async contestar(messageId: string, llamar: typeof fetch) {
    const mensaje = await this.prisma.catalogChatMessage.findUnique({
      where: { id: messageId },
      include: {
        chat: {
          select: {
            customerId: true,
            branchId: true,
            customer: { select: { name: true } },
          },
        },
      },
    });
    if (!mensaje || mensaje.author !== "CUSTOMER" || !mensaje.portalUserId)
      return this.terminar(messageId, {});
    // Muy viejo (el worker estuvo caído): ya no tiene sentido contestar solo.
    // Si lo pidió el equipo con el botón, cuenta desde ese pedido.
    const desde = mensaje.botRequestedAt ?? mensaje.createdAt;
    if (Date.now() - desde.getTime() > PENDIENTE_VENCE_MS)
      return this.terminar(messageId, { botUnanswered: true });
    const entrada = {
      id: mensaje.id,
      organizationId: mensaje.organizationId,
      chatId: mensaje.chatId,
      // Contesta con el stock de la sucursal de la conversación (SISTEMA-173).
      branchId: mensaje.chat.branchId,
      createdAt: mensaje.createdAt,
      body: mensaje.body,
      portalUserId: mensaje.portalUserId,
      farmacia: mensaje.chat.customer.name,
      archivo:
        mensaje.attachmentName && mensaje.attachmentType
          ? { nombre: mensaje.attachmentName, tipo: mensaje.attachmentType }
          : null,
    };
    let armada: Awaited<ReturnType<typeof this.armarRespuesta>>;
    try {
      armada = await this.armarRespuesta(entrada, llamar);
    } catch (error) {
      if (!(error instanceof IaLimitada)) throw error;
      // Todos los servicios en su tope: contesta enseguida sin IA (SISTEMA-164,
      // la respuesta tiene que ser rápida). Antes el mensaje esperaba hasta
      // 30 s a que se liberara un tope.
      this.logger.warn(
        "Todos los servicios de IA están en su tope: el asistente contesta sin IA.",
      );
      armada = await this.armarRespuesta(entrada, llamar, { sinIa: true });
    }
    if (!armada) return this.terminar(messageId, {});
    const { texto, resuelto } = armada;
    // Pidió una persona: se calla hasta que conteste alguien del equipo.
    if (armada.pausar)
      await this.prisma.catalogChat.update({
        where: { id: mensaje.chatId },
        data: { botPausedAt: new Date() },
      });
    if (armada.aprendidaId)
      await this.prisma.catalogChatAnswer.update({
        where: { id: armada.aprendidaId },
        data: { uses: { increment: 1 } },
      });

    // Si no supo contestar dos veces seguidas, la segunda sólo se anota para
    // el equipo: no se llena la conversación de "no sé". Con un botón
    // (un comprobante, la búsqueda...) va igual: algo le sirve.
    if (
      !resuelto &&
      !armada.atajos.length &&
      (await this.yaNoSupoAntes(mensaje))
    ) {
      return this.terminar(messageId, { botUnanswered: true });
    }
    await this.chat.guardarDelAsistente(
      mensaje.organizationId,
      mensaje.chat.customerId,
      mensaje.chat.branchId,
      mensaje.id,
      texto,
      armada.atajos,
    );
    return this.terminar(messageId, { botUnanswered: !resuelto });
  }

  /**
   * Las condiciones de la farmacia en su ficha (cuenta corriente, plazo,
   * límite, cómo recibe, factura o remito), para que la IA conteste sin que
   * se lo enseñen (DRO-40).
   */
  private async fichaDeLaFarmacia(customerId: string) {
    const cliente = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        creditEnabled: true,
        creditLimitMinor: true,
        accountTermDays: true,
      },
    });
    if (!cliente) return undefined;
    return textoDeLaFicha({
      creditEnabled: cliente.creditEnabled,
      creditLimitMinor: cliente.creditLimitMinor?.toString() ?? null,
      accountTermDays: cliente.accountTermDays,
    });
  }

  /**
   * La respuesta del asistente a un mensaje de la farmacia, sin guardar nada
   * (lo guarda `contestar`). Null si el asistente no tiene que contestar:
   * catálogo o asistente apagados, o el usuario ya no puede entrar.
   */
  async armarRespuesta(
    mensaje: {
      id: string;
      organizationId: string;
      chatId: string;
      /** Sucursal de la conversación (SISTEMA-173); sin ella, la del catálogo. */
      branchId?: string;
      createdAt: Date;
      body: string;
      portalUserId: string;
      /** El nombre de la farmacia cliente. */
      farmacia: string;
      /** Un archivo con la lista de lo que pide (DRO-40). */
      archivo?: { nombre: string; tipo: string } | null;
    },
    llamar: typeof fetch = fetch,
    opciones: { sinIa?: boolean } = {},
  ): Promise<{
    texto: string;
    resuelto: boolean;
    /** Pidió una persona: hay que pausar el asistente en la conversación. */
    pausar: boolean;
    /** La respuesta aprendida que usó (para contar sus usos). */
    aprendidaId?: string;
    /** Los botones de atajo que van debajo del mensaje. */
    atajos: Atajo[];
  } | null> {
    const ajustes = await this.prisma.catalogSettings.findUnique({
      where: { organizationId: mensaje.organizationId },
      select: { slug: true },
    });
    const catalogo = ajustes
      ? await this.publico
          .catalogo(ajustes.slug, mensaje.branchId ?? null)
          .catch(() => null)
      : null;
    if (!catalogo?.chatEnabled || !catalogo.chatBotEnabled) return null;
    const sesion = await this.publico.sesionDelUsuario(
      catalogo,
      mensaje.portalUserId,
    );
    if (!sesion) return null;

    // Una lista de productos en un archivo (DRO-40): se lee y se arma el
    // pedido, sin IA (no hay nada que entender ni redactar).
    if (mensaje.archivo) {
      const hechos = await this.pedidoDelArchivo(
        mensaje.id,
        mensaje.archivo,
        catalogo,
        sesion,
      );
      return { ...hechos, pausar: false, atajos: atajosValidos(hechos.atajos) };
    }

    const respuestas = await this.prisma.catalogChatAnswer.findMany({
      where: { organizationId: mensaje.organizationId, active: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, question: true, answer: true },
      take: MAX_RESPUESTAS,
    });
    const historial = await this.historial(mensaje);
    const configurada = opciones.sinIa ? null : configuracionIa();
    // Un plazo para todo el mensaje, entre entender y redactar (DRO-42).
    const ia = configurada
      ? { ...configurada, hasta: Date.now() + PLAZO_DEL_CHAT_MS }
      : null;
    let consulta = mensaje.body;
    let historialDeLaConsulta = historial;
    let interpretacion = await this.interpretar(
      ia,
      mensaje.body,
      respuestas,
      historial,
      llamar,
      catalogo.organization.rubro,
    );
    // «buenas» después de una pregunta que nadie contestó (se mandó con el
    // asistente apagado, SISTEMA-137): se contesta esa pregunta con sus datos.
    // Si no, la IA la ve en la charla y la contesta sin datos.
    const pendiente =
      interpretacion.intencion === "saludo"
        ? preguntaSinContestar(historial)
        : null;
    if (pendiente) {
      const anteriores = historial.slice(0, -1);
      const anterior = await this.interpretar(
        ia,
        pendiente,
        respuestas,
        anteriores,
        llamar,
        catalogo.organization.rubro,
      );
      if (!["saludo", "gracias", "desconocida"].includes(anterior.intencion)) {
        interpretacion = anterior;
        consulta = pendiente;
        historialDeLaConsulta = anteriores;
      }
    }

    if (interpretacion.intencion === "persona")
      // Fijo: el que la llama pausa el asistente en esta conversación.
      return {
        texto: textos.persona,
        resuelto: true,
        pausar: true,
        atajos: [],
      };
    // Vencido o en mal estado: foto y remito, y lo cambia el equipo (DRO-40).
    // Fijo, como la política de la droguería; si le llegó mal, el asistente
    // se calla hasta que conteste alguien.
    if (interpretacion.intencion === "devolucion")
      return {
        texto: interpretacion.llegoMal
          ? textos.devolucionLlegoMal
          : textos.devolucionPolitica,
        resuelto: true,
        pausar: Boolean(interpretacion.llegoMal),
        atajos: [],
      };

    const ahora = new Date();
    const horario = horarioGuardado(catalogo.chatHours);
    const feriados = feriadosGuardados(catalogo.chatHolidays);
    const horarioEnTexto = textoDeHorario(
      horario,
      feriados,
      momentoArgentino(ahora).fecha,
    );
    const guia = textoDelCatalogo({
      minimoMinor:
        minimoDelUsuario(catalogo.minimumOrderMinor, sesion)?.toString() ??
        null,
      minimoSoloEnvio: catalogo.minimumOrderScope === "DELIVERY",
      productosHabilitado: catalogo.productListEnabled,
      semaforoHabilitado: catalogo.stockLevelsEnabled,
    });
    const hechos = await this.hechos(interpretacion, {
      catalogo,
      sesion,
      respuestas,
      drogueria: catalogo.displayName,
      horario: horarioEnTexto,
      guia,
      mensaje: consulta,
      historial: historialDeLaConsulta,
    });
    const delSistema = respuestaDelRubro(
      hechos.texto,
      catalogo.organization.rubro,
    );
    let texto = delSistema;
    let resuelto = hechos.resuelto;
    // Con IA, la respuesta la redacta ella con esos datos (y si escribe
    // un número que no está en los datos, queda la del sistema). Un pedido
    // por el chat no: las cantidades y el botón son los del sistema (DRO-40).
    if (
      ia &&
      !hechos.sinRedactar &&
      interpretacion.intencion !== "gracias" &&
      interpretacion.intencion !== "pedir" &&
      interpretacion.intencion !== "repetir"
    ) {
      const redactada = await redactarConIa(
        ia,
        {
          drogueria: catalogo.displayName,
          rubro: catalogo.organization.rubro,
          farmacia: mensaje.farmacia,
          usuario: sesion.name,
          // Con lo que buscó: así no toma por un producto una palabra mal
          // escrita del mensaje ("albun ibuprofeno").
          intencion: interpretacion.busqueda
            ? `${DESCRIPCION_DE[interpretacion.intencion]} (buscó en el catálogo: «${interpretacion.busqueda}»)`
            : DESCRIPCION_DE[interpretacion.intencion],
          datos: `${hechos.datos}\n\n${atajosParaLaIa(hechos.atajos)}`,
          generales: datosGenerales({
            drogueria: catalogo.displayName,
            farmacia: mensaje.farmacia,
            usuario: sesion.name,
            momento: momentoArgentino(ahora),
            avisoFueraDeHorario: avisoFueraDeHorario(horario, ahora, feriados),
            hayHorario: horario.length > 0,
            horario: horarioEnTexto,
            catalogo: guia,
            ficha: await this.fichaDeLaFarmacia(sesion.customerId),
          }),
          historial: historialDeLaConsulta,
          mensaje: consulta,
        },
        llamar,
        (motivo) =>
          this.logger.warn(
            `Se descartó lo que redactó la IA (${motivo}): va la respuesta del sistema.`,
          ),
      );
      const documento = documentoDeLosAtajos(hechos.atajos);
      const sobraUnProducto =
        redactada && hechos.productos
          ? productoSinRespaldo(redactada.respuesta, hechos.productos)
          : null;
      const contradiceElBoton =
        redactada && documento
          ? problemaConElBoton(redactada.respuesta, documento)
          : sobraUnProducto
            ? `listó un producto que no está en los datos: «${sobraUnProducto}»`
            : null;
      if (contradiceElBoton)
        this.logger.warn(
          `Se descartó lo que redactó la IA (${contradiceElBoton}): va la respuesta del sistema.`,
        );
      // Dijo que no lo tiene y se comió la lista, pero el sistema encontró
      // productos ("albun ibuprofeno" tomado por una marca): va la del sistema.
      const negoLoQueHay =
        redactada &&
        interpretacion.intencion === "producto" &&
        redactada.resuelto === false &&
        faltaLaLista(redactada.respuesta, hechos.datos);
      if (negoLoQueHay)
        this.logger.warn(
          "Se descartó lo que redactó la IA (dijo que no estaba, pero hay productos): va la respuesta del sistema.",
        );
      if (redactada && !contradiceElBoton && !negoLoQueHay) {
        // Si contestó bien pero se comió la lista ("¿para qué sirve?" con
        // las opciones), va lo suyo y abajo la lista del sistema.
        // Lo que tenía un remito no son "opciones": ahí va el del sistema.
        texto = !faltaLaLista(redactada.respuesta, hechos.datos)
          ? redactada.respuesta
          : interpretacion.intencion === "comprobante"
            ? delSistema
            : conLaLista(redactada.respuesta, delSistema);
        // Un saludo no es una consulta que quedó sin contestar.
        // Un comprobante lo resuelve (o no) el sistema, que sabe si lo
        // encontró; un saludo no es una consulta que quedó sin contestar.
        resuelto =
          interpretacion.intencion === "comprobante"
            ? resuelto
            : (redactada.resuelto ??
                // Sin JSON (el reintento) no dice si resolvió: una duda sobre
                // el medicamento la contestó ella, con la ficha.
                (interpretacion.intencion === "general" || resuelto)) ||
              interpretacion.intencion === "saludo";
      }
    }
    return {
      texto,
      resuelto,
      pausar: false,
      aprendidaId: hechos.aprendidaId,
      atajos: atajosValidos(hechos.atajos),
    };
  }

  /**
   * Los datos reales para la pregunta: `texto` es la respuesta que arma el
   * sistema (sin IA, o si la de la IA no pasa el control); `datos`, lo que
   * recibe la IA para redactar.
   */
  private async hechos(
    interpretacion: Interpretacion,
    contexto: {
      catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>;
      sesion: SesionPortal;
      respuestas: readonly { id: string; question: string; answer: string }[];
      drogueria: string;
      horario: string;
      guia: string;
      mensaje: string;
      historial: readonly Turno[];
    },
  ): Promise<Hechos> {
    const { catalogo, sesion } = contexto;
    const listo = (texto: string, datos = texto, atajos: Atajo[] = []) => ({
      texto,
      datos,
      resuelto: true,
      atajos,
    });
    switch (interpretacion.intencion) {
      case "aprendida": {
        const elegida = contexto.respuestas.find(
          (r) => r.id === interpretacion.respuestaId,
        );
        if (!elegida) break;
        await this.prisma.catalogChatAnswer.update({
          where: { id: elegida.id },
          data: { uses: { increment: 1 } },
        });
        return listo(
          elegida.answer,
          `Respuesta que cargó el equipo para "${elegida.question}":\n${elegida.answer}`,
        );
      }
      case "pedido": {
        const pedidos = await this.publico.pedidosDelUsuario(
          catalogo,
          sesion.portalUserId,
        );
        const texto = textoDePedidos(pedidos, interpretacion);
        // A la IA, además del resumen, el detalle del pedido que nombra.
        return listo(
          texto,
          interpretacion.detalle || interpretacion.numero !== undefined
            ? texto
            : `${texto}\n\nDetalle del último pedido:\n${textoDePedidos(pedidos, { detalle: true })}`,
          atajosDePedidos(pedidos, interpretacion),
        );
      }
      case "cuenta": {
        // Sin cuenta corriente la consulta tira 404 (SISTEMA-137): no es un
        // error para reintentar, es la respuesta.
        const cuenta = await this.publico
          .cuentaDeLaSesion(catalogo, sesion)
          .catch((error: unknown) => {
            if (error instanceof NotFoundException) return null;
            throw error;
          });
        if (!cuenta) {
          const texto = textos.sinCuentaCorriente(contexto.drogueria);
          return listo(texto, texto);
        }
        const texto = textoDeCuenta(cuenta);
        return listo(texto, texto, [...ATAJOS_DE_LA_CUENTA]);
      }
      case "comprobante":
        return this.comprobante(interpretacion, catalogo, sesion, contexto);
      case "producto":
      case "general":
        if (!interpretacion.busqueda) {
          if (interpretacion.intencion === "producto") break;
          return listo(textos.deQueProducto);
        }
        return this.productos(
          interpretacion.intencion,
          interpretacion.busqueda,
          catalogo,
          sesion,
          contexto.mensaje,
        );
      case "alternativas":
        if (!interpretacion.busqueda) return listo(textos.deQueProducto);
        return this.alternativas(
          interpretacion.busqueda,
          interpretacion.criterio ?? "misma_droga",
          catalogo,
          sesion,
        );
      case "pedir":
        if (!interpretacion.renglones?.length)
          return listo(textos.deQueProducto);
        return this.pedir(interpretacion.renglones, catalogo, sesion);
      case "repetir":
        return this.repetir(interpretacion.numero, catalogo, sesion);
      case "ofertas": {
        if (interpretacion.porCantidad) {
          const encontrados = await this.publico.productosParaLaSesion(
            catalogo,
            sesion,
            {
              soloOfertas: true,
              pagina: 1,
              ...(interpretacion.busqueda
                ? { q: interpretacion.busqueda }
                : {}),
            },
          );
          const conEscalon = encontrados.items.filter((p) =>
            p.ofertas.some(esPorCantidad),
          );
          const texto = textoDeOfertasPorCantidad(
            encontrados.items,
            interpretacion.busqueda,
          );
          return {
            texto,
            datos: `${texto}\n\nOtros descuentos (precios especiales, cotizaciones) no están en el sistema: los ve el equipo.`,
            // Sin escalonados cargados, que lo vea el equipo.
            resuelto: conEscalon.length > 0,
            atajos: conEscalon.length
              ? atajosDeOfertas(conEscalon, interpretacion.busqueda)
              : [],
          };
        }
        const encontrados = await this.publico.productosParaLaSesion(
          catalogo,
          sesion,
          {
            soloOfertas: true,
            pagina: 1,
            ...(interpretacion.busqueda ? { q: interpretacion.busqueda } : {}),
          },
        );
        const texto = textoDeOfertas(
          encontrados.items,
          encontrados.total,
          interpretacion.busqueda,
        );
        return listo(
          texto,
          texto,
          atajosDeOfertas(encontrados.items, interpretacion.busqueda),
        );
      }
      case "horario":
        return listo(contexto.horario);
      case "catalogo":
        // Sin IA, sólo lo que preguntó; la IA recibe la guía entera.
        return listo(
          parteDelCatalogo(contexto.guia, contexto.mensaje),
          contexto.guia,
          atajosDelCatalogo(
            contexto.mensaje,
            await this.hayOfertas(catalogo, sesion),
          ),
        );
      case "saludo":
        return listo(
          textos.saludo(contexto.drogueria),
          textos.saludo(contexto.drogueria),
          atajosDelSaludo(await this.hayOfertas(catalogo, sesion)),
        );
      case "gracias":
        return listo(textos.gracias, "");
      default:
        break;
    }
    return {
      texto: textos.desconocida,
      datos: "",
      resuelto: false,
      atajos: [],
    };
  }

  /**
   * Stock, precio o una consulta sobre un producto. Si pregunta por uno en
   * particular, todo lo que se sabe de él y el botón a su ficha (y, si no
   * tiene stock, los que tienen la misma droga y concentración); si hay
   * varios, la lista y el botón al catálogo con esa búsqueda.
   */
  private async productos(
    intencion: "producto" | "general",
    busqueda: string,
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
    mensaje: string,
  ) {
    const buscar = (q: string) =>
      this.publico.productosParaLaSesion(catalogo, sesion, { q, pagina: 1 });
    // "actron 600 x 10" se busca "actron 600 x10" (DRO-40).
    busqueda = juntarPresentacion(busqueda);
    let encontrados = await buscar(busqueda);
    // "Actron 600mg" o "x10 comprimidos" con el catálogo que dice "600" y
    // "comp.": las otras formas de escribirlo.
    if (!encontrados.items.length) {
      const parecido = await this.buscarParecido(busqueda, buscar);
      if (parecido) {
        busqueda = parecido.busqueda;
        encontrados = parecido.encontrados;
      }
    }
    // "¿Necesita receta el Amoxidal 500?" sin esa presentación: las otras de
    // la marca, avisando que esa no está.
    let aviso: string | null = null;
    const marca = marcaDe(busqueda);
    if (!encontrados.items.length && marca && marca !== normalizar(busqueda)) {
      const deLaMarca = await buscar(marca);
      if (deLaMarca.items.length) {
        encontrados = deLaMarca;
        aviso = `No tenemos «${busqueda}», pero sí estas presentaciones de ${marca.charAt(0).toUpperCase()}${marca.slice(1)}:`;
        busqueda = marca;
      }
    }
    // Una marca que no tenemos: lo que dice la base de medicamentos y lo que
    // hay con la misma droga.
    if (!encontrados.items.length) {
      const deLaBase = await this.conLaDrogaDeLaBase(
        busqueda,
        catalogo,
        sesion,
      );
      if (deLaBase) {
        // "¿Cómo se toma el Ibupirac?" sin Ibupirac en el catálogo: la guía
        // de su droga y lo que hay con ella (DRO-43).
        const guia =
          intencion === "general" ? await this.prospecto([], busqueda) : null;
        return guia
          ? {
              ...deLaBase,
              texto: `${guia}

${deLaBase.texto}`,
              datos: `${guia}

${deLaBase.datos}`,
              resuelto: true,
              sinRedactar: true,
            }
          : deLaBase;
      }
    }
    const puntual = productoPuntual(
      busqueda,
      encontrados.items,
      encontrados.total,
    );
    let texto = puntual
      ? textoDeUnProducto(puntual)
      : textoDeProductos(busqueda, encontrados.items, encontrados.total);
    const atajos = atajosDeProductos(
      busqueda,
      encontrados.items,
      encontrados.total,
      puntual,
    );
    const otraBusqueda =
      puntual && !puntual.inStock ? busquedaDeEquivalentes(puntual) : null;
    if (puntual && otraBusqueda) {
      const otros = await this.publico.productosParaLaSesion(catalogo, sesion, {
        q: otraBusqueda,
        pagina: 1,
        soloConStock: true,
      });
      // La búsqueda por texto también trae combinaciones ("ibuprofeno +
      // pseudoefedrina"): sólo los de la misma droga y concentración.
      const equivalentes = textoDeEquivalentes(
        puntual,
        otros.items.filter(
          (p) => p.id !== puntual.id && comoAlternativa(puntual, p) === "igual",
        ),
      );
      if (equivalentes) {
        texto = `${texto}\n\n${equivalentes}`;
        atajos.push({
          tipo: "busqueda",
          q: otraBusqueda,
          etiqueta: "Ver los de la misma droga",
        });
      }
    }
    // "¿Necesita receta?", "¿qué droga tiene?": primero la respuesta (de la
    // ficha) y después las opciones (pedido del usuario).
    // "¿Cuál es el prospecto?", "¿cómo se toma?", "¿para qué sirve?": lo
    // que dice la ficha publicada de la marca o, si no hay, la guía por
    // droga (DRO-42).
    const delProspecto = puntual ? [puntual] : encontrados.items;
    const deLaFicha =
      intencion === "general"
        ? respuestaDeLaFicha(mensaje, busqueda, delProspecto)
        : null;
    const prospecto =
      intencion === "general" && !deLaFicha
        ? await this.prospecto(delProspecto, busqueda)
        : null;
    const primero = deLaFicha ?? prospecto;
    if (primero)
      texto = `${primero}\n\n${texto.replace(/^Encontré esto:/, "Las opciones que tenemos:")}`;
    if (aviso) {
      const conAviso = texto.replace(
        /(Encontré esto:|Las opciones que tenemos:)/,
        aviso,
      );
      texto = conAviso === texto ? `${aviso}\n\n${texto}` : conAviso;
    }
    const fichas = puntual ? "" : fichasDeProductos(encontrados.items);
    const datos = fichas ? `${texto}\n\nFicha de cada uno:\n${fichas}` : texto;
    // Sin IA, para qué sirve no se contesta: va lo que hay y el equipo la ve.
    return {
      texto,
      datos,
      resuelto: intencion === "producto" || primero !== null,
      atajos,
      ...(prospecto ? { sinRedactar: true } : {}),
    };
  }

  /**
   * Otros productos en lugar del que pide (DRO-39, pedido del usuario: "¿me
   * pasás alternativas más baratas?", "¿otras con la misma droga?"):
   * - Uno puntual: los que tienen su droga y su concentración.
   * - Una marca (todos los que encontró tienen la misma droga, y no es lo que
   *   escribió): los de esa droga de otras marcas.
   * - Una droga: los que encontró.
   * Más baratas: sólo las que salen menos (por unidad si se pueden contar).
   */
  private async alternativas(
    busqueda: string,
    criterio: CriterioDeAlternativas,
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
  ): Promise<Hechos> {
    const buscar = (q: string) =>
      this.publico.productosParaLaSesion(catalogo, sesion, { q, pagina: 1 });
    let encontrados = await buscar(busqueda);
    if (!encontrados.items.length) {
      // Una marca que no tenemos: si la base de medicamentos la conoce, las
      // alternativas son las de su droga.
      const ficha = await this.fichaDeLaMarca(busqueda);
      if (ficha && normalizar(ficha.droga) !== normalizar(busqueda)) {
        const conLaDroga = await this.alternativas(
          ficha.droga,
          criterio,
          catalogo,
          sesion,
        );
        const intro = `No tenemos ${ficha.nombre} en el catálogo; según la base de medicamentos es ${ficha.droga}.`;
        return {
          ...conLaDroga,
          texto: `${intro}\n\n${conLaDroga.texto}`,
          datos: `${intro}\n\n${conLaDroga.datos}`,
        };
      }
      return {
        texto: `No encontré «${busqueda}» en el catálogo. Decime el nombre o la droga y te busco alternativas.`,
        datos: `No se encontró «${busqueda}» en el catálogo.`,
        resuelto: true,
        atajos: [],
      };
    }
    // Productos sin la droga cargada (pasa con datos viejos): la de la base
    // de medicamentos, por la marca.
    if (encontrados.items.every((p) => !p.ficha.droga)) {
      const droga = (await this.fichaDeLaMarca(busqueda))?.droga;
      if (droga)
        encontrados = {
          ...encontrados,
          items: encontrados.items.map((p) => ({
            ...p,
            ficha: { ...p.ficha, droga },
          })),
        };
    }
    const puntual = productoPuntual(
      busqueda,
      encontrados.items,
      encontrados.total,
    );
    const drogas = new Map(
      encontrados.items
        .filter((p) => p.ficha.droga)
        .map((p) => [normalizar(p.ficha.droga!), p.ficha.droga!]),
    );
    const escribioLaDroga = [...drogas.keys()].some((d) =>
      normalizar(busqueda).includes(d),
    );
    // De una marca: su droga, sin los productos de esa marca. Si sus
    // presentaciones tienen distintas drogas ("Amoxidal Respiratorio" trae
    // ambroxol), la principal según la base de medicamentos.
    const deLaBase =
      !puntual && drogas.size > 1 && !escribioLaDroga
        ? (await this.fichaDeLaMarca(busqueda))?.droga
        : undefined;
    const deUnaMarca =
      puntual || escribioLaDroga
        ? null
        : drogas.size === 1
          ? [...drogas.values()][0]!
          : deLaBase
            ? ([...drogas.values()].find(
                (d) => normalizar(d) === normalizar(deLaBase),
              ) ?? null)
            : null;
    if (puntual && !puntual.ficha.droga)
      return {
        texto: `No tengo cargada la droga de ${nombreDeProducto(puntual)} para buscarle alternativas. Ya le pasé tu consulta al equipo.`,
        datos: `${textoDeUnProducto(puntual)}\n\nNo tiene la droga cargada: no se pueden buscar alternativas.`,
        resuelto: false,
        atajos: atajosDeProductos(busqueda, [], 0, puntual),
      };
    const droga = puntual ? puntual.ficha.droga! : deUnaMarca;
    let candidatos = encontrados.items;
    let qDeLaDroga = busqueda;
    if (droga) {
      // Todas las de la droga (todas las dosis y formas): después
      // `alternativasDe` deja las que sirven en su lugar.
      qDeLaDroga = droga;
      candidatos = await this.todosLosDe(droga, catalogo, sesion);
      if (deUnaMarca) {
        const deLaMarca = new Set(encontrados.items.map((p) => p.id));
        candidatos = candidatos.filter((p) => !deLaMarca.has(p.id));
      }
    }
    // De una marca con varias presentaciones: se compara con la más barata.
    const referencia =
      puntual ??
      (deUnaMarca ? referenciaDeLaMarca(encontrados.items, deUnaMarca) : null);
    const { texto, elegidos } = alternativasDe({
      de: referencia
        ? nombreDeProducto(referencia)
        : deUnaMarca
          ? `${busqueda} (${deUnaMarca})`
          : busqueda,
      referencia,
      droga,
      candidatos,
      criterio,
    });
    const atajos: Atajo[] = [
      ...(elegidos.length
        ? [
            {
              tipo: "busqueda" as const,
              q: qDeLaDroga.slice(0, 80),
              etiqueta: `Ver todos los de ${qDeLaDroga}`.slice(0, 60),
            },
          ]
        : []),
      ...elegidos.slice(0, 3).flatMap((p): Atajo[] =>
        p.id
          ? [
              {
                tipo: "producto",
                productId: p.id,
                etiqueta: nombreDeProducto(p).slice(0, 60),
              },
            ]
          : [],
      ),
    ];
    const fichas = fichasDeProductos(elegidos);
    return {
      texto,
      datos: `${texto}${puntual ? `\n\nEl que pidió:\n${textoDeUnProducto(puntual)}` : ""}${fichas ? `\n\nFicha de cada alternativa:\n${fichas}` : ""}\n\nSi le sirven lo decide su médico o el farmacéutico: no son una indicación médica. Listá sólo estos productos, aunque en la charla de antes haya otros.`,
      resuelto: true,
      // Tal cual, sin que la redacte la IA (SISTEMA-135, prueba con la IA
      // real): al reescribirla cambiaba nombres y presentaciones de los
      // productos y sumaba los más caros. Es para comparar: va la del sistema.
      sinRedactar: true,
      atajos,
      productos: [...elegidos, ...(referencia ? [referencia] : [])].map(
        nombreDeProducto,
      ),
    };
  }

  /**
   * Lo que dice el prospecto de los productos que encontró (DRO-42): la
   * ficha publicada de la primera marca que la tenga y, para lo que la ficha
   * no trae, la guía de su droga. Null si son de drogas distintas (no se
   * sabe de cuál pregunta) o la base no tiene nada.
   */
  private async prospecto(
    productos: readonly ProductoParaElAsistente[],
    busqueda: string,
  ) {
    const lista = productos.slice(0, PRODUCTOS_EN_EL_CHAT);
    const drogas = new Set(
      lista.map((p) => normalizar(p.ficha?.droga ?? "")).filter(Boolean),
    );
    // Productos de drogas distintas ("Amoxidal 500" sin esa presentación trae
    // el Respiratorio, con ambroxol) o ninguno: la guía de la droga de la
    // marca según la base de medicamentos (DRO-43).
    if (!lista.length || drogas.size > 1) {
      const droga = (await this.fichaDeLaMarca(busqueda))?.droga;
      return droga
        ? textoDelProspecto(null, await this.medicamentos.guiaDe(droga, []))
        : null;
    }
    const codigos = (p: ProductoParaElAsistente) =>
      p.ficha?.codigo ? [p.ficha.codigo] : [];
    let ficha: FichaPublicada | null = null;
    let de = lista[0]!;
    for (const producto of lista) {
      ficha = await this.monografias.deProducto(
        codigos(producto),
        producto.name,
      );
      if (ficha) {
        de = producto;
        break;
      }
    }
    const guia =
      ficha?.indications.trim() && ficha.dosage.trim()
        ? null
        : await this.medicamentos.guiaDe(
            de.ficha?.droga ?? undefined,
            codigos(de),
            de.name,
            {
              forma: de.ficha?.forma ?? undefined,
              presentacion: de.presentation ?? undefined,
            },
          );
    return textoDelProspecto(ficha, guia);
  }

  /**
   * Lo que la base de medicamentos dice de una marca ("Amoxidal 500" →
   * amoxicilina, venta bajo receta archivada, antibiótico). Null si no la
   * conoce.
   */
  private async fichaDeLaMarca(busqueda: string) {
    const marca = marcaDe(busqueda);
    if (!marca) return null;
    const presentaciones = await this.prisma.medicineCatalogItem.findMany({
      where: {
        name: { startsWith: marca, mode: "insensitive" },
        officialDelisted: false,
      },
      select: {
        activeIngredient: true,
        saleCondition: true,
        therapeuticAction: true,
      },
      take: 60,
    });
    return fichaDeLaBase(marca, presentaciones);
  }

  /**
   * La lista de un Excel, CSV, TXT o PDF que mandó la farmacia (DRO-40): cada
   * fila se busca como si la hubiera escrito. Si no se puede leer o no tiene
   * productos, lo dice y queda para el equipo.
   */
  private async pedidoDelArchivo(
    messageId: string,
    archivo: { nombre: string; tipo: string },
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
  ): Promise<Hechos> {
    const sinLista = (texto: string): Hechos => ({
      texto,
      datos: texto,
      resuelto: false,
      atajos: [],
    });
    const guardado = await this.prisma.catalogChatFile.findUnique({
      where: { messageId },
      select: { content: true },
    });
    let renglones: RenglonPedido[] = [];
    try {
      const filas = guardado
        ? await filasDelArchivo(archivo.tipo, Buffer.from(guardado.content))
        : null;
      renglones = filas ? renglonesDeFilas(filas) : [];
    } catch (error) {
      this.logger.warn(
        `No se pudo leer el archivo «${archivo.nombre}» del chat: ${error instanceof Error ? error.message : String(error)}`,
      );
      return sinLista(textos.archivoIlegible(archivo.nombre));
    }
    if (!renglones.length)
      return sinLista(textos.archivoSinLista(archivo.nombre));
    return this.pedir(
      renglones,
      catalogo,
      sesion,
      `Leí ${renglones.length === 1 ? "1 producto" : `${renglones.length} productos`} de «${archivo.nombre}».`,
    );
  }

  /**
   * Lo que escribió la farmacia de otra forma, si así no encontró nada:
   * sin la unidad o la forma ("actron 600mg x10 comprimidos") y, si tampoco,
   * sin las palabras que solas no encuentran nada. Null si no aparece nada.
   */
  private async buscarParecido<R extends { items: readonly unknown[] }>(
    busqueda: string,
    buscar: (q: string) => Promise<R>,
  ) {
    const variantes = variantesDeBusqueda(busqueda).filter(
      (v) => v !== busqueda,
    );
    for (const variante of variantes) {
      const encontrados = await buscar(variante);
      if (encontrados.items.length) return { busqueda: variante, encontrados };
    }
    return this.sinPalabrasQueNoEncuentran(
      variantes.at(-1) ?? busqueda,
      buscar,
    );
  }

  /**
   * La búsqueda sin las palabras que solas no encuentran nada ("albun
   * ibuprofeno" → "ibuprofeno"), si así encuentra algo. Los números
   * ("ibuprofeno 400") no se sacan: los cubre la marca. Null si no cambia.
   */
  private async sinPalabrasQueNoEncuentran<
    R extends { items: readonly unknown[] },
  >(busqueda: string, buscar: (q: string) => Promise<R>) {
    // Sin `normalizar`, que partiría "0,5" en "0" y "5".
    const palabras = busqueda.toLowerCase().split(/\s+/).filter(Boolean);
    const conLetras = palabras.filter((p) => /[a-zñ]/.test(p));
    if (conLetras.length < 2 || conLetras.length > 5) return null;
    const sobran = new Set<string>();
    for (const palabra of conLetras)
      if (!(await buscar(palabra)).items.length) sobran.add(palabra);
    if (!sobran.size || sobran.size === conLetras.length) return null;
    const otra = palabras.filter((p) => !sobran.has(p)).join(" ");
    const encontrados = await buscar(otra);
    return encontrados.items.length ? { busqueda: otra, encontrados } : null;
  }

  /**
   * Un pedido escrito en el chat (DRO-40): cada producto se busca como en el
   * catálogo de la farmacia. El que aparece sin dudas va al botón para
   * sumarlo al carrito (la farmacia lo confirma: el asistente no agrega
   * nada); con varias presentaciones, la farmacia elige.
   */
  private async pedir(
    renglones: readonly RenglonPedido[],
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
    /** "Leí 12 productos de «lista.xlsx»." si vino en un archivo. */
    intro = "",
  ): Promise<Hechos> {
    const buscar = (q: string) =>
      this.publico.productosParaLaSesion(catalogo, sesion, { q, pagina: 1 });
    const resultado: ResultadoDelPedido = {
      listos: [],
      sinStock: [],
      dudas: [],
      noEncontrados: [],
    };
    for (const renglon of renglones) {
      let busqueda = juntarPresentacion(renglon.busqueda);
      let encontrados = await buscar(busqueda);
      if (!encontrados.items.length) {
        const parecido = await this.buscarParecido(busqueda, buscar);
        if (parecido) {
          busqueda = parecido.busqueda;
          encontrados = parecido.encontrados;
        }
      }
      if (!encontrados.items.length) {
        resultado.noEncontrados.push(renglon.busqueda);
        continue;
      }
      const elegido = productoPuntual(
        busqueda,
        encontrados.items,
        encontrados.total,
      );
      if (!elegido) {
        resultado.dudas.push({
          busqueda,
          opciones: encontrados.items,
          total: encontrados.total,
        });
        continue;
      }
      // Sin "se puede pedir sin stock", lo que no tiene no se suma.
      const sePuedePedir = elegido.inStock || elegido.disponible === null;
      const ya = [...resultado.listos, ...resultado.sinStock].find(
        (r) => r.producto.id === elegido.id,
      );
      if (ya) {
        ya.cantidad = Math.min(
          ya.cantidad + renglon.cantidad,
          CANTIDAD_MAXIMA_DEL_CHAT,
        );
        continue;
      }
      (sePuedePedir ? resultado.listos : resultado.sinStock).push({
        producto: elegido,
        cantidad: renglon.cantidad,
      });
    }
    const texto = textoDelPedido(resultado, intro);
    return {
      texto,
      datos: texto,
      // Si no encontró nada, que lo vea el equipo.
      resuelto: resultado.listos.length > 0 || resultado.dudas.length > 0,
      atajos: atajosDelPedido(resultado),
    };
  }

  /**
   * "Mandame lo mismo que la semana pasada", "repetí el pedido 41" (DRO-40):
   * los productos de ese pedido (o del último que no se canceló), con el
   * precio y el stock de hoy, en el botón para sumarlos al carrito. Lo que
   * ya no está en el catálogo o no tiene stock se avisa.
   */
  private async repetir(
    numero: number | undefined,
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
  ): Promise<Hechos> {
    const pedidos = await this.publico.pedidosDelUsuario(
      catalogo,
      sesion.portalUserId,
    );
    const pedido =
      numero !== undefined
        ? pedidos.find((p) => p.number === numero)
        : pedidos.find((p) => p.status !== "CANCELLED" && p.items.length);
    if (!pedido) {
      const texto =
        numero !== undefined
          ? textos.pedidoParaRepetirNoEsta(numero)
          : textos.sinPedidoParaRepetir;
      return { texto, datos: texto, resuelto: true, atajos: [] };
    }
    const cantidades = new Map<string, { cantidad: number; nombre: string }>();
    for (const item of pedido.items) {
      const ya = cantidades.get(item.productId);
      cantidades.set(item.productId, {
        cantidad: (ya?.cantidad ?? 0) + item.quantity,
        nombre: item.productName,
      });
    }
    const ids = [...cantidades.keys()];
    const { items } = await this.publico.productosParaLaSesion(
      catalogo,
      sesion,
      { ids, pagina: 1 },
    );
    const resultado: ResultadoDelPedido = {
      listos: [],
      sinStock: [],
      dudas: [],
      noEncontrados: [],
    };
    for (const [id, { cantidad, nombre }] of cantidades) {
      const producto = items.find((p) => p.id === id);
      if (!producto) {
        resultado.noEncontrados.push(nombre);
        continue;
      }
      const sePuedePedir = producto.inStock || producto.disponible === null;
      const lista = sePuedePedir ? resultado.listos : resultado.sinStock;
      if (sePuedePedir && lista.length >= RENGLONES_DEL_ARCHIVO) continue;
      lista.push({
        producto,
        cantidad: Math.min(cantidad, CANTIDAD_MAXIMA_DEL_CHAT),
      });
    }
    const texto = textoDelPedido(
      resultado,
      `Tu pedido ${nombreDelPedido(pedido)} tenía ${cantidades.size === 1 ? "1 producto" : `${cantidades.size} productos`}.`,
    );
    return {
      texto,
      datos: texto,
      resuelto: resultado.listos.length > 0,
      atajos: atajosDelPedido(resultado),
    };
  }

  /**
   * "¿Necesita receta el Amoxidal?" sin Amoxidal en el catálogo: lo que dice
   * la base de medicamentos de esa marca (droga, condición de venta, para qué
   * es) y lo que la droguería tiene con la misma droga. Null si la base
   * tampoco lo conoce.
   */
  private async conLaDrogaDeLaBase(
    busqueda: string,
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
  ) {
    const ficha = await this.fichaDeLaMarca(busqueda);
    if (!ficha) return null;
    const conLaDroga = await this.publico.productosParaLaSesion(
      catalogo,
      sesion,
      { q: ficha.droga, pagina: 1 },
    );
    // Sólo los de esa droga sola (la búsqueda por texto trae combinaciones,
    // y a veces la ficha no lo dice pero el nombre sí: "con clavulánico").
    const items = conLaDroga.items.filter(
      (p) =>
        normalizar(p.ficha.droga ?? "") === normalizar(ficha.droga) &&
        !otroComponente(p),
    );
    const total =
      items.length === conLaDroga.items.length
        ? conLaDroga.total
        : items.length;
    const texto = textoDeLaBase(ficha, items, total);
    const fichas = fichasDeProductos(items);
    return {
      texto,
      datos: fichas ? `${texto}\n\nFicha de cada uno:\n${fichas}` : texto,
      resuelto: true,
      atajos: items.length
        ? atajosDeProductos(ficha.droga, items, total, null)
        : [],
    };
  }

  /**
   * Los productos de una droga que ve la farmacia, hasta 3 páginas (los de
   * una droga común pasan de una página).
   */
  private async todosLosDe(
    droga: string,
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
  ) {
    const primera = await this.publico.productosParaLaSesion(catalogo, sesion, {
      q: droga,
      pagina: 1,
    });
    const items = [...primera.items];
    for (
      let pagina = 2;
      pagina <= 3 && items.length < primera.total;
      pagina++
    ) {
      const otra = await this.publico.productosParaLaSesion(catalogo, sesion, {
        q: droga,
        pagina,
      });
      if (!otra.items.length) break;
      items.push(...otra.items);
    }
    return items;
  }

  /** Si hay alguna oferta vigente para la farmacia (para no ofrecer un apartado vacío). */
  private async hayOfertas(
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
  ) {
    try {
      const { total } = await this.publico.productosParaLaSesion(
        catalogo,
        sesion,
        { soloOfertas: true, pagina: 1 },
      );
      return total > 0;
    } catch {
      return false;
    }
  }

  /**
   * Un remito o una factura: el botón para abrirlo (desde la hoja se imprime
   * o se guarda en PDF). Si no dice cuál, el del que venían hablando; si no,
   * el último.
   */
  private async comprobante(
    interpretacion: Interpretacion,
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    sesion: SesionPortal,
    contexto: { historial: readonly Turno[]; mensaje: string },
  ) {
    let pregunta: Interpretacion = interpretacion;
    // "La última factura" no es la de la charla.
    const pideElUltimo = /\bultim[oa]s?\b/.test(normalizar(contexto.mensaje));
    if (
      !pregunta.comprobante &&
      pregunta.numero === undefined &&
      !pideElUltimo
    ) {
      const deLaCharla = comprobanteDeLaCharla(
        contexto.historial.map((t) => t.texto),
      );
      if (deLaCharla)
        pregunta = {
          ...pregunta,
          ...deLaCharla,
          // Lo que pide ahora ("la factura") pesa más que lo que se nombró.
          ...(pregunta.documento ? { documento: pregunta.documento } : {}),
        };
    }
    const comprobantes = await this.publico.comprobantesParaElAsistente(
      catalogo,
      sesion,
      pregunta.comprobante
        ? { numero: pregunta.comprobante.numero }
        : pregunta.numero !== undefined
          ? { pedido: pregunta.numero }
          : {},
    );
    const respuesta = respuestaDeComprobante(comprobantes, pregunta);
    const { resuelto, documento } = respuesta;
    let { texto } = respuesta;
    // "¿Qué tenía el remito 0001-00000002?": primero lo que tenía (de la
    // foto fija del remito) y después el botón para abrirlo.
    if (documento && pideElContenido(contexto.mensaje)) {
      const contenido = await this.publico.contenidoParaElAsistente(
        catalogo,
        sesion,
        documento.saleId,
      );
      if (contenido)
        texto = `${textoDelContenido(documento.nombre, contenido.renglones, contenido.totalMinor)}\n\n${texto}`;
    }
    // A la IA: qué botón va debajo y, si es de un pedido de este usuario,
    // qué tenía (para "¿qué tenía ese remito?").
    const pedidoNumero = documento
      ? comprobantes.find((c) => c.saleId === documento.saleId)?.pedidoNumero
      : null;
    let detalle = "";
    if (pedidoNumero) {
      const pedidos = await this.publico.pedidosDelUsuario(
        catalogo,
        sesion.portalUserId,
      );
      if (pedidos.some((p) => p.number === pedidoNumero))
        detalle = `\n\nQué tenía ese pedido:\n${textoDePedidos(pedidos, { numero: pedidoNumero })}`;
    }
    const boton = documento
      ? `\n\nEl botón abre el ${documento.nombre}: nombralo y decile que lo abra ahí. Aunque antes en la charla se haya dicho que no se podía pasar, ahora sí se lo pasás con el botón.`
      : "";
    return {
      texto,
      datos: `${texto}${boton}${detalle}`,
      resuelto,
      atajos: documento ? [atajoDelDocumento(documento)] : [],
    };
  }

  /** Con IA configurada la usa primero; si no anda, las reglas. */
  private async interpretar(
    ia: ConfiguracionIa | null,
    texto: string,
    respuestas: readonly RespuestaAprendida[],
    historial: readonly Turno[],
    llamar: typeof fetch,
    rubro: Rubro,
  ): Promise<Interpretacion> {
    const anteriores = historial
      .filter((t) => t.quien === "farmacia")
      .slice(-MENSAJES_DE_LA_FARMACIA)
      .map((t) => t.texto);
    const porReglas = interpretarPorReglas(
      texto,
      respuestas,
      anteriores,
      historial.map((t) => t.texto),
    );
    // Lo que no deja dudas no gasta cupo de la IA en entenderlo.
    if (ia && !sinDudasPorReglas(porReglas)) {
      const conIa = await interpretarConIa(
        ia,
        texto,
        respuestas,
        llamar,
        historial,
        rubro,
      );
      // Un remito o una factura con su número es inconfundible: si la IA lo
      // tomó por un pedido ("¿qué tenía el remito 0001-00000002?") o no lo
      // entendió, vale lo de las reglas.
      const comprobanteConNumero =
        porReglas.intencion === "comprobante" &&
        (porReglas.comprobante !== undefined || porReglas.numero !== undefined);
      // "¿Hay algo más barato?", "¿otras con la misma droga?" son
      // inconfundibles: si la IA lo tomó por stock o no lo entendió, vale lo
      // de las reglas.
      const alternativas =
        porReglas.intencion === "alternativas" &&
        conIa !== null &&
        ["producto", "general", "desconocida"].includes(conIa.intencion);
      if (
        conIa &&
        !alternativas &&
        !(
          comprobanteConNumero &&
          ["pedido", "desconocida", "cuenta"].includes(conIa.intencion)
        )
      )
        return conBusquedaDeLaCharla(conIa, porReglas, anteriores);
      if (alternativas)
        return conBusquedaDeLaCharla(
          {
            ...porReglas,
            ...(conIa?.busqueda ? { busqueda: conIa.busqueda } : {}),
          },
          porReglas,
          anteriores,
        );
    }
    return conBusquedaDeLaCharla(porReglas, porReglas, anteriores);
  }

  /**
   * La charla de antes de este mensaje (texto, de las últimas horas), para
   * entender "¿y el de 600?" y contestar con naturalidad. Del más viejo al
   * más nuevo.
   */
  private async historial(mensaje: {
    id: string;
    chatId: string;
    createdAt: Date;
  }): Promise<Turno[]> {
    const anteriores = await this.prisma.catalogChatMessage.findMany({
      where: {
        chatId: mensaje.chatId,
        id: { not: mensaje.id },
        stickerId: null,
        attachmentName: null,
        createdAt: {
          lte: mensaje.createdAt,
          gte: new Date(mensaje.createdAt.getTime() - CONTEXTO_MS),
        },
      },
      orderBy: { createdAt: "desc" },
      take: MENSAJES_DE_CONTEXTO,
      select: { author: true, body: true },
    });
    return anteriores.reverse().map((m) => ({
      quien:
        m.author === "CUSTOMER"
          ? "farmacia"
          : m.author === "BOT"
            ? "asistente"
            : "equipo",
      texto: m.body,
    }));
  }

  /** El mensaje anterior de la farmacia tampoco lo supo contestar. */
  private async yaNoSupoAntes(mensaje: {
    id: string;
    chatId: string;
    createdAt: Date;
  }) {
    const anterior = await this.prisma.catalogChatMessage.findFirst({
      where: {
        chatId: mensaje.chatId,
        author: "CUSTOMER",
        id: { not: mensaje.id },
        createdAt: { lte: mensaje.createdAt },
      },
      orderBy: { createdAt: "desc" },
      select: { botUnanswered: true },
    });
    return Boolean(anterior?.botUnanswered);
  }

  private async terminar(
    messageId: string,
    datos: { botUnanswered?: boolean },
  ) {
    await this.prisma.catalogChatMessage.update({
      where: { id: messageId },
      data: { botPendingAt: null, ...datos },
    });
  }

  // ── Lo que aprende (gestión) ─────────────────────────────────────────────

  /** Las respuestas aprendidas y las preguntas que no supo contestar. */
  async aprendizaje(actorId: string, organizationId: string) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_ENSENAR);
    const [respuestas, sinResponder] = await Promise.all([
      this.prisma.catalogChatAnswer.findMany({
        where: { organizationId },
        orderBy: [{ active: "desc" }, { createdAt: "desc" }],
        take: MAX_RESPUESTAS * 2,
      }),
      this.prisma.catalogChatMessage.findMany({
        where: { organizationId, botUnanswered: true },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          chat: { select: { customer: { select: { name: true } } } },
        },
      }),
    ]);
    return {
      iaConfigurada: configuracionIa() !== null,
      respuestas: respuestas.map((r) => ({
        id: r.id,
        question: r.question,
        answer: r.answer,
        active: r.active,
        uses: r.uses,
        updatedAt: r.updatedAt.toISOString(),
      })),
      sinResponder: sinResponder.map((m) => ({
        id: m.id,
        chatId: m.chatId,
        customerName: m.chat.customer.name,
        body: m.body,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }

  async ensenar(
    actorId: string,
    organizationId: string,
    nueva: RespuestaNueva & { fromMessageId?: string },
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_ENSENAR);
    const { question, answer } = this.revisar(nueva);
    const activas = await this.prisma.catalogChatAnswer.count({
      where: { organizationId, active: true },
    });
    if (activas >= MAX_RESPUESTAS)
      throw new BadRequestException(
        `El asistente puede tener hasta ${MAX_RESPUESTAS} respuestas. Quitá alguna para agregar otra.`,
      );
    const creada = await this.prisma.$transaction(async (tx) => {
      const respuesta = await tx.catalogChatAnswer.create({
        data: { organizationId, question, answer, createdById: actorId },
      });
      // Si salió de una pregunta sin respuesta, deja de estar en esa lista.
      if (nueva.fromMessageId)
        await tx.catalogChatMessage.updateMany({
          where: { id: nueva.fromMessageId, organizationId },
          data: { botUnanswered: false },
        });
      return respuesta;
    });
    return { id: creada.id };
  }

  async cambiarRespuesta(
    actorId: string,
    organizationId: string,
    answerId: string,
    cambio: CambioRespuesta,
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_ENSENAR);
    const actual = await this.prisma.catalogChatAnswer.findFirst({
      where: { id: answerId, organizationId },
    });
    if (!actual) throw new NotFoundException("No encontramos esa respuesta.");
    const revisada = this.revisar({
      question: cambio.question ?? actual.question,
      answer: cambio.answer ?? actual.answer,
    });
    await this.prisma.catalogChatAnswer.update({
      where: { id: actual.id },
      data: {
        ...revisada,
        ...(cambio.active !== undefined ? { active: cambio.active } : {}),
      },
    });
    return { id: actual.id };
  }

  /** Saca una pregunta de "sin respuesta" sin enseñar nada. */
  /**
   * Botón de la gestión: que el asistente conteste las conversaciones que
   * esperan respuesta (las elegidas, o todas), aunque sea horario de trabajo,
   * el equipo haya escrito hace poco o el mensaje sea viejo. En cada una
   * contesta el último mensaje de la farmacia, con la charla de contexto.
   * Devuelve cuántas quedaron en cola.
   */
  async pedirRespuestas(
    actorId: string,
    organizationId: string,
    chatIds?: string[],
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    const ajustes = await this.prisma.catalogSettings.findUnique({
      where: { organizationId },
      select: {
        chatEnabled: true,
        chatBotEnabled: true,
        organization: { select: { iaCatalogoEnabled: true } },
      },
    });
    if (!ajustes?.organization.iaCatalogoEnabled)
      throw new BadRequestException(
        "La IA del catálogo no está habilitada para esta empresa.",
      );
    if (!ajustes.chatEnabled || !ajustes.chatBotEnabled)
      throw new BadRequestException(
        "Prendé el asistente en Configuración para que conteste.",
      );
    // Esperan respuesta: lo último lo escribió la farmacia.
    const chats = await this.prisma.catalogChat.findMany({
      where: {
        organizationId,
        // Sólo las conversaciones de sus sucursales (SISTEMA-173).
        branchId: {
          in: await this.gestion.sucursalesDelUsuario(actorId, organizationId),
        },
        lastAuthor: "CUSTOMER",
        ...(chatIds ? { id: { in: chatIds } } : {}),
      },
      select: { id: true },
      take: PEDIDOS_AL_ASISTENTE,
    });
    const ultimos = await Promise.all(
      chats.map((chat) =>
        this.prisma.catalogChatMessage.findFirst({
          where: { chatId: chat.id, author: "CUSTOMER" },
          orderBy: { createdAt: "desc" },
          select: { id: true, portalUserId: true },
        }),
      ),
    );
    const ids = ultimos.flatMap((m) => (m?.portalUserId ? [m.id] : []));
    if (!ids.length) return { enCola: 0 };
    const ahora = new Date();
    await this.prisma.catalogChatMessage.updateMany({
      where: { id: { in: ids }, organizationId },
      data: {
        botPendingAt: ahora,
        botRequestedAt: ahora,
        botUnanswered: false,
      },
    });
    return { enCola: ids.length };
  }

  async descartarPregunta(
    actorId: string,
    organizationId: string,
    messageId: string,
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_ENSENAR);
    await this.prisma.catalogChatMessage.updateMany({
      where: { id: messageId, organizationId },
      data: { botUnanswered: false },
    });
    return { id: messageId };
  }

  private revisar(datos: RespuestaNueva) {
    const question = limpio(datos.question);
    const answer = datos.answer.replace(/\r\n/g, "\n").trim();
    if (!question || !answer)
      throw new BadRequestException(
        "Escribí la pregunta y lo que tiene que contestar el asistente.",
      );
    if (question.length > LARGO_PREGUNTA)
      throw new BadRequestException(
        `La pregunta va hasta ${LARGO_PREGUNTA} letras.`,
      );
    if (answer.length > LARGO_RESPUESTA)
      throw new BadRequestException(
        `La respuesta va hasta ${LARGO_RESPUESTA} letras.`,
      );
    return { question, answer };
  }
}
