import { BadRequestException } from "@nestjs/common";

/**
 * Datos del empleado (SISTEMA-152): documento, nombre, apellido y usuario para
 * entrar. El usuario va en minúsculas y sin arroba, así nunca se confunde con
 * un correo al iniciar sesión.
 */
export type DatosPersonales = {
  username?: string;
  firstName?: string;
  lastName?: string;
  documentNumber?: string;
};

const USUARIO = /^[a-z0-9._-]{3,40}$/;

export function normalizarUsuario(valor: string): string {
  const usuario = valor.trim().toLowerCase();
  if (!USUARIO.test(usuario))
    throw new BadRequestException(
      "El usuario va de 3 a 40 letras, números, punto, guion o guion bajo, sin espacios ni arroba.",
    );
  return usuario;
}

/** Documento sin puntos ni espacios: "30.123.456" → "30123456". */
export function normalizarDocumento(valor: string): string | null {
  const documento = valor.replace(/[.\s-]/g, "").toUpperCase();
  if (!documento) return null;
  if (!/^[0-9A-Z]{6,13}$/.test(documento))
    throw new BadRequestException(
      "Revisá el documento: van sólo números (o letras y números, si es extranjero).",
    );
  return documento;
}

const texto = (valor: string | undefined) => valor?.trim() || null;

/** Lo que se guarda en `User`; sólo los campos que vinieron. */
export function datosParaGuardar(datos: DatosPersonales) {
  return {
    ...(datos.username !== undefined
      ? {
          username: datos.username.trim()
            ? normalizarUsuario(datos.username)
            : null,
        }
      : {}),
    ...(datos.firstName !== undefined
      ? { firstName: texto(datos.firstName) }
      : {}),
    ...(datos.lastName !== undefined
      ? { lastName: texto(datos.lastName) }
      : {}),
    ...(datos.documentNumber !== undefined
      ? { documentNumber: normalizarDocumento(datos.documentNumber) }
      : {}),
  };
}

/** Sin nombre visible, el de los tickets es "Nombre Apellido". */
export function nombreVisible(
  displayName: string | undefined,
  datos: DatosPersonales,
): string | null {
  return (
    displayName?.trim() ||
    [datos.firstName?.trim(), datos.lastName?.trim()]
      .filter(Boolean)
      .join(" ") ||
    null
  );
}

/** Para iniciar sesión: con arroba es un correo; sin arroba, un usuario. */
export function buscarPorIdentificador(identificador: string) {
  const valor = identificador.trim().toLowerCase();
  return valor.includes("@") ? { email: valor } : { username: valor };
}
