/**
 * Servidor de correo de la plataforma (SISTEMA-172): uno solo para todas las
 * farmacias. El nombre del remitente es el de la farmacia; la dirección, la de
 * la plataforma (`SMTP_FROM`). Se lee del entorno en cada uso, como la IA.
 */
export type ConfiguracionCorreo = {
  host: string;
  port: number;
  /** TLS desde el principio (465). Apagado, STARTTLS si el servidor lo ofrece (587). */
  secure: boolean;
  user: string | null;
  password: string | null;
  /** Dirección del remitente, sin nombre: `avisos@farmatec.com.ar`. */
  from: string;
};

const DIRECCION = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/**
 * La configuración de `SMTP_*`, o null si falta el servidor o el remitente.
 * El puerto por defecto es 465 con TLS (Gmail con contraseña de aplicación).
 */
export function configuracionCorreo(
  entorno: NodeJS.ProcessEnv = process.env,
): ConfiguracionCorreo | null {
  const host = entorno.SMTP_HOST?.trim();
  const from = entorno.SMTP_FROM?.trim();
  if (!host || !from || !DIRECCION.test(from)) return null;
  const puerto = Number(entorno.SMTP_PORT?.trim() || "465");
  const port =
    Number.isInteger(puerto) && puerto > 0 && puerto < 65536 ? puerto : 465;
  const seguro = entorno.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    seguro === undefined || seguro === ""
      ? port === 465
      : ["1", "true", "si", "sí", "on"].includes(seguro);
  return {
    host,
    port,
    secure,
    user: entorno.SMTP_USER?.trim() || null,
    password: entorno.SMTP_PASSWORD || null,
    from,
  };
}

/**
 * Remitente con el nombre de la farmacia: `"Farmacia Sol" <avisos@...>`. Se
 * sacan comillas, barras y saltos de línea para que el nombre no rompa el
 * encabezado.
 */
export function remitente(nombre: string, direccion: string): string {
  const limpio = nombre
    .replace(/[\r\n"\\<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return limpio ? `"${limpio}" <${direccion}>` : direccion;
}
