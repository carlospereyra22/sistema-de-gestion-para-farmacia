import type { MemoriaDePantallas } from "./memoria-de-pantallas";

/** Cuántas fotos quedan a mano: la más vieja se suelta al pasar el tope. */
export const FOTOS_A_MANO = 60;

const LUGAR = "fotos-del-chat";
const fotosDe = (memoria: MemoriaDePantallas | null) =>
  memoria?.vistas?.get(LUGAR) as Map<string, string> | undefined;

/**
 * Las últimas fotos bajadas del chat (SISTEMA-194): al volver a una
 * conversación ya están, sin pasar otra vez por el recuadro vacío. Se guarda la
 * dirección local (`blob:`), que es la que el navegador tiene lista para
 * dibujar.
 */
export const fotoGuardada = (
  memoria: MemoriaDePantallas | null,
  messageId: string,
): string | null => fotosDe(memoria)?.get(messageId) ?? null;

export function guardarFoto(
  memoria: MemoriaDePantallas | null,
  messageId: string,
  direccion: string,
  soltar: (direccion: string) => void = (vieja) => URL.revokeObjectURL(vieja),
) {
  if (!memoria) return;
  let fotos = fotosDe(memoria);
  if (!fotos) (memoria.vistas ??= new Map()).set(LUGAR, (fotos = new Map()));
  fotos.set(messageId, direccion);
  for (const [id, vieja] of fotos) {
    if (fotos.size <= FOTOS_A_MANO) break;
    fotos.delete(id);
    soltar(vieja);
  }
}
