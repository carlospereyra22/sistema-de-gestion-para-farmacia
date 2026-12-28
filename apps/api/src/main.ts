import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import * as cookieParser from "cookie-parser";
import {
  json,
  raw,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import helmet from "helmet";

import { AppModule } from "./app.module";
import {
  conAvisoDePeso,
  RUTA_ARCHIVOS_ASISTENTE,
  RUTA_ARCHIVOS_CHAT,
  RUTA_CAMBIOS_DE_PRECIOS,
  RUTA_DE_LA_GESTION,
  RUTA_STICKERS,
  RUTA_FOTO_FACTURA,
  RUTA_FOTOS_PRODUCTO,
  RUTA_COMPROBANTES_PEDIDO,
  RUTA_CONSTANCIA_ARCA,
} from "./catalogo-online/rutas-con-cuerpo-grande";
import { origenesPermitidos } from "./config/cors";
import type { CorsOptions } from "@nestjs/common/interfaces/external/cors-options.interface";

type CorsListo = (error: Error | null, opciones: CorsOptions) => void;
import { ApiExceptionFilter } from "./common/http/api-exception.filter";
import { bigintComoTexto } from "./common/http/json-bigint";
import { requestIdMiddleware } from "./common/http/request-id.middleware";
import { errorDeValidacion } from "./common/http/mensajes-validacion";
import { EnvironmentService } from "./config/environment.service";

const UUID_RUTA =
  "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/**
 * Alta y edición de banners, y el borrador y las imágenes del diseño propio
 * del catálogo (SISTEMA-139): las únicas rutas con cuerpo de 1 MB (dos
 * imágenes de 300 KB desde SISTEMA-140, la apaisada y la del celular).
 */
const RUTA_BANNERS = new RegExp(
  `^/api/v1/organizations/${UUID_RUTA}/catalogo-online/(banners(/${UUID_RUTA})?|diseno(/imagenes)?)$`,
  "i",
);

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const environment = app.get(EnvironmentService);

  app.setGlobalPrefix("api/v1");
  // nginx en la misma máquina pasa la IP real (X-Forwarded-For): la usan
  // "Sesiones abiertas" y la auditoría (SISTEMA-93).
  app.getHttpAdapter().getInstance().set("trust proxy", "loopback");
  // Un BigInt olvidado en una respuesta sale como texto en vez de dar
  // error 500 (SISTEMA-155).
  app.getHttpAdapter().getInstance().set("json replacer", bigintComoTexto);
  app.use(helmet());
  // Date se expone para que la web tome la hora del servidor (ventas sin
  // conexión, SISTEMA-64) también cuando la API está en otro origen.
  // El sitio del catálogo online sólo puede llamar a sus rutas (SISTEMA-107).
  app.enableCors((request: { url?: string }, listo: CorsListo) =>
    listo(null, {
      origin: origenesPermitidos(request.url ?? "", {
        gestion: environment.corsOrigin,
        catalogo: environment.catalogoOrigin,
      }),
      credentials: true,
      exposedHeaders: ["Date"],
      // El navegador guarda el permiso 2 horas (el máximo de Chrome) en vez de
      // preguntar con OPTIONS antes de cada pedido (SISTEMA-180): eran la
      // mitad de los pedidos y un viaje más en cada consulta.
      maxAge: 7200,
    }),
  );
  // Banners del catálogo (SISTEMA-124): la imagen llega en el JSON (hasta
  // 300 KB en base64, dos con la del celular). Sólo esas rutas aceptan 1 MB; el resto sigue con los
  // 100 KB de siempre. Va antes del lector de Nest, que saltea un cuerpo ya leído.
  // Los stickers del chat (SISTEMA-135), de hasta 150 KB, usan el mismo tope.
  const cuerpoGrande = conAvisoDePeso(
    json({ limit: "1mb" }),
    "La imagen es muy pesada. Probá con una más chica.",
  );
  // Ajuste masivo de precios (SISTEMA-175): hasta 2.000 productos.
  const muchosPrecios = conAvisoDePeso(
    json({ limit: "1mb" }),
    "Son demasiados productos de una vez. Hacé el ajuste en partes (por categoría o laboratorio).",
  );
  // El resto de la gestión; si se pasa, avisa el filtro de errores.
  const gestion = json({ limit: "1mb" });
  // Archivos del chat del catálogo y del asistente de la gestión
  // (SISTEMA-135): los bytes tal cual, de hasta 10 MB.
  const archivos = conAvisoDePeso(
    raw({ type: () => true, limit: "10mb" }),
    "El archivo pesa más de 10 MB.",
  );
  app.use(
    (request: Request, response: Response, siguiente: NextFunction): void => {
      if (
        RUTA_BANNERS.test(request.path) ||
        RUTA_STICKERS.test(request.path) ||
        RUTA_FOTOS_PRODUCTO.test(request.path)
      )
        cuerpoGrande(request, response, siguiente);
      else if (
        request.method === "POST" &&
        RUTA_CAMBIOS_DE_PRECIOS.test(request.path)
      )
        muchosPrecios(request, response, siguiente);
      else if (
        request.method === "POST" &&
        (RUTA_ARCHIVOS_CHAT.test(request.path) ||
          RUTA_ARCHIVOS_ASISTENTE.test(request.path) ||
          RUTA_FOTO_FACTURA.test(request.path) ||
          RUTA_COMPROBANTES_PEDIDO.test(request.path) ||
          RUTA_CONSTANCIA_ARCA.test(request.path))
      )
        archivos(request, response, siguiente);
      else if (RUTA_DE_LA_GESTION.test(request.path))
        gestion(request, response, siguiente);
      else siguiente();
    },
  );
  app.use(cookieParser());
  app.use(requestIdMiddleware);
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // Mensajes en castellano (SISTEMA-67).
      exceptionFactory: errorDeValidacion,
    }),
  );

  const openApi = new DocumentBuilder()
    .setTitle("Sistema de Gestión para Empresas")
    .setDescription("API REST versionada del sistema de gestión.")
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    "api/docs",
    app,
    SwaggerModule.createDocument(app, openApi),
  );

  app.enableShutdownHooks();
  await app.listen(environment.port, environment.host);
}

void bootstrap();
