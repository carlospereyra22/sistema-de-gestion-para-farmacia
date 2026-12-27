import type { PlatformDisco } from "./platform-api";

export type AvisoDelServidor = {
  titulo: string;
  detalle: string;
  critico: boolean;
};

/**
 * Texto del aviso de disco del servidor en el panel de plataforma
 * (SISTEMA-150). Sin aviso cuando el disco está bien.
 */
export function avisoDeDisco(
  disco: PlatformDisco | undefined,
): AvisoDelServidor | null {
  if (!disco || disco.nivel === "ok") return null;
  const libre = (disco.libreBytes / 1024 ** 3).toLocaleString("es-AR", {
    maximumFractionDigits: 1,
  });
  return {
    critico: disco.nivel === "critico",
    titulo:
      disco.nivel === "critico"
        ? `El disco del servidor está casi lleno (${disco.usadoPorcentaje} %)`
        : `El disco del servidor pasó el 80 % (${disco.usadoPorcentaje} %)`,
    detalle:
      `Quedan ${libre} GB libres. El servidor ya limpia solo lo que se puede regenerar: ` +
      "algo más lo está llenando. Revisá con df -h y docker system df (docs/INSTALACION.md).",
  };
}

/** Lo mismo con la memoria: que se vea antes de que el servidor se trabe (SISTEMA-210). */
export function avisoDeMemoria(
  disco: PlatformDisco | undefined,
): AvisoDelServidor | null {
  const memoria = disco?.memoria;
  if (!memoria || memoria.nivel === "ok") return null;
  const libre = (memoria.libreBytes / 1024 ** 3).toLocaleString("es-AR", {
    maximumFractionDigits: 1,
  });
  const critico = memoria.nivel === "critico";
  return {
    critico,
    titulo: critico
      ? `Al servidor casi no le queda memoria (${memoria.usadoPorcentaje} % usada)`
      : `La memoria del servidor pasó el 80 % (${memoria.usadoPorcentaje} %)`,
    detalle:
      `Quedan ${libre} GB disponibles. Si se mantiene, el sistema se va a poner lento. ` +
      "Mirá qué la ocupa con docker stats (docs/ESCALABILIDAD.md).",
  };
}
