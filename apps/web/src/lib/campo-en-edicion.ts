import { flushSync } from "react-dom";

/**
 * Aplica lo que se está escribiendo antes de un atajo de teclado (SISTEMA-216).
 * La cantidad, el precio, el descuento y los puntos se aplican al salir del
 * campo. Con el mouse eso pasa solo al tocar el botón; con Ctrl+Enter el cobro
 * se abría con los valores de antes.
 */
export function aplicarCampoEnEdicion() {
  const campo = document.activeElement;
  if (campo instanceof HTMLInputElement) flushSync(() => campo.blur());
}
