import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Hoja A4 a 96 ppp: el ancho real con el que se dibuja el documento. */
const HOJA = { ancho: 794, alto: 1123 };
/** 80 mm a 96 ppp: el rollo del ticket. */
const ROLLO = 303;

/**
 * Marco con un comprobante adentro (SISTEMA-191). Carga el HTML una sola vez y
 * después cambia sólo el contenido: recargarlo en cada tecla lo hacía parpadear.
 *
 * `allow-same-origin` sin scripts, como en los demás visores: aislado del todo,
 * el navegador no le daba la letra Inter y en algunas pantallas lo dibujaba a la
 * mitad del tamaño.
 */
function useMarco(html: string, alCambiar?: (documento: Document) => void) {
  const marco = useRef<HTMLIFrameElement>(null);
  const [inicial] = useState(html);
  const [cargado, setCargado] = useState(false);
  useEffect(() => {
    const documento = marco.current?.contentDocument;
    if (!cargado || !documento?.body) return;
    const nuevo = new DOMParser().parseFromString(html, "text/html");
    if (documento.head.innerHTML !== nuevo.head.innerHTML)
      documento.head.innerHTML = nuevo.head.innerHTML;
    documento.body.innerHTML = nuevo.body.innerHTML;
    alCambiar?.(documento);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo si cambia el documento
  }, [html, cargado]);
  return {
    ref: marco,
    srcDoc: inicial,
    sandbox: "allow-same-origin",
    scrolling: "no",
    // Es una muestra: no se entra con Tab ni atrapa la ruedita del mouse.
    tabIndex: -1,
    onLoad: () => setCargado(true),
  } as const;
}

/** Cuánto hay que achicar un documento para que entre en la caja. */
function useEscala(ancho: number, inicial: number) {
  const caja = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(inicial);
  useLayoutEffect(() => {
    const elemento = caja.current;
    if (!elemento) return;
    const medir = () => {
      if (elemento.clientWidth)
        setEscala(Math.min(1, elemento.clientWidth / ancho));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [ancho]);
  return { caja, escala };
}

/** La hoja A4 entera, achicada al ancho que tenga el lugar donde se la pone. */
export function HojaA4EnChico({
  titulo,
  html,
}: {
  titulo: string;
  html: string;
}) {
  const { caja, escala } = useEscala(HOJA.ancho, 0.5);
  const marco = useMarco(html);
  return (
    <div
      ref={caja}
      className="w-full overflow-hidden bg-white"
      style={{ aspectRatio: `${HOJA.ancho} / ${HOJA.alto}` }}
    >
      <iframe
        {...marco}
        title={titulo}
        style={{
          width: HOJA.ancho,
          height: HOJA.alto,
          transform: `scale(${escala})`,
          transformOrigin: "top left",
        }}
        className="pointer-events-none max-w-none border-0"
      />
    </div>
  );
}

/**
 * El ticket de 80 mm en tamaño real, con el alto que ocupe su contenido; en el
 * celular se achica para que entre entero.
 */
export function TicketDeMuestra({
  titulo,
  html,
}: {
  titulo: string;
  html: string;
}) {
  const [alto, setAlto] = useState(560);
  const { caja, escala } = useEscala(ROLLO, 1);
  const marco = useMarco(html, (documento) =>
    setAlto(
      documento.querySelector<HTMLElement>(".ticket")?.offsetHeight ?? 560,
    ),
  );
  return (
    <div
      ref={caja}
      className="mx-auto w-full overflow-hidden"
      style={{ maxWidth: ROLLO, height: alto * escala }}
    >
      <iframe
        {...marco}
        title={titulo}
        style={{
          width: ROLLO,
          height: alto,
          transform: `scale(${escala})`,
          transformOrigin: "top left",
        }}
        className="pointer-events-none max-w-none border-0"
      />
    </div>
  );
}
