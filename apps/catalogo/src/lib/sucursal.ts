/**
 * Catálogo con varias sucursales (SISTEMA-173): lo que eligió el cliente
 * (retiro en una sucursal o envío a su dirección, o sólo la más cercana por su
 * ubicación), guardado en el navegador por catálogo. La API decide qué vale:
 * acá sólo se recuerda y se muestra.
 */

export type ModoDeEntrega = "PICKUP" | "DELIVERY";

export type EleccionDeEntrega = {
  /** Null: se eligió la sucursal más cercana sin decir todavía cómo lo recibe. */
  entrega: ModoDeEntrega | null;
  sucursalId: string | null;
  /** Dirección escrita para el envío. */
  direccion: string | null;
  /** Punto del cliente (su ubicación o el de su dirección). */
  latitud: number | null;
  longitud: number | null;
};

/** Una sucursal del catálogo como la manda la API. */
export type SucursalPublica = {
  id: string;
  nombre: string;
  direccion: string;
  ciudad: string;
  provincia: string;
  telefono: string;
  latitud: number | null;
  longitud: number | null;
  retiro: boolean;
  envio: boolean;
  radioKm: number | null;
  /** Con un punto: distancia en km y si llega el envío. */
  distanciaKm?: number | null;
  llegaEnvio?: boolean | null;
};

type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const clave = (slug: string) => `catalogo-entrega:${slug}`;
const clavePreguntado = (slug: string) => `catalogo-ubicacion-pedida:${slug}`;

const numeroONull = (valor: unknown) =>
  typeof valor === "number" && Number.isFinite(valor) ? valor : null;
const textoONull = (valor: unknown) =>
  typeof valor === "string" && valor.trim() ? valor.slice(0, 200) : null;

/** Lee y valida lo guardado; cualquier cosa rara es "nada elegido". */
export function leerEleccion(
  slug: string,
  almacen: Almacen | null,
): EleccionDeEntrega | null {
  try {
    const crudo = almacen?.getItem(clave(slug));
    if (!crudo) return null;
    return normalizarEleccion(JSON.parse(crudo));
  } catch {
    return null;
  }
}

export function normalizarEleccion(dato: unknown): EleccionDeEntrega | null {
  if (!dato || typeof dato !== "object") return null;
  const d = dato as Record<string, unknown>;
  const entrega =
    d.entrega === "PICKUP" || d.entrega === "DELIVERY" ? d.entrega : null;
  const sucursalId =
    typeof d.sucursalId === "string" && /^[0-9a-f-]{36}$/i.test(d.sucursalId)
      ? d.sucursalId
      : null;
  const latitud = numeroONull(d.latitud);
  const longitud = numeroONull(d.longitud);
  const conPunto = latitud !== null && longitud !== null;
  if (!sucursalId && !entrega) return null;
  return {
    entrega,
    sucursalId,
    direccion: textoONull(d.direccion),
    latitud: conPunto ? latitud : null,
    longitud: conPunto ? longitud : null,
  };
}

export function guardarEleccion(
  slug: string,
  eleccion: EleccionDeEntrega | null,
  almacen: Almacen | null,
) {
  try {
    if (eleccion) almacen?.setItem(clave(slug), JSON.stringify(eleccion));
    else almacen?.removeItem(clave(slug));
  } catch {
    // Sin almacenamiento: dura hasta cerrar la pestaña.
  }
}

/** Ya se le pidió la ubicación al entrar (no se vuelve a pedir sola). */
export function yaSePidioUbicacion(slug: string, almacen: Almacen | null) {
  try {
    return almacen?.getItem(clavePreguntado(slug)) === "1";
  } catch {
    return true;
  }
}

export function marcarUbicacionPedida(slug: string, almacen: Almacen | null) {
  try {
    almacen?.setItem(clavePreguntado(slug), "1");
  } catch {
    // Sin almacenamiento: puede volver a pedirla.
  }
}

/** "San Martín 2180, Posadas" sin la ciudad si se repite. */
export function direccionCorta(
  s: Pick<SucursalPublica, "direccion" | "ciudad">,
) {
  return s.direccion || s.ciudad || "";
}

/** "1,8 km" o "650 m". */
export function distanciaLegible(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toFixed(1).replace(".", ",")} km`;
}

/** Lo que dice el botón del encabezado. */
export function textoDelBoton(
  eleccion: EleccionDeEntrega | null,
  sucursal: Pick<SucursalPublica, "nombre" | "direccion" | "ciudad"> | null,
): { arriba: string; abajo: string } {
  if (eleccion?.entrega === "DELIVERY" && eleccion.direccion)
    return {
      arriba: sucursal ? `Envío desde ${sucursal.nombre}` : "Envío a domicilio",
      abajo: eleccion.direccion,
    };
  if (eleccion?.entrega === "PICKUP" && sucursal)
    return {
      arriba: `Retiro en ${sucursal.nombre}`,
      abajo: direccionCorta(sucursal) || "Pasás a buscarlo",
    };
  if (sucursal)
    return {
      arriba: "La más cercana",
      abajo: `${sucursal.nombre}${direccionCorta(sucursal) ? ` · ${direccionCorta(sucursal)}` : ""}`,
    };
  return { arriba: "¿Cómo lo recibís?", abajo: "Elegí retiro o envío" };
}

/**
 * Pedir la ubicación al entrar: sólo con varias sucursales, sin nada elegido,
 * si no se pidió antes y si el navegador no la tiene bloqueada.
 */
export function convienePedirUbicacion(datos: {
  modo: "UNICA" | "VARIAS";
  eleccion: EleccionDeEntrega | null;
  yaPedida: boolean;
  permiso: PermissionState | "desconocido";
}): boolean {
  return (
    datos.modo === "VARIAS" &&
    !datos.eleccion &&
    !datos.yaPedida &&
    datos.permiso !== "denied"
  );
}

/** Para el pedido: falta algo de la entrega (con varias sucursales). */
export function faltaEnLaEntrega(
  modo: "UNICA" | "VARIAS",
  eleccion: EleccionDeEntrega | null,
  entrega: ModoDeEntrega | "",
): string | null {
  if (modo !== "VARIAS") return null;
  if (!entrega) return null;
  if (!eleccion?.sucursalId)
    return entrega === "PICKUP"
      ? "Elegí en qué sucursal lo retirás."
      : "Marcá tu dirección para saber qué sucursal te lo lleva.";
  if (
    entrega === "DELIVERY" &&
    (eleccion.latitud === null || !eleccion.direccion)
  )
    return "Marcá tu dirección para saber qué sucursal te lo lleva.";
  if (eleccion.entrega !== entrega)
    return entrega === "PICKUP"
      ? "Elegí en qué sucursal lo retirás."
      : "Marcá tu dirección para saber qué sucursal te lo lleva.";
  return null;
}

// ── La sucursal que va en cada pedido a la API ────────────────────────────

let sucursalDeLosPedidos: string | null = null;

/** La que manda `pedirPublico` en el encabezado `X-Catalogo-Sucursal`. */
export function sucursalParaLaApi(): string | null {
  return sucursalDeLosPedidos;
}

export function fijarSucursalParaLaApi(id: string | null) {
  sucursalDeLosPedidos = id;
}
