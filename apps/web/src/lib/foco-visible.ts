/**
 * Si el foco del elemento es de teclado (SISTEMA-133, de DRO-36 de la
 * droguería). Los avisos que se abren con el foco lo usan: al cerrar un popup
 * o al volver a la ventana el navegador devuelve el foco al botón solo, y el
 * aviso quedaba abierto sin el mouse encima ("Ver y gestionar foto").
 */
export function focoVisible(elemento: Element): boolean {
  try {
    return elemento.matches(":focus-visible");
  } catch {
    // Un navegador sin :focus-visible: como antes, se muestra.
    return true;
  }
}
