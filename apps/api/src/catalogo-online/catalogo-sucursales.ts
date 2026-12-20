/**
 * Catálogo con varias sucursales (SISTEMA-173): reglas puras para saber de qué
 * sucursal sale el stock, cuál queda más cerca del cliente y si una sucursal
 * llega con el envío. Distancias en línea recta (haversine), en km.
 */

export type ModoSucursales = "UNICA" | "VARIAS";

export const MODOS_SUCURSALES: readonly ModoSucursales[] = ["UNICA", "VARIAS"];

export type Punto = { latitud: number; longitud: number };

/** Una sucursal del catálogo con lo que hace falta para elegirla. */
export type SucursalDelCatalogo = {
  id: string;
  latitud: number | null;
  longitud: number | null;
  retiro: boolean;
  envio: boolean;
  /** Radio de envío en km; null = sin límite. */
  radioKm: number | null;
};

/** Distancia en km entre dos puntos (haversine). */
export function distanciaKm(a: Punto, b: Punto): number {
  const rad = (v: number) => (v * Math.PI) / 180;
  const dLat = rad(b.latitud - a.latitud);
  const dLon = rad(b.longitud - a.longitud);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitud)) *
      Math.cos(rad(b.latitud)) *
      Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Un punto válido: las dos coordenadas, finitas y dentro del rango. */
export function puntoValido(
  latitud: number | null | undefined,
  longitud: number | null | undefined,
): latitud is number {
  return (
    typeof latitud === "number" &&
    typeof longitud === "number" &&
    Number.isFinite(latitud) &&
    Number.isFinite(longitud) &&
    Math.abs(latitud) <= 90 &&
    Math.abs(longitud) <= 180
  );
}

export function ubicacionDe(sucursal: {
  latitud: number | null;
  longitud: number | null;
}): Punto | null {
  return puntoValido(sucursal.latitud, sucursal.longitud)
    ? { latitud: sucursal.latitud, longitud: sucursal.longitud! }
    : null;
}

/**
 * De qué sucursales sale lo que ve el cliente.
 * - UNICA: siempre la principal (como antes de SISTEMA-173).
 * - VARIAS con una sucursal pedida que está en el catálogo: sólo ésa.
 * - VARIAS sin pedir (o con una que no está): todas las del catálogo, con el
 *   stock sumado; para pedir hay que elegir una.
 */
export function sucursalesEfectivas(
  modo: string,
  principal: string,
  prendidas: readonly string[],
  pedida: string | null | undefined,
): { sucursales: string[]; elegida: string | null } {
  if (modo !== "VARIAS" || !prendidas.length)
    return { sucursales: [principal], elegida: principal };
  if (pedida && prendidas.includes(pedida))
    return { sucursales: [pedida], elegida: pedida };
  return { sucursales: [...prendidas], elegida: null };
}

/** Si la sucursal llega con el envío a ese punto (sin radio, llega siempre). */
export function llegaEnvio(
  sucursal: SucursalDelCatalogo,
  punto: Punto,
): boolean {
  if (!sucursal.envio) return false;
  if (sucursal.radioKm === null) return true;
  const ubicacion = ubicacionDe(sucursal);
  if (!ubicacion) return false;
  return distanciaKm(ubicacion, punto) <= sucursal.radioKm;
}

export type SucursalConDistancia<T extends SucursalDelCatalogo> = T & {
  distanciaKm: number | null;
  llegaEnvio: boolean | null;
};

/**
 * Las sucursales de la más cercana a la más lejana (las que no tienen
 * ubicación, al final y en el orden en que vinieron). Sin punto, el orden de
 * siempre y sin distancia.
 */
export function ordenarPorCercania<T extends SucursalDelCatalogo>(
  sucursales: readonly T[],
  punto: Punto | null,
): SucursalConDistancia<T>[] {
  const conDatos = sucursales.map((s, indice) => {
    const ubicacion = ubicacionDe(s);
    return {
      sucursal: {
        ...s,
        distanciaKm:
          punto && ubicacion
            ? Math.round(distanciaKm(ubicacion, punto) * 10) / 10
            : null,
        llegaEnvio: punto ? llegaEnvio(s, punto) : null,
      },
      exacta: punto && ubicacion ? distanciaKm(ubicacion, punto) : null,
      indice,
    };
  });
  return conDatos
    .sort((a, b) => {
      if (a.exacta === null && b.exacta === null) return a.indice - b.indice;
      if (a.exacta === null) return 1;
      if (b.exacta === null) return -1;
      return a.exacta - b.exacta;
    })
    .map(({ sucursal }) => sucursal);
}

/** La más cercana que hace retiro, o null. */
export function masCercanaConRetiro<T extends SucursalDelCatalogo>(
  sucursales: readonly T[],
  punto: Punto,
): T | null {
  return (
    ordenarPorCercania(
      sucursales.filter((s) => s.retiro && ubicacionDe(s)),
      punto,
    )[0] ?? null
  );
}

/** La más cercana que llega con el envío a ese punto, o null. */
export function masCercanaConEnvio<T extends SucursalDelCatalogo>(
  sucursales: readonly T[],
  punto: Punto,
): T | null {
  return (
    ordenarPorCercania(
      sucursales.filter((s) => llegaEnvio(s, punto)),
      punto,
    )[0] ?? null
  );
}

/** "1,8 km" o "650 m", como lo lee el cliente. */
export function distanciaLegible(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toFixed(1).replace(".", ",")} km`;
}

/**
 * Si el pedido se puede mandar a esa sucursal (SISTEMA-173); null si sí, o el
 * mensaje que ve el cliente. Con una sola sucursal no hay radio: sólo cuentan
 * los interruptores de la configuración, que se revisan aparte.
 */
export function problemaDeEntrega(
  modo: string,
  sucursal: (SucursalDelCatalogo & { nombre: string }) | null,
  entrega: "PICKUP" | "DELIVERY",
  punto: Punto | null,
): string | null {
  if (modo !== "VARIAS") return null;
  if (!sucursal)
    return "Elegí la sucursal: retiro en una sucursal o envío a tu dirección.";
  if (entrega === "PICKUP")
    return sucursal.retiro
      ? null
      : `La sucursal ${sucursal.nombre} no hace retiros. Elegí otra sucursal.`;
  if (!sucursal.envio)
    return `La sucursal ${sucursal.nombre} no hace envíos. Elegí retiro u otra sucursal.`;
  if (!punto)
    return "Marcá tu dirección en el mapa para saber qué sucursal te lo lleva.";
  if (llegaEnvio(sucursal, punto)) return null;
  const ubicacion = ubicacionDe(sucursal);
  const lejos = ubicacion
    ? ` (a ${distanciaLegible(distanciaKm(ubicacion, punto))})`
    : "";
  return `La sucursal ${sucursal.nombre} no llega a tu dirección${lejos}. Elegí retiro u otra sucursal.`;
}

/** Más lejos que esto de toda sucursal, una dirección encontrada no sirve. */
export const DIRECCION_LEJOS_KM = 100;

/**
 * Las direcciones encontradas, de la más cercana a las sucursales a la más
 * lejana (SISTEMA-173): "Junín 2000" existe en muchas ciudades. Si alguna
 * queda cerca, se descartan las que quedan a más de 100 km. Sin sucursales
 * ubicadas, el orden del buscador.
 */
export function direccionesCercanas<T extends Punto>(
  direcciones: readonly T[],
  sucursales: readonly { latitud: number | null; longitud: number | null }[],
): T[] {
  const puntos = sucursales.flatMap((s) => {
    const u = ubicacionDe(s);
    return u ? [u] : [];
  });
  if (!puntos.length) return [...direcciones];
  const conDistancia = direcciones.map((d, indice) => ({
    d,
    indice,
    km: Math.min(...puntos.map((p) => distanciaKm(p, d))),
  }));
  const cerca = conDistancia.filter((x) => x.km <= DIRECCION_LEJOS_KM);
  return (cerca.length ? cerca : conDistancia)
    .sort((a, b) => a.km - b.km || a.indice - b.indice)
    .map((x) => x.d);
}

/** Permiso para ver los pedidos y mensajes de todas las sucursales. */
export const PERMISO_TODAS_LAS_SUCURSALES = "CATALOGO_TODAS_SUCURSALES";

/**
 * De qué sucursales ve pedidos y mensajes del catálogo un usuario de la
 * gestión (SISTEMA-173, pedido del usuario: "cada sucursal ve lo suyo"):
 * - con "Ver todas las sucursales del catálogo" (el dueño, o a quien se lo
 *   dé), todas las de la farmacia;
 * - sin él, sólo la sucursal en la que está trabajando, si es suya;
 * - si la gestión no dijo en cuál está (un pedido viejo), las suyas.
 * Con `filtro`, sólo ésa dentro de lo que ve.
 */
export function sucursalesQueVe(datos: {
  todas: boolean;
  deLaFarmacia: readonly string[];
  asignadas: readonly string[];
  actual: string | null;
  filtro?: string;
}): string[] {
  const ve = datos.todas
    ? [...datos.deLaFarmacia]
    : datos.actual
      ? datos.asignadas.filter((id) => id === datos.actual)
      : [...datos.asignadas];
  return datos.filtro ? ve.filter((id) => id === datos.filtro) : ve;
}
