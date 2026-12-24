import { leerPaleta } from "@gestion/tema";
import type { CurrentUserProfile } from "./api";
import {
  membresiaElegida,
  modulosAparte,
  nombreDeEmpresa,
  permisosEnEmpresa,
} from "./empresas";

/** Lo que la app necesita del perfil para mostrarse como ese usuario. */
export function datosDelPerfil(
  profile: CurrentUserProfile,
  empresaId?: string,
) {
  const membership = membresiaElegida(profile, empresaId);
  return {
    email: profile.email,
    organizationId: membership?.organizationId,
    displayName: membership?.displayName || undefined,
    organizationName: nombreDeEmpresa(membership),
    permissionCodes: permisosEnEmpresa(membership),
    modulosApagados: membership?.organization?.modulosApagados ?? [],
    rubro: membership?.organization?.rubro,
    // Catálogo online, Preventa, Puntos y Juegos, como los ve el usuario.
    modulos: modulosAparte(membership),
    // Los colores de la farmacia (SISTEMA-125): el soporte la ve como ella.
    paleta: leerPaleta(membership?.organization?.paleta),
  };
}

/** Milisegundos hasta que vence la sesión de soporte (nunca negativo). */
export const msHastaVencer = (expiresAt: string, ahora = Date.now()) =>
  Math.max(0, Date.parse(expiresAt) - ahora);

const CLAVE_SESION_ABIERTA = "plataforma:soporte-abierta";

/**
 * La sesión de soporte no vence sola (dura hasta volver al panel). Si se cierra
 * la pestaña estando adentro, el id queda guardado y el panel la corta la
 * próxima vez que se abre.
 */
export function recordarSesionDeSoporte(sessionId: string) {
  try {
    window.localStorage.setItem(CLAVE_SESION_ABIERTA, sessionId);
  } catch {
    /* Sin almacenamiento la sesión vence sola por el tope del servidor. */
  }
}

export function olvidarSesionDeSoporte() {
  try {
    window.localStorage.removeItem(CLAVE_SESION_ABIERTA);
  } catch {
    /* Nada que olvidar. */
  }
}

export function sesionDeSoporteSinCerrar(): string | null {
  try {
    return window.localStorage.getItem(CLAVE_SESION_ABIERTA);
  } catch {
    return null;
  }
}
