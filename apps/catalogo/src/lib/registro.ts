/**
 * Registro de clientes en el catálogo (SISTEMA-172): reglas de los formularios
 * de registro y de contraseña nueva. Son sólo una ayuda para avisar antes de
 * enviar: la API vuelve a validar todo.
 */

/** Igual que la API (registro-portal.ts). */
export const LARGO_MINIMO_CONTRASENA = 8;

/**
 * ¿El cliente puede crearse el usuario solo? No alcanza con que la farmacia
 * tenga el registro abierto: tiene que haber correo o Google para hacerlo. Si
 * no, «Creá tu cuenta» era una tarjeta sin nada para completar (SISTEMA-194).
 */
export const puedeCrearUsuario = (
  registro:
    | { abierto: boolean; conCorreo: boolean; googleClientId: string | null }
    | undefined,
): boolean =>
  Boolean(registro?.abierto && (registro.conCorreo || registro.googleClientId));

/** Error de una contraseña nueva, o null si está bien. */
export function errorDeContrasenaNueva(
  password: string,
  repetida: string,
): string | null {
  if (password.length < LARGO_MINIMO_CONTRASENA)
    return `La contraseña lleva al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  if (!password.trim()) return "La contraseña no puede ser sólo espacios.";
  if (password !== repetida) return "Las dos contraseñas no coinciden.";
  return null;
}

/** Error del formulario de registro, o null si se puede enviar. */
export function errorDeRegistro(datos: {
  name: string;
  email: string;
  password: string;
  repetida: string;
}): string | null {
  if (!datos.name.trim()) return "Escribí tu nombre.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email.trim()))
    return "Revisá el correo.";
  return errorDeContrasenaNueva(datos.password, datos.repetida);
}

/** A dónde ir después de ingresar: al carrito si venía de ahí. */
export function destinoTrasIngresar(slug: string, volver: string | null) {
  return volver === "carrito" ? `/${slug}/carrito` : `/${slug}`;
}

/** Sufijo `?volver=carrito` para pasar de una pantalla de ingreso a otra. */
export function conVolver(ruta: string, volver: string | null) {
  return volver === "carrito" ? `${ruta}?volver=carrito` : ruta;
}

/** El texto de un error para mostrarlo. */
export const mensajeDe = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause);
