import {
  ensureDefaultCatalogCategories,
  getCatalogOptions,
  type CatalogOptions,
} from "./api";
import { SinConexionError } from "./api-fetch";

/**
 * Categorías y laboratorios, con las iniciales del rubro ya creadas. Las crea
 * la API la primera vez que alguien que administra el catálogo las pide; antes
 * lo hacía sólo Productos, y quien entraba directo a Categorías en una empresa
 * nueva veía «Todavía no hay categorías» (SISTEMA-194).
 */
export async function opcionesDelRubro(
  token: string,
  organizationId: string,
  /** Quien sólo consulta usa las que ya están. */
  puedeAdministrar: boolean,
): Promise<CatalogOptions> {
  if (puedeAdministrar)
    await ensureDefaultCatalogCategories(token, organizationId).catch(
      (causa: unknown) => {
        // Sin conexión no se preparan (ya están en la copia de la PC): no es un
        // error de lo que se está haciendo (SISTEMA-81).
        if (!(causa instanceof SinConexionError)) throw causa;
      },
    );
  return getCatalogOptions(token, organizationId);
}
