import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl } from "./api";

/** Las mismas que acepta la API, contando la principal (SISTEMA-184). */
export const FOTOS_MAXIMAS = 8;
export const PRINCIPAL = "principal";

/** Con id ya está guardada; sin id es nueva. La primera es la principal. */
export type Foto = { id?: string; dataUrl: string };

/** Lo elegido en el cuadro de fotos. */
export type FotosElegidas = {
  lista: Foto[];
  /** False sin conexión: se vio y se cambia sólo la principal. */
  todas: boolean;
};

export function moverFoto(fotos: readonly Foto[], de: number, a: number) {
  const orden = [...fotos];
  const [foto] = orden.splice(de, 1);
  if (foto) orden.splice(Math.max(0, Math.min(a, orden.length)), 0, foto);
  return orden;
}

export const mismasFotos = (a: readonly Foto[], b: readonly Foto[]) =>
  a.length === b.length && a.every((foto, i) => foto === b[i]);

const ruta = (organizationId: string, productId: string) =>
  `${apiBaseUrl}/organizations/${organizationId}/catalog/products/${productId}/fotos`;

export async function getFotos(
  token: string,
  organizationId: string,
  productId: string,
): Promise<Foto[]> {
  const respuesta = await fetch(ruta(organizationId, productId), {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!respuesta.ok) throw new Error("No se pudieron cargar las fotos.");
  return (await respuesta.json()) as Foto[];
}

/** Deja exactamente estas fotos, en este orden. */
export async function guardarFotos(
  token: string,
  organizationId: string,
  productId: string,
  fotos: readonly Foto[],
): Promise<void> {
  const respuesta = await fetch(ruta(organizationId, productId), {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fotos: fotos.map(({ id, dataUrl }) =>
        id ? { id } : { imageDataUrl: dataUrl },
      ),
    }),
  });
  if (respuesta.ok) return;
  const cuerpo = (await respuesta.json().catch(() => undefined)) as
    { message?: unknown } | undefined;
  throw new Error(
    typeof cuerpo?.message === "string"
      ? cuerpo.message
      : "No se pudieron guardar las fotos.",
  );
}
