import { useEffect, useState } from "react";

/** Cuánto queda el «Copiado» antes de volver a «Copiar». */
const AVISO_MS = 2500;

/** Copia un texto y avisa si el navegador no dejó. */
export function useCopiar() {
  const [estado, setEstado] = useState<"" | "copiado" | "fallo">("");
  useEffect(() => {
    if (!estado) return;
    const reloj = setTimeout(() => setEstado(""), AVISO_MS);
    return () => clearTimeout(reloj);
  }, [estado]);
  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado("copiado");
    } catch {
      setEstado("fallo");
    }
  };
  return { estado, copiar };
}
