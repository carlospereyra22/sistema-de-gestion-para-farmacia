import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { imagenDeBanner, type BannerCatalogo } from "./lib/api";

const ESPERA_MS = 6000;

/**
 * Carrusel de banners arriba del catálogo (SISTEMA-124). Cambia con un fundido
 * (siempre igual de suave, vaya del último al primero o salte varios), espera
 * 6 s desde el último cambio, se frena con el mouse encima, con el foco
 * adentro o con la pestaña oculta, y no se mueve solo si el sistema pide
 * menos animaciones. Tocar un banner con destino lo abre.
 */
export function CarruselBanners({
  slug,
  banners,
  onAbrir,
  forma = "aspect-[3/1] max-h-[360px] rounded-2xl border border-slate-200 shadow-sm",
}: {
  slug: string;
  banners: BannerCatalogo[];
  onAbrir: (banner: BannerCatalogo) => void;
  /** Alto y bordes; el diseño propio (SISTEMA-139) elige otros. */
  forma?: string;
}) {
  const [actual, setActual] = useState(0);
  const [quieto, setQuieto] = useState(false);
  const [visible, setVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );
  const cantidad = banners.length;
  const indice = cantidad ? actual % cantidad : 0;

  // Con la pestaña oculta no corre: al volver no se acumulan cambios.
  useEffect(() => {
    const cambio = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", cambio);
    return () => document.removeEventListener("visibilitychange", cambio);
  }, []);

  // Un solo temporizador, que vuelve a empezar con cada cambio (también los
  // que hace la persona con las flechas o los puntos).
  useEffect(() => {
    if (cantidad < 2 || quieto || !visible) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const reloj = window.setTimeout(
      () => setActual((i) => (i + 1) % cantidad),
      ESPERA_MS,
    );
    return () => window.clearTimeout(reloj);
  }, [indice, cantidad, quieto, visible]);

  if (!cantidad) return null;
  const ir = (nuevo: number) => setActual((nuevo + cantidad) % cantidad);

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Novedades y ofertas"
      onMouseEnter={() => setQuieto(true)}
      onMouseLeave={() => setQuieto(false)}
      onFocus={() => setQuieto(true)}
      onBlur={() => setQuieto(false)}
      className={`group/carrusel relative w-full overflow-hidden bg-slate-100 ${forma}`}
    >
      {banners.map((banner, i) => {
        const activo = i === indice;
        const imagen = (
          <img
            src={imagenDeBanner(slug, banner)}
            alt={banner.title}
            loading={i === 0 ? "eager" : "lazy"}
            className="size-full object-cover"
          />
        );
        return (
          <div
            key={banner.id}
            role="group"
            aria-roledescription="banner"
            aria-label={`${i + 1} de ${cantidad}`}
            aria-hidden={!activo}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${
              activo ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"
            }`}
          >
            {banner.destino ? (
              <button
                type="button"
                tabIndex={activo ? 0 : -1}
                onClick={() => onAbrir(banner)}
                className="block size-full cursor-pointer"
                aria-label={`${banner.title}: ver ${banner.destino.etiqueta}`}
              >
                {imagen}
              </button>
            ) : (
              imagen
            )}
          </div>
        );
      })}

      {cantidad > 1 ? (
        <>
          <button
            type="button"
            aria-label="Banner anterior"
            onClick={() => ir(indice - 1)}
            className="absolute left-3 top-1/2 z-20 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md ring-1 ring-slate-200 transition-opacity hover:bg-white sm:flex sm:opacity-0 sm:group-hover/carrusel:opacity-100 sm:focus-visible:opacity-100"
          >
            <ChevronLeft size={20} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Banner siguiente"
            onClick={() => ir(indice + 1)}
            className="absolute right-3 top-1/2 z-20 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md ring-1 ring-slate-200 transition-opacity hover:bg-white sm:flex sm:opacity-0 sm:group-hover/carrusel:opacity-100 sm:focus-visible:opacity-100"
          >
            <ChevronRight size={20} aria-hidden />
          </button>
          <div className="absolute inset-x-0 bottom-2.5 z-20 flex justify-center">
            <div className="flex items-center gap-1.5 rounded-full bg-slate-900/35 px-2 py-1.5 backdrop-blur-sm">
              {banners.map((banner, i) => (
                <button
                  key={banner.id}
                  type="button"
                  aria-label={`Ver banner ${i + 1}: ${banner.title}`}
                  aria-current={i === indice}
                  onClick={() => ir(i)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === indice
                      ? "w-5 bg-white"
                      : "w-1.5 bg-white/60 hover:bg-white/90"
                  }`}
                />
              ))}
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
