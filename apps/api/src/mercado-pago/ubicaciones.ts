import {
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";

/**
 * Provincias con el nombre exacto que acepta Mercado Pago al crear un local. Las
 * ciudades (en Capital, los barrios) salen de la lista pública de Mercado
 * Libre, que es la misma contra la que valida (comprobado el 10/12/2026).
 */
export const PROVINCIAS = [
  { id: "AR-B", nombre: "Buenos Aires" },
  { id: "AR-C", nombre: "Capital Federal" },
  { id: "AR-K", nombre: "Catamarca" },
  { id: "AR-H", nombre: "Chaco" },
  { id: "AR-U", nombre: "Chubut" },
  { id: "AR-W", nombre: "Corrientes" },
  { id: "AR-X", nombre: "Córdoba" },
  { id: "AR-E", nombre: "Entre Ríos" },
  { id: "AR-P", nombre: "Formosa" },
  { id: "AR-Y", nombre: "Jujuy" },
  { id: "AR-L", nombre: "La Pampa" },
  { id: "AR-F", nombre: "La Rioja" },
  { id: "AR-M", nombre: "Mendoza" },
  { id: "AR-N", nombre: "Misiones" },
  { id: "AR-Q", nombre: "Neuquén" },
  { id: "AR-R", nombre: "Río Negro" },
  { id: "AR-A", nombre: "Salta" },
  { id: "AR-J", nombre: "San Juan" },
  { id: "AR-D", nombre: "San Luis" },
  { id: "AR-Z", nombre: "Santa Cruz" },
  { id: "AR-S", nombre: "Santa Fe" },
  { id: "AR-G", nombre: "Santiago del Estero" },
  { id: "AR-V", nombre: "Tierra del Fuego" },
  { id: "AR-T", nombre: "Tucumán" },
] as const;

/** Dato público que casi no cambia: alcanza con una copia por proceso. */
const guardadas = new Map<string, string[]>();

export async function ciudadesDe(provincia: string): Promise<string[]> {
  const elegida = PROVINCIAS.find(({ nombre }) => nombre === provincia);
  if (!elegida)
    throw new BadRequestException("Elegí una provincia de la lista.");
  const previa = guardadas.get(elegida.id);
  if (previa) return previa;
  try {
    const respuesta = await fetch(
      `https://api.mercadolibre.com/classified_locations/states/${elegida.id}`,
      { redirect: "error", signal: AbortSignal.timeout(8_000) },
    );
    if (!respuesta.ok) throw new Error(String(respuesta.status));
    const datos = (await respuesta.json()) as { cities?: { name?: string }[] };
    const ciudades = (datos.cities ?? [])
      .map(({ name }) => name)
      .filter((nombre): nombre is string => Boolean(nombre))
      .sort((a, b) => a.localeCompare(b, "es"));
    if (!ciudades.length) throw new Error("vacía");
    guardadas.set(elegida.id, ciudades);
    return ciudades;
  } catch {
    throw new ServiceUnavailableException(
      "No se pudo traer la lista de ciudades de Mercado Pago. Volvé a intentarlo.",
    );
  }
}
