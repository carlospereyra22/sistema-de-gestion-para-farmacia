import type { PlazoDeProveedor } from "@gestion/contracts";
import { typedCostMinor } from "../lib/lot-cost";
import { inputMinor } from "./api";
export type ReceiptDebtDraft = {
  enabled: boolean;
  amount?: string;
  dueOn: string;
  /** Desde qué día cuentan los plazos por producto (SISTEMA-204). */
  desde?: string;
  /** Eligió un solo vencimiento para todo, aunque haya plazos por producto. */
  unaFecha?: boolean;
};
type ProveedorConPlazos = {
  accountEnabled?: boolean;
  accountTermDays?: number | null;
  plazos?: PlazoDeProveedor[];
};
const sumarDias = (dia: string, dias: number) =>
  new Date(new Date(`${dia}T00:00:00Z`).getTime() + dias * 86400000)
    .toISOString()
    .slice(0, 10);
export function suggestedDebt(
  supplier?: ProveedorConPlazos,
  now = new Date(),
): ReceiptDebtDraft {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const today = ["year", "month", "day"]
    .map((t) => parts.find((p) => p.type === t)!.value)
    .join("-");
  return {
    enabled: supplier?.accountEnabled ?? false,
    dueOn:
      supplier?.accountTermDays == null
        ? ""
        : sumarDias(today, supplier.accountTermDays),
    ...(supplier?.accountTermDays != null && supplier.plazos?.length
      ? { desde: today }
      : {}),
  };
}
type ProductoConPlazo = {
  id: string;
  laboratory?: { id: string } | null;
  category?: { id: string } | null;
};
/** Días de un producto: el suyo, el del laboratorio, el de la categoría o el habitual. */
export function diasDelProducto(
  proveedor: { accountTermDays: number; plazos: PlazoDeProveedor[] },
  productId: string,
  producto?: ProductoConPlazo,
): number {
  const de = (
    tipo: PlazoDeProveedor["tipo"],
    id: string | undefined,
  ): number | undefined =>
    id
      ? proveedor.plazos.find(
          (p) =>
            p.tipo === tipo && (p.id === id || p.subcategorias?.includes(id)),
        )?.dias
      : undefined;
  return (
    de("PRODUCTO", productId) ??
    de("LABORATORIO", producto?.laboratory?.id) ??
    de("CATEGORIA", producto?.category?.id) ??
    proveedor.accountTermDays
  );
}
export type VencimientoPorPlazo = {
  dueOn: string;
  amountMinor: string;
};
/**
 * La deuda de una recepción separada por el plazo de cada producto
 * (SISTEMA-204). El importe corregido a mano (por ejemplo, con el IVA) se
 * reparte en la misma proporción y los centavos que sobran van al último.
 * `undefined`: un solo vencimiento, como siempre.
 */
export function repartirPorPlazo(
  draft: ReceiptDebtDraft | undefined,
  estimated: string,
  renglones: readonly { productId: string; minor: bigint }[],
  proveedor: ProveedorConPlazos | undefined,
  producto: (id: string) => ProductoConPlazo | undefined,
): VencimientoPorPlazo[] | undefined {
  const { accountTermDays, plazos } = proveedor ?? {};
  if (
    !draft?.enabled ||
    !draft.desde ||
    draft.unaFecha ||
    accountTermDays == null ||
    !plazos?.length
  )
    return undefined;
  let total: bigint;
  try {
    total = BigInt(inputMinor(draft.amount ?? estimated));
  } catch {
    return undefined; // Todavía no hay un importe válido.
  }
  const porDias = new Map<number, bigint>();
  let suma = 0n;
  for (const { productId, minor } of renglones) {
    if (minor <= 0n) continue;
    const dias = diasDelProducto(
      { accountTermDays, plazos },
      productId,
      producto(productId),
    );
    porDias.set(dias, (porDias.get(dias) ?? 0n) + minor);
    suma += minor;
  }
  if (!suma) return undefined;
  const grupos = [...porDias].sort(([a], [b]) => a - b);
  let queda = total;
  return grupos
    .map(([dias, minor], i) => {
      const parte = i === grupos.length - 1 ? queda : (total * minor) / suma;
      queda -= parte;
      return { dueOn: sumarDias(draft.desde!, dias), amountMinor: parte };
    })
    .filter((v) => v.amountMinor > 0n)
    .map((v) => ({ ...v, amountMinor: v.amountMinor.toString() }));
}
export function receiptDebtBody(
  draft: ReceiptDebtDraft | undefined,
  estimated: string,
  reparto?: VencimientoPorPlazo[],
) {
  return draft?.enabled
    ? {
        amountMinor: inputMinor(draft.amount ?? estimated),
        dueOn: reparto?.[0]?.dueOn ?? (draft.dueOn || null),
        ...(reparto && reparto.length > 1 ? { dues: reparto } : {}),
      }
    : undefined;
}
/** Centavos como los escribe el campo del importe: 1350000 → "13500,00". */
export const minorComoTexto = (minor: bigint) =>
  `${minor / 100n},${String(minor % 100n).padStart(2, "0")}`;
/** Lo que cuesta un ingreso de Inventario; 0 mientras falta un dato (SISTEMA-211). */
export function importeDeIngreso(cantidad: string, costo: string): bigint {
  const unidades = Number(cantidad);
  if (!Number.isSafeInteger(unidades) || unidades <= 0) return 0n;
  try {
    return BigInt(unidades) * BigInt(typedCostMinor(costo));
  } catch {
    return 0n;
  }
}
