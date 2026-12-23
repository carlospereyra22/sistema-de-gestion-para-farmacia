import type { LogosCatalogo } from "./catalogo-online-api";
import { prepararLogoImagen } from "./ticket-logo";

/**
 * Logo del catálogo con su transparencia (SISTEMA-189): como la foto de un
 * producto quedaba en JPEG, con un recuadro blanco en la pestaña.
 */
export const prepararLogoCatalogo = (file: File) =>
  prepararLogoImagen(file, [512, 384, 256, 192, 128, 96]);

/**
 * "Usar el de la empresa" (SISTEMA-189): saca el logo propio y el catálogo queda
 * siguiendo al de la gestión, también cuando se cambia. Antes copiaba la imagen
 * en JPEG: salía con fondo blanco y quedaba vieja. Si la empresa no tiene logo,
 * avisa sin tocar el propio.
 */
export async function volverAlLogoDeLaEmpresa(
  leer: () => Promise<LogosCatalogo>,
  guardar: (dataUrl: null) => Promise<LogosCatalogo>,
): Promise<LogosCatalogo> {
  const logos = await leer();
  if (!logos.deLaFarmacia)
    throw new Error(
      "La empresa no tiene logo. Cargalo en Organización → Datos generales.",
    );
  return logos.propio ? guardar(null) : logos;
}
