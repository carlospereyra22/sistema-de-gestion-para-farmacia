import { TIPOS_CON_LISTA } from "./catalogo-chat-lista";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, type CatalogChatAuthor } from "@prisma/client";

import { leerPaleta } from "../organizations/paleta";
import { PrismaService } from "../prisma/prisma.service";
import { borrarMensajesVencidos } from "./catalogo-chat-vencimiento";
import {
  avisoFueraDeHorario,
  cuerpoDelMensaje,
  estaEscribiendo,
  feriadosGuardados,
  horarioGuardado,
  MENSAJES_POR_MINUTO,
  vistaPreviaDelMensaje,
} from "./catalogo-chat-reglas";
import { archivoDelChat, vistaPreviaDeArchivo } from "./catalogo-chat-archivos";
import {
  atajosValidos,
  debeContestar,
  PENDIENTE_VENCE_MS,
  type Atajo,
} from "./catalogo-chat-asistente";
import { CatalogoOnlineService } from "./catalogo-online.service";
import {
  esStickerBase,
  imagenDeSticker,
  MAX_STICKERS_PROPIOS,
  STICKERS_BASE,
  svgDelStickerBase,
  tituloDeSticker,
} from "./catalogo-stickers";
import { CatalogoPublicoService } from "./catalogo-publico.service";
import { queEntreEnElMensaje } from "./catalogo-chat-prospecto";

/**
 * Lee y contesta los chats: quien atiende los pedidos del catálogo (SISTEMA-217)
 * o los administra. Cada uno, los de sus sucursales.
 */
export const PERMISOS_MENSAJES = [
  "SALE_MANAGE",
  "PREVENTA_MANAGE",
  "CATALOGO_ONLINE_MANAGE",
] as const;
/** Mensajes que se mandan al abrir una conversación (los últimos). */
const MENSAJES_AL_ABRIR = 200;
const CHATS_EN_BANDEJA = 200;

/** Un mensaje: texto o, con `stickerId`, un sticker (el texto no hace falta). */
export type MensajeNuevo = {
  requestId: string;
  body?: string;
  stickerId?: string;
};
export type StickerNuevo = { image: string; title: string };
export type CambioSticker = { title?: string; active?: boolean };
export type LecturaChat = { desde?: Date; leer: boolean };

type MensajeGuardado = Prisma.CatalogChatMessageGetPayload<object>;

/** Lo que lleva un mensaje: el texto y, si hay, el sticker o el archivo. */
type Contenido = {
  cuerpo: string;
  stickerId: string | null;
  archivo?: { nombre: string; tipo: string; tamano: number; contenido: Buffer };
  /** El asistente: los botones de atajo que van debajo del mensaje. */
  atajos?: readonly Atajo[];
};

/**
 * Chat del catálogo (DRO-39). Una conversación por cliente y sucursal
 * (SISTEMA-173; antes, una por cliente): la escribe
 * cualquiera de sus usuarios del portal y la contesta cualquiera de la
 * droguería con permiso. Las dos puntas consultan cada pocos segundos (sin
 * conexiones abiertas): sirve igual con varias copias de la API.
 */
@Injectable()
export class CatalogoChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publico: CatalogoPublicoService,
    private readonly gestion: CatalogoOnlineService,
  ) {}

  // ── La farmacia, desde el catálogo ──────────────────────────────────────

  private async sesionConChat(slug: string, cookie: unknown) {
    const { catalogo, sesion } = await this.publico.exigirSesion(slug, cookie);
    if (!catalogo.chatEnabled)
      throw new NotFoundException("El chat no está disponible.");
    // Una conversación por sucursal (SISTEMA-173): la que eligió el cliente.
    // Con varias y sin elegir, null (el chat le pide que elija).
    const sucursal =
      catalogo.sucursalesDelCatalogo.find(
        (s) => s.id === catalogo.sucursalElegida,
      ) ?? null;
    return { catalogo, sesion, sucursal };
  }

  /** Los mensajes de la farmacia, el aviso de horario y cuántos no leyó. */
  async chatDeLaFarmacia(slug: string, cookie: unknown, lectura: LecturaChat) {
    const { catalogo, sesion, sucursal } = await this.sesionConChat(
      slug,
      cookie,
    );
    const conQuien = sucursal
      ? { id: sucursal.id, nombre: sucursal.nombre }
      : null;
    await borrarMensajesVencidos(this.prisma, catalogo.organizationId);
    const fueraDeHorario = avisoFueraDeHorario(
      horarioGuardado(catalogo.chatHours),
      new Date(),
      feriadosGuardados(catalogo.chatHolidays),
    );
    const chat = sucursal
      ? await this.prisma.catalogChat.findUnique({
          where: {
            organizationId_customerId_branchId: {
              organizationId: catalogo.organizationId,
              customerId: sesion.customerId,
              branchId: sucursal.id,
            },
          },
        })
      : null;
    if (!chat)
      return {
        mensajes: [],
        sinLeer: 0,
        fueraDeHorario,
        asistenteEscribiendo: false,
        equipoEscribiendo: false,
        sucursal: conQuien,
        // Con varias sucursales y sin elegir, primero hay que elegir con cuál.
        elegirSucursal: !sucursal,
      };
    const mensajes = await this.mensajes(chat.id, lectura.desde);
    let leidoHasta = chat.customerReadAt;
    if (
      lectura.leer &&
      chat.lastStaffMessageAt &&
      (!leidoHasta || leidoHasta < chat.lastStaffMessageAt)
    ) {
      leidoHasta = new Date();
      await this.prisma.catalogChat.update({
        where: { id: chat.id },
        data: { customerReadAt: leidoHasta },
      });
    }
    const sinLeer = await this.prisma.catalogChatMessage.count({
      where: {
        chatId: chat.id,
        author: { in: ["STAFF", "BOT"] },
        ...(leidoHasta ? { createdAt: { gt: leidoHasta } } : {}),
      },
    });
    // El asistente está armando la respuesta (DRO-40): para los puntitos.
    // Uno que esperó de más ya no se contesta solo (PENDIENTE_VENCE_MS).
    const pendiente = await this.prisma.catalogChatMessage.findFirst({
      where: {
        chatId: chat.id,
        author: "CUSTOMER",
        botPendingAt: { not: null },
        createdAt: { gte: new Date(Date.now() - PENDIENTE_VENCE_MS) },
      },
      select: { id: true },
    });
    return {
      asistenteEscribiendo: pendiente !== null,
      // Alguien de la droguería está escribiendo (DRO-40).
      equipoEscribiendo: estaEscribiendo(
        chat.staffTypingAt,
        chat.lastStaffMessageAt,
      ),
      mensajes: mensajes.map((m) => ({
        ...this.serializar(m),
        // La farmacia ve a la droguería con su nombre, no a cada empleado.
        authorName:
          m.author === "STAFF"
            ? catalogo.displayName
            : m.author === "BOT"
              ? `Asistente de ${catalogo.displayName}`
              : m.authorName,
      })),
      sinLeer,
      fueraDeHorario,
      sucursal: conQuien,
      elegirSucursal: false,
    };
  }

  async escribirComoFarmacia(
    slug: string,
    cookie: unknown,
    mensaje: MensajeNuevo,
  ) {
    const { catalogo } = await this.sesionConChat(slug, cookie);
    return this.comoFarmacia(
      slug,
      cookie,
      mensaje.requestId,
      await this.contenido(catalogo.organizationId, mensaje),
    );
  }

  /** Un archivo de la farmacia: foto, PDF, planilla o documento. */
  async adjuntarComoFarmacia(
    slug: string,
    cookie: unknown,
    requestId: string,
    nombre: string,
    contenido: Buffer,
  ) {
    // Primero la sesión: sin usuario no se revisa nada del archivo.
    await this.sesionConChat(slug, cookie);
    const archivo = archivoDelChat(nombre, contenido);
    return this.comoFarmacia(slug, cookie, requestId, {
      cuerpo: archivo.nombre,
      stickerId: null,
      archivo: { ...archivo, contenido },
    });
  }

  /** Bajar un archivo de la conversación de la farmacia. */
  async archivoParaLaFarmacia(
    slug: string,
    cookie: unknown,
    messageId: string,
  ) {
    const { catalogo, sesion } = await this.sesionConChat(slug, cookie);
    return this.archivo(catalogo.organizationId, messageId, {
      customerId: sesion.customerId,
    });
  }

  private async comoFarmacia(
    slug: string,
    cookie: unknown,
    requestId: string,
    contenido: Contenido,
  ) {
    const { catalogo, sesion, sucursal } = await this.sesionConChat(
      slug,
      cookie,
    );
    if (!sucursal)
      throw new BadRequestException("Elegí con qué sucursal querés hablar.");
    const haceUnMinuto = new Date(Date.now() - 60_000);
    const recientes = await this.prisma.catalogChatMessage.count({
      where: {
        portalUserId: sesion.portalUserId,
        createdAt: { gt: haceUnMinuto },
      },
    });
    if (recientes >= MENSAJES_POR_MINUTO)
      throw new BadRequestException(
        "Mandaste muchos mensajes seguidos. Esperá un momento y volvé a intentarlo.",
      );
    const { mensaje: guardado, nuevo } = await this.guardar(
      catalogo.organizationId,
      sesion.customerId,
      sucursal.id,
      "CUSTOMER",
      { portalUserId: sesion.portalUserId, authorName: sesion.name },
      requestId,
      contenido,
    );
    // El asistente contesta los textos y las listas en un archivo (Excel,
    // CSV, TXT o PDF, DRO-40), no stickers ni fotos, si le toca: queda
    // pendiente en la base y lo toma el worker.
    if (
      nuevo &&
      !contenido.stickerId &&
      (!contenido.archivo || TIPOS_CON_LISTA.has(guardado.attachmentType ?? ""))
    )
      await this.marcarParaElAsistente(catalogo, guardado);
    return this.serializar(guardado);
  }

  private async marcarParaElAsistente(
    catalogo: Awaited<ReturnType<CatalogoPublicoService["catalogo"]>>,
    mensaje: MensajeGuardado,
  ) {
    if (!catalogo.chatBotEnabled) return;
    const [chat, ultimoDelEquipo] = await Promise.all([
      this.prisma.catalogChat.findUnique({
        where: { id: mensaje.chatId },
        select: { botPausedAt: true },
      }),
      this.prisma.catalogChatMessage.findFirst({
        where: { chatId: mensaje.chatId, author: "STAFF" },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    ]);
    const ahora = new Date();
    if (
      !debeContestar({
        activo: catalogo.chatBotEnabled,
        modo: catalogo.chatBotMode,
        fueraDeHorario:
          avisoFueraDeHorario(
            horarioGuardado(catalogo.chatHours),
            ahora,
            feriadosGuardados(catalogo.chatHolidays),
          ) !== null,
        pausadoDesde: chat?.botPausedAt ?? null,
        ultimoDelEquipo: ultimoDelEquipo?.createdAt ?? null,
        ahora,
        // Lo elige la droguería (DRO-40).
        silencioMs: catalogo.chatBotStaffSilenceMinutes * 60_000,
      })
    )
      return;
    await this.prisma.catalogChatMessage.update({
      where: { id: mensaje.id },
      data: { botPendingAt: ahora },
    });
  }

  /**
   * La respuesta del asistente a un mensaje de la farmacia (DRO-39). Usa el
   * id de ese mensaje como `requestId`: aunque el worker lo intente dos veces,
   * queda una sola respuesta.
   */
  async guardarDelAsistente(
    organizationId: string,
    customerId: string,
    /** La sucursal de la conversación (SISTEMA-173). */
    branchId: string,
    respondeA: string,
    texto: string,
    /** Los botones de atajo que van debajo del mensaje. */
    atajos: readonly Atajo[] = [],
  ) {
    try {
      const { mensaje } = await this.guardar(
        organizationId,
        customerId,
        branchId,
        "BOT",
        { authorName: "Asistente" },
        respondeA,
        {
          // Una respuesta larga se corta en un renglón: si fallara, el
          // mensaje se reintentaría recién a los 2 minutos (DRO-42).
          cuerpo: cuerpoDelMensaje(queEntreEnElMensaje(texto)),
          stickerId: null,
          atajos,
        },
      );
      return mensaje;
    } catch (error) {
      // Ya estaba contestado (otra vuelta del worker, con otro texto).
      if (error instanceof ConflictException) return null;
      throw error;
    }
  }

  // ── La droguería, desde Mensajes ────────────────────────────────────────

  /** Las conversaciones, la más reciente primero, con cuántos sin leer. */
  async bandeja(actorId: string, organizationId: string, sucursal?: string) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    await borrarMensajesVencidos(this.prisma, organizationId);
    // Sólo las conversaciones de sus sucursales (SISTEMA-173).
    const sucursales = await this.gestion.sucursalesDelUsuario(
      actorId,
      organizationId,
      sucursal,
    );
    const [chats, sinLeer, organizacion] = await Promise.all([
      this.prisma.catalogChat.findMany({
        where: { organizationId, branchId: { in: sucursales } },
        orderBy: { lastMessageAt: "desc" },
        take: CHATS_EN_BANDEJA,
        include: {
          customer: { select: { name: true } },
          branch: { select: { name: true } },
        },
      }),
      this.sinLeerPorChat(organizationId, sucursales),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { iaCatalogoEnabled: true },
      }),
    ]);
    return chats.map((chat) => ({
      id: chat.id,
      customerId: chat.customerId,
      customerName: chat.customer.name,
      branchId: chat.branchId,
      branchName: chat.branch.name,
      lastMessageAt: chat.lastMessageAt.toISOString(),
      lastMessagePreview: chat.lastMessagePreview,
      lastAuthor: chat.lastAuthor,
      sinLeer: sinLeer.get(chat.id) ?? 0,
      // La farmacia leyó la última respuesta (los dos tildes).
      leidoPorLaFarmacia: Boolean(
        chat.lastStaffMessageAt &&
        chat.customerReadAt &&
        chat.customerReadAt >= chat.lastStaffMessageAt,
      ),
      // La empresa tiene la IA del catálogo: sin ella, la gestión no ofrece
      // que conteste el asistente (SISTEMA-194).
      asistente: organizacion?.iaCatalogoEnabled ?? false,
    }));
  }

  /**
   * Para el contador del menú y el aviso de mensaje nuevo: cuántas
   * conversaciones tienen algo sin leer y la última que escribió.
   */
  async resumenSinLeer(actorId: string, organizationId: string) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    // Sólo avisa lo de sus sucursales (SISTEMA-173).
    const sinLeer = await this.sinLeerPorChat(
      organizationId,
      await this.gestion.sucursalesDelUsuario(actorId, organizationId),
    );
    if (!sinLeer.size) return { chats: 0, mensajes: 0, ultimo: null };
    const ultimo = await this.prisma.catalogChat.findFirst({
      where: { organizationId, id: { in: [...sinLeer.keys()] } },
      orderBy: { lastCustomerMessageAt: "desc" },
      include: {
        customer: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });
    return {
      chats: sinLeer.size,
      mensajes: [...sinLeer.values()].reduce((a, b) => a + b, 0),
      ultimo: ultimo?.lastCustomerMessageAt
        ? {
            chatId: ultimo.id,
            customerName: ultimo.customer.name,
            branchName: ultimo.branch.name,
            preview: ultimo.lastMessagePreview,
            at: ultimo.lastCustomerMessageAt.toISOString(),
          }
        : null,
    };
  }

  async conversacion(
    actorId: string,
    organizationId: string,
    chatId: string,
    lectura: LecturaChat,
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    await this.exigirChatDeSusSucursales(actorId, organizationId, chatId);
    const chat = await this.prisma.catalogChat.findFirst({
      where: { id: chatId, organizationId },
      include: {
        customer: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });
    if (!chat) throw new NotFoundException("No encontramos esa conversación.");
    const mensajes = await this.mensajes(chat.id, lectura.desde);
    if (
      lectura.leer &&
      chat.lastCustomerMessageAt &&
      (!chat.staffReadAt || chat.staffReadAt < chat.lastCustomerMessageAt)
    )
      await this.prisma.catalogChat.update({
        where: { id: chat.id },
        data: { staffReadAt: new Date() },
      });
    return {
      id: chat.id,
      customerId: chat.customerId,
      customerName: chat.customer.name,
      branchId: chat.branchId,
      branchName: chat.branch.name,
      leidoPorLaFarmaciaHasta: chat.customerReadAt?.toISOString() ?? null,
      // La farmacia está escribiendo (DRO-40).
      farmaciaEscribiendo: estaEscribiendo(
        chat.customerTypingAt,
        chat.lastCustomerMessageAt,
      ),
      mensajes: mensajes.map((m) => this.serializar(m)),
    };
  }

  /** La farmacia está escribiendo: la droguería ve los puntitos (DRO-40). */
  async escribiendoComoFarmacia(slug: string, cookie: unknown) {
    const { catalogo, sesion, sucursal } = await this.sesionConChat(
      slug,
      cookie,
    );
    if (!sucursal) return;
    await this.prisma.catalogChat.updateMany({
      where: {
        organizationId: catalogo.organizationId,
        customerId: sesion.customerId,
        branchId: sucursal.id,
      },
      data: { customerTypingAt: new Date() },
    });
  }

  /** Alguien de la droguería está escribiendo: la farmacia ve los puntitos. */
  async escribiendoComoDrogueria(
    actorId: string,
    organizationId: string,
    chatId: string,
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    await this.exigirChatDeSusSucursales(actorId, organizationId, chatId);
    await this.prisma.catalogChat.updateMany({
      where: { id: chatId, organizationId },
      data: { staffTypingAt: new Date() },
    });
  }

  async responder(
    actorId: string,
    organizationId: string,
    chatId: string,
    mensaje: MensajeNuevo,
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    return this.comoDrogueria(
      actorId,
      organizationId,
      chatId,
      mensaje.requestId,
      await this.contenido(organizationId, mensaje),
    );
  }

  /** Un archivo de la droguería para la farmacia. */
  async adjuntarComoDrogueria(
    actorId: string,
    organizationId: string,
    chatId: string,
    requestId: string,
    nombre: string,
    contenido: Buffer,
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    const archivo = archivoDelChat(nombre, contenido);
    return this.comoDrogueria(actorId, organizationId, chatId, requestId, {
      cuerpo: archivo.nombre,
      stickerId: null,
      archivo: { ...archivo, contenido },
    });
  }

  /** Bajar un archivo de una conversación, desde la gestión. */
  async archivoParaLaGestion(
    actorId: string,
    organizationId: string,
    chatId: string,
    messageId: string,
  ) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    await this.exigirChatDeSusSucursales(actorId, organizationId, chatId);
    return this.archivo(organizationId, messageId, { chatId });
  }

  private async comoDrogueria(
    actorId: string,
    organizationId: string,
    chatId: string,
    requestId: string,
    contenido: Contenido,
  ) {
    await this.exigirChatDeSusSucursales(actorId, organizationId, chatId);
    const chat = await this.prisma.catalogChat.findFirst({
      where: { id: chatId, organizationId },
      select: { customerId: true, branchId: true },
    });
    if (!chat) throw new NotFoundException("No encontramos esa conversación.");
    const miembro = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId: actorId, organizationId } },
      select: { displayName: true, user: { select: { email: true } } },
    });
    const { mensaje: guardado } = await this.guardar(
      organizationId,
      chat.customerId,
      chat.branchId,
      "STAFF",
      {
        userId: actorId,
        authorName: (
          miembro?.displayName?.trim() ||
          miembro?.user.email ||
          "Empresa"
        ).slice(0, 120),
      },
      requestId,
      contenido,
    );
    return this.serializar(guardado);
  }

  /** El archivo de un mensaje, sólo dentro de su conversación. */
  private async archivo(
    organizationId: string,
    messageId: string,
    de: { chatId: string } | { customerId: string },
  ) {
    const mensaje = await this.prisma.catalogChatMessage.findFirst({
      where: {
        id: messageId,
        organizationId,
        attachmentName: { not: null },
        ...("chatId" in de
          ? { chatId: de.chatId }
          : { chat: { customerId: de.customerId } }),
      },
      select: {
        attachmentName: true,
        attachmentType: true,
        file: { select: { content: true } },
      },
    });
    if (!mensaje?.file || !mensaje.attachmentName || !mensaje.attachmentType)
      throw new NotFoundException("No encontramos ese archivo.");
    return {
      nombre: mensaje.attachmentName,
      tipo: mensaje.attachmentType,
      contenido: Buffer.from(mensaje.file.content),
    };
  }

  // ── Stickers ────────────────────────────────────────────────────────────

  /** Para el selector del catálogo: el set propio y los de la droguería. */
  async stickersDeLaFarmacia(slug: string, cookie: unknown) {
    const { catalogo } = await this.sesionConChat(slug, cookie);
    const color = leerPaleta(catalogo.organization.paleta)?.principal ?? null;
    const propios = await this.prisma.catalogSticker.findMany({
      where: { organizationId: catalogo.organizationId, active: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, title: true, updatedAt: true },
    });
    return [
      ...STICKERS_BASE.map((s) => ({
        id: s.id,
        title: s.title,
        // Cambia con el color: al cambiar la paleta no se ve el anterior.
        version: (color ?? "sin-paleta").replace("#", ""),
      })),
      ...propios.map((s) => ({
        id: s.id,
        title: s.title,
        version: String(s.updatedAt.getTime()),
      })),
    ];
  }

  /** La imagen de un sticker, también de uno quitado (mensajes viejos). */
  async imagenParaLaFarmacia(slug: string, cookie: unknown, stickerId: string) {
    const { catalogo } = await this.sesionConChat(slug, cookie);
    return this.imagen(
      catalogo.organizationId,
      leerPaleta(catalogo.organization.paleta)?.principal ?? null,
      stickerId,
    );
  }

  /**
   * Para la gestión (Mensajes y Configuración): todos, con la imagen en data
   * URL (las imágenes de la API piden la sesión y un <img> no la manda).
   */
  async stickersDeLaGestion(actorId: string, organizationId: string) {
    await this.gestion.exigir(actorId, organizationId, PERMISOS_MENSAJES);
    const [organizacion, propios] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { paleta: true },
      }),
      this.prisma.catalogSticker.findMany({
        where: { organizationId },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    const color = leerPaleta(organizacion?.paleta)?.principal ?? null;
    return [
      ...STICKERS_BASE.map((s) => ({
        id: s.id,
        title: s.title,
        propio: false,
        active: true,
        dataUrl: `data:image/svg+xml;base64,${Buffer.from(svgDelStickerBase(s.id, color)!).toString("base64")}`,
      })),
      ...propios.map((s) => ({
        id: s.id,
        title: s.title,
        propio: true,
        active: s.active,
        dataUrl: `data:${s.mimeType};base64,${Buffer.from(s.content).toString("base64")}`,
      })),
    ];
  }

  async subirSticker(
    actorId: string,
    organizationId: string,
    nuevo: StickerNuevo,
  ) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    const title = tituloDeSticker(nuevo.title);
    const { contenido, mimeType } = imagenDeSticker(nuevo.image);
    const activos = await this.prisma.catalogSticker.count({
      where: { organizationId, active: true },
    });
    if (activos >= MAX_STICKERS_PROPIOS)
      throw new BadRequestException(
        `Podés tener hasta ${MAX_STICKERS_PROPIOS} stickers propios. Quitá alguno para subir otro.`,
      );
    const creado = await this.prisma.catalogSticker.create({
      data: { organizationId, title, content: contenido, mimeType },
    });
    return { id: creado.id, title: creado.title, active: creado.active };
  }

  /** Cambia el nombre o lo quita / lo vuelve a poner (no se borra). */
  async cambiarSticker(
    actorId: string,
    organizationId: string,
    stickerId: string,
    cambio: CambioSticker,
  ) {
    await this.gestion.exigir(actorId, organizationId, [
      "CATALOGO_ONLINE_MANAGE",
    ]);
    const sticker = await this.prisma.catalogSticker.findFirst({
      where: { id: stickerId, organizationId },
      select: { id: true, active: true },
    });
    if (!sticker) throw new NotFoundException("No encontramos ese sticker.");
    if (cambio.active && !sticker.active) {
      const activos = await this.prisma.catalogSticker.count({
        where: { organizationId, active: true },
      });
      if (activos >= MAX_STICKERS_PROPIOS)
        throw new BadRequestException(
          `Podés tener hasta ${MAX_STICKERS_PROPIOS} stickers propios.`,
        );
    }
    const cambiado = await this.prisma.catalogSticker.update({
      where: { id: sticker.id },
      data: {
        ...(cambio.title !== undefined
          ? { title: tituloDeSticker(cambio.title) }
          : {}),
        ...(cambio.active !== undefined ? { active: cambio.active } : {}),
      },
    });
    return { id: cambiado.id, title: cambiado.title, active: cambiado.active };
  }

  private async imagen(
    organizationId: string,
    color: string | null,
    stickerId: string,
  ) {
    if (esStickerBase(stickerId))
      return {
        contenido: Buffer.from(svgDelStickerBase(stickerId, color)!),
        tipo: "image/svg+xml",
      };
    const sticker = /^[0-9a-f-]{36}$/i.test(stickerId)
      ? await this.prisma.catalogSticker.findFirst({
          where: { id: stickerId, organizationId },
          select: { content: true, mimeType: true },
        })
      : null;
    if (!sticker) throw new NotFoundException("No encontramos ese sticker.");
    return { contenido: Buffer.from(sticker.content), tipo: sticker.mimeType };
  }

  /**
   * Lo que se guarda de un mensaje: el texto o el sticker con su nombre como
   * texto (para la bandeja y los avisos). Un sticker quitado no se manda más.
   */
  private async contenido(organizationId: string, mensaje: MensajeNuevo) {
    if (!mensaje.stickerId)
      return { cuerpo: cuerpoDelMensaje(mensaje.body ?? ""), stickerId: null };
    const base = STICKERS_BASE.find((s) => s.id === mensaje.stickerId);
    if (base) return { cuerpo: base.title, stickerId: base.id };
    const propio = /^[0-9a-f-]{36}$/i.test(mensaje.stickerId)
      ? await this.prisma.catalogSticker.findFirst({
          where: { id: mensaje.stickerId, organizationId, active: true },
          select: { id: true, title: true },
        })
      : null;
    if (!propio)
      throw new BadRequestException("Ese sticker ya no está. Elegí otro.");
    return { cuerpo: propio.title, stickerId: propio.id };
  }

  // ── Común ───────────────────────────────────────────────────────────────

  /**
   * Una conversación de otra sucursal no existe para ese usuario
   * (SISTEMA-173): sólo ve las de las sucursales que tiene asignadas.
   */
  private async exigirChatDeSusSucursales(
    actorId: string,
    organizationId: string,
    chatId: string,
  ) {
    const sucursales = await this.gestion.sucursalesDelUsuario(
      actorId,
      organizationId,
    );
    const chat = await this.prisma.catalogChat.findFirst({
      where: { id: chatId, organizationId, branchId: { in: sucursales } },
      select: { id: true },
    });
    if (!chat) throw new NotFoundException("No encontramos esa conversación.");
  }

  private async mensajes(chatId: string, desde?: Date) {
    if (desde)
      return this.prisma.catalogChatMessage.findMany({
        where: { chatId, createdAt: { gt: desde } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: MENSAJES_AL_ABRIR,
      });
    const ultimos = await this.prisma.catalogChatMessage.findMany({
      where: { chatId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MENSAJES_AL_ABRIR,
    });
    return ultimos.reverse();
  }

  /** Mensajes de la farmacia que la droguería todavía no leyó, por chat. */
  private async sinLeerPorChat(
    organizationId: string,
    /** Sólo las conversaciones de estas sucursales (SISTEMA-173). */
    sucursales: readonly string[],
  ) {
    if (!sucursales.length) return new Map<string, number>();
    const filas = await this.prisma.$queryRaw<{ chatId: string; n: number }[]>`
      SELECT m."chatId", COUNT(*)::int AS n
      FROM "CatalogChatMessage" m
      JOIN "CatalogChat" c ON c.id = m."chatId"
      WHERE c."organizationId" = ${organizationId}::uuid
        AND c."branchId" = ANY(${[...sucursales]}::uuid[])
        AND m."author" = 'CUSTOMER'
        AND (c."staffReadAt" IS NULL OR m."createdAt" > c."staffReadAt")
      GROUP BY m."chatId"`;
    return new Map(filas.map((fila) => [fila.chatId, fila.n]));
  }

  /**
   * Guarda un mensaje y pone al día la conversación (la crea con el primer
   * mensaje). Mismo `requestId` y mismo texto devuelve el mensaje ya
   * guardado: un reintento no lo duplica.
   */
  private async guardar(
    organizationId: string,
    customerId: string,
    branchId: string,
    author: CatalogChatAuthor,
    quien: { portalUserId?: string; userId?: string; authorName: string },
    requestId: string,
    { cuerpo, stickerId, archivo, atajos }: Contenido,
  ): Promise<{ mensaje: MensajeGuardado; nuevo: boolean }> {
    const intentar = () =>
      this.prisma.$transaction(async (tx) => {
        const preview = archivo
          ? vistaPreviaDelMensaje(
              vistaPreviaDeArchivo(archivo.nombre, archivo.tipo),
            )
          : stickerId
            ? vistaPreviaDelMensaje(`Sticker: ${cuerpo}`)
            : vistaPreviaDelMensaje(cuerpo);
        const chat = await tx.catalogChat.upsert({
          where: {
            organizationId_customerId_branchId: {
              organizationId,
              customerId,
              branchId,
            },
          },
          create: {
            organizationId,
            customerId,
            branchId,
            lastMessageAt: new Date(),
            lastMessagePreview: preview,
            lastAuthor: author,
          },
          update: {},
        });
        // Un mensaje a la vez por conversación: el orden y el "último" no se cruzan.
        await tx.$queryRaw`SELECT id FROM "CatalogChat" WHERE id = ${chat.id}::uuid FOR UPDATE`;
        // La hora se toma con la conversación bloqueada: los mensajes quedan en
        // orden y quien consulta "desde el último" no se saltea ninguno.
        const ahora = new Date();
        const repetido = await tx.catalogChatMessage.findUnique({
          where: { chatId_requestId: { chatId: chat.id, requestId } },
        });
        if (repetido) {
          if (
            repetido.body !== cuerpo ||
            repetido.author !== author ||
            repetido.stickerId !== stickerId ||
            repetido.attachmentSize !== (archivo?.tamano ?? null)
          )
            throw new ConflictException(
              "Ese mensaje ya se mandó con otro texto. Actualizá y volvé a intentarlo.",
            );
          return { mensaje: repetido, nuevo: false };
        }
        const guardado = await tx.catalogChatMessage.create({
          data: {
            organizationId,
            chatId: chat.id,
            author,
            portalUserId: quien.portalUserId ?? null,
            userId: quien.userId ?? null,
            authorName: quien.authorName.slice(0, 120),
            body: cuerpo,
            stickerId,
            attachmentName: archivo?.nombre ?? null,
            attachmentType: archivo?.tipo ?? null,
            attachmentSize: archivo?.tamano ?? null,
            ...(atajos?.length
              ? { shortcuts: atajosValidos(atajos) as Prisma.InputJsonValue }
              : {}),
            requestId,
            createdAt: ahora,
          },
        });
        if (archivo)
          await tx.catalogChatFile.create({
            data: {
              messageId: guardado.id,
              organizationId,
              content: new Uint8Array(archivo.contenido),
            },
          });
        await tx.catalogChat.update({
          where: { id: chat.id },
          data: {
            lastMessageAt: ahora,
            lastMessagePreview: preview,
            lastAuthor: author,
            // Quien escribe ya leyó lo anterior de la conversación. El
            // asistente cuenta como la droguería para la farmacia, pero no
            // marca nada leído por el equipo. Cuando contesta alguien del
            // equipo, el asistente vuelve a estar disponible.
            ...(author === "CUSTOMER"
              ? { lastCustomerMessageAt: ahora, customerReadAt: ahora }
              : author === "BOT"
                ? { lastStaffMessageAt: ahora }
                : {
                    lastStaffMessageAt: ahora,
                    staffReadAt: ahora,
                    botPausedAt: null,
                  }),
          },
        });
        return { mensaje: guardado, nuevo: true };
      });
    try {
      return await intentar();
    } catch (error) {
      // Dos primeros mensajes a la vez crean la conversación una sola vez.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        return intentar();
      throw error;
    }
  }

  private serializar(mensaje: MensajeGuardado) {
    return {
      id: mensaje.id,
      author: mensaje.author,
      authorName: mensaje.authorName,
      body: mensaje.body,
      stickerId: mensaje.stickerId,
      attachment:
        mensaje.attachmentName && mensaje.attachmentType
          ? {
              name: mensaje.attachmentName,
              type: mensaje.attachmentType,
              size: mensaje.attachmentSize ?? 0,
            }
          : null,
      /** Los botones de atajo que dejó el asistente (DRO-39). */
      shortcuts: atajosValidos(mensaje.shortcuts),
      createdAt: mensaje.createdAt.toISOString(),
    };
  }
}
