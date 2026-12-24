import { useEffect, useState } from "react";

const CELULAR = "(max-width: 767px)";

/** Si la pantalla es de celular; cambia al girar o achicar la ventana. */
export function useEsCelular() {
  const [celular, setCelular] = useState(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.(CELULAR).matches),
  );
  useEffect(() => {
    const consulta = window.matchMedia?.(CELULAR);
    if (!consulta) return;
    const cambio = () => setCelular(consulta.matches);
    consulta.addEventListener("change", cambio);
    return () => consulta.removeEventListener("change", cambio);
  }, []);
  return celular;
}
