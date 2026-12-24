import type { EntreEmpresas } from "@gestion/contracts";

import type { Transfer } from "./api";
import { nombreDelLote } from "./lote-interno";

/** Con qué se recuerdan las empresas a las que se puede mandar. */
export const CLAVE_DE_DESTINOS = ["transferencias.destinos"] as const;

const conSucursal = ({ empresa, sucursal }: EntreEmpresas["origen"]) =>
  [empresa, sucursal].filter(Boolean).join(" · ");

/** De dónde sale y a dónde va: con la empresa si no es la misma. */
export function puntas(
  transfer: Pick<
    Transfer,
    "sourceBranchId" | "destinationBranchId" | "entreEmpresas"
  >,
  nombreDeSucursal: (id: string) => string | undefined,
): { origen: string; destino: string } {
  const { entreEmpresas } = transfer;
  return entreEmpresas
    ? {
        origen: conSucursal(entreEmpresas.origen),
        destino: conSucursal(entreEmpresas.destino),
      }
    : {
        origen: nombreDeSucursal(transfer.sourceBranchId) ?? "Origen",
        destino: nombreDeSucursal(transfer.destinationBranchId) ?? "Destino",
      };
}

/**
 * La otra punta: a quién se le manda o quién la manda. La sucursal en la que se
 * trabaja ya se sabe cuál es.
 */
export function conQuien(
  transfer: Pick<
    Transfer,
    "sourceBranchId" | "destinationBranchId" | "entreEmpresas"
  >,
  branchId: string,
  nombreDeSucursal: (id: string) => string | undefined,
): { sale: boolean; nombre: string; sucursal: string } {
  const { entreEmpresas, sourceBranchId, destinationBranchId } = transfer;
  const sale = sourceBranchId === branchId;
  if (entreEmpresas) {
    const { empresa, sucursal } = sale
      ? entreEmpresas.destino
      : entreEmpresas.origen;
    return { sale, nombre: empresa, sucursal };
  }
  const otra = nombreDeSucursal(sale ? destinationBranchId : sourceBranchId);
  return { sale, nombre: otra ?? "Otra sucursal", sucursal: "" };
}

/** Qué falta para terminarla, dicho para quien la mira. */
export function loQueFalta(
  { status }: Pick<Transfer, "status">,
  sale: boolean,
): string {
  if (status === "PREPARED")
    return sale ? "Falta despacharla" : "Todavía no salió";
  if (status === "IN_TRANSIT")
    return sale ? "Falta que la reciban" : "Lista para recibir";
  return "";
}

/** Ni recibida ni cancelada. */
export const sinTerminar = ({ status }: Pick<Transfer, "status">) =>
  status !== "RECEIVED" && status !== "CANCELLED";

/** Sin terminar primero; adentro de cada grupo, como venían. */
export const sinTerminarPrimero = <T extends Pick<Transfer, "status">>(
  transfers: readonly T[],
): T[] => [
  ...transfers.filter(sinTerminar),
  ...transfers.filter((transfer) => !sinTerminar(transfer)),
];

export const unidadesEnviadas = ({ items }: Pick<Transfer, "items">) =>
  items.reduce((suma, { quantity }) => suma + quantity, 0);

/** "1 unidad", "1.250 unidades". */
export const enUnidades = (cantidad: number) =>
  `${cantidad.toLocaleString("es-AR")} ${cantidad === 1 ? "unidad" : "unidades"}`;

/**
 * Lo que puede hacer esta sucursal con la transferencia. Cancelar, sólo quien
 * envía y mientras no se recibió; lo hecho sin conexión, cuando ya se envió.
 */
export function accionesDe(
  transfer: Transfer,
  branchId: string,
): { avanzar: "Despachar" | "Recibir" | null; cancelar: boolean } {
  const { status, sourceBranchId, destinationBranchId, porEnviar } = transfer;
  const sale = sourceBranchId === branchId;
  return {
    avanzar:
      status === "PREPARED" && sale
        ? "Despachar"
        : status === "IN_TRANSIT" && destinationBranchId === branchId
          ? "Recibir"
          : null,
    cancelar:
      sale && !porEnviar && (status === "PREPARED" || status === "IN_TRANSIT"),
  };
}

/** Queda algo por hacer: despacharla, recibirla o cancelarla. */
export const estaPendiente = ({ status }: Pick<Transfer, "status">) =>
  status === "PREPARED" || status === "IN_TRANSIT";

/** Cuántos productos lleva: el que va en dos lotes es uno. */
export const productosDistintos = ({ items }: Pick<Transfer, "items">) =>
  new Set(items.map(({ productId }) => productId)).size;

const alfabetico = new Intl.Collator("es", { numeric: true });

/**
 * Lo que lleva, por nombre y por lote. El servidor no guarda en qué orden se
 * cargó: sin esto cambiaba de lugar al despacharla.
 */
export const enOrden = (
  { items }: Pick<Transfer, "items">,
  nombreDe: (item: Transfer["items"][number]) => string = ({ productName }) =>
    productName ?? "",
) =>
  [...items].sort(
    (a, b) =>
      alfabetico.compare(nombreDe(a), nombreDe(b)) ||
      alfabetico.compare(a.lotNumber ?? "", b.lotNumber ?? ""),
  );

/** "Ibuprofeno 600 · Lote A1"; sin el lote, si no se conoce. */
export const productoYLote = (item: Transfer["items"][number]) =>
  [
    item.productName ?? "Producto del catálogo",
    item.lotNumber ? nombreDelLote(item.lotNumber) : "",
  ]
    .filter(Boolean)
    .join(" · ");
