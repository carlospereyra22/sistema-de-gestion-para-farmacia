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
 *
 * Si igual sale un pedido con el permiso vencido (la PC estuvo suspendida, la
 * renovación no llegó a hacerse), se renueva en el momento y el pedido se
 * repite una vez (SISTEMA-194): la pantalla no muestra «Tu sesión venció» con
 * la sesión abierta. Si la sesión se cerró de verdad, la renovación lleva al
 * ingreso.
 */

let vigente: string | undefined;
/** Tokens anteriores de la sesión abierta: se cambian por el vigente. */
const anteriores = new Set<string>();
/** Cuándo llegó el vigente: uno recién renovado no se vuelve a renovar. */
let recibido = 0;
/** Cómo se renueva la sesión abierta: lo dice `app.tsx`. */
let renovador: (() => Promise<void>) | undefined;

/** Con uno más nuevo que esto, un 401 no es por el permiso vencido. */
const RECIEN_RENOVADO_MS = 30_000;

/** Sesión nueva (o ninguna): se olvidan los tokens de la anterior. */
export function empezarSesionDeToken(token: string | undefined): void {
  anteriores.clear();
  vigente = token;
  recibido = Date.now();
}

/** El token se renovó dentro de la misma sesión. */
export function registrarTokenRenovado(token: string): void {
  if (vigente && vigente !== token) anteriores.add(vigente);
  vigente = token;
  recibido = Date.now();
}

/** Registra cómo renovar la sesión abierta. Devuelve cómo dejar de hacerlo. */
export function usarRenovador(renovar: () => Promise<void>): () => void {
  renovador = renovar;
  return () => {
    if (renovador === renovar) renovador = undefined;
  };
}

/**
 * La API contestó 401 a un pedido con estos encabezados. Devuelve los que hay
 * que mandar para repetirlo, o nada si repetirlo no serviría: es de otra
 * sesión (soporte), el permiso es nuevo o la sesión ya no vale.
 *
 * El 401 lo da la puerta de entrada de la API, antes de hacer nada: repetir una
 * venta no la registra dos veces.
 */
export async function renovarTrasRechazo(
  headers: HeadersInit | undefined,
): Promise<Headers | undefined> {
  const copia = new Headers(headers);
  const autorizacion = copia.get("authorization");
  if (!autorizacion?.startsWith("Bearer ") || !vigente) return undefined;
  const enviado = autorizacion.slice("Bearer ".length);
  if (enviado === vigente) {
    const edad = Date.now() - recibido;
    if (!renovador || (edad >= 0 && edad < RECIEN_RENOVADO_MS))
      return undefined;
    await renovador();
  }
  // Mientras este pedido viajaba pudo haberse renovado por otro lado.
  const nuevo = tokenVigente(enviado);
  if (nuevo === enviado) return undefined;
  copia.set("authorization", `Bearer ${nuevo}`);
  return copia;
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
