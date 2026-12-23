import { useSyncExternalStore } from "react";

// Estado de conexión con el servidor (no con internet en general): el
// navegador puede decir que hay red mientras el servidor no responde.

export type EstadoConexion = {
  enLinea: boolean;
  /** Desde cuándo está en este estado. */
  desde: number;
};

let estado: EstadoConexion = { enLinea: true, desde: Date.now() };
const oyentes = new Set<() => void>();

export function conectividad(): EstadoConexion {
  return estado;
}

export function suscribirConectividad(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

function cambiar(enLinea: boolean, ahora: number) {
  if (estado.enLinea === enLinea) return;
  estado = { enLinea, desde: ahora };
  for (const oyente of oyentes) oyente();
}

export function marcarEnLinea(ahora = Date.now()) {
  cambiar(true, ahora);
}

export function marcarSinConexion(ahora = Date.now()) {
  cambiar(false, ahora);
}

/**
 * ¿La respuesta (o el error) indica que el servidor no está disponible?
 * - error de red o tiempo agotado: sí;
 * - 502/503/504: sí (el proxy de Netlify devuelve eso con el VPS caído);
 * - otro 5xx con HTML en vez de JSON: sí (página de error de un proxy);
 * - cualquier otra respuesta de la API, aunque sea un error: no.
 */
export function esFallaDeConexion(
  respuesta: Pick<Response, "status" | "headers"> | undefined,
): boolean {
  if (!respuesta) return true;
  // Así y no con "< 500": los dobles de prueba a veces no traen status.
  if (!(respuesta.status >= 500)) return false;
  if ([503, 504].includes(respuesta.status)) return true;
  // Un 502 en JSON lo manda la propia API cuando falla un servicio de afuera
  // (AlfaBeta, el padrón): el servidor responde, no es falta de conexión. El
  // 502 del proxy con la API caída es una página HTML.
  const tipo = respuesta.headers.get("content-type") ?? "";
  return !tipo.includes("json");
}

export function useConectividad(): EstadoConexion {
  return useSyncExternalStore(
    suscribirConectividad,
    conectividad,
    conectividad,
  );
}

/**
 * Cada cuánto se pregunta si volvió el servidor. Casi todos los cortes duran
 * segundos (la API que se reinicia al publicar, un microcorte de Wi-Fi):
 * se pregunta seguido al principio y después cada 15 s. Con 15 s fijos, un
 * corte de un instante dejaba la gestión sin datos un buen rato (SISTEMA-194).
 */
const SONDEO_MS = [1000, 1500, 2000, 3000, 5000, 8000, 15_000] as const;
export const esperaDelSondeo = (intento: number) =>
  SONDEO_MS[Math.min(intento, SONDEO_MS.length - 1)]!;

// URL de /health de la API: la deja iniciarSondeo al arrancar la app.
let urlSaludActual: string | undefined;
let confirmacion: Promise<boolean> | undefined;
let confirmadoHasta = 0;

/**
 * ¿La API está viva? Se pregunta antes de pasar a "Sin conexión" por un
 * pedido que falló (SISTEMA-109): un servicio de afuera caído (AlfaBeta, el
 * padrón, ARCA) o un pedido lento no son un corte, y antes dejaban toda la app
 * sin conexión. Comparte la consulta entre pedidos simultáneos y recuerda la
 * respuesta buena por unos segundos. Sin URL configurada (pruebas), responde
 * que no, como antes.
 */
export function servidorResponde(ahora = Date.now()): Promise<boolean> {
  if (!urlSaludActual) return Promise.resolve(false);
  if (ahora < confirmadoHasta) return Promise.resolve(true);
  const url = urlSaludActual;
  confirmacion ??= globalThis
    .fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) })
    .then(
      (respuesta) => respuesta.ok,
      () => false,
    )
    .then((vivo) => {
      if (vivo) confirmadoHasta = Date.now() + 10_000;
      return vivo;
    })
    .finally(() => {
      confirmacion = undefined;
    });
  return confirmacion;
}

/** Cuánto se espera a que vuelva el servidor antes de pasar a "Sin conexión". */
export const GRACIA_MS = 4000;
let regreso: Promise<boolean> | undefined;

/**
 * Espera un momento a que vuelva el servidor (SISTEMA-194). La API que se
 * reinicia o un microcorte duran un par de segundos: mientras tanto la
 * pantalla sigue con lo último que tenía, en vez de vaciarse y volver. Todos
 * los pedidos que fallan juntos comparten la espera. Si el navegador ya
 * sabe que no hay red, no se espera nada.
 */
export function esperarServidor(gracia = GRACIA_MS): Promise<boolean> {
  if (!urlSaludActual || !estado.enLinea) return Promise.resolve(false);
  regreso ??= (async () => {
    const limite = Date.now() + gracia;
    for (const pausa of [0, 300, 600, 1000, 1000, 1000]) {
      if (globalThis.navigator?.onLine === false) return false;
      if (Date.now() + pausa >= limite) return false;
      if (pausa) await new Promise((listo) => setTimeout(listo, pausa));
      // Lo que falte de la gracia: un servidor que no contesta no la estira.
      const vivo = await Promise.race([
        servidorResponde(),
        new Promise<boolean>((listo) =>
          setTimeout(() => listo(false), Math.max(0, limite - Date.now())),
        ),
      ]);
      if (vivo) return true;
    }
    return false;
  })().finally(() => {
    regreso = undefined;
  });
  return regreso;
}

/** Sólo para pruebas: qué URL de salud usar (o ninguna). */
export function configurarSalud(url: string | undefined) {
  urlSaludActual = url;
  confirmacion = undefined;
  regreso = undefined;
  confirmadoHasta = 0;
}

/**
 * Mientras no hay conexión, pregunta al servidor (seguido al principio, después
 * cada 15 segundos, y apenas el navegador avisa que volvió la red) para
 * detectar que volvió.
 */
export function iniciarSondeo(urlSalud: string) {
  if (typeof window === "undefined") return () => {};
  urlSaludActual = urlSalud;
  let timer: number | undefined;
  const probar = async () => {
    try {
      const respuesta = await globalThis.fetch(urlSalud, {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!esFallaDeConexion(respuesta)) marcarEnLinea();
    } catch {
      /* sigue sin conexión */
    }
  };
  let intento = 0;
  let terminado = false;
  const siguiente = () => {
    window.clearTimeout(timer);
    timer = undefined;
    if (terminado || estado.enLinea) return;
    timer = window.setTimeout(
      () => void probar().then(siguiente),
      esperaDelSondeo(intento++),
    );
  };
  const programar = () => {
    intento = 0;
    siguiente();
  };
  const alVolverLaRed = () => void probar();
  const alPerderLaRed = () => marcarSinConexion();
  window.addEventListener("online", alVolverLaRed);
  window.addEventListener("offline", alPerderLaRed);
  const dejar = suscribirConectividad(programar);
  programar();
  return () => {
    dejar();
    terminado = true;
    window.clearTimeout(timer);
    window.removeEventListener("online", alVolverLaRed);
    window.removeEventListener("offline", alPerderLaRed);
  };
}
