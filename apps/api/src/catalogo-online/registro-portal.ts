import { randomBytes } from "node:crypto";

import { correoNormalizado } from "./catalogo-reglas";
import { hashDelSecreto } from "./portal-sesion";

/**
 * Registro de clientes desde el catálogo (SISTEMA-172): reglas puras del alta
 * con correo, del ingreso con Google y de "Olvidé mi contraseña".
 */

/** El link de confirmación vale 24 h. */
export const DURACION_REGISTRO_MS = 24 * 60 * 60 * 1000;
/** El de "Olvidé mi contraseña", 1 h y una sola vez. */
export const DURACION_RECUPERACION_MS = 60 * 60 * 1000;
/** Lo vencido se borra un día después de vencer (no crece sin límite). */
export const MARGEN_LIMPIEZA_MS = 24 * 60 * 60 * 1000;

/** Igual que la contraseña que carga la farmacia (UsuarioNuevoDto). */
export const LARGO_MINIMO_CONTRASENA = 8;
export const LARGO_MAXIMO_CONTRASENA = 200;

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** 32 bytes en base64url: 43 caracteres. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type DatosDeRegistro = { name: string; email: string; password: string };

/** Valida el formulario de registro; devuelve los datos limpios o el error. */
export function validarRegistro(
  datos: DatosDeRegistro,
): { ok: true; name: string; email: string } | { ok: false; error: string } {
  const name = datos.name.replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, error: "Escribí tu nombre." };
  if (name.length > 120)
    return { ok: false, error: "El nombre es demasiado largo." };
  const email = correoNormalizado(datos.email);
  if (!CORREO.test(email) || email.length > 254)
    return { ok: false, error: "Revisá el correo." };
  const error = errorDeContrasena(datos.password);
  return error ? { ok: false, error } : { ok: true, name, email };
}

export function errorDeContrasena(password: string): string | null {
  if (password.length < LARGO_MINIMO_CONTRASENA)
    return `La contraseña lleva al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`;
  if (password.length > LARGO_MAXIMO_CONTRASENA)
    return "La contraseña es demasiado larga.";
  if (!password.trim()) return "La contraseña no puede ser sólo espacios.";
  return null;
}

/** Secreto del link (va en el correo) y su sha256 (va a la base). */
export function nuevoToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashDelSecreto(token) };
}

/** sha256 del token recibido, o null si no tiene la forma de uno nuestro. */
export function hashDelToken(token: unknown): string | null {
  return typeof token === "string" && TOKEN.test(token)
    ? hashDelSecreto(token)
    : null;
}

/**
 * Link al sitio del catálogo: `<origen>/<slug>/<ruta>?token=...`. El origen
 * sale de la configuración del servidor (`CATALOGO_ORIGIN`), nunca del pedido:
 * con el `Origin` de quien llama, cualquiera podría mandarse el token a su sitio.
 */
export function linkDelCatalogo(
  origen: string,
  slug: string,
  ruta: string,
  token?: string,
): string {
  const url = new URL(
    `/${encodeURIComponent(slug)}/${ruta}`,
    origen.replace(/\/+$/, "") + "/",
  );
  if (token) url.searchParams.set("token", token);
  return url.toString();
}

/** Nota del cliente que se crea solo: "Se registró en el catálogo el 19/12/2026". */
export function notaDelClienteRegistrado(
  fecha: Date,
  via: "EMAIL" | "GOOGLE",
): string {
  const dia = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(fecha);
  return via === "GOOGLE"
    ? `Se registró en el catálogo con Google el ${dia}.`
    : `Se registró en el catálogo el ${dia}.`;
}

/** Qué hacer con un ingreso con Google, según lo que ya existe. */
export type DecisionGoogle =
  | { tipo: "INGRESAR"; portalUserId: string }
  | { tipo: "VINCULAR"; portalUserId: string }
  | { tipo: "CREAR" }
  | { tipo: "CERRADO" }
  | { tipo: "OTRA_CUENTA" };

/**
 * - Ya vinculado (mismo `sub`): ingresa.
 * - Hay usuario con ese correo y sin Google: se vincula (Google ya probó que el
 *   correo es suyo). Si tiene otra cuenta de Google vinculada, no se pisa.
 * - Nadie con ese correo: se crea si la farmacia tiene el registro abierto.
 */
export function decisionGoogle(datos: {
  porCuenta: { id: string } | null;
  porCorreo: { id: string; googleSub: string | null } | null;
  registroAbierto: boolean;
}): DecisionGoogle {
  if (datos.porCuenta)
    return { tipo: "INGRESAR", portalUserId: datos.porCuenta.id };
  if (datos.porCorreo)
    return datos.porCorreo.googleSub
      ? { tipo: "OTRA_CUENTA" }
      : { tipo: "VINCULAR", portalUserId: datos.porCorreo.id };
  return datos.registroAbierto ? { tipo: "CREAR" } : { tipo: "CERRADO" };
}
