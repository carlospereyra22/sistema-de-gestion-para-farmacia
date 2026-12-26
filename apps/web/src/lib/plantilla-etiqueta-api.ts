import type { PlantillaDeEtiqueta } from "@gestion/contracts";
import { apiFetch as fetch } from "./api-fetch";
import { apiBaseUrl } from "./api";
import { completarBloques, PLANTILLA_INICIAL } from "./plantilla-etiqueta";

// Diseño de la etiqueta de la empresa (SISTEMA-208): el mismo en todas las PC.
async function pedir(
  token: string,
  organizationId: string,
  falla: string,
  plantilla?: PlantillaDeEtiqueta,
): Promise<PlantillaDeEtiqueta> {
  const respuesta = await fetch(
    `${apiBaseUrl}/organizations/${organizationId}/label-template`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(plantilla && { method: "PATCH", body: JSON.stringify(plantilla) }),
    },
  );
  const datos = (await respuesta.json().catch(() => ({}))) as {
    plantilla?: PlantillaDeEtiqueta | null;
    message?: string | string[];
  };
  if (!respuesta.ok)
    throw new Error(
      Array.isArray(datos.message)
        ? datos.message.join(", ")
        : (datos.message ?? falla),
    );
  const guardada = datos.plantilla;
  return guardada
    ? { ...guardada, bloques: completarBloques(guardada.bloques) }
    : PLANTILLA_INICIAL;
}

/** Sin configurar, la etiqueta de siempre. */
export const traerPlantillaDeEtiqueta = (
  token: string,
  organizationId: string,
) => pedir(token, organizationId, "No se pudo traer el diseño de la etiqueta.");

export const guardarPlantillaDeEtiqueta = (
  token: string,
  organizationId: string,
  plantilla: PlantillaDeEtiqueta,
) =>
  pedir(
    token,
    organizationId,
    "No se pudo guardar el diseño de la etiqueta.",
    plantilla,
  );
