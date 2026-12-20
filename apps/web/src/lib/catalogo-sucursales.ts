import type {
  ModoSucursales,
  SucursalDelCatalogo,
} from "./catalogo-online-api";

/**
 * Configuración → Sucursales del catálogo (SISTEMA-173). Vista previa de lo
 * que la API revisa al guardar: la API es la que decide.
 */

const tieneUbicacion = (s: Pick<SucursalDelCatalogo, "latitud" | "longitud">) =>
  s.latitud !== null && s.longitud !== null;

/** Lo que falta para guardar, o null. El mismo orden que la API. */
export function problemaDeSucursales(
  modo: ModoSucursales,
  sucursales: readonly SucursalDelCatalogo[],
): string | null {
  for (const s of sucursales)
    if (
      s.deliveryRadiusKm !== null &&
      !(s.deliveryRadiusKm > 0 && s.deliveryRadiusKm <= 999.9)
    )
      return `El radio de envío de ${s.nombre} tiene que ser mayor a 0 km (o vacío, sin límite).`;
  if (modo !== "VARIAS") return null;
  const prendidas = sucursales.filter((s) => s.enabled);
  if (!prendidas.length) return "Elegí al menos una sucursal para el catálogo.";
  const sinUbicar = prendidas.find((s) => !tieneUbicacion(s));
  if (sinUbicar)
    return `Marcá en el mapa dónde está ${sinUbicar.nombre}: sin eso no se puede saber cuál queda más cerca del cliente.`;
  const sinNada = prendidas.find((s) => !s.pickupEnabled && !s.deliveryEnabled);
  if (sinNada)
    return `${sinNada.nombre} tiene que hacer retiro, envíos o las dos cosas.`;
  return null;
}

/** "Retiro y envío hasta 5 km", "Sólo retiro", "Envío sin límite". */
export function resumenDeLaSucursal(
  s: Pick<
    SucursalDelCatalogo,
    "enabled" | "pickupEnabled" | "deliveryEnabled" | "deliveryRadiusKm"
  >,
): string {
  if (!s.enabled) return "No está en el catálogo";
  const envio = s.deliveryEnabled
    ? s.deliveryRadiusKm === null
      ? "envío sin límite de distancia"
      : `envío hasta ${kmLegibles(s.deliveryRadiusKm)}`
    : null;
  if (s.pickupEnabled && envio) return `Retiro y ${envio}`;
  if (s.pickupEnabled) return "Sólo retiro";
  if (envio) return envio.charAt(0).toUpperCase() + envio.slice(1);
  return "Sin retiro ni envío";
}

/** 5 → "5 km"; 2.5 → "2,5 km". */
export function kmLegibles(km: number): string {
  return `${km.toLocaleString("es-AR", { maximumFractionDigits: 1 })} km`;
}

/**
 * Lo que se escribe en "Hasta X km": números con una coma o un punto y un
 * decimal. Devuelve el texto limpio y el número (null = vacío, sin límite).
 */
export function leerKm(texto: string): { texto: string; km: number | null } {
  const limpio = texto
    .replace(/[^\d.,]/g, "")
    .replace(".", ",")
    .replace(/,(?=.*,)/g, "")
    .replace(/^(\d{0,3})\d*(,\d?)?.*$/, "$1$2");
  if (!limpio || limpio === ",") return { texto: limpio, km: null };
  const km = Number(limpio.replace(",", "."));
  return { texto: limpio, km: Number.isFinite(km) ? km : null };
}

/** El link a Google Maps de un punto (para "Ver en el mapa"). */
export function linkDelMapa(latitud: number, longitud: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitud},${longitud}`;
}

/**
 * "San Martín 2180, Posadas" con la ciudad Posadas → "San Martín 2180": la
 * ciudad se guarda aparte en la sucursal.
 */
export function sinLaCiudad(texto: string, ciudad: string): string {
  const limpio = texto.trim().replace(/\s+/g, " ").slice(0, 160);
  const c = ciudad.trim();
  if (!c) return limpio;
  const partes = limpio.split(",").map((p) => p.trim());
  const igual = (a: string) =>
    a.localeCompare(c, "es", { sensitivity: "base" }) === 0;
  while (partes.length > 1 && igual(partes[partes.length - 1]!)) partes.pop();
  return partes.join(", ");
}
