import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

/**
 * Botón redondo para volver arriba (SISTEMA-189): aparece después de bajar una
 * pantalla. Va a la izquierda, para no taparse con el chat y el carrito.
 */
export function BotonSubir({ abajo }: { abajo: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const medir = () => setVisible(window.scrollY > window.innerHeight);
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    return () => window.removeEventListener("scroll", medir);
  }, []);
  if (!visible) return null;
  return (
    <button
      type="button"
      aria-label="Volver arriba"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className={`fixed left-4 z-30 flex size-12 items-center justify-center rounded-full bg-teal-700 text-white shadow-lg hover:bg-teal-800 md:left-6 ${abajo}`}
    >
      <ArrowUp size={22} aria-hidden />
    </button>
  );
}
