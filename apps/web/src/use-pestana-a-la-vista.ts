import { useEffect, useRef } from "react";

/**
 * En el celular las pestañas van en un renglón que se desliza
 * (`pestanas-deslizables`): la elegida queda siempre a la vista, también al
 * entrar directo a una sección del final (SISTEMA-194).
 */
export function usePestanaALaVista(elegida: string) {
  const lista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fila = lista.current;
    const pestana = fila?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!fila || !pestana || fila.scrollWidth <= fila.clientWidth) return;
    // Sólo la fila: `scrollIntoView` movería también la página.
    fila.scrollTo({
      left:
        pestana.offsetLeft -
        fila.offsetLeft -
        (fila.clientWidth - pestana.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [elegida]);
  return lista;
}
