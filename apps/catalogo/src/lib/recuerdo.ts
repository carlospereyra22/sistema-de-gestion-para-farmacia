/**
 * Lo último que se vio en cada página del catálogo (SISTEMA-133, de DRO-36
 * de la droguería; pedido del
 * usuario: "me voy a otra página y vuelvo y titila"). Al volver a una página
 * se muestra enseguida lo de la última vez y se actualiza por detrás, sin los
 * esqueletos de carga. Vive en memoria: se pierde al recargar la página.
 *
 * La clave lleva el catálogo y quien está adentro: los precios, la cuenta y
 * los puntos son de cada cliente.
 */
const guardados = new Map<string, unknown>();

/** Clave de una consulta: catálogo, usuario y las partes de la consulta. */
export function claveDeRecuerdo(
  slug: string,
  usuario: string | undefined,
  ...partes: (string | number | boolean | undefined)[]
): string {
  return [slug, usuario ?? "", ...partes.map((p) => String(p ?? ""))].join("|");
}

export function recordar<T>(clave: string, valor: T): void {
  guardados.set(clave, valor);
}

export function recordado<T>(clave: string): T | undefined {
  return guardados.get(clave) as T | undefined;
}
