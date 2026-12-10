/**
 * Prepara un sticker propio del chat (DRO-39): lo achica a 320 px como máximo
 * de lado, sin perder la transparencia, y lo pasa a WebP (o PNG si el
 * navegador no hace WebP) de hasta 150 KB, que es lo que acepta la API.
 */
const PESO_MAXIMO = 150_000;
const LADO_MAXIMO = 320;

/** Cuántos caracteres de base64 ocupan `bytes` (sin el encabezado). */
const largoEnBase64 = (bytes: number) => Math.ceil(bytes / 3) * 4;

/** True si la data URL entra en el peso de la API. */
export function stickerEntra(dataUrl: string) {
  const coma = dataUrl.indexOf(",");
  return (
    coma > 0 &&
    /^data:image\/(png|webp);base64$/.test(dataUrl.slice(0, coma)) &&
    dataUrl.length - coma - 1 <= largoEnBase64(PESO_MAXIMO)
  );
}

/** El nombre del archivo, sin extensión ni guiones, como nombre del sticker. */
export function nombreDeSticker(archivo: string) {
  const nombre = archivo
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (nombre || "Sticker").slice(0, 40);
}

export async function prepareStickerImage(file: File): Promise<string> {
  if (
    !["image/png", "image/webp", "image/jpeg", "image/gif"].includes(file.type)
  )
    throw new Error("Elegí una imagen PNG, WebP, JPG o GIF.");
  if (file.size > 10 * 1024 * 1024)
    throw new Error("La imagen original no puede superar 10 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight)
      throw new Error("No se pudo leer la imagen. Probá con otra.");
    for (const lado of [LADO_MAXIMO, 256, 200]) {
      const ratio = Math.min(
        1,
        lado / Math.max(image.naturalWidth, image.naturalHeight),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext("2d");
      if (!context)
        throw new Error("No se pudo preparar la imagen en este navegador.");
      // Sin fondo: el sticker conserva lo transparente.
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const calidad of [0.9, 0.8, 0.7]) {
        const webp = canvas.toDataURL("image/webp", calidad);
        if (webp.startsWith("data:image/webp") && stickerEntra(webp))
          return webp;
      }
      const png = canvas.toDataURL("image/png");
      if (stickerEntra(png)) return png;
    }
    throw new Error(
      "El sticker quedó muy pesado. Probá con una imagen más simple.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
