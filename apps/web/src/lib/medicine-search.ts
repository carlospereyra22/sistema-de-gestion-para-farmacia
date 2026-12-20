import type {
  AlfaBetaDetail,
  AlfaBetaMatch,
  FuenteDeBusqueda,
  MedicineReference,
} from "./api";

export const medicineSources = {
  alfabeta: "AlfaBeta",
  official: "Vademécum nacional",
  preciosderemedios: "Precios de Remedios",
  listas: "SIAFAR / IOMA / FEB",
} satisfies Record<MedicineReference["source"], string>;

/** Fuente del buscador de Inicio: las de referencia, AlfaBeta o nuestra base en la PC. */
export type FuenteDelBuscador = FuenteDeBusqueda | "pc";

export const fuentesDelBuscador: { value: FuenteDelBuscador; label: string }[] =
  [
    { value: "alfabeta", label: "AlfaBeta · Principal" },
    { value: "feb", label: "FEB · Precio de lista" },
    { value: "official", label: "Vademécum nacional" },
    { value: "pc", label: "Nuestra base · en la PC" },
  ];

/** De dónde salió el resultado, para mostrar. */
export function nombreDeFuente(reference: MedicineReference) {
  return reference.febPriceMinor === undefined
    ? medicineSources[reference.source]
    : "FEB · Precio de lista";
}

/** Como lo publica FEB: su precio de lista, que no trae fecha. */
export function comoLoPublicaFeb(
  reference: MedicineReference,
): MedicineReference {
  return reference.febPriceMinor === undefined
    ? reference
    : { ...reference, priceMinor: reference.febPriceMinor, updatedAt: null };
}

/**
 * Texto bajo el precio al elegir un medicamento buscado en FEB: si su lista
 * difiere de nuestra base, se informa. Un peso es redondeo: el padrón corta los
 * centavos y FEB redondea.
 */
export function detalleDeFeb(reference: MedicineReference) {
  const { febPriceMinor, priceMinor } = reference;
  if (febPriceMinor === undefined) return undefined;
  return priceMinor !== null && Math.abs(priceMinor - febPriceMinor) <= 100
    ? "FEB · Precio de lista"
    : `Nuestra base · FEB: ${referenceMoney(febPriceMinor)}`;
}

/**
 * Lo que se vincula al elegir una presentación en AlfaBeta: su ficha de nuestra
 * base y, sólo si no la tenemos, la de AlfaBeta (SISTEMA-176).
 */
export function referenciaDeAlfaBeta(
  { laboratory }: Pick<AlfaBetaMatch, "laboratory">,
  name: string,
  fila: AlfaBetaDetail["presentations"][number],
): MedicineReference {
  return (
    fila.ficha ?? {
      source: "alfabeta",
      name,
      presentation: fila.presentation,
      laboratory,
      priceMinor: fila.priceMinor,
      updatedAt: fila.updatedAt,
      barcode: "",
      activeIngredient: "",
      troquel: "",
      pamiPriceMinor: null,
      saleType: "",
    }
  );
}

export function groupMedicines(references: MedicineReference[]) {
  const groups = new Map<
    string,
    { name: string; laboratory: string; items: MedicineReference[] }
  >();
  for (const reference of references) {
    const key = JSON.stringify([
      reference.source,
      reference.name,
      reference.laboratory,
    ]);
    const group = groups.get(key) ?? {
      name: reference.name,
      laboratory: reference.laboratory,
      items: [],
    };
    group.items.push(reference);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([id, group]) => ({ id, ...group }));
}

export function referenceMoney(value: number | null) {
  return value === null
    ? "Precio no informado"
    : new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
      }).format(value / 100);
}
