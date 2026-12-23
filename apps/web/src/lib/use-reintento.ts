import { useCallback, useState } from "react";

/**
 * Para una lectura que puede fallar sin nada anterior que mostrar
 * (SISTEMA-194): `intento` va en las dependencias del efecto que lee y
 * `reintentar` lo vuelve a correr. Se dibuja con `SinRespuesta`.
 */
export function useReintento() {
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const reintentar = useCallback(() => {
    setFallo(false);
    setIntento((n) => n + 1);
  }, []);
  return { fallo, setFallo, intento, reintentar };
}
