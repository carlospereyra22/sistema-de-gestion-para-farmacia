import {
  Children,
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { AvanceDiseno, PasaSolaDiseno } from "@gestion/contracts";

import { cuantasEntran, tandaSiguiente } from "./lib/tandas";
import { useEsCelular } from "./use-es-celular";

/** Cada cuánto avanza sola una fila, según la velocidad elegida. */
const ESPERA_PASA_SOLA: Record<PasaSolaDiseno, number> = {
  NO: 0,
  LENTO: 6000,
  NORMAL: 4000,
  RAPIDO: 2500,
};
/** Por tandas: cuánto queda quieta antes de pasar la pantalla entera. */
const ESPERA_DE_TANDA: Record<PasaSolaDiseno, number> = {
  NO: 0,
  LENTO: 10_000,
  NORMAL: 7000,
  RAPIDO: 5000,
};
/** Lo que tarda en pasar la tanda (ms). */
const DURACION_DE_TANDA = 600;
/** Después de tocarla con el dedo, cuánto espera para seguir sola. */
const PAUSA_AL_TOCAR_MS = 6000;

/**
 * Fila que se desliza con el dedo, con flechas en la compu. Si la farmacia
 * quiere (SISTEMA-139), avanza sola de a una tarjeta y al final vuelve al
 * principio; se frena con el mouse encima, con el foco adentro, un rato
 * después de tocarla o con la pestaña oculta. En el celular puede tener su
 * propia velocidad: ahí va de a una, sigue de largo al terminar y, con los
 * puntitos, tiene un botón para frenarla (SISTEMA-201).
 */
export function FilaDeslizable({
  clase,
  pasaSola: enLaCompu = "NO",
  pasaSolaCelular,
  avance = "UNO",
  puntos = false,
  children,
}: {
  clase: string;
  pasaSola?: PasaSolaDiseno;
  /** En el celular; sin el dato, igual que en la compu. */
  pasaSolaCelular?: PasaSolaDiseno;
  /** Sola, de a una tarjeta o la pantalla entera (SISTEMA-189). */
  avance?: AvanceDiseno;
  /** Puntitos abajo, uno por pantalla de la fila (SISTEMA-189). */
  puntos?: boolean;
  children: ReactNode;
}) {
  const fila = useRef<HTMLUListElement>(null);
  const propiaDelCelular = useEsCelular() && pasaSolaCelular !== undefined;
  const pasaSola = propiaDelCelular ? pasaSolaCelular : enLaCompu;
  const [frenada, setFrenada] = useState(false);
  const [encima, setEncima] = useState(false);
  const [tocada, setTocada] = useState(false);
  const reloj = useRef<number>(undefined);
  const [pestanaVisible, setPestanaVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );
  useEffect(() => {
    const cambio = () => setPestanaVisible(!document.hidden);
    document.addEventListener("visibilitychange", cambio);
    return () => {
      document.removeEventListener("visibilitychange", cambio);
      window.clearTimeout(reloj.current);
    };
  }, []);
  const porTandas = avance === "PANTALLA" && !propiaDelCelular;
  const espera = (porTandas ? ESPERA_DE_TANDA : ESPERA_PASA_SOLA)[pasaSola];
  // Para seguir de largo al terminar: por un momento, las primeras se repiten
  // al final de la fila. Quieta, la fila tiene sólo las suyas.
  const [repetidas, setRepetidas] = useState(0);
  const cuadro = useRef(0);
  const enMovimiento = useRef(false);
  const medirAhora = useRef<() => void>(() => undefined);
  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);
  const pasarTanda = useCallback((sentido: 1 | -1, deAUna = false) => {
    const el = fila.current;
    if (!el || enMovimiento.current) return;
    const tarjetas = Array.from(el.children) as HTMLElement[];
    const [primera, segunda] = tarjetas;
    if (!primera || !segunda) return;
    const paso = segunda.offsetLeft - primera.offsetLeft;
    const visibles = cuantasEntran(
      el.clientWidth,
      paso,
      paso - primera.offsetWidth,
    );
    const total = tarjetas.length;
    const tope = el.scrollWidth - el.clientWidth;
    const indice =
      el.scrollLeft >= tope - 4
        ? total - visibles
        : Math.round(el.scrollLeft / paso);
    const destino =
      sentido === 1
        ? tandaSiguiente(indice, visibles, total, deAUna ? 1 : visibles)
        : { indice: Math.max(0, indice - visibles), vuelta: false };
    if (!destino) return;
    if (destino.vuelta) flushSync(() => setRepetidas(visibles + 1));
    enMovimiento.current = true;
    // El imán de la fila pelea con el movimiento: se apaga mientras dura.
    el.style.scrollSnapType = "none";
    const desde = el.scrollLeft;
    const hasta = destino.vuelta
      ? destino.indice * paso
      : Math.min(destino.indice * paso, tope);
    let comienzo = 0;
    const mover = (ahora: number) => {
      comienzo ||= ahora;
      const t = Math.min(1, (ahora - comienzo) / DURACION_DE_TANDA);
      const suave = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      el.scrollLeft = desde + (hasta - desde) * suave;
      if (t < 1) {
        cuadro.current = requestAnimationFrame(mover);
        return;
      }
      if (destino.vuelta) {
        // Las repetidas son iguales a las primeras: el cambio no se ve.
        el.scrollLeft = 0;
        flushSync(() => setRepetidas(0));
      }
      el.style.scrollSnapType = "";
      enMovimiento.current = false;
      medirAhora.current();
    };
    cuadro.current = requestAnimationFrame(mover);
  }, []);
  useEffect(() => {
    // Anda aunque el sistema pida menos animaciones (como la franja de
    // avisos, SISTEMA-137): la farmacia eligió que pase sola.
    if (!espera || encima || tocada || frenada || !pestanaVisible) return;
    const vuelta = window.setInterval(() => {
      const el = fila.current;
      if (!el) return;
      if (porTandas || propiaDelCelular) {
        pasarTanda(1, propiaDelCelular);
        return;
      }
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) {
        el.scrollTo({ left: 0, behavior: "smooth" });
        return;
      }
      // De a una tarjeta: lo que hay de una al comienzo de la siguiente.
      const [primera, segunda] = Array.from(el.children) as HTMLElement[];
      const paso =
        primera && segunda
          ? segunda.offsetLeft - primera.offsetLeft
          : el.clientWidth * 0.85;
      el.scrollBy({ left: paso, behavior: "smooth" });
    }, espera);
    return () => window.clearInterval(vuelta);
  }, [
    espera,
    porTandas,
    propiaDelCelular,
    pasarTanda,
    encima,
    tocada,
    frenada,
    pestanaVisible,
  ]);
  const alTocar = () => {
    if (!espera) return;
    setTocada(true);
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(
      () => setTocada(false),
      PAUSA_AL_TOCAR_MS,
    );
  };
  const [bordes, setBordes] = useState({
    inicio: true,
    fin: true,
    pantallas: 1,
    actual: 0,
  });
  const medir = useCallback(() => {
    const el = fila.current;
    if (!el || !el.clientWidth || enMovimiento.current) return;
    const inicio = el.scrollLeft <= 4;
    const fin = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    const pantallas = Math.max(
      1,
      Math.ceil((el.scrollWidth - 8) / el.clientWidth),
    );
    const actual = fin
      ? pantallas - 1
      : Math.min(pantallas - 1, Math.round(el.scrollLeft / el.clientWidth));
    // Sólo se redibuja si cambió algo: esto corre mientras se desliza.
    setBordes((antes) =>
      antes.inicio === inicio &&
      antes.fin === fin &&
      antes.pantallas === pantallas &&
      antes.actual === actual
        ? antes
        : { inicio, fin, pantallas, actual },
    );
  }, []);
  useEffect(() => {
    medirAhora.current = medir;
    medir();
    const el = fila.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [medir, children]);
  const mover = (sentido: 1 | -1) => {
    if (porTandas) {
      pasarTanda(sentido);
      return;
    }
    const el = fila.current;
    if (el)
      el.scrollBy({
        left: sentido * el.clientWidth * 0.85,
        behavior: "smooth",
      });
  };
  const flecha =
    "absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-700 shadow-md ring-1 ring-slate-200 transition-opacity hover:bg-slate-50 sm:flex";
  return (
    <div
      className="relative"
      // Sólo con mouse o teclado: en el celular, un toque dejaba el foco adentro
      // y la fila no volvía a arrancar (SISTEMA-201).
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setEncima(true);
      }}
      onPointerLeave={() => setEncima(false)}
      onFocusCapture={(e) => {
        if (e.target.matches(":focus-visible")) setEncima(true);
      }}
      onBlurCapture={() => setEncima(false)}
      onTouchStart={alTocar}
    >
      <ul
        ref={fila}
        onScroll={medir}
        className={`sin-barra snap-x snap-mandatory overflow-x-auto pb-1 ${clase}`}
      >
        {children}
        {repetidas
          ? Children.toArray(children)
              .slice(0, repetidas)
              .map((hijo, i) =>
                isValidElement(hijo)
                  ? cloneElement(hijo, { key: `repetida-${i}` })
                  : hijo,
              )
          : null}
      </ul>
      {!bordes.inicio ? (
        <button
          type="button"
          aria-label="Anterior"
          onClick={() => mover(-1)}
          className={`${flecha} -left-3`}
        >
          <ChevronLeft size={20} aria-hidden />
        </button>
      ) : null}
      {!bordes.fin ? (
        <button
          type="button"
          aria-label="Siguiente"
          onClick={() => mover(1)}
          className={`${flecha} -right-3`}
        >
          <ChevronRight size={20} aria-hidden />
        </button>
      ) : null}
      {puntos && bordes.pantallas > 1 ? (
        <div className="mt-3 flex items-center justify-center">
          {Array.from({ length: bordes.pantallas }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ir a la parte ${i + 1} de ${bordes.pantallas}`}
              aria-current={i === bordes.actual}
              onClick={() =>
                fila.current?.scrollTo({
                  left: i * fila.current.clientWidth,
                  behavior: "smooth",
                })
              }
              className="flex size-6 items-center justify-center"
            >
              <span
                className={`size-2 rounded-full transition-colors ${
                  i === bordes.actual ? "bg-slate-600" : "bg-slate-300"
                }`}
              />
            </button>
          ))}
          {propiaDelCelular && espera ? (
            <button
              type="button"
              aria-label={frenada ? "Seguir pasando" : "Frenar"}
              onClick={() => setFrenada(!frenada)}
              className="ml-1 flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              {frenada ? (
                <Play size={14} aria-hidden />
              ) : (
                <Pause size={14} aria-hidden />
              )}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
