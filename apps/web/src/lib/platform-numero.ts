/** Sólo dígitos, sin ceros adelante y con tope: "030" → "30", "150" con tope 100 → "100". */
export function textoDeNumero(escrito: string, max: number): string {
  const digitos = escrito.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digitos) return "";
  return Number(digitos) > max ? String(max) : digitos;
}
