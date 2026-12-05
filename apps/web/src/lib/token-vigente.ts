/**
 * Token de las pantallas y token vigente (SISTEMA-133, de DRO-36 de la
 * droguería; pedido del usuario: "me voy a otra página y vuelvo y titila",
 * "con un popup abierto titila todo").
 *
 * El token de acceso se renueva cada 12 minutos, al volver a la pestaña si
 * está por vencer y cuando otra pestaña entra o sale. Antes cada renovación
 * llegaba a todas las pantallas como un token nuevo: cada una volvía a pedir
 * sus datos, mostraba "Cargando…" y la pantalla titilaba, también detrás de
 * un popup abierto.
 *
 * Ahora las pantallas reciben el token con el que empezó la sesión, que sólo
 * cambia con una sesión nueva (entrar, salir, otro usuario, volver de sin
 * conexión). Los pedidos a la API (`apiFetch`) mandan siempre el último token
 * renovado de esa misma sesión.
 */

let vigente: string | undefined;
/** Tokens anteriores de la sesión abierta: se cambian por el vigente. */
const anteriores = new Set<string>();

/** Sesión nueva (o ninguna): se olvidan los tokens de la anterior. */
export function empezarSesionDeToken(token: string | undefined): void {
  anteriores.clear();
  vigente = token;
}

/** El token se renovó dentro de la misma sesión. */
export function registrarTokenRenovado(token: string): void {
  if (vigente && vigente !== token) anteriores.add(vigente);
  vigente = token;
}

/** El token a mandar: el vigente si `token` es uno anterior de esta sesión. */
export function tokenVigente(token: string): string {
  return vigente && anteriores.has(token) ? vigente : token;
}

/**
 * Los encabezados del pedido con el token vigente. Devuelve los mismos si no
 * hay nada que cambiar (pedidos sin token, de otra sesión o ya al día).
 */
export function conTokenVigente(
  headers: HeadersInit | undefined,
): HeadersInit | undefined {
  if (!headers || !anteriores.size) return headers;
  const copia = new Headers(headers);
  const autorizacion = copia.get("authorization");
  if (!autorizacion?.startsWith("Bearer ")) return headers;
  const token = autorizacion.slice("Bearer ".length);
  const nuevo = tokenVigente(token);
  if (nuevo === token) return headers;
  copia.set("authorization", `Bearer ${nuevo}`);
  return copia;
}
