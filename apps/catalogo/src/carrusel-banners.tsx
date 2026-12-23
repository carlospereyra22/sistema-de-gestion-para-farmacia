import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { BannerEjemplo } from "./banner-ejemplo";
import { imagenDeBanner, type BannerCatalogo } from "./lib/api";

const ESPERA_MS = 6000;

const CELULAR = "(max-width: 767px)";

/** Qué parte de la apaisada queda a la vista en el celular. */
const POSICION = {
  IZQUIERDA: "object-left",
  CENTRO: "object-center",
  DERECHA: "object-right",
  ENTERA: "object-center",
} as const;

/** Si la pantalla es de celular; cambia al girar o achicar la ventana. */
function useEsCelular() {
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

/**
 * Carrusel de banners arriba del catálogo (SISTEMA-124). Cambia con un fundido
 * (siempre igual de suave, vaya del último al primero o salte varios), espera
 * 6 s desde el último cambio, se frena con el mouse encima, con el foco
 * adentro o con la pestaña oculta, y no se mueve solo si el sistema pide
 * menos animaciones. Tocar un banner con destino lo abre.
 *
 * En la compu el banner se ve siempre entero (SISTEMA-143): el carrusel
 * tiene un alto máximo y su forma la elige el diseño, y recortar cortaba el
 * logo o el texto. Lo que sobra se llena con el mismo banner desenfocado.
 *
 * En el celular (SISTEMA-140) la apaisada quedaba muy chica:
 * - si algún banner tiene imagen para celular, el carrusel pasa a 4 a 5 y los
 *   que no la tienen se muestran sobre su propia imagen desenfocada;
 * - si no, queda en 2 a 1 (3 a 1 si todos piden "Entera") y cada apaisada
 *   muestra la parte que eligió la farmacia (izquierda, centro o derecha,
 *   donde está el texto). Una "Entera" en un carrusel más alto va sobre su
 *   imagen desenfocada, sin recortar.
 */
export function CarruselBanners({
  slug,
  banners,
  onAbrir,
  forma = "aspect-[3/1] max-h-[360px] rounded-2xl border border-slate-200 shadow-sm",
  bordesCelular = "rounded-2xl border border-slate-200 shadow-sm",
}: {
  slug: string;
  banners: BannerCatalogo[];
  onAbrir: (banner: BannerCatalogo) => void;
  /** Alto y bordes; el diseño propio (SISTEMA-139) elige otros. */
  forma?: string;
  /** Bordes en el celular (el alto lo decide el carrusel); "" de borde a borde. */
  bordesCelular?: string;
}) {
  const esCelular = useEsCelular();
  const hayCelular = esCelular && banners.some((b) => b.conCelular);
  const todasEnteras = banners.every((b) => b.encuadreCelular === "ENTERA");
  const formaActual = esCelular
    ? `${
        hayCelular
          ? "aspect-[4/5] max-h-[75vh]"
          : todasEnteras
            ? "aspect-[3/1]"
            : "aspect-[2/1]"
      } ${bordesCelular}`
    : forma;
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
      className={`group/carrusel relative w-full overflow-hidden bg-slate-100 ${formaActual}`}
    >
      {banners.map((banner, i) => {
        const activo = i === indice;
        const carga = i === 0 ? "eager" : "lazy";
        const apaisada = imagenDeBanner(slug, banner);
        const encuadre = banner.encuadreCelular ?? "IZQUIERDA";
        const entera = encuadre === "ENTERA";
        const posicion = esCelular ? POSICION[encuadre] : "";
        const imagen = banner.ejemplo ? (
          <BannerEjemplo titulo={banner.title} ejemplo={banner.ejemplo} />
        ) : hayCelular && banner.conCelular ? (
          <img
            src={imagenDeBanner(slug, banner, true)}
            alt={banner.title}
            loading={carga}
            className="size-full object-cover"
          />
        ) : hayCelular || (esCelular && entera && !todasEnteras) ? (
          // En un carrusel más alto que ella: sobre ella misma agrandada y
          // desenfocada, para que no queden franjas vacías.
          <span className="relative flex size-full items-center overflow-hidden">
            <img
              src={apaisada}
              alt=""
              aria-hidden
              loading={carga}
              className="absolute inset-0 size-full scale-125 object-cover blur-2xl brightness-90"
            />
            <img
              src={apaisada}
              alt={banner.title}
              loading={carga}
              className={`relative w-full object-cover shadow-lg ${posicion} ${
                entera ? "aspect-[3/1]" : "aspect-[2/1]"
              }`}
            />
          </span>
        ) : esCelular ? (
          <img
            src={apaisada}
            alt={banner.title}
            loading={carga}
            className={`size-full object-cover ${posicion}`}
          />
        ) : (
          // En la compu, siempre entera: el carrusel tiene un alto máximo
          // y su forma la elige el diseño, así que casi nunca coincide con
          // la del banner. Lo que sobra se llena con él mismo desenfocado.
          <span className="relative block size-full overflow-hidden">
            <img
              src={apaisada}
              alt=""
              aria-hidden
              loading={carga}
              className="absolute inset-0 size-full scale-110 object-cover blur-2xl"
            />
            <img
              src={apaisada}
              alt={banner.title}
              loading={carga}
              className="relative size-full object-contain"
            />
          </span>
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
          <div className="absolute inset-x-0 bottom-1.5 z-20 flex justify-center sm:bottom-2.5">
            <div className="flex items-center gap-1.5 rounded-full bg-slate-900/35 px-1.5 py-1 backdrop-blur-sm sm:px-2 sm:py-1.5">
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
