import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  guardarPreferenciaMenu,
  leerPreferenciaMenu,
  menuAbiertoAlEntrar,
} from "./lib/menu-lateral-preferencia";

export const SIDEBAR_DESKTOP_QUERY = "(min-width: 1800px)";
/**
 * Pantalla chica (SISTEMA-182): el menú arranca replegado y, si se abre, flota
 * sobre el contenido. Mismo corte que `index.css` (max-width: 1439px).
 */
export const SIDEBAR_CHICA_QUERY = "(max-width: 1439px)";

const pantalla = () => ({
  grande: window.matchMedia(SIDEBAR_DESKTOP_QUERY).matches,
  chica: window.matchMedia(SIDEBAR_CHICA_QUERY).matches,
});

/**
 * Menú lateral abierto o cerrado. Con `usuario`, recuerda en esta PC cómo lo
 * dejó cada persona con el botón (SISTEMA-110), sólo en pantallas desde
 * 1440 px; en las chicas abrirlo es momentáneo y no se guarda (SISTEMA-182).
 */
export function useWorkspaceSidebar(usuario?: string) {
  const [expanded, setExpanded] = useState(
    () =>
      typeof window !== "undefined" &&
      menuAbiertoAlEntrar(leerPreferenciaMenu(usuario), pantalla()),
  );
  const shell = useRef<HTMLElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    // Al cambiar el tamaño de la ventana se vuelve a decidir con la
    // preferencia guardada: al achicarla el menú se repliega solo.
    const medias = [SIDEBAR_DESKTOP_QUERY, SIDEBAR_CHICA_QUERY].map((query) =>
      window.matchMedia(query),
    );
    const change = () =>
      setExpanded(
        menuAbiertoAlEntrar(leerPreferenciaMenu(usuario), pantalla()),
      );
    for (const media of medias) media.addEventListener("change", change);
    return () => {
      for (const media of medias) media.removeEventListener("change", change);
    };
  }, [usuario]);
  useLayoutEffect(() => {
    const element = header.current;
    if (!element) return;
    const measure = () =>
      shell.current?.style.setProperty(
        "--workspace-header-height",
        `${element.getBoundingClientRect().height}px`,
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  /** El botón del menú: cambia y, en pantallas grandes, lo recuerda. */
  const alternar = () =>
    setExpanded((actual) => {
      const siguiente = !actual;
      if (!pantalla().chica)
        guardarPreferenciaMenu(usuario, siguiente ? "abierto" : "cerrado");
      return siguiente;
    });
  /** Al elegir una sección: si el menú flota (pantalla chica), se cierra. */
  const cerrarSiFlota = () => {
    if (pantalla().chica) setExpanded(false);
  };
  return { expanded, setExpanded, alternar, cerrarSiFlota, shell, header };
}
