import type { PlatformDisco } from "./platform-api";

/**
 * Texto del aviso de disco del servidor en el panel de plataforma
 * (SISTEMA-150). Sin aviso cuando el disco está bien.
 */
export function avisoDeDisco(
  disco: PlatformDisco | undefined,
): { titulo: string; detalle: string; critico: boolean } | null {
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
