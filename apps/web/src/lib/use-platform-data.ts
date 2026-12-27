import { useCallback, useEffect, useState } from "react";
import { PlatformApiError } from "./platform-api";
import { useRecordado } from "./recordado";

/**
 * Carga datos del panel y vuelve a pedir el código si la verificación venció.
 *
 * Con `recordar` (el nombre de la consulta), al volver a la sección se ve lo
 * último y se actualiza por detrás (SISTEMA-194). Sólo en listados: donde se
 * edita, los campos tienen que arrancar de lo recién leído.
 *
 * `poner` deja lo que contestó un cambio, sin volver a consultar.
 */
export function usePlatformData<T>(
  load: () => Promise<T>,
  onVerificationExpired: () => void,
  recordar?: string,
) {
  const [recordada, setRecordada] = useRecordado<T>("plataforma", recordar);
  const [leida, setLeida] = useState<T>();
  const data = recordar ? recordada : leida;
  const poner = recordar ? setRecordada : setLeida;
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    load()
      .then((value) => {
        if (!active) return;
        poner(value);
        setError("");
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (
          cause instanceof PlatformApiError &&
          cause.code === "PLATFORM_VERIFICATION_REQUIRED"
        )
          onVerificationExpired();
        else
          setError(
            cause instanceof Error ? cause.message : "No se pudo cargar.",
          );
      });
    return () => {
      active = false;
    };
  }, [load, onVerificationExpired, revision, poner]);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  return { data, error, reload, poner };
}
