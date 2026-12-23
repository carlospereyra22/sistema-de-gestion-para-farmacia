import { useLayoutEffect, useRef } from "react";

/**
 * En el celular las pestañas van en un renglón que se desliza
 * (`pestanas-deslizables`): la elegida queda siempre a la vista, también al
 * entrar directo a una sección del final (SISTEMA-194).
 */
export function usePestanaALaVista<T extends HTMLElement = HTMLDivElement>(
  elegida: string,
) {
  const lista = useRef<T>(null);
  const primera = useRef(true);
  useLayoutEffect(() => {
    const fila = lista.current;
    const pestana = fila?.querySelector<HTMLElement>(
      '[aria-selected="true"], [aria-current="page"], [aria-pressed="true"]',
    );
    if (!fila || !pestana) return;
    // Al entrar ya aparece en su lugar; después se desliza.
    const behavior = primera.current ? "instant" : "smooth";
    primera.current = false;
    if (fila.scrollWidth <= fila.clientWidth) return;
    // Sólo la fila: `scrollIntoView` movería también la página.
    fila.scrollTo({
      left:
        pestana.offsetLeft -
        fila.offsetLeft -
        (fila.clientWidth - pestana.offsetWidth) / 2,
      behavior,
    });
  }, [elegida]);
  return lista;
}
