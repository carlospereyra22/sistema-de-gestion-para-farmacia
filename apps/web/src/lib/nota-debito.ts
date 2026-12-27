import type { NotaDebito, NotasDebitoVenta } from "@gestion/contracts";
import { nombreCortoDelTipo } from "@gestion/fiscal";
import type { Sale } from "./api";
import { numeroDeComprobante } from "./puntos-de-venta";

// Notas de débito de una venta (SISTEMA-207): lo que se le suma después.
// El servidor decide si se puede y los importes; esto sólo lo pone en palabras.

const MEDIOS = [
  { value: "CASH", label: "Efectivo" },
  { value: "CARD", label: "Tarjeta" },
  { value: "TRANSFER", label: "Transferencia" },
] as const;

export type MedioDeNotaDebito = (typeof MEDIOS)[number]["value"] | "ACCOUNT";

/** Con qué se cobra; la cuenta corriente, si el cliente la tiene habilitada. */
export const mediosDeNotaDebito = (
  cuentaCorriente: boolean,
): { value: MedioDeNotaDebito; label: string }[] => [
  ...MEDIOS,
  ...(cuentaCorriente
    ? [{ value: "ACCOUNT" as const, label: "Cuenta corriente" }]
    : []),
];

export const medioDeNotaDebito = (method: string) =>
  mediosDeNotaDebito(true).find(({ value }) => value === method)?.label ??
  "Otro";

const codigo = (saleId: string) => saleId.slice(0, 8).toUpperCase();

/** A qué se suma: «Fact. B 00003-00000128» o, sin factura, «venta 10F20575». */
export const aQueSeSuma = ({
  saleId,
  factura,
}: NonNullable<Sale["notaDeDebitoDe"]>) => factura ?? `venta ${codigo(saleId)}`;

/**
 * «ND B 00003-00000012»; sin número hasta que ARCA la autoriza. La interna se
 * nombra con su código, como cualquier comprobante interno.
 */
export function tituloDeNotaDebito({ saleId, fiscal }: NotaDebito) {
  if (!fiscal) return `Nota de débito ${codigo(saleId)}`;
  const tipo = nombreCortoDelTipo(fiscal.voucherType);
  // El número reservado puede cambiar si ARCA la rechaza.
  return fiscal.number && fiscal.status === "AUTHORIZED"
    ? `${tipo} ${numeroDeComprobante(fiscal.point, fiscal.number)}`
    : `${tipo} · sin número`;
}

export function estadoDeNotaDebito({ cancelled, fiscal }: NotaDebito): {
  texto: string;
  tono: "verde" | "ambar" | "rojo";
} {
  if (cancelled) return { texto: "Anulada", tono: "rojo" };
  if (!fiscal) return { texto: "Interna", tono: "verde" };
  switch (fiscal.status) {
    case "AUTHORIZED":
      return { texto: "Autorizada", tono: "verde" };
    case "REJECTED":
      return { texto: "Rechazada", tono: "rojo" };
    case "REVIEW":
      return { texto: "En revisión", tono: "rojo" };
    case "QUEUED":
      return { texto: "En cola", tono: "ambar" };
    default:
      return { texto: "Esperando ARCA", tono: "ambar" };
  }
}

/** Qué falta para poder hacerla, o null si está todo. */
export function faltaEnNotaDebito(
  datos: Pick<NotasDebitoVenta, "tipo">,
  nota: {
    motivo: string;
    importeMinor: string;
    metodo: MedioDeNotaDebito;
    caja: string;
    confirmado: boolean;
  },
): string | null {
  if (nota.motivo.trim().length < 3)
    return "Escribí qué se cobra, con al menos 3 letras.";
  if (!nota.importeMinor || BigInt(nota.importeMinor) <= 0n)
    return "Escribí el importe.";
  if (nota.metodo !== "ACCOUNT" && !nota.caja)
    return "Elegí la caja en la que entra. Si no hay ninguna abierta, abrila en Caja.";
  if (datos.tipo === "FACTURA" && !nota.confirmado)
    return "Tildá que se emite una nota de débito real.";
  return null;
}
