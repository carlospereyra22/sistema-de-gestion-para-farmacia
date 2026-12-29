import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl } from "./api";

/** Lo que dice el nombre de un medicamento (SISTEMA-221). */
export type MedicamentoDelNombre = {
  activeIngredient: string;
  concentration: string;
  pharmaceuticalForm: string;
};

/**
 * Si hace falta preguntar qué medicamento es: el producto no está marcado y
 * nadie tocó «Es medicamento», o está marcado y le falta la droga.
 */
export function convieneLeerElNombre(ficha: {
  nombre: string;
  esMedicamento: boolean;
  droga: string;
  /** Se eligió a mano si es medicamento o no. */
  elegidoAMano: boolean;
  /** Ya tiene un medicamento de la base. */
  vinculado: boolean;
}): boolean {
  if (ficha.vinculado) return false;
  if (ficha.nombre.trim().length < 6) return false;
  return ficha.esMedicamento ? !ficha.droga.trim() : !ficha.elegidoAMano;
}

/**
 * Al crear: si no se tocó nada que lo diga, se manda sin decir y el servidor lo
 * lee del nombre. «No lleva lote» o «no vence» es decir que no lo es.
 */
export function nadieDijoSiEsMedicamento(ficha: {
  conMedicamentos: boolean;
  esMedicamento: boolean;
  elegidoAMano: boolean;
  sinLote: boolean;
  sinVencimiento: boolean;
}): boolean {
  return (
    ficha.conMedicamentos &&
    !ficha.esMedicamento &&
    !ficha.elegidoAMano &&
    !ficha.sinLote &&
    !ficha.sinVencimiento
  );
}

/** Null si el nombre no lo dice o no se pudo consultar: la ficha queda como está. */
export async function leerMedicamentoDelNombre(
  token: string,
  organizationId: string,
  nombre: string,
  productoId: string | undefined,
  signal: AbortSignal,
): Promise<MedicamentoDelNombre | null> {
  try {
    const search = new URLSearchParams({ q: nombre.trim().slice(0, 200) });
    if (productoId) search.set("productoId", productoId);
    const response = await fetch(
      `${apiBaseUrl}/organizations/${organizationId}/catalog/medicine-references/por-nombre?${search.toString()}`,
      { headers: { Authorization: `Bearer ${token}` }, signal },
    );
    if (!response.ok) return null;
    return (
      ((await response.json()) as { medicamento: MedicamentoDelNombre | null })
        .medicamento ?? null
    );
  } catch {
    return null;
  }
}
