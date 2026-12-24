import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl, type MedicineReference } from "./api";
import {
  distinctExternalProducts,
  externalGtin,
  type ExternalProductCandidate,
} from "./external-product";

export type ComplementoDeLaBase = {
  foto?: string;
  /** La ficha de la base de fotos: categoría y marca. Nunca el precio. */
  ficha?: ExternalProductCandidate;
};

/**
 * Lo que le falta a un producto vinculado a la base con precios (SISTEMA-197):
 * la foto y la ficha de la base de perfumería y bebés para el mismo código. El
 * vínculo y el precio salen siempre de la referencia; si esto falla, el
 * producto se carga igual, sin foto.
 */
export async function complementoDeLaBase(
  token: string,
  organizationId: string,
  reference: Pick<MedicineReference, "barcode" | "foto">,
): Promise<ComplementoDeLaBase> {
  const codigo = externalGtin(reference.barcode ?? "");
  if (!codigo) return reference.foto ? { foto: reference.foto } : {};
  const pedir = async <T>(ruta: string): Promise<T | undefined> => {
    try {
      const response = await fetch(
        `${apiBaseUrl}/organizations/${encodeURIComponent(organizationId)}/catalog/${ruta}/barcode/${codigo.replace(/^0/, "")}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      return response.ok ? ((await response.json()) as T) : undefined;
    } catch {
      return undefined;
    }
  };
  const [medicamento, externo] = await Promise.all([
    // Por nombre la referencia viene sin foto; por código ya la trae.
    reference.foto
      ? undefined
      : pedir<{ matches: MedicineReference[] }>("medicine-references"),
    pedir<{ reference: ExternalProductCandidate[] }>("external-products"),
  ]);
  const fichas = distinctExternalProducts(
    (externo?.reference ?? []).filter(
      (item) => externalGtin(item.code) === codigo || item.gtin14 === codigo,
    ),
  );
  // Con fichas que se contradicen no se adivina cuál es.
  const ficha =
    fichas.length === 1 && !fichas[0]!.type_review_reason
      ? fichas[0]
      : undefined;
  const foto =
    reference.foto ??
    medicamento?.matches.find((item) => item.foto)?.foto ??
    ficha?.image?.data_url;
  return { ...(foto ? { foto } : {}), ...(ficha ? { ficha } : {}) };
}

/**
 * Orden de búsqueda de un código (SISTEMA-197): primero la base con precios.
 * La de perfumería y fotos no tiene precio, así que se consulta sólo si el
 * producto no está en la primera o si ésta no contestó.
 */
export async function buscarPrimeroConPrecio(
  /** Dice si el código está en la base con precios. */
  conPrecio: () => Promise<boolean>,
  sinPrecio: () => void,
) {
  if (!(await conPrecio().catch(() => false))) sinPrecio();
}
