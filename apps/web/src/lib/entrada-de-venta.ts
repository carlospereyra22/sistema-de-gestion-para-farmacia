/** El lector termina con Enter antes de que responda el buscador. Un código
 * nunca se resuelve por el primer resultado parcial ni por una página vieja. */
export function entradaDeVenta(
  texto: string,
  seleccionado: string,
  vigente: boolean,
  exacto: boolean,
  /** Falta que llegue el producto elegido: el blíster de la caja que se abrió. */
  porLlegar = false,
) {
  if (porLlegar) return "esperar";
  if (seleccionado) return "seleccion";
  const codigo = texto.trim();
  if (exacto || /^(?:\d{6,}|SG\d{12})$/i.test(codigo)) return "codigo";
  return vigente ? "seleccion" : "esperar";
}
