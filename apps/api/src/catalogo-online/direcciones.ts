import { HttpException, HttpStatus, Injectable, Logger } from "@nestjs/common";

/**
 * Buscar una dirección escrita y pasarla a un punto del mapa (SISTEMA-173),
 * para saber qué sucursal queda más cerca del cliente.
 *
 * Primero OpenStreetMap (Nominatim): en Posadas encuentra la altura exacta.
 * Georef (la API de direcciones del Gobierno) tiene las calles de Posadas pero
 * casi sin alturas, así que queda de respaldo. Las dos son gratis y sin clave.
 * Nominatim pide identificarse, no más de un pedido por segundo y no buscar
 * letra por letra: se busca al tocar "Buscar", los pedidos salen de a uno y lo
 * encontrado se guarda un día en memoria. El cliente siempre puede corregir el
 * punto en el mapa.
 */

export type DireccionEncontrada = {
  texto: string;
  latitud: number;
  longitud: number;
};

type Pedir = (url: string, init: RequestInit) => Promise<Response>;

const ESPERA_MS = 5_000;
const ENTRE_PEDIDOS_MS = 1_100;
const RESULTADOS = 5;
const CACHE_MS = 24 * 60 * 60 * 1000;
const CACHE_MAXIMO = 2_000;
const IDENTIFICACION = "Farmatec-catalogo/1.0 (gestion de farmacias)";
/** Búsquedas por clave (un catálogo) en la ventana: la ruta es pública. */
export const BUSQUEDAS_POR_MINUTO = 30;
const VENTANA_MS = 60_000;

/** Dónde buscar: la ciudad y la provincia de las sucursales, para acotar. */
export type ZonaDeBusqueda = { ciudad: string; provincia: string };

export function urlNominatim(entorno: NodeJS.ProcessEnv = process.env) {
  return (
    entorno.NOMINATIM_URL?.trim() || "https://nominatim.openstreetmap.org"
  ).replace(/\/+$/, "");
}

export function urlGeoref(entorno: NodeJS.ProcessEnv = process.env) {
  return (
    entorno.GEOREF_URL?.trim() || "https://apis.datos.gob.ar/georef/api"
  ).replace(/\/+$/, "");
}

/** "San Martín 2180" + zona → "San Martín 2180, Posadas, Misiones". */
export function consultaConZona(texto: string, zona: ZonaDeBusqueda): string {
  const limpio = texto.trim().replace(/\s+/g, " ");
  const minusculas = sinTildes(limpio.toLowerCase());
  const partes = [limpio];
  for (const extra of [zona.ciudad, zona.provincia]) {
    const valor = extra.trim();
    if (valor && !minusculas.includes(sinTildes(valor.toLowerCase())))
      partes.push(valor);
  }
  return partes.join(", ");
}

function sinTildes(texto: string) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Lo que devuelve Nominatim (formato jsonv2), ya validado. */
export function leerNominatim(cuerpo: unknown): DireccionEncontrada[] {
  if (!Array.isArray(cuerpo)) return [];
  return cuerpo.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const { lat, lon, display_name } = item as Record<string, unknown>;
    const latitud = Number(lat);
    const longitud = Number(lon);
    if (!Number.isFinite(latitud) || !Number.isFinite(longitud)) return [];
    if (typeof display_name !== "string") return [];
    return [{ texto: textoCorto(display_name), latitud, longitud }];
  });
}

/**
 * Nominatim escribe "2180, San Martín, Centro, ..., Posadas, Municipio de
 * Posadas, Capital, Misiones, N3300, Argentina": se deja hasta la ciudad.
 */
export function textoCorto(nombre: string): string {
  const todas = nombre
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  // "2180, San Martín" → "San Martín 2180" (antes de sacar los códigos postales).
  if (todas.length >= 2 && /^\d+[a-zA-Z]?$/.test(todas[0]!))
    todas.splice(0, 2, `${todas[1]} ${todas[0]}`);
  const partes = todas.filter(
    (p, i) =>
      i === 0 ||
      (p !== "Argentina" &&
        !/^[A-Z]?\d{4}[A-Z]{0,3}$/.test(p) &&
        !/^(Municipio|Delegaci[oó]n|Centro de Integraci[oó]n)/i.test(p)),
  );
  return partes.slice(0, 4).join(", ").slice(0, 200);
}

/**
 * Lo que devuelve Nominatim al pedir la dirección de un punto (`/reverse`):
 * "Junín 2000" si tiene calle (y altura); si no, el nombre corto del lugar.
 */
export function leerInversa(cuerpo: unknown): string | null {
  if (!cuerpo || typeof cuerpo !== "object") return null;
  const { address, display_name } = cuerpo as {
    address?: Record<string, unknown>;
    display_name?: unknown;
  };
  const calle = typeof address?.road === "string" ? address.road.trim() : "";
  const altura =
    typeof address?.house_number === "string"
      ? address.house_number.trim()
      : "";
  if (calle) return `${calle}${altura ? ` ${altura}` : ""}`.slice(0, 160);
  return typeof display_name === "string" && display_name.trim()
    ? textoCorto(display_name).slice(0, 160)
    : null;
}

/** Lo que devuelve Georef (`/direcciones`), sólo con punto. */
export function leerGeoref(cuerpo: unknown): DireccionEncontrada[] {
  const lista = (cuerpo as { direcciones?: unknown } | null)?.direcciones;
  if (!Array.isArray(lista)) return [];
  return lista.flatMap((item: unknown) => {
    const d = item as {
      nomenclatura?: unknown;
      ubicacion?: { lat?: unknown; lon?: unknown } | null;
    };
    const latitud = Number(d?.ubicacion?.lat);
    const longitud = Number(d?.ubicacion?.lon);
    if (d?.ubicacion?.lat == null || !Number.isFinite(latitud)) return [];
    if (d?.ubicacion?.lon == null || !Number.isFinite(longitud)) return [];
    if (typeof d.nomenclatura !== "string") return [];
    return [{ texto: d.nomenclatura.slice(0, 200), latitud, longitud }];
  });
}

@Injectable()
export class BuscadorDeDirecciones {
  private readonly logger = new Logger(BuscadorDeDirecciones.name);
  private readonly cache = new Map<
    string,
    { hasta: number; resultado: DireccionEncontrada[] }
  >();
  /** Los pedidos a Nominatim salen de a uno, con un segundo entre cada uno. */
  private cola: Promise<unknown> = Promise.resolve();
  private ultimoPedido = 0;
  private pedir: Pedir = (url, init) => fetch(url, init);
  private readonly cuentas = new Map<string, { n: number; desde: number }>();

  /** Para los tests: otra forma de pedir. */
  usarPedido(pedir: Pedir) {
    this.pedir = pedir;
  }

  async buscar(
    texto: string,
    zona: ZonaDeBusqueda,
    /** Tope por catálogo: la ruta del catálogo es pública. */
    limite?: string,
  ): Promise<DireccionEncontrada[]> {
    const consulta = consultaConZona(texto, zona);
    if (texto.trim().length < 3) return [];
    if (limite) this.contar(limite);
    const clave = sinTildes(consulta.toLowerCase());
    const guardado = this.cache.get(clave);
    if (guardado && guardado.hasta > Date.now()) return guardado.resultado;
    let resultado = await this.enOrden(() => this.nominatim(consulta)).catch(
      (error: unknown) => {
        this.logger.warn(`Nominatim no respondió: ${String(error)}`);
        return [] as DireccionEncontrada[];
      },
    );
    if (!resultado.length)
      resultado = await this.georef(texto, zona).catch((error: unknown) => {
        this.logger.warn(`Georef no respondió: ${String(error)}`);
        return [] as DireccionEncontrada[];
      });
    if (this.cache.size >= CACHE_MAXIMO) this.cache.clear();
    this.cache.set(clave, { hasta: Date.now() + CACHE_MS, resultado });
    return resultado;
  }

  /**
   * La dirección de un punto (SISTEMA-173): al tocar el mapa o usar la
   * ubicación, se completa sola. Null si no se encuentra (se escribe a mano).
   */
  async inversa(
    punto: { latitud: number; longitud: number },
    limite?: string,
  ): Promise<string | null> {
    if (limite) this.contar(limite);
    // Redondeado a ~10 m: tocar casi el mismo lugar no vuelve a preguntar.
    const clave = `inversa:${punto.latitud.toFixed(4)},${punto.longitud.toFixed(4)}`;
    const guardado = this.cache.get(clave);
    if (guardado && guardado.hasta > Date.now())
      return guardado.resultado[0]?.texto ?? null;
    const texto = await this.enOrden(async () => {
      const url = new URL(`${urlNominatim()}/reverse`);
      url.searchParams.set("lat", String(punto.latitud));
      url.searchParams.set("lon", String(punto.longitud));
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("zoom", "18");
      url.searchParams.set("accept-language", "es");
      const respuesta = await this.pedir(url.toString(), {
        headers: { "User-Agent": IDENTIFICACION, Accept: "application/json" },
        signal: AbortSignal.timeout(ESPERA_MS),
      });
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      return leerInversa(await respuesta.json());
    }).catch((error: unknown) => {
      this.logger.warn(`Nominatim no respondió: ${String(error)}`);
      return null;
    });
    if (this.cache.size >= CACHE_MAXIMO) this.cache.clear();
    this.cache.set(clave, {
      hasta: Date.now() + CACHE_MS,
      resultado: texto ? [{ texto, ...punto }] : [],
    });
    return texto;
  }

  private contar(clave: string, ahora = Date.now()) {
    const cuenta = this.cuentas.get(clave);
    if (!cuenta || cuenta.desde + VENTANA_MS <= ahora) {
      if (this.cuentas.size > 5_000) this.cuentas.clear();
      this.cuentas.set(clave, { n: 1, desde: ahora });
      return;
    }
    if (cuenta.n >= BUSQUEDAS_POR_MINUTO)
      throw new HttpException(
        "Hay muchas búsquedas de direcciones. Esperá un minuto o marcá tu casa en el mapa.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    cuenta.n += 1;
  }

  private enOrden<T>(tarea: () => Promise<T>): Promise<T> {
    const siguiente = this.cola.then(async () => {
      const espera = this.ultimoPedido + ENTRE_PEDIDOS_MS - Date.now();
      if (espera > 0) await new Promise((r) => setTimeout(r, espera));
      this.ultimoPedido = Date.now();
      return tarea();
    });
    this.cola = siguiente.catch(() => undefined);
    return siguiente;
  }

  private async nominatim(consulta: string) {
    const url = new URL(`${urlNominatim()}/search`);
    url.searchParams.set("q", consulta);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", String(RESULTADOS));
    url.searchParams.set("countrycodes", "ar");
    url.searchParams.set("accept-language", "es");
    const respuesta = await this.pedir(url.toString(), {
      headers: { "User-Agent": IDENTIFICACION, Accept: "application/json" },
      signal: AbortSignal.timeout(ESPERA_MS),
    });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    return leerNominatim(await respuesta.json());
  }

  private async georef(texto: string, zona: ZonaDeBusqueda) {
    const url = new URL(`${urlGeoref()}/direcciones`);
    url.searchParams.set("direccion", texto.trim());
    if (zona.provincia) url.searchParams.set("provincia", zona.provincia);
    if (zona.ciudad) url.searchParams.set("localidad_censal", zona.ciudad);
    url.searchParams.set("max", String(RESULTADOS));
    const respuesta = await this.pedir(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(ESPERA_MS),
    });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    return leerGeoref(await respuesta.json());
  }
}
