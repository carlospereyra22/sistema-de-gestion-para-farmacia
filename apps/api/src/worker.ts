import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";

/**
 * Proceso de tareas programadas (SISTEMA-106): actualización de precios (09 y
 * 17 h de Argentina), cola fiscal, cargos de suscripción y aportes de las
 * farmacias al catálogo externo (SISTEMA-112), fotos de medicamentos
 * (SISTEMA-122) y vencimiento de puntos de clientes (SISTEMA-129). Es la misma
 * aplicación que la API pero sin puerto HTTP; los temporizadores arrancan solos
 * al iniciar los módulos. Las copias de la API corren con las tareas
 * apagadas (PRICE_REFRESH_SCHEDULER, FISCAL_QUEUE_WORKER,
 * SUBSCRIPTION_SCHEDULER, CATALOG_APORTES_SCHEDULER, MEDICINE_PHOTOS_SCHEDULER,
 * POINTS_EXPIRY_SCHEDULER y CATALOG_CHAT_BOT_WORKER en "off") y este proceso
 * las deja encendidas. El asistente del chat del catálogo (SISTEMA-135)
 * contesta desde acá los mensajes pendientes.
 * Debe haber una sola copia. Ver docs/DOCKER.md.
 */
async function bootstrap(): Promise<void> {
  const logger = new Logger("Worker");
  const apagadas = [
    "PRICE_REFRESH_SCHEDULER",
    "FISCAL_QUEUE_WORKER",
    "SUBSCRIPTION_SCHEDULER",
    "CATALOG_APORTES_SCHEDULER",
    "MEDICINE_PHOTOS_SCHEDULER",
    "POINTS_EXPIRY_SCHEDULER",
    "CATALOG_CHAT_BOT_WORKER",
  ].filter((nombre) => process.env[nombre] === "off");
  if (apagadas.length)
    logger.warn(
      `Tareas apagadas por configuración en este proceso: ${apagadas.join(", ")}.`,
    );
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
  logger.log("Tareas programadas en marcha (sin puerto HTTP).");
}

void bootstrap();
