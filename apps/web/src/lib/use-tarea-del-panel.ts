import { PlatformApiError } from "./platform-api";
import { useTarea } from "./use-tarea";

/**
 * Cambios del panel de plataforma: si venció el ingreso con código, lo vuelve a
 * pedir en lugar de mostrar un error.
 */
export function useTareaDelPanel(onVerificationExpired: () => void) {
  const atajar = (causa: unknown) => {
    const vencido =
      causa instanceof PlatformApiError &&
      causa.code === "PLATFORM_VERIFICATION_REQUIRED";
    if (vencido) onVerificationExpired();
    return vencido;
  };
  /** Para una ventana que muestra ella misma el error. */
  const conIngreso = async <T>(tarea: Promise<T>): Promise<T> => {
    try {
      return await tarea;
    } catch (causa) {
      atajar(causa);
      throw causa;
    }
  };
  return { ...useTarea(atajar), conIngreso };
}

export type TareaDelPanel = ReturnType<typeof useTareaDelPanel>;
