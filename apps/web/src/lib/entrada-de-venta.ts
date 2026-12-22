/** El lector termina con Enter antes de que responda el buscador. Un código
 * nunca se resuelve por el primer resultado parcial ni por una página vieja. */
export function entradaDeVenta(
  texto: string,
  seleccionado: string,
  vigente: boolean,
  exacto: boolean,
) {
  if (seleccionado) return "seleccion";
  const codigo = texto.trim();
  if (exacto || /^(?:\d{6,}|SG\d{12})$/i.test(codigo)) return "codigo";
  return vigente ? "seleccion" : "esperar";
}
