/**
 * Archivos del chat del catálogo (DRO-39): fotos, PDF, planillas y
 * documentos, de hasta 10 MB. La API revisa el tipo con los bytes; acá se
 * avisa antes y se achican las fotos grandes.
 */
export const PESO_MAXIMO_ARCHIVO = 10 * 1024 * 1024;

/** Lo que acepta la API (catalogo-chat-archivos.ts). */
export const EXTENSIONES_DEL_CHAT = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".pdf",
  ".xlsx",
  ".xls",
  ".docx",
  ".doc",
  ".csv",
  ".txt",
];
export const ACEPTA_EL_CHAT = EXTENSIONES_DEL_CHAT.join(",");

/** Adjunto de un mensaje, como lo manda la API. */
export type AdjuntoDelChat = { name: string; type: string; size: number };

export const esImagenDelChat = (tipo: string | null | undefined) =>
  Boolean(tipo?.startsWith("image/"));

const extension = (nombre: string) =>
  nombre.slice(nombre.lastIndexOf(".")).toLowerCase();

/** "820 KB", "1,4 MB". */
export function pesoLegible(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
}

/** El problema del archivo antes de subirlo, o null. */
export function problemaDelArchivo(nombre: string, peso: number) {
  if (!EXTENSIONES_DEL_CHAT.includes(extension(nombre)))
    return "Ese tipo de archivo no se puede mandar. Van fotos, PDF, Excel, Word, CSV o texto.";
  if (!peso) return "El archivo está vacío.";
  if (peso > PESO_MAXIMO_ARCHIVO) return "El archivo pesa más de 10 MB.";
  return null;
}

/** Fotos de más de 1 MB se achican a 1920 px en JPEG (menos espera y espacio). */
const ACHICAR_DESDE = 1024 * 1024;
const LADO_MAXIMO = 1920;

/**
 * Deja el archivo listo para mandar: las fotos grandes (JPG, PNG o WebP) se
 * achican; lo demás va tal cual. Una foto pegada sin nombre se llama
 * "foto.png".
 */
export async function prepararArchivo(
  archivo: File,
): Promise<{ contenido: Blob; nombre: string }> {
  const nombre = archivo.name || "foto.png";
  const problema = problemaDelArchivo(nombre, archivo.size);
  const achicable = [".jpg", ".jpeg", ".png", ".webp"].includes(
    extension(nombre),
  );
  if (!achicable || archivo.size <= ACHICAR_DESDE) {
    if (problema) throw new Error(problema);
    return { contenido: archivo, nombre };
  }
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = url;
    await imagen.decode();
    const escala = Math.min(
      1,
      LADO_MAXIMO / Math.max(imagen.naturalWidth, imagen.naturalHeight),
    );
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
    const contexto = lienzo.getContext("2d");
    if (!contexto) throw new Error("sin canvas");
    // JPEG no tiene transparencia: fondo blanco.
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const achicada = await new Promise<Blob | null>((listo) =>
      lienzo.toBlob(listo, "image/jpeg", 0.85),
    );
    if (!achicada || achicada.size >= archivo.size) throw new Error("igual");
    return {
      contenido: achicada,
      nombre: nombre.replace(/\.[^.]+$/, ".jpg"),
    };
  } catch {
    // Si no se pudo achicar, va la original (si entra).
    if (problema) throw new Error(problema);
    return { contenido: archivo, nombre };
  } finally {
    URL.revokeObjectURL(url);
  }
}
