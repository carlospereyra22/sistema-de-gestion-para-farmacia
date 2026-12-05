/** Lo que se lee al pasar el mouse: un título y, si hace falta, renglones. */
export type Aviso = { titulo: string; renglones?: [string, string][] };

/**
 * Atributos para que un elemento muestre el aviso del sistema al pasar el
 * mouse o enfocarlo. Reemplaza a `title`, que dibuja el cartel del navegador.
 */
export function conAviso(aviso: Aviso | string | undefined) {
  if (!aviso) return {};
  const datos = typeof aviso === "string" ? { titulo: aviso } : aviso;
  return { "data-aviso": JSON.stringify(datos) };
}
