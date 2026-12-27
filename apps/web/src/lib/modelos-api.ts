import { apiFetch as fetch, SinConexionError } from "./api-fetch";
import type { AlicuotaIva } from "@gestion/fiscal";
import { apiBaseUrl, type PropuestaDeCodigo } from "./api";
import { guardarFotos, type Foto } from "./fotos-del-producto";
import {
  fotosDe,
  type BorradorDeModelo,
  type CombinacionNueva,
  type Modelo,
} from "./modelos";

/** Modelos con talles y colores (SISTEMA-184). */
type Ingreso = {
  branchId: string;
  unitCostMinor?: number;
  generarCodigos: boolean;
};
export type AltaDeModelo = Ingreso & {
  /** Lo propone la PC: reintentar no carga dos veces. */
  id: string;
  nombre: string;
  categoryId?: string;
  laboratoryId?: string;
  priceMinor: number;
  manualCostMinor?: number;
  vatRate?: AlicuotaIva;
  saleUnit: "BOX" | "UNIT";
  /** La que ve el cliente en el catálogo online (SISTEMA-204). */
  descripcionCatalogo?: string;
  imageDataUrl?: string;
  combinaciones: CombinacionNueva[];
};
export type EdicionDeModelo = Ingreso & {
  nombre?: string;
  categoryId?: string | null;
  laboratoryId?: string | null;
  cambios: { productId: string; priceMinor?: number; barcode?: string }[];
  nuevas: CombinacionNueva[];
};
type Guardado = {
  id: string;
  productos: { id: string; talle: string | null; color: string | null }[];
};

async function pedir<T>(
  token: string,
  organizationId: string,
  ruta: string,
  fallback: string,
  opciones: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(
      `${apiBaseUrl}/organizations/${organizationId}/catalog/modelos${ruta}`,
      {
        method: opciones.method ?? "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(opciones.body === undefined
            ? {}
            : { "Content-Type": "application/json" }),
        },
        body:
          opciones.body === undefined
            ? undefined
            : JSON.stringify(opciones.body),
        signal: opciones.signal,
      },
    );
  } catch (causa) {
    if (causa instanceof SinConexionError)
      throw new Error(
        "Los talles y colores se cargan con conexión. Probá de nuevo cuando vuelva internet.",
      );
    throw causa;
  }
  const cuerpo: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const mensaje =
      cuerpo && typeof cuerpo === "object" && "message" in cuerpo
        ? cuerpo.message
        : undefined;
    throw new Error(
      Array.isArray(mensaje)
        ? mensaje.join(", ")
        : typeof mensaje === "string"
          ? mensaje
          : fallback,
    );
  }
  return cuerpo as T;
}

export const getModelo = (
  token: string,
  organizationId: string,
  id: string,
  branchId: string,
  signal?: AbortSignal,
) =>
  pedir<Modelo>(
    token,
    organizationId,
    `/${id}?${new URLSearchParams({ branchId })}`,
    "No se pudieron cargar los talles y colores.",
    { signal },
  );

/** Códigos internos para ver antes de guardar: no escribe nada. */
export const pedirCodigosInternos = (
  token: string,
  organizationId: string,
  cantidad: number,
  signal: AbortSignal,
) =>
  pedir<PropuestaDeCodigo[]>(
    token,
    organizationId,
    "/codigos",
    "No se pudieron crear los códigos internos.",
    { method: "POST", body: { cantidad }, signal },
  );

export const crearModelo = (
  token: string,
  organizationId: string,
  body: AltaDeModelo,
) =>
  pedir<Guardado>(
    token,
    organizationId,
    "",
    "No se pudieron guardar los talles y colores.",
    { method: "POST", body },
  );

/**
 * Las fotos propias van después del alta y de a una: todas juntas pasan el
 * tamaño que acepta el servidor. Devuelve cuántas no se pudieron subir.
 */
export async function subirFotos(
  token: string,
  organizationId: string,
  productos: Guardado["productos"],
  borrador: BorradorDeModelo,
  /** Las del producto: la principal ya fue con el alta. */
  comunes: readonly Foto[] = [],
): Promise<number> {
  const pendientes = productos.flatMap(({ id, talle, color }) => {
    const propias = fotosDe(borrador, {
      talle: talle ?? "",
      color: color ?? "",
    });
    const fotos = propias.length ? propias : comunes.length > 1 ? comunes : [];
    return fotos.length ? [{ id, fotos }] : [];
  });
  let fallaron = 0;
  const subir = async () => {
    for (let p = pendientes.shift(); p; p = pendientes.shift())
      await guardarFotos(token, organizationId, p.id, p.fotos).catch(
        () => fallaron++,
      );
  };
  await Promise.all([subir(), subir(), subir()]);
  return fallaron;
}

export const avisoDeFotos = (fallaron: number) =>
  `Se guardó, pero ${fallaron === 1 ? "las fotos de un producto no se subieron" : `las fotos de ${fallaron} productos no se subieron`}. Cargalas desde Productos.`;

export const editarModelo = (
  token: string,
  organizationId: string,
  id: string,
  body: EdicionDeModelo,
) =>
  pedir<Guardado>(
    token,
    organizationId,
    `/${id}`,
    "No se pudieron guardar los talles y colores.",
    { method: "PUT", body },
  );
