import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from "class-validator";

import { ID_DE_STICKER } from "./catalogo-stickers";

/**
 * Mensaje del chat del catálogo (DRO-39): texto o sticker. El largo fino lo
 * valida la regla.
 */
export class MensajeChatDto {
  @IsUUID() requestId!: string;
  @ValidateIf((m: MensajeChatDto) => m.stickerId === undefined)
  @IsString()
  @MaxLength(2000)
  body?: string;
  @IsOptional() @IsString() @Matches(ID_DE_STICKER) stickerId?: string;
}

/** Al mandar un archivo: los bytes van en el cuerpo; esto, en la dirección. */
export class ArchivoChatDto {
  @IsUUID() requestId!: string;
  @IsString() @MinLength(1) @MaxLength(300) nombre!: string;
}

/** El cuerpo crudo de un archivo (lo lee main.ts); si no llegó, vacío. */
export const bytesDelCuerpo = (cuerpo: unknown) =>
  Buffer.isBuffer(cuerpo) ? cuerpo : Buffer.alloc(0);

/** Sticker propio de la droguería: imagen PNG o WebP en data URL. */
export class StickerNuevoDto {
  /** ~150 KB en base64 son ~200.000 caracteres; el peso fino lo mira la regla. */
  @IsString() @MaxLength(220_000) image!: string;
  @IsString() @MinLength(1) @MaxLength(80) title!: string;
}

export class CambioStickerDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) title?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

/** Respuesta que se le enseña al asistente (DRO-39); el largo fino lo mira la regla. */
export class RespuestaAsistenteDto {
  @IsString() @MinLength(1) @MaxLength(600) question!: string;
  @IsString() @MinLength(1) @MaxLength(2000) answer!: string;
  /** La pregunta sin respuesta de la que sale (deja de estar en esa lista). */
  @IsOptional() @IsUUID() fromMessageId?: string;
}

/**
 * Pedirle al asistente que conteste (botón de la gestión): las conversaciones
 * elegidas, o todas las que esperan respuesta si no se manda ninguna.
 */
export class PedidoAlAsistenteDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID("all", { each: true })
  chatIds?: string[];
}

export class CambioRespuestaAsistenteDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(600) question?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(2000) answer?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

/** Consulta del chat: lo nuevo desde un momento y si se marca como leído. */
export class LecturaChatDto {
  @IsOptional() @IsISO8601({ strict: true }) desde?: string;
  @IsOptional() @IsIn(["1"]) leer?: "1";
}

export const lecturaDesdeQuery = (query: LecturaChatDto) => ({
  desde: query.desde ? new Date(query.desde) : undefined,
  leer: query.leer === "1",
});
