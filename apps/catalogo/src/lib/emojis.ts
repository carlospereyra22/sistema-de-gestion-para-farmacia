/**
 * Emojis del chat del catálogo (DRO-39). Los elige el panel de emoji-mart
 * (`selector-chat.tsx`); acá, lo que se hace con el texto.
 */

const PICTOGRAMA = /\p{Extended_Pictographic}/gu;
const SOLO_EMOJIS =
  /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\u20e3|\s)+$/u;

/**
 * Un mensaje de sólo 1 a 3 emojis se muestra grande, como un sticker.
 */
export function esSticker(texto: string) {
  const limpio = texto.trim();
  if (!limpio || !SOLO_EMOJIS.test(limpio)) return false;
  const cantidad = limpio.match(PICTOGRAMA)?.length ?? 0;
  return cantidad >= 1 && cantidad <= 3;
}

/** Pone el emoji donde está el cursor y devuelve el texto y el cursor nuevos. */
export function insertarEmoji(
  texto: string,
  emoji: string,
  desde = texto.length,
  hasta = desde,
) {
  return {
    texto: texto.slice(0, desde) + emoji + texto.slice(hasta),
    cursor: desde + emoji.length,
  };
}
