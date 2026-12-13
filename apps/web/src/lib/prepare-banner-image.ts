/**
 * Prepara la imagen de un banner del catálogo (SISTEMA-124): la achica a 2400
 * × 1200 px como máximo (antes 1600 de ancho; SISTEMA-143, para que se vea
 * nítida de lado a lado) y la pasa a JPEG de hasta 400 KB, que es lo que
 * acepta la API. Mismo camino que las fotos de producto (`prepare-product-image`).
 * La imagen para celular (SISTEMA-140) va hasta 1200 × 1600 px y no puede ser
 * muy apaisada: para eso está la otra.
 */
const MAX_BASE64 = (kb: number) =>
  Math.ceil((kb * 1024) / 3) * 4 + "data:image/jpeg;base64,".length;

export async function prepareBannerImage(
  file: File,
  { celular = false }: { celular?: boolean } = {},
): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Elegí una imagen JPG, PNG o WebP.");
  if (file.size > 15 * 1024 * 1024)
    throw new Error("La imagen original no puede superar 15 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (
      !image.naturalWidth ||
      !image.naturalHeight ||
      image.naturalWidth * image.naturalHeight > 60_000_000
    )
      throw new Error(
        "La imagen es demasiado grande. Usá una de menor resolución.",
      );
    if (celular && image.naturalWidth > image.naturalHeight * 1.5)
      throw new Error(
        "La imagen para celular tiene que ser cuadrada o vertical. La apaisada ya la cargaste arriba.",
      );
    // Una imagen alta no es un banner.
    if (!celular && image.naturalHeight >= image.naturalWidth)
      throw new Error(
        "El banner tiene que ser apaisado (más ancho que alto). Probá con otra imagen.",
      );
    // La más grande que entre en el peso: primero la nitidez, después la
    // calidad del JPEG. La API acepta hasta 2400 × 1200 px.
    const anchos = celular ? [1080, 960, 800] : [2400, 2000, 1600, 1400, 1200];
    const pesoMaximo = MAX_BASE64(celular ? 300 : 400);
    for (const ancho of anchos) {
      const ratio = celular
        ? Math.min(1, ancho / image.naturalWidth, 1600 / image.naturalHeight)
        : Math.min(1, ancho / image.naturalWidth, 1200 / image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext("2d");
      if (!context)
        throw new Error("No se pudo preparar la imagen en este navegador.");
      // Fondo blanco para las imágenes con transparencia (PNG, WebP).
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // Primero la calidad: si no entra, una medida más chica, no un JPEG muy
      // comprimido. La última medida baja más la calidad.
      const calidades =
        ancho === anchos[anchos.length - 1]
          ? [0.76, 0.66, 0.58]
          : [0.9, 0.84, 0.76];
      for (const calidad of calidades) {
        const resultado = canvas.toDataURL("image/jpeg", calidad);
        if (
          resultado.startsWith("data:image/jpeg;base64,") &&
          resultado.length <= pesoMaximo
        )
          return resultado;
      }
    }
    throw new Error("No se pudo optimizar la imagen. Probá con otra.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
