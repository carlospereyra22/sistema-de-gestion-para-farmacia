// Los callbacks de otra sesión no pueden escribir bajo el operador actual.
let sesion = 0;
export const sesionDeCopias = () => sesion;
export function cambiarSesionDeCopias() {
  sesion++;
}
export function verificarSesionDeCopias(inicio: number) {
  if (inicio !== sesion)
    throw new DOMException("Cambió el usuario de la copia.", "AbortError");
}
