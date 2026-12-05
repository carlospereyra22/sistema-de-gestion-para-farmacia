import { prepareProductImage } from "./prepare-product-image";

/**
 * Pasa a archivo un logo guardado como data URL (PNG, WebP o JPEG), para
 * prepararlo con las mismas reglas que una foto elegida a mano.
 */
export function archivoDeDataUrl(dataUrl: string, nombre: string): File {
  const partes = /^data:(image\/(?:png|webp|jpeg));base64,(.+)$/.exec(dataUrl);
  if (!partes)
    throw new Error("El logo de la farmacia no es una imagen válida.");
  const binario = atob(partes[2]!);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new File([bytes], nombre, { type: partes[1] });
}

/**
 * Logo de la farmacia para copiar al catálogo: el de Organización → Datos
 * generales (con sus colores); si no hay, el del Comprobante A4. Sale en
 * JPEG, que es lo que guarda el catálogo. Null si la farmacia no tiene logo.
 */
export async function logoDeLaFarmaciaParaCatalogo(
  logoOrganizacion: string | undefined,
  logoComprobante: string | null | undefined,
): Promise<string | null> {
  if (logoOrganizacion)
    return prepareProductImage(archivoDeDataUrl(logoOrganizacion, "logo"));
  return logoComprobante ?? null;
}
