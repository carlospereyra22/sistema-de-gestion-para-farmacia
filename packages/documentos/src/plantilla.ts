/**
 * Plantilla de la droguería para sus documentos (Comprobante A4, SISTEMA-17):
 * color de acento, logo y pie. Sólo se usan valores válidos; cualquier otro
 * se reemplaza por el de siempre.
 */
export type Plantilla = {
  /** "#rrggbb". */
  accentColor?: string | null;
  /** JPEG, PNG o WebP en data URL. */
  logo?: string | null;
  /** Texto libre al pie de cada hoja. */
  footerText?: string | null;
};

export const ACENTO_PREDETERMINADO = "#087f70";

export const acentoSeguro = (valor?: string | null) =>
  valor && /^#[0-9a-f]{6}$/i.test(valor)
    ? valor.toLowerCase()
    : ACENTO_PREDETERMINADO;

export const logoSeguro = (valor?: string | null) =>
  valor &&
  /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(valor)
    ? valor
    : null;

/** Mezcla el color con blanco (0 = el color, 1 = blanco), para fondos suaves. */
export function aclarar(hex: string, cuanto: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const canal = (desplazamiento: number) => {
    const c = (n >> desplazamiento) & 255;
    return Math.round(c + (255 - c) * cuanto)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${canal(16)}${canal(8)}${canal(0)}`;
}
