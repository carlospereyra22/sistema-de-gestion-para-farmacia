import { statfs } from "node:fs/promises";
import { freemem, totalmem } from "node:os";

/**
 * Espacio en disco del servidor para el panel de plataforma (SISTEMA-150).
 * El servidor ya limpia solo lo que se acumula al publicar y revisa el disco
 * todos los días (deploy/oracle/disco); esto es la alarma visible para los
 * dueños de la SaaS si igual algo lo está llenando.
 */
export type NivelDisco = "ok" | "alerta" | "critico";

export interface EstadoDisco {
  totalBytes: number;
  libreBytes: number;
  usadoPorcentaje: number;
  nivel: NivelDisco;
}

export const UMBRAL_ALERTA = 80;
export const UMBRAL_CRITICO = 90;

export function estadoDelDisco(
  totalBytes: number,
  libreBytes: number,
): EstadoDisco {
  const usadoPorcentaje =
    totalBytes > 0
      ? Math.round(((totalBytes - libreBytes) / totalBytes) * 100)
      : 0;
  const nivel: NivelDisco =
    usadoPorcentaje >= UMBRAL_CRITICO
      ? "critico"
      : usadoPorcentaje >= UMBRAL_ALERTA
        ? "alerta"
        : "ok";
  return { totalBytes, libreBytes, usadoPorcentaje, nivel };
}

/**
 * Memoria del servidor (SISTEMA-210), con los mismos umbrales. En Linux
 * `freemem` es la disponible: no cuenta como usado el caché de archivos, que el
 * sistema suelta cuando hace falta. Dentro de Docker es la de todo el servidor.
 */
export const leerMemoria = (): EstadoDisco =>
  estadoDelDisco(totalmem(), freemem());

/** Lee el disco donde corre la API (en Docker, el del servidor que la aloja). */
export async function leerDisco(ruta = "/"): Promise<EstadoDisco> {
  const datos = await statfs(ruta);
  return estadoDelDisco(datos.blocks * datos.bsize, datos.bavail * datos.bsize);
}
