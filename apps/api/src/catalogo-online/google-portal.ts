import { Injectable, UnauthorizedException } from "@nestjs/common";
import { OAuth2Client } from "google-auth-library";

/**
 * Ingreso con Google en el catálogo (SISTEMA-172). El sitio usa Google
 * Identity Services: el botón devuelve un token firmado por Google (ID token)
 * y la API lo verifica contra `GOOGLE_CLIENT_ID`. No hace falta secreto: sólo
 * se comprueba la firma, el destinatario y el vencimiento.
 */

/** El ID de cliente OAuth de Google de la plataforma, o null si no está. */
export function googleClientId(
  entorno: NodeJS.ProcessEnv = process.env,
): string | null {
  const id = entorno.GOOGLE_CLIENT_ID?.trim();
  return id && /^[\w.-]+\.apps\.googleusercontent\.com$/.test(id) ? id : null;
}

export type PerfilGoogle = {
  /** Identificador fijo de la cuenta de Google. */
  sub: string;
  email: string;
  emailVerificado: boolean;
  nombre: string | null;
};

/** Verifica el token del botón de Google; los tests lo reemplazan. */
@Injectable()
export class VerificadorGoogle {
  private cliente?: OAuth2Client;

  async verificar(credential: string, clientId: string): Promise<PerfilGoogle> {
    this.cliente ??= new OAuth2Client();
    let datos;
    try {
      const ticket = await this.cliente.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      datos = ticket.getPayload();
    } catch {
      throw new UnauthorizedException(
        "No pudimos comprobar tu cuenta de Google. Probá de nuevo.",
      );
    }
    if (!datos?.sub || !datos.email)
      throw new UnauthorizedException(
        "Tu cuenta de Google no compartió el correo.",
      );
    return {
      sub: datos.sub,
      email: datos.email,
      emailVerificado: datos.email_verified === true,
      nombre: datos.name?.trim() || null,
    };
  }
}
