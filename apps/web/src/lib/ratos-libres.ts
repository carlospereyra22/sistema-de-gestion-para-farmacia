/**
 * Trabajo de fondo en los ratos libres del navegador (SISTEMA-194).
 *
 * Las tareas de rato libre y los relojes (`setTimeout`, `setInterval`) tienen
 * numeraciones distintas: la tarea 1 no es el reloj 1. Inventario cancelaba la
 * suya con las dos funciones a la vez y, al salir, mataba el reloj 1: el que
 * renueva la sesión cada 12 minutos. A los 15 todas las pantallas decían «Tu
 * sesión venció». Acá cada tarea se cancela sólo con la función que le toca.
 */

/** Hace una parte del trabajo y dice si queda más. */
export type TandaDeFondo = (libre?: IdleDeadline) => boolean;

/**
 * Llama a `tanda` hasta que diga que terminó. Devuelve cómo cancelarla.
 * Los navegadores sin ratos libres (Safari) usan un reloj corto.
 */
export function enRatosLibres(tanda: TandaDeFondo): () => void {
  const conRatos =
    typeof window.requestIdleCallback === "function" &&
    typeof window.cancelIdleCallback === "function";
  let id: number | undefined;
  const pedir = (espera: number) => {
    id = conRatos
      ? window.requestIdleCallback(correr)
      : window.setTimeout(correr, espera);
  };
  const correr = (libre?: IdleDeadline) => {
    id = undefined;
    if (tanda(libre)) pedir(50);
  };
  pedir(300);
  return () => {
    if (id === undefined) return;
    if (conRatos) window.cancelIdleCallback(id);
    else window.clearTimeout(id);
    id = undefined;
  };
}
