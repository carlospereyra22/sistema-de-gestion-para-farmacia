import { ALICUOTAS_IVA, type AlicuotaIva } from "@gestion/fiscal";

/**
 * Concepto a mano guardado en este navegador (SISTEMA-207): recuerda también si
 * es un servicio y su IVA, para no elegirlos cada vez.
 */
export type ConceptoGuardado = {
  description: string;
  isService: boolean;
  vatRate: AlicuotaIva;
};

/** Un concepto a mano, si no se elige otra cosa. */
export const CONCEPTO_COMUN = {
  isService: false,
  vatRate: "IVA_21",
} as const satisfies Omit<ConceptoGuardado, "description">;

export function conceptDescription(value: string): string | undefined {
  const text = value.trim();
  return text.length >= 3 &&
    text.length <= 160 &&
    ![...text].some((char) => char.charCodeAt(0) < 32)
    ? text
    : undefined;
}

export function filterConcepts(items: ConceptoGuardado[], query: string) {
  const normalize = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es-AR");
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  return items.filter((item) =>
    words.every((word) => normalize(item.description).includes(word)),
  );
}

export function conceptStorageKey(organizationId: string, userKey: string) {
  return `gestion:concept-descriptions:v1:${JSON.stringify([organizationId, userKey])}`;
}

/** Los guardados antes de esto son sólo la descripción. */
function conceptoLeido(valor: unknown): ConceptoGuardado {
  const {
    description,
    isService,
    vatRate = CONCEPTO_COMUN.vatRate,
  } = (
    typeof valor === "string" ? { description: valor } : (valor ?? {})
  ) as Partial<ConceptoGuardado>;
  const texto =
    typeof description === "string"
      ? conceptDescription(description)
      : undefined;
  if (!texto || !ALICUOTAS_IVA.includes(vatRate))
    throw new Error("No se pudieron leer las descripciones guardadas.");
  return { description: texto, isService: isService === true, vatRate };
}

const clave = ({ description }: ConceptoGuardado) =>
  description.toLocaleLowerCase("es-AR");

export function readConcepts(
  storage: Pick<Storage, "getItem">,
  key: string,
): ConceptoGuardado[] {
  const raw = storage.getItem(key);
  if (!raw) return [];
  const values: unknown = JSON.parse(raw);
  if (!Array.isArray(values))
    throw new Error("No se pudieron leer las descripciones guardadas.");
  return [
    ...new Map(
      values.map(conceptoLeido).map((concepto) => [clave(concepto), concepto]),
    ).values(),
  ];
}

/** Guarda el concepto; si ya estaba, le pone lo que se eligió ahora. */
export function saveConcept(
  storage: Pick<Storage, "getItem" | "setItem">,
  key: string,
  concepto: ConceptoGuardado,
) {
  const description = conceptDescription(concepto.description);
  if (!description)
    throw new Error(
      "Usá una descripción de 3 a 160 caracteres, sin saltos de línea.",
    );
  const current = readConcepts(storage, key);
  const anterior = current.find(
    (item) => clave(item) === clave({ ...concepto, description }),
  );
  const nuevo: ConceptoGuardado = {
    description: anterior?.description ?? description,
    isService: concepto.isService,
    vatRate: concepto.vatRate,
  };
  const next = [...current.filter((item) => item !== anterior), nuevo].sort(
    (a, b) => a.description.localeCompare(b.description, "es-AR"),
  );
  storage.setItem(key, JSON.stringify(next));
  return next;
}
