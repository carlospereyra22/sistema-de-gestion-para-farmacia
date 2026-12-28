import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Prisma } from "@prisma/client";

import { esChoqueDeTransacciones } from "../../prisma/choque-de-transacciones";

type ErrorResponse = {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
};

/**
 * Lo que la base rechaza por el pedido y no por una falla (SISTEMA-216): algo que
 * ya no existe o un identificador mal escrito. Antes salía como error interno.
 */
function errorDeDatos(exception: unknown): HttpException | undefined {
  if (!(exception instanceof Prisma.PrismaClientKnownRequestError)) return;
  if (exception.code === "P2025")
    return new HttpException(
      "No encontramos lo que buscabas: puede haber cambiado desde otra PC. Actualizá la pantalla.",
      HttpStatus.NOT_FOUND,
    );
  // 22P02: el mismo error cuando la consulta está escrita en SQL.
  if (
    exception.code === "P2023" ||
    (exception.code === "P2010" && exception.meta?.code === "22P02")
  )
    return new HttpException(
      "Hay un dato mal escrito en el pedido. Actualizá la pantalla y probá de nuevo.",
      HttpStatus.BAD_REQUEST,
    );
}

/**
 * El cuerpo del pedido no se pudo leer (SISTEMA-216): muy pesado, cortado a la
 * mitad o mal armado. No es una falla del sistema y salía como error interno.
 */
function errorDelCuerpo(exception: unknown): HttpException | undefined {
  if (typeof exception !== "object" || exception === null) return;
  const { type, status } = exception as { type?: unknown; status?: unknown };
  if (type === "entity.too.large")
    return new HttpException(
      "Es demasiado para mandarlo de una vez. Hacelo en partes.",
      HttpStatus.PAYLOAD_TOO_LARGE,
    );
  if (typeof type === "string" && typeof status === "number" && status < 500)
    return new HttpException(PEDIDO_INCOMPLETO, status);
}

const PEDIDO_INCOMPLETO = "El pedido llegó incompleto. Probá de nuevo.";
/** Los textos que pone Nest por su cuenta, en inglés. */
const TEXTOS_DE_NEST: [RegExp, string][] = [
  [
    /^Cannot [A-Z]+ \//,
    "Esta función no está disponible. Actualizá la página y probá de nuevo.",
  ],
  [
    /^Validation failed/,
    "Hay un dato mal escrito en el pedido. Actualizá la pantalla y probá de nuevo.",
  ],
  [/ in JSON at position |^Unexpected (token|end) /, PEDIDO_INCOMPLETO],
  [/^Unauthorized$/, "Tu sesión venció. Volvé a iniciar sesión."],
  [/^Forbidden( resource)?$/, "No tenés permiso para hacer esto."],
  [/^Not Found$/, "No encontramos lo que buscabas. Actualizá la pantalla."],
];
const enCastellano = (texto: string) =>
  TEXTOS_DE_NEST.find(([ingles]) => ingles.test(texto))?.[1] ?? texto;

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("ApiExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request & { requestId?: string }>();
    const response = context.getResponse<Response>();
    exception = errorDelCuerpo(exception) ?? exception;
    const conocido = errorDeDatos(exception);
    // Lo hecho sin internet no se da por rechazado: se vuelve a mandar.
    if (conocido && !/\/offline(?:\/|\?|$)/.test(request.originalUrl ?? "")) {
      this.logger.warn(
        `${request.method} ${request.originalUrl} → ${conocido.getStatus()}: ${(exception as Error).message.replace(/\s+/g, " ").slice(-200)}`,
      );
      exception = conocido;
    }
    if (
      (exception instanceof Prisma.PrismaClientKnownRequestError ||
        exception instanceof Prisma.PrismaClientUnknownRequestError) &&
      /BRANCH_PRODUCT_(REMOVED|UNAVAILABLE)/.test(
        exception.message +
          (exception instanceof Prisma.PrismaClientKnownRequestError
            ? JSON.stringify(exception.meta)
            : ""),
      )
    ) {
      exception = new HttpException(
        "El producto está archivado o eliminado de esta sucursal. Actualizá el catálogo y revisá la operación.",
        HttpStatus.CONFLICT,
      );
    }
    if (esChoqueDeTransacciones(exception)) {
      exception = new HttpException(
        "Otra operación modificó estos datos. Actualizá y volvé a intentarlo.",
        HttpStatus.CONFLICT,
      );
    }
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    // Un error inesperado se registra siempre (SISTEMA-124): sin esto, un 500 no
    // dejaba rastro en los logs y no había cómo saber qué pasó.
    if (status >= 500)
      this.logger.error(
        `${request.method} ${request.originalUrl ?? request.url} → ${status}${
          request.requestId ? ` (requestId ${request.requestId})` : ""
        }`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    const body = this.toBody(exception, status, request.requestId);
    response.status(status).json(body);
  }

  private toBody(
    exception: unknown,
    status: number,
    requestId?: string,
  ): ErrorResponse {
    if (!(exception instanceof HttpException)) {
      return {
        code: "INTERNAL_SERVER_ERROR",
        message: "Ocurrió un error interno.",
        requestId,
      };
    }
    const response = exception.getResponse();
    if (typeof response === "string") {
      return {
        code: HttpStatus[status] ?? "HTTP_ERROR",
        message: enCastellano(response),
        requestId,
      };
    }
    const details = (response as { message?: string | string[] }).message;
    const error = (response as { error?: string }).error;
    // Datos extra para la web, por ejemplo el email de la otra sesión.
    const extra = (response as { details?: unknown }).details;
    return {
      code: error ?? HttpStatus[status] ?? "HTTP_ERROR",
      message: Array.isArray(details)
        ? details.join(", ")
        : enCastellano(details ?? exception.message),
      ...(Array.isArray(details)
        ? { details }
        : extra !== undefined
          ? { details: extra }
          : {}),
      requestId,
    };
  }
}
