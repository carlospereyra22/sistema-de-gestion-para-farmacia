import {
  ENCABEZADO_COPIA_LOCAL,
  TOKEN_SIN_CONEXION,
  guardarRespuesta,
  marcarSincronizado,
  respuestaGuardada,
} from "./cache-local";
import {
  conectividad,
  esFallaDeConexion,
  esperarServidor,
  marcarEnLinea,
  marcarSinConexion,
  servidorResponde,
} from "./conectividad";

/**
 * Tiempo máximo de un pedido (SISTEMA-74). Sin límite, con la red caída pero
 * sin rechazar (Wi-Fi sin internet) los pedidos quedaban colgados; el
 * navegador admite pocos a la vez por servidor y cada pantalla nueva esperaba
 * detrás de los anteriores: todo se volvía cada vez más lento.
 */
export const TIEMPO_MAXIMO_MS = 30_000;

/** La señal del que llama, más el tiempo máximo. */
function conTiempoMaximo(senal?: AbortSignal | null) {
  const limite = AbortSignal.timeout(TIEMPO_MAXIMO_MS);
  if (!senal) return limite;
  return typeof AbortSignal.any === "function"
    ? AbortSignal.any([senal, limite])
    : senal;
}
import { sesionDeCopias, verificarSesionDeCopias } from "./sesion-de-copias";
import { empiezaPedido } from "./pedidos-de-pantalla";
import { conTokenVigente, renovarTrasRechazo } from "./token-vigente";
import { registrarHoraServidor } from "./venta-sin-conexion";
import { frenaPedido, PestanaPausadaError } from "./sesion-entre-pestanas";

/** Evento que avisa que la API cortó por el estado de la suscripción. */
export const SUBSCRIPTION_RESTRICTED = "farmatec:suscripcion-restringida";

/** La operación necesita el servidor y no hay conexión. */
export class SinConexionError extends Error {
  constructor(
    message = "Sin conexión: esta operación necesita internet. Probá de nuevo cuando vuelva.",
  ) {
    super(message);
    this.name = "SinConexionError";
  }
}

function urlDe(input: RequestInfo | URL) {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.href
      : input.url;
}

function metodoDe(input: RequestInfo | URL, init?: RequestInit) {
  return (
    init?.method ??
    (typeof input === "object" && "method" in input ? input.method : "GET")
  ).toUpperCase();
}

function trabajaSinConexion(init?: RequestInit) {
  return (
    new Headers(init?.headers).get("authorization") ===
    `Bearer ${TOKEN_SIN_CONEXION}`
  );
}

/**
 * Falló un pedido pero la API está viva (SISTEMA-109): por ejemplo, un
 * servicio de afuera tardó demasiado. No es un corte: la app sigue en línea.
 */
export class PedidoNoCompletadoError extends Error {
  constructor(
    message = "El servidor tardó demasiado en responder. Probá de nuevo.",
  ) {
    super(message);
    this.name = "PedidoNoCompletadoError";
  }
}

/** Errores de `fetch` que significan "no se pudo llegar al servidor". */
function esErrorDeRed(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof DOMException && error.name === "TimeoutError")
  );
}

// ── Sucursal en la que se trabaja (SISTEMA-173) ───────────────────────────

let sucursalActual = "";

/**
 * La sucursal elegida arriba a la derecha. Va en el encabezado
 * `X-Sucursal-Actual` de los pedidos del catálogo online, los mensajes y la
 * pantalla Pedidos: sin "Ver todas las sucursales del catálogo", la API
 * muestra sólo los de esa sucursal.
 */
export function fijarSucursalActual(branchId: string) {
  sucursalActual = branchId;
}

/** La sucursal en uso en esta pestaña (para la ficha de venta, SISTEMA-177). */
export function sucursalActualDeLaPc() {
  return sucursalActual;
}

const RUTAS_POR_SUCURSAL =
  /\/organizations\/[0-9a-f-]{36}\/(catalogo-online|mensajes|pedidos)(\/|\?|$)/i;

export function conSucursalActual(
  url: string,
  headers: HeadersInit | undefined,
): HeadersInit | undefined {
  if (!sucursalActual || !RUTAS_POR_SUCURSAL.test(url)) return headers;
  const copia = new Headers(headers);
  copia.set("X-Sucursal-Actual", sucursalActual);
  return copia;
}

/**
 * `fetch` de los clientes de la API de farmacia (se importa como `fetch`):
 * - avisa cuando la API responde 402 (corte por suscripción);
 * - guarda una copia local de las consultas que permiten abrir la app sin
 *   conexión, y la devuelve cuando el servidor no responde;
 * - sin conexión, las operaciones que escriben fallan con un mensaje claro.
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  opciones: {
    /**
     * Acción explícita de la persona (entrar): se prueba la red aunque la app
     * esté marcada sin conexión. Si no, durante hasta 15 s después de volver el
     * servidor, el ingreso con conexión fallaba con "Sin conexión sólo pueden
     * entrar…" (prueba de corte del 10/11/2026).
     */
    probarRed?: boolean;
  } = {},
): Promise<Response> {
  const sesion = sesionDeCopias();
  const url = urlDe(input);
  const sucursal = RUTAS_POR_SUCURSAL.test(url) ? sucursalActual : "";
  const metodo = metodoDe(input, init);
  // Las pantallas tienen el token del inicio de la sesión: sale el último
  // renovado (SISTEMA-133, sin recargas ni titileos al renovarse).
  const headers = conSucursalActual(url, conTokenVigente(init?.headers));
  if (headers !== init?.headers) init = { ...init, headers };
  // Pestaña pausada por la sesión de otro usuario (SISTEMA-92): no sale nada.
  if (frenaPedido(url)) throw new PestanaPausadaError();
  // Sin conexión conocida no se sale a la red: se responde con la copia de
  // la PC. Cuando vuelve, lo detecta el sondeo de /health (al segundo y
  // cada vez más espaciado, hasta 15 s).
  const sinConexion =
    trabajaSinConexion(init) ||
    (!opciones.probarRed && !conectividad().enLinea);
  let response: Response | undefined;
  let vencido = false;
  const salir = async () => {
    // Mientras la pantalla espera algo, las copias de fondo no piden.
    const termina = empiezaPedido(url);
    try {
      return await globalThis.fetch(input, {
        ...init,
        signal: conTiempoMaximo(init?.signal),
      });
    } catch (error) {
      // Si canceló quien llamó (cambió de pantalla), no es falta de conexión.
      if (init?.signal?.aborted) throw error;
      if (!esErrorDeRed(error)) throw error;
      vencido = error instanceof DOMException;
      return undefined;
    } finally {
      termina();
    }
  };
  if (!sinConexion) response = await salir();
  // Un corte de un instante (SISTEMA-194): se espera a que vuelva y se repite
  // la consulta, sin que la pantalla se entere. Sólo las lecturas: una venta no
  // se manda dos veces sola. Un pedido que venció ya esperó bastante.
  if (
    !sinConexion &&
    metodo === "GET" &&
    !vencido &&
    esFallaDeConexion(response) &&
    (await esperarServidor())
  ) {
    init?.signal?.throwIfAborted();
    response = await salir();
  }
  // El permiso venció con la sesión abierta (SISTEMA-194): se renueva y el
  // pedido se repite una vez, sin que la pantalla muestre un error.
  if (response?.status === 401) {
    const renovados = await renovarTrasRechazo(init?.headers);
    if (renovados) {
      init?.signal?.throwIfAborted();
      init = { ...init, headers: renovados };
      response = await salir();
    }
  }
  if (metodo === "GET") verificarSesionDeCopias(sesion);
  if (response && !esFallaDeConexion(response)) {
    marcarEnLinea();
    marcarSincronizado();
    // Hora del servidor para las ventas sin conexión (los dobles de prueba
    // a veces no traen encabezados).
    if (response.headers instanceof Headers)
      registrarHoraServidor(response.headers.get("date"));
    if (response.status === 402 && typeof window !== "undefined")
      window.dispatchEvent(new Event(SUBSCRIPTION_RESTRICTED));
    if (metodo === "GET" && response.ok)
      void guardarRespuesta(url, response, sucursal).catch(() => {});
    return response;
  }
  // Antes de declarar "Sin conexión" se confirma con /health: si la API
  // responde, falló sólo este pedido (AlfaBeta, ARCA, el padrón caídos o un
  // pedido lento) y el resto del sistema sigue en línea con su mensaje.
  if (!sinConexion && (await servidorResponde())) {
    marcarEnLinea();
    if (response) return response;
    throw new PedidoNoCompletadoError();
  }
  if (!sinConexion) marcarSinConexion();
  else if (!trabajaSinConexion(init) && metodo !== "GET")
    // Con la sesión real pero sin conexión: la escritura no sale a la red.
    throw new SinConexionError();
  if (metodo === "GET") {
    verificarSesionDeCopias(sesion);
    const guardada = await respuestaGuardada(url, sucursal).catch(
      () => undefined,
    );
    if (guardada) return guardada;
    throw new SinConexionError(
      "Sin conexión y sin datos guardados de esta pantalla. Se actualiza cuando vuelva internet.",
    );
  }
  throw new SinConexionError();
}

/** ¿La respuesta salió de la copia local? Devuelve cuándo se guardó. */
export function guardadaEl(response: Response) {
  const valor = response.headers.get(ENCABEZADO_COPIA_LOCAL);
  return valor ? Number(valor) : undefined;
}
