import { useState } from "react";
import { useUnaVez } from "./una-vez";

export type AvisoDeTarea = { ok: boolean; texto: string };

/**
 * Cambios de una pantalla: corre uno a la vez y avisa cómo salió. `atajar` se
 * queda con los errores que resuelve otro (devuelve true).
 */
export function useTarea(atajar?: (causa: unknown) => boolean) {
  const { enviando, unaVez } = useUnaVez();
  const [aviso, setAviso] = useState<AvisoDeTarea>();
  const [haciendo, setHaciendo] = useState<string>();
  /**
   * La tarea devuelve qué se avisa al terminar bien; nada, si no hace falta.
   * Con `cual` la pantalla sabe cuál está corriendo (`haciendo`).
   */
  const hacer = (tarea: () => Promise<string | void>, cual?: string) =>
    unaVez(async () => {
      setAviso(undefined);
      setHaciendo(cual);
      try {
        const texto = await tarea();
        if (texto) setAviso({ ok: true, texto });
      } catch (causa) {
        if (!atajar?.(causa))
          setAviso({
            ok: false,
            texto:
              causa instanceof Error ? causa.message : "No se pudo completar.",
          });
      }
      setHaciendo(undefined);
    });
  return { enviando, haciendo, aviso, setAviso, hacer };
}

export type Tarea = ReturnType<typeof useTarea>;
