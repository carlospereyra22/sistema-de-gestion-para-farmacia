import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as EventoPuntero,
} from "react";
import {
  esArrastre,
  estaEnElRincon,
  guardarLugar,
  leerLugar,
  lugarDe,
  puntoDe,
  type Lugar,
  type Punto,
  type Tamano,
} from "./lib/lugar-del-asistente";

const ventanaActual = (): Tamano => ({
  ancho: document.documentElement.clientWidth,
  alto: window.innerHeight,
});

/** Adentro de una lista que se desplaza sola se puede correr para verlo. */
function seDesplazaAdentro(control: Element, hasta: HTMLElement) {
  for (
    let caja = control.parentElement;
    caja && caja !== hasta;
    caja = caja.parentElement
  )
    if (
      caja.scrollHeight > caja.clientHeight + 1 &&
      /auto|scroll/.test(getComputedStyle(caja).overflowY)
    )
      return true;
  return false;
}

/** ¿Algún botón o campo queda debajo del asistente al llegar al final? */
function tapaAlgo(contenido: HTMLElement) {
  const { clientWidth, scrollHeight } = document.documentElement;
  const alFinal = Math.max(scrollHeight, window.innerHeight) - window.scrollY;
  return [
    ...contenido.querySelectorAll("button, a, input, select, textarea"),
  ].some((control) => {
    const caja = control.getBoundingClientRect();
    return (
      caja.width > 0 &&
      caja.bottom <= alFinal &&
      estaEnElRincon(caja, { ancho: clientWidth, alto: alFinal }) &&
      !seDesplazaAdentro(control, contenido)
    );
  });
}

/**
 * Con el botón en su rincón, si al final de la página taparía un control
 * («Guardar»), la página termina más abajo (SISTEMA-216): el alto lo pone el
 * `::after` de index.css. Las demás no cambian.
 */
export function useLugarParaElBoton(enSuRincon: boolean) {
  useEffect(() => {
    const contenido = document.querySelector<HTMLElement>(".workspace-content");
    if (!contenido || !enSuRincon) return;
    // Se mide sin el lugar puesto, en el mismo paso: no llega a verse.
    const medir = () => {
      const arriba = window.scrollY;
      delete contenido.dataset.lugarAsistente;
      if (tapaAlgo(contenido)) contenido.dataset.lugarAsistente = "";
      if (window.scrollY !== arriba) window.scrollTo(0, arriba);
    };
    let espera = 0;
    const pronto = () => {
      window.clearTimeout(espera);
      espera = window.setTimeout(medir, 200);
    };
    const tamano = new ResizeObserver(pronto);
    tamano.observe(contenido);
    const cambios = new MutationObserver(pronto);
    cambios.observe(contenido, { childList: true, subtree: true });
    window.addEventListener("resize", pronto);
    pronto();
    return () => {
      window.clearTimeout(espera);
      tamano.disconnect();
      cambios.disconnect();
      window.removeEventListener("resize", pronto);
      delete contenido.dataset.lugarAsistente;
    };
  }, [enSuRincon]);
}

/**
 * El botón del asistente se corre manteniéndolo apretado y queda donde se lo
 * suelta (SISTEMA-191). Un click común lo sigue abriendo.
 */
export function useBotonMovible() {
  const [lugar, setLugar] = useState<Lugar | undefined>(() => leerLugar());
  const [ventana, setVentana] = useState<Tamano>();
  // Agarrado: desde que lo aprieta, para que ya se vea la manito cerrada.
  const [agarrado, setAgarrado] = useState(false);
  const [moviendo, setMoviendo] = useState(false);
  const inicio = useRef<{ puntero: Punto; agarre: Punto } | null>(null);
  const ultimo = useRef<Lugar | undefined>(undefined);
  const seMovio = useRef(false);

  useEffect(() => {
    const medir = () => setVentana(ventanaActual());
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  const soltar = useCallback(() => {
    inicio.current = null;
    setAgarrado(false);
    setMoviendo(false);
  }, []);

  return {
    /** Esquina del botón en la ventana; undefined: el rincón de siempre. */
    punto: lugar && ventana ? puntoDe(lugar, ventana) : undefined,
    ventana,
    agarrado,
    moviendo,
    /**
     * Para el onClick: soltarlo después de correrlo no es un click. Se consulta
     * una vez: el próximo (con el mouse o con Enter) sí lo abre.
     */
    fueArrastre: () => {
      const arrastrado = seMovio.current;
      seMovio.current = false;
      return arrastrado;
    },
    eventos: {
      onPointerDown: (evento: EventoPuntero<HTMLButtonElement>) => {
        if (evento.button !== 0) return;
        const caja = evento.currentTarget.getBoundingClientRect();
        seMovio.current = false;
        setAgarrado(true);
        // Lo sigue aunque el mouse salga del botón o de la ventana.
        evento.currentTarget.setPointerCapture(evento.pointerId);
        inicio.current = {
          puntero: { x: evento.clientX, y: evento.clientY },
          agarre: {
            x: evento.clientX - caja.left,
            y: evento.clientY - caja.top,
          },
        };
      },
      onPointerMove: (evento: EventoPuntero<HTMLButtonElement>) => {
        if (!inicio.current) return;
        // Ya no lo tiene apretado (soltó afuera): no lo sigue.
        if (evento.buttons === 0) return soltar();
        const { puntero, agarre } = inicio.current;
        const ahora = { x: evento.clientX, y: evento.clientY };
        if (!seMovio.current) {
          if (!esArrastre(puntero, ahora)) return;
          seMovio.current = true;
          setMoviendo(true);
        }
        ultimo.current = lugarDe(
          { x: ahora.x - agarre.x, y: ahora.y - agarre.y },
          ventanaActual(),
        );
        setLugar(ultimo.current);
      },
      onPointerUp: () => {
        if (seMovio.current && ultimo.current) guardarLugar(ultimo.current);
        soltar();
      },
      onPointerCancel: soltar,
    },
  };
}
