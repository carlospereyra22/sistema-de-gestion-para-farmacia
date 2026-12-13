/**
 * Prepara la imagen de un banner del catálogo (SISTEMA-124): la achica a 1600
 * px de ancho como máximo y la pasa a JPEG de hasta 300 KB, que es lo que
 * acepta la API. Mismo camino que las fotos de producto (`prepare-product-image`).
 * La imagen para celular (SISTEMA-140) va hasta 1200 × 1600 px y no puede ser
 * muy apaisada: para eso está la otra.
 */
const MAX_BASE64 =
  Math.ceil((300 * 1024) / 3) * 4 + "data:image/jpeg;base64,".length;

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
    const anchos = celular ? [1080, 960, 800] : [1600, 1400, 1200];
    for (const ancho of anchos) {
      const ratio = celular
        ? Math.min(1, ancho / image.naturalWidth, 1600 / image.naturalHeight)
        : Math.min(1, ancho / image.naturalWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      // La API acepta hasta 1200 px de alto: una imagen alta no es un banner.
      if (!celular && canvas.height > 1200)
        throw new Error(
          "El banner tiene que ser apaisado (más ancho que alto). Probá con otra imagen.",
        );
      const context = canvas.getContext("2d");
      if (!context)
        throw new Error("No se pudo preparar la imagen en este navegador.");
      // Fondo blanco para las imágenes con transparencia (PNG, WebP).
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const calidad of [0.86, 0.78, 0.68, 0.58]) {
        const resultado = canvas.toDataURL("image/jpeg", calidad);
        if (
          resultado.startsWith("data:image/jpeg;base64,") &&
          resultado.length <= MAX_BASE64
        )
          return resultado;
      }
    }
    throw new Error("No se pudo optimizar la imagen. Probá con otra.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
