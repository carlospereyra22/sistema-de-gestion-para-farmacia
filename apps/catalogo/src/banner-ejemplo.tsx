import { Dibujo } from "./dibujos";
import type { EjemploDeBanner } from "./lib/ejemplos";

/**
 * Banner de ejemplo de un diseño (SISTEMA-194): dibujo y textos con los
 * colores de la empresa. Todo se mide con el tamaño del propio banner (cqw y
 * cqh): entra igual en un celular, en el centro de la página o de lado a lado,
 * con cualquiera de los altos del carrusel.
 */
const COLORES = {
  DEGRADE: {
    fondo:
      "bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-white",
    bajada: "text-white/90",
    dibujo: "dibujo-en-marca text-white",
    forma: "bg-white/10",
  },
  SUAVE: {
    fondo: "bg-gradient-to-br from-white via-teal-50 to-teal-100 text-teal-950",
    bajada: "text-teal-900/80",
    dibujo: "dibujo-en-color text-teal-700",
    forma: "bg-teal-600/10",
  },
  OFERTA: {
    fondo:
      "bg-gradient-to-br from-oferta-600 via-oferta-700 to-oferta-800 text-white",
    bajada: "text-white/90",
    dibujo: "dibujo-en-acento text-white",
    forma: "bg-white/10",
  },
} as const;

export function BannerEjemplo({
  titulo,
  ejemplo,
}: {
  titulo: string;
  ejemplo: EjemploDeBanner;
}) {
  const c = COLORES[ejemplo.color];
  return (
    <span className="@container-[size] block size-full">
      <span
        className={`relative flex size-full items-center overflow-hidden ${c.fondo}`}
      >
        <span
          aria-hidden
          className={`absolute -right-[8cqw] -top-[30cqh] aspect-square h-[130cqh] rounded-full ${c.forma}`}
        />
        <span
          aria-hidden
          className={`absolute -bottom-[55cqh] right-[24cqw] aspect-square h-[95cqh] rounded-full ${c.forma}`}
        />
        <span className="relative z-10 flex w-[60%] flex-col gap-[3cqh] pl-[6cqw] pr-[2cqw]">
          <span className="titulo-diseno text-balance text-[min(5.4cqw,15cqh)] font-bold leading-[1.1] tracking-tight">
            {titulo}
          </span>
          <span
            className={`text-pretty text-[min(2.9cqw,8cqh)] font-medium leading-snug ${c.bajada}`}
          >
            {ejemplo.bajada}
          </span>
        </span>
        <Dibujo
          nombre={ejemplo.dibujo}
          className={`absolute right-[4cqw] top-1/2 h-[min(82cqh,30cqw)] -translate-y-1/2 ${c.dibujo}`}
        />
      </span>
    </span>
  );
}
