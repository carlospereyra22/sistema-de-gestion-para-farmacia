import type {
  MedicineCatalogBarcode,
  MedicineCatalogItem,
} from "@prisma/client";
import {
  concentrationFromText,
  parsePriceMinor,
  type MedicineReference,
} from "./medicine-reference.service";
import { snapshotKey } from "./medicine-reference-snapshot";

// Reglas puras de la base de medicamentos (SISTEMA-26). Ver
// docs/MEDICINE_CATALOG.md.

export type CatalogPriceSource =
  "official" | "preciosderemedios" | "alfabeta" | "listas";

export type CatalogItemForRefresh = Pick<
  MedicineCatalogItem,
  | "id"
  | "externalKey"
  | "name"
  | "presentation"
  | "laboratory"
  | "priceSource"
  | "priceMinor"
  | "referenceUrl"
  | "sourceRowKey"
  | "troquel"
  | "officialDelisted"
> & {
  barcodes: Pick<MedicineCatalogBarcode, "barcode">[];
  priceUpdatedAt?: Date | null;
  /** Precio de más del doble que informó una lista, por confirmar. */
  salto?: bigint;
};

export type CatalogPriceUpdate = {
  id: string;
  priceMinor: string;
  priceSource: string;
  referenceUrl: string | null;
  sourceRowKey: string;
  troquel: string;
  officialDelisted: boolean;
};

export type OfficialCatalogRow = {
  key: string | null;
  name: string;
  presentation: string;
  barcodes: string[];
  troquel: string;
  priceMinor: number | null;
  delisted: boolean;
};

export type SourceRow = {
  /** Título de la página leída, si lo tiene. */
  nombre?: string;
  rowKey: string;
  laboratory: string;
  priceMinor: number | null;
  /** Comienzo del día en que se publicó el precio, si la página lo dice. */
  publicado?: Date | null;
};

/** "03/12/26", como lo escribe AlfaBeta, al comienzo de ese día en Argentina. */
export function diaPublicado(valor: string | null): Date | null {
  const partes = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(valor?.trim() ?? "");
  if (!partes) return null;
  const fecha = new Date(`20${partes[3]}-${partes[2]}-${partes[1]}T03:00:00Z`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

// Una fila de precio más allá de esto respecto del anterior suele ser otro
// envase: no se aplica y queda para revisar.
const MIN_PRICE_RATIO = 0.5;
const MAX_PRICE_RATIO = 2;
/** Menos de un peso es redondeo entre fuentes. */
const REDONDEO_MINOR = 100;

const ALIAS_BLOCKED = new Set(["duda", "distinto"]);

// 'ACALIX A.P.' y 'ACALIX AP' dan lo mismo.
export function compactKey(value: string): string {
  return snapshotKey(value).replace(/[^a-z0-9]/g, "");
}

function plainCode(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/^0+/, "");
}

function text(value: unknown): string {
  return String(value ?? "").trim();
}

// Todas las filas del padrón, también las dadas de baja o con un código
// inválido: `officialReferences` las descarta, pero acá hacen falta.
export function officialCatalogRows(payload: unknown[]): OfficialCatalogRow[] {
  const rows: OfficialCatalogRow[] = [];
  for (const value of payload) {
    if (!value || typeof value !== "object") continue;
    const item = value as Record<string, unknown>;
    const clave = text(item.CLAVE);
    rows.push({
      key: clave ? `ab-${clave}` : null,
      name: text(item.NOMBRE),
      presentation: text(item.PRESENTACION),
      barcodes: [item.C_BARRA, item.GTIN1].map(plainCode).filter(Boolean),
      troquel: text(item.TROQUEL),
      priceMinor: parsePriceMinor(item.PRECIO),
      delisted: String(item.BAJA) === "1",
    });
  }
  return rows;
}

/**
 * Filas del padrón que la base todavía no tiene (SISTEMA-165): vigentes, con
 * precio, y sin coincidencia por CLAVE ni por código.
 */
export function medicamentosNuevos(
  items: Pick<CatalogItemForRefresh, "externalKey" | "barcodes">[],
  payload: unknown[],
) {
  const claves = new Set(items.map((item) => item.externalKey));
  const codigos = new Set(
    items.flatMap((item) => item.barcodes.map((b) => plainCode(b.barcode))),
  );
  return payload.flatMap((valor) => {
    const [fila] = officialCatalogRows([valor]);
    if (!fila?.key || !fila.name || !fila.presentation || fila.delisted)
      return [];
    const item = valor as Record<string, unknown>;
    if (
      String(item.VIGENCIA) === "0" ||
      !fila.priceMinor ||
      fila.priceMinor <= 0 ||
      claves.has(fila.key) ||
      fila.barcodes.some((codigo) => codigos.has(codigo))
    )
      return [];
    claves.add(fila.key);
    for (const codigo of fila.barcodes) codigos.add(codigo);
    return [
      {
        kind: "product" as const,
        externalKey: fila.key,
        name: fila.name,
        presentation: fila.presentation,
        activeIngredient: text(item.DROGA),
        laboratory: text(item.LABORATORIO),
        pharmaceuticalForm: text(item.FORMA),
        saleCondition: text(item.TIPO_DE_VENTA),
        troquel: fila.troquel,
        priceSource: "official",
        priceMinor: fila.priceMinor,
        referenceUrl: null,
        sourceRow: "",
        officialDelisted: false,
        laboratoryMismatch: null,
        barcodes: [item.C_BARRA, item.GTIN1]
          .map(text)
          .filter((codigo) => plainCode(codigo)),
      },
    ];
  });
}

export type OfficialPlan = {
  updates: CatalogPriceUpdate[];
  delisted: string[];
};

// Orden del cruce: CLAVE, código de barras y, solo para lo que ya viene del
// padrón, nombre y presentación exactos. Lo dado de baja sigue publicado con
// precio en la web oficial: lo toma y conserva la marca. Sin precio, solo se
// marca y sigue con la fuente que tenga.
export function planOfficialUpdates(
  items: CatalogItemForRefresh[],
  rows: OfficialCatalogRow[],
): OfficialPlan {
  const byKey = new Map<string, OfficialCatalogRow>();
  const byCode = new Map<string, OfficialCatalogRow>();
  const byName = new Map<string, OfficialCatalogRow[]>();
  for (const row of rows) {
    if (row.key) byKey.set(row.key, row);
    if (row.delisted) continue;
    for (const code of row.barcodes)
      if (!byCode.has(code)) byCode.set(code, row);
    const name = nameKey(row.name, row.presentation);
    byName.set(name, [...(byName.get(name) ?? []), row]);
  }
  const plan: OfficialPlan = { updates: [], delisted: [] };
  for (const item of items) {
    const own = byKey.get(item.externalKey);
    let row = own;
    for (const { barcode } of item.barcodes)
      row ??= byCode.get(plainCode(barcode));
    if (!row && item.priceSource === "official") {
      const named = byName.get(nameKey(item.name, item.presentation)) ?? [];
      if (named.length === 1) row = named[0];
    }
    if (!row?.priceMinor || row.priceMinor <= 0) {
      if (own?.delisted && !item.officialDelisted) plan.delisted.push(item.id);
      continue;
    }
    plan.updates.push({
      id: item.id,
      priceMinor: String(row.priceMinor),
      priceSource: "official",
      referenceUrl: null,
      sourceRowKey: "",
      troquel: row.troquel,
      officialDelisted: row.delisted,
    });
  }
  return plan;
}

/**
 * Nombre y presentación para cruzar fuentes. Conserva el "+" del nombre:
 * "ENARGY GEL" y "ENARGY GEL +" son dos productos con distinto precio.
 */
export function nameKey(name: string, presentation: string) {
  return `${name.split("+").map(compactKey).join("+")}|${compactKey(presentation)}`;
}

// AlfaBeta agrega al final la condición de venta: 'comp.rec.x 14 (VL)'.
export function sinCondicionDeVenta(presentation: string): string {
  return presentation.replace(/\s*\([A-Z]{1,4}\)\s*$/, "");
}
export function alfaBetaRowKey(presentation: string): string {
  return compactKey(sinCondicionDeVenta(presentation));
}

/**
 * La ficha de la base de una presentación elegida en AlfaBeta (SISTEMA-176).
 * Nombre y presentación tienen que ser iguales, y también laboratorio y droga.
 * Sólo se admite que falte uno de estos dos en la base (FEB no informa el
 * laboratorio) o que la droga sea la misma escrita más corta: de una
 * combinación, el padrón anota un solo componente. Ante la duda, ninguna.
 */
export function fichaDeAlfaBeta<
  T extends Pick<
    MedicineCatalogItem,
    "name" | "presentation" | "laboratory" | "activeIngredient"
  >,
>(
  fila: {
    name: string;
    presentation: string;
    laboratory: string;
    activeIngredient: string;
  },
  fichas: T[],
): T | undefined {
  const clave = (name: string, presentation: string) =>
    nameKey(name, sinCondicionDeVenta(presentation));
  const propia = clave(fila.name, fila.presentation);
  const laboratorio = compactKey(fila.laboratory);
  const droga = compactKey(fila.activeIngredient);
  const combinada = fila.activeIngredient.includes("+");
  const iguales = fichas.filter((ficha) => {
    if (clave(ficha.name, ficha.presentation) !== propia) return false;
    const suLaboratorio = compactKey(ficha.laboratory);
    const suDroga = compactKey(ficha.activeIngredient);
    if (laboratorio && suLaboratorio === laboratorio)
      return (
        suDroga === droga || !suDroga || combinada || droga.startsWith(suDroga)
      );
    return !suLaboratorio && droga !== "" && suDroga === droga;
  });
  return iguales.length === 1 ? iguales[0] : undefined;
}

export type RowDecision =
  | { kind: "price"; priceMinor: bigint }
  | { kind: "missing" }
  | { kind: "review"; reason: string };

// Decide el precio de un producto entre las filas leídas de su link.
export function decideSourceRow(
  item: Pick<
    CatalogItemForRefresh,
    "sourceRowKey" | "laboratory" | "priceMinor" | "priceUpdatedAt" | "salto"
  >,
  rows: SourceRow[],
  aliases: Map<string, string>,
): RowDecision {
  const propias = rows.filter(
    (row) =>
      row.rowKey === item.sourceRowKey &&
      row.priceMinor !== null &&
      row.priceMinor > 0 &&
      !ALIAS_BLOCKED.has(
        aliases.get(aliasKey(item.laboratory, row.laboratory)) ?? "",
      ),
  );
  const prices = new Set(propias.map((row) => row.priceMinor as number));
  if (prices.size !== 1) return { kind: "missing" };
  const [price] = [...prices] as [number];
  const ratio = price / Number(item.priceMinor);
  // Un precio que no se publicaba hace mucho sube varias veces de una. Es
  // cierto si se publicó después del nuestro o si una lista informa el mismo
  // (SISTEMA-176).
  const subaCierta =
    ratio > 1 &&
    (propias.some(
      ({ publicado }) =>
        publicado && item.priceUpdatedAt && publicado > item.priceUpdatedAt,
    ) ||
      (item.salto !== undefined &&
        Math.abs(price - Number(item.salto)) <= REDONDEO_MINOR));
  if (!subaCierta && (ratio < MIN_PRICE_RATIO || ratio > MAX_PRICE_RATIO))
    return {
      kind: "review",
      reason: `AlfaBeta informa ${(price / 100).toFixed(2)} y es muy distinto al precio anterior.`,
    };
  return { kind: "price", priceMinor: BigInt(price) };
}

export function aliasKey(catalogName: string, sourceName: string) {
  return `${catalogName}|${sourceName}`;
}

type ItemForReference = Pick<
  MedicineCatalogItem,
  | "name"
  | "presentation"
  | "laboratory"
  | "activeIngredient"
  | "pharmaceuticalForm"
  | "saleCondition"
  | "troquel"
  | "priceSource"
  | "priceMinor"
  | "referenceUrl"
  | "officialDelisted"
  | "laboratoryMismatch"
  | "priceUpdatedAt"
>;

export function referenceFromCatalog(
  item: ItemForReference,
  barcode: string,
): MedicineReference {
  return {
    source: item.priceSource as CatalogPriceSource,
    name: item.name,
    presentation: item.presentation,
    laboratory: item.laboratory,
    activeIngredient: item.activeIngredient,
    barcode,
    troquel: item.troquel,
    priceMinor: Number(item.priceMinor),
    pamiPriceMinor: null,
    updatedAt: item.priceUpdatedAt.toISOString(),
    saleType: item.saleCondition,
    pharmaceuticalForm: item.pharmaceuticalForm,
    concentration: concentrationFromText(item.presentation, item.name),
    ...(item.saleCondition
      ? { prescriptionRequired: /receta/i.test(item.saleCondition) }
      : {}),
    referenceUrl: item.referenceUrl,
    officialDelisted: item.officialDelisted,
    laboratoryMismatch: item.laboratoryMismatch,
  };
}

export function catalogSearchText(item: {
  name: string;
  presentation: string;
  laboratory: string;
  activeIngredient: string;
}) {
  return snapshotKey(
    [item.name, item.presentation, item.laboratory, item.activeIngredient].join(
      " ",
    ),
  );
}

// Palabras de una búsqueda; un producto debe contenerlas todas.
export function catalogSearchWords(query: string): string[] {
  return snapshotKey(query)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2);
}
