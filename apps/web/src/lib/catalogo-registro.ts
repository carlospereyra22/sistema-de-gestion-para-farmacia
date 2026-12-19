/**
 * Registro de clientes desde el catálogo (SISTEMA-172): qué se lee en
 * Configuración y en Usuarios del portal.
 */

/** Ayuda del interruptor según lo que tiene configurado el servidor. */
export function ayudaDelRegistro(servidor: {
  correoConfigurado?: boolean;
  googleConfigurado?: boolean;
}): string {
  const base =
    "Cualquiera se crea un usuario desde el catálogo y queda como cliente de la farmacia, sin cuenta corriente.";
  const correo = servidor.correoConfigurado ?? false;
  const google = servidor.googleConfigurado ?? false;
  if (correo && google)
    return `${base} Con su correo (confirmándolo) o con Google.`;
  if (google)
    return `${base} Por ahora sólo con Google: el servidor todavía no manda correos.`;
  if (correo)
    return `${base} Con su correo, confirmándolo. El ingreso con Google todavía no está configurado.`;
  return `${base} El servidor todavía no manda correos ni tiene Google: en la PC de prueba el link del correo queda en el registro de la API.`;
}

export type OrigenUsuarioPortal = "PHARMACY" | "EMAIL" | "GOOGLE";

/** Cómo se creó el usuario del portal, para la lista. */
export function origenDelUsuario(
  origen: OrigenUsuarioPortal | undefined,
  google: boolean | undefined,
): string {
  const base =
    origen === "EMAIL"
      ? "Se registró solo"
      : origen === "GOOGLE"
        ? "Se registró con Google"
        : "Lo creó la farmacia";
  return google && origen !== "GOOGLE" ? `${base} · entra con Google` : base;
}
