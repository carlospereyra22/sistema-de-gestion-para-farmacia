import { LIMITES_DISENO } from "@gestion/contracts";

import { marcoDeLaImagen, type Recorte } from "./marco-de-imagen";

/**
 * Prepara una imagen del diseño propio del catálogo (SISTEMA-139): banners,
 * tarjetas del mosaico, logos de marcas, fondos. La achica a 2400 px de lado
 * como máximo (antes 1600; SISTEMA-143) y la deja en menos de 600 KB, que es
 * lo que acepta la API. Si trae un marco adentro (un borde liso, como las
 * imágenes generadas "en tarjeta"), se lo saca. Si tiene partes transparentes (un logo en PNG) las conserva en WebP o PNG; si no, va
 * en JPEG.
 */
const PESO_MAXIMO = LIMITES_DISENO.pesoImagen - 8_000;

/** Bytes que ocupa una data URL ya decodificada. */
export function pesoDeDataUrl(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const relleno = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - relleno;
}

/** Medida a la que se achica: el lado más largo, como máximo `tope`. */
export function medidaAchicada(
  ancho: number,
  alto: number,
  tope: number,
): { ancho: number; alto: number } {
  const ratio = Math.min(1, tope / Math.max(ancho, alto));
  return {
    ancho: Math.max(1, Math.round(ancho * ratio)),
    alto: Math.max(1, Math.round(alto * ratio)),
  };
}

/**
 * El marco que la imagen trae adentro (SISTEMA-143), medido sobre una copia
 * chica y llevado a la medida real. Null si no tiene.
 */
function marcoDe(image: HTMLImageElement): Recorte | null {
  const escala = Math.min(
    1,
    600 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const ancho = Math.max(1, Math.round(image.naturalWidth * escala));
  const alto = Math.max(1, Math.round(image.naturalHeight * escala));
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, ancho, alto);
  const marco = marcoDeLaImagen(context.getImageData(0, 0, ancho, alto));
  if (!marco) return null;
  // Hacia adentro al redondear: nunca queda un hilo del marco.
  const x = Math.ceil(marco.x / escala);
  const y = Math.ceil(marco.y / escala);
  return {
    x,
    y,
    ancho: Math.floor((marco.x + marco.ancho) / escala) - x,
    alto: Math.floor((marco.y + marco.alto) / escala) - y,
  };
}

function tieneTransparencia(
  context: CanvasRenderingContext2D,
  w: number,
  h: number,
) {
  const { data } = context.getImageData(0, 0, w, h);
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 250) return true;
  return false;
}

export async function prepareDisenoImage(file: File): Promise<string> {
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
    // Si trae un marco adentro (imágenes "en tarjeta"), se usa sin él.
    const recorte = marcoDe(image) ?? {
      x: 0,
      y: 0,
      ancho: image.naturalWidth,
      alto: image.naturalHeight,
    };
    // Sólo JPEG no tiene transparencia: ni se mira.
    let transparente: boolean | undefined =
      file.type === "image/jpeg" ? false : undefined;
    // Lo más grande que entre en el peso (SISTEMA-143: hasta 2400 px, el
    // tope de la API, para fondos y fotos de lado a lado).
    for (const tope of [2400, 2000, 1600, 1400, 1200, 1000, 800]) {
      const { ancho, alto } = medidaAchicada(recorte.ancho, recorte.alto, tope);
      const canvas = document.createElement("canvas");
      canvas.width = ancho;
      canvas.height = alto;
      const context = canvas.getContext("2d");
      if (!context)
        throw new Error("No se pudo preparar la imagen en este navegador.");
      context.drawImage(
        image,
        recorte.x,
        recorte.y,
        recorte.ancho,
        recorte.alto,
        0,
        0,
        ancho,
        alto,
      );
      transparente ??= tieneTransparencia(context, ancho, alto);
      if (transparente) {
        for (const calidad of [0.9, 0.8, 0.7]) {
          const webp = canvas.toDataURL("image/webp", calidad);
          // Safari viejo no hace WebP: devuelve PNG.
          if (!webp.startsWith("data:image/webp;base64,")) break;
          if (pesoDeDataUrl(webp) <= PESO_MAXIMO) return webp;
        }
        const png = canvas.toDataURL("image/png");
        if (pesoDeDataUrl(png) <= PESO_MAXIMO) return png;
        continue;
      }
      // Sin transparencia: JPEG sobre blanco.
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "white";
      context.fillRect(0, 0, ancho, alto);
      // Primero la calidad: si no entra, una medida más chica, no un JPEG
      // muy comprimido (SISTEMA-143). La última medida baja más la calidad.
      for (const calidad of tope > 800
        ? [0.9, 0.84, 0.76]
        : [0.76, 0.66, 0.58]) {
        const jpeg = canvas.toDataURL("image/jpeg", calidad);
        if (
          jpeg.startsWith("data:image/jpeg;base64,") &&
          pesoDeDataUrl(jpeg) <= PESO_MAXIMO
        )
          return jpeg;
      }
    }
    throw new Error("No se pudo optimizar la imagen. Probá con otra.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
