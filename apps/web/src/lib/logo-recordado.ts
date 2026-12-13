/**
 * El último logo de cada farmacia, recordado en el navegador (SISTEMA-144).
 * Al recargar, la cabecera lo muestra al instante en vez del logo por defecto
 * mientras llega el de la API (se veía unos segundos el logo original). Lo
 * que dice la API siempre gana: se vuelve a guardar al llegar.
 */
export type LogoGuardado = {
  /** El logo con sus colores (data URL, hasta 60 KB). */
  imagen?: string;
  /** El de la impresora térmica (128 × 128 en hexadecimal). */
  raster?: string;
};

const clave = (organizationId: string) => `gestion:logo:${organizationId}`;

export function logoRecordado(
  organizationId: string,
  storage?: Pick<Storage, "getItem">,
): LogoGuardado | undefined {
  try {
    const texto = (storage ?? localStorage).getItem(clave(organizationId));
    if (!texto) return undefined;
    const valor: unknown = JSON.parse(texto);
    if (typeof valor !== "object" || valor === null) return undefined;
    const { imagen, raster } = valor as Record<string, unknown>;
    return {
      imagen:
        typeof imagen === "string" && imagen.startsWith("data:image/")
          ? imagen
          : undefined,
      raster:
        typeof raster === "string" && /^[0-9a-f]{4096}$/.test(raster)
          ? raster
          : undefined,
    };
  } catch {
    return undefined;
  }
}

export function recordarLogo(
  organizationId: string,
  logo: LogoGuardado,
  storage?: Pick<Storage, "setItem">,
): void {
  try {
    (storage ?? localStorage).setItem(
      clave(organizationId),
      JSON.stringify({ imagen: logo.imagen, raster: logo.raster }),
    );
  } catch {
    // Sin almacenamiento, al recargar se espera a la API como antes.
  }
}
