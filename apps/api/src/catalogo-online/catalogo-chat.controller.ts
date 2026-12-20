import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";

import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAccessGuard } from "../auth/jwt-access.guard";
import { CatalogoChatService } from "./catalogo-chat.service";
import { CatalogoChatAsistenteService } from "./catalogo-chat-asistente.service";
import { disposicionDeArchivo } from "./catalogo-chat-archivos";
import {
  ArchivoChatDto,
  bytesDelCuerpo,
  CambioRespuestaAsistenteDto,
  CambioStickerDto,
  RespuestaAsistenteDto,
  LecturaChatDto,
  lecturaDesdeQuery,
  MensajeChatDto,
  PedidoAlAsistenteDto,
  StickerNuevoDto,
} from "./catalogo-chat.dto";

/** Mensajes del chat del catálogo desde la gestión (DRO-39). */
@Controller("organizations/:organizationId/mensajes")
@UseGuards(JwtAccessGuard)
export class CatalogoChatController {
  constructor(
    private readonly chat: CatalogoChatService,
    private readonly asistente: CatalogoChatAsistenteService,
  ) {}

  @Get()
  bandeja(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
    // Sólo una de sus sucursales (SISTEMA-173).
    @Query("sucursal", new ParseUUIDPipe({ optional: true }))
    sucursal?: string,
  ) {
    return this.chat.bandeja(request.auth!.sub, organizationId, sucursal);
  }

  @Get("sin-leer")
  sinLeer(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chat.resumenSinLeer(request.auth!.sub, organizationId);
  }

  // Los stickers van antes de ":chatId" (si no, "stickers" se toma por un chat).
  @Get("stickers")
  stickers(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chat.stickersDeLaGestion(request.auth!.sub, organizationId);
  }

  @Post("stickers")
  subirSticker(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: StickerNuevoDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chat.subirSticker(request.auth!.sub, organizationId, body);
  }

  @Patch("stickers/:stickerId")
  cambiarSticker(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("stickerId", new ParseUUIDPipe()) stickerId: string,
    @Body() body: CambioStickerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chat.cambiarSticker(
      request.auth!.sub,
      organizationId,
      stickerId,
      body,
    );
  }

  // El asistente (DRO-39) también va antes de ":chatId".
  @Get("asistente")
  aprendizaje(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.asistente.aprendizaje(request.auth!.sub, organizationId);
  }

  @Post("asistente/respuestas")
  ensenar(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: RespuestaAsistenteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.asistente.ensenar(request.auth!.sub, organizationId, body);
  }

  @Patch("asistente/respuestas/:answerId")
  cambiarRespuesta(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("answerId", new ParseUUIDPipe()) answerId: string,
    @Body() body: CambioRespuestaAsistenteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.asistente.cambiarRespuesta(
      request.auth!.sub,
      organizationId,
      answerId,
      body,
    );
  }

  @Post("asistente/contestar")
  pedirRespuestas(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Body() body: PedidoAlAsistenteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.asistente.pedirRespuestas(
      request.auth!.sub,
      organizationId,
      body.chatIds,
    );
  }

  @Post("asistente/sin-responder/:messageId/descartar")
  descartarPregunta(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("messageId", new ParseUUIDPipe()) messageId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.asistente.descartarPregunta(
      request.auth!.sub,
      organizationId,
      messageId,
    );
  }

  @Post(":chatId/archivos")
  adjuntar(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("chatId", new ParseUUIDPipe()) chatId: string,
    @Query() query: ArchivoChatDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chat.adjuntarComoDrogueria(
      request.auth!.sub,
      organizationId,
      chatId,
      query.requestId,
      query.nombre,
      bytesDelCuerpo(request.body),
    );
  }

  @Get(":chatId/archivos/:messageId")
  async archivo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("chatId", new ParseUUIDPipe()) chatId: string,
    @Param("messageId", new ParseUUIDPipe()) messageId: string,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const archivo = await this.chat.archivoParaLaGestion(
      request.auth!.sub,
      organizationId,
      chatId,
      messageId,
    );
    return enviarArchivo(archivo, response);
  }

  @Get(":chatId")
  conversacion(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("chatId", new ParseUUIDPipe()) chatId: string,
    @Query() query: LecturaChatDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chat.conversacion(
      request.auth!.sub,
      organizationId,
      chatId,
      lecturaDesdeQuery(query),
    );
  }

  /** Está escribiendo: la farmacia ve los puntitos (DRO-40). */
  @Post(":chatId/escribiendo")
  @HttpCode(204)
  async escribiendo(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("chatId", new ParseUUIDPipe()) chatId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.chat.escribiendoComoDrogueria(
      request.auth!.sub,
      organizationId,
      chatId,
    );
  }

  @Post(":chatId")
  responder(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("chatId", new ParseUUIDPipe()) chatId: string,
    @Body() body: MensajeChatDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.chat.responder(request.auth!.sub, organizationId, chatId, body);
  }
}

/**
 * Manda un archivo del chat: no se ejecuta nada (aunque sea un HTML con otro
 * nombre) y las imágenes se pueden mostrar desde el catálogo.
 */
export function enviarArchivo(
  archivo: { nombre: string; tipo: string; contenido: Buffer },
  response: Response,
) {
  response.setHeader(
    "Content-Disposition",
    disposicionDeArchivo(archivo.nombre, archivo.tipo),
  );
  response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  // El archivo de un mensaje no cambia.
  response.setHeader("Cache-Control", "private, max-age=86400");
  return new StreamableFile(archivo.contenido, { type: archivo.tipo });
}
