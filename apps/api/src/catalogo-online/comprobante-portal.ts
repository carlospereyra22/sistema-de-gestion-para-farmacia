import type { Prisma } from "@prisma/client";
import {
  ALICUOTAS_IVA,
  esNotaDeDebito,
  leerDesglose,
  letraDelTipo,
  leyendasDelComprobante,
  renglonImpresoSegunLetra,
} from "@gestion/fiscal";

import { fiscalQrUrl } from "../fiscal/fiscal-qr";
import { readFiscalProfile } from "../organizations/fiscal-profile";

/**
 * Factura de ARCA como la ve la farmacia en "Mi cuenta" (SISTEMA-124): los datos
 * que guardó Ventas al autorizarla (emisor, renglones, CAE), sin nada de la
 * gestión (caja, cajero, sucursal). Sólo comprobantes autorizados.
 */

export type FacturaGuardada = {
  environment: string;
  status: string;
  voucherType: number;
  point: number;
  number: number | null;
  /** AAAAMMDD */
  date: string;
  totalMinor: bigint;
  vatDetail: Prisma.JsonValue;
  cae: string | null;
  /** AAAAMMDD */
  caeExpires: string | null;
  issuer: Prisma.JsonValue;
  saleSnapshot: Prisma.JsonValue | null;
  docType: number;
  docNumber: string;
};

const CONDICIONES_EMISOR: Record<string, string> = {
  REGISTERED: "Responsable inscripto",
  MONOTAX: "Monotributista",
  EXEMPT: "IVA exento",
};

const CONDICIONES_RECEPTOR: Record<number, string> = {
  1: "Responsable inscripto",
  4: "IVA exento",
  5: "Consumidor final",
  6: "Monotributista",
};

/** "AAAAMMDD" o "AAAA-MM-DD" a "DD/MM/AAAA". */
function fechaFiscal(valor: string | null) {
  if (!valor) return null;
  const limpio = valor.replaceAll("-", "");
  return /^\d{8}$/.test(limpio)
    ? `${limpio.slice(6, 8)}/${limpio.slice(4, 6)}/${limpio.slice(0, 4)}`
    : null;
}

const objeto = (valor: unknown): Record<string, unknown> =>
  valor && typeof valor === "object" && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : {};
const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
const minor = (valor: unknown) =>
  typeof valor === "string" && /^-?\d+$/.test(valor)
    ? BigInt(valor)
    : typeof valor === "number" && Number.isSafeInteger(valor)
      ? BigInt(valor)
      : 0n;

export function facturaParaElPortal(f: FacturaGuardada) {
  if (f.status !== "AUTHORIZED" || !f.cae || f.number === null) return null;
  const produccion = f.environment === "PRODUCTION";
  const emisor = readFiscalProfile(f.issuer);
  const foto = objeto(f.saleSnapshot);
  const receptor = objeto(foto.recipient);
  const renglones = (Array.isArray(foto.items) ? foto.items : []).map(
    (crudo) => {
      const item = objeto(crudo);
      const cantidad =
        typeof item.quantity === "number" && Number.isSafeInteger(item.quantity)
          ? item.quantity
          : 0;
      const impreso = renglonImpresoSegunLetra(f.voucherType, {
        quantity: cantidad,
        unitPriceMinor: minor(item.unitPriceMinor).toString(),
        discountMinor: minor(item.discountMinor).toString(),
        vatRate: ALICUOTAS_IVA.find((a) => a === item.vatRate),
        netMinor: typeof item.netMinor === "string" ? item.netMinor : undefined,
      });
      return {
        descripcion: texto(item.name) || "Producto",
        // Sólo en la A, que se imprime con los precios sin IVA.
        alicuota: impreso.alicuota,
        cantidad,
        precioUnitarioMinor: impreso.unitPriceMinor,
        descuentoMinor: impreso.discountMinor,
        importeMinor: impreso.amountMinor,
      };
    },
  );
  const subtotal = renglones.reduce(
    (s, r) => s + BigInt(r.precioUnitarioMinor) * BigInt(r.cantidad),
    0n,
  );
  const descuento = renglones.reduce(
    (s, r) => s + BigInt(r.descuentoMinor),
    0n,
  );
  let qrUrl: string | null = null;
  if (produccion)
    try {
      qrUrl = fiscalQrUrl({
        environment: f.environment,
        status: f.status,
        date: `${f.date.slice(0, 4)}-${f.date.slice(4, 6)}-${f.date.slice(6, 8)}`,
        issuerCuit: emisor.cuit,
        point: f.point,
        voucherType: f.voucherType,
        number: f.number,
        totalMinor: f.totalMinor,
        currency: "PES",
        cae: f.cae,
        recipient: { docType: f.docType, docNumber: f.docNumber },
      });
    } catch {
      // Sin QR válido se muestra igual; el CAE identifica la factura.
      qrUrl = null;
    }
  const documento = texto(receptor.docNumber);
  return {
    letra: letraDelTipo(f.voucherType) || "C",
    iva: leerDesglose(f.vatDetail),
    leyendas: leyendasDelComprobante(
      f.voucherType,
      typeof receptor.vatId === "number" ? receptor.vatId : 0,
    ),
    clase: esNotaDeDebito(f.voucherType)
      ? ("NOTA_DEBITO" as const)
      : ("FACTURA" as const),
    codigo: String(f.voucherType).padStart(3, "0"),
    numero: `${String(f.point).padStart(5, "0")}-${String(f.number).padStart(8, "0")}`,
    fecha: fechaFiscal(f.date),
    /** Homologación: la farmacia todavía factura de prueba. */
    prueba: !produccion,
    emisor: {
      razonSocial: emisor.legalName || null,
      cuit: emisor.cuit || null,
      condicionIva: CONDICIONES_EMISOR[emisor.vatCondition] ?? null,
      domicilio:
        [emisor.address, emisor.city, emisor.province]
          .filter(Boolean)
          .join(", ") || null,
      ingresosBrutos: emisor.grossIncomeId || null,
      inicioActividades: fechaFiscal(emisor.activityStart),
    },
    receptor: {
      nombre: texto(receptor.name) || null,
      documento: documento && documento !== "0" ? documento : null,
      condicionIva:
        typeof receptor.vatId === "number"
          ? (CONDICIONES_RECEPTOR[receptor.vatId] ?? null)
          : null,
      domicilio: texto(receptor.address) || null,
    },
    renglones,
    subtotalMinor: subtotal.toString(),
    descuentoMinor: descuento.toString(),
    totalMinor: String(f.totalMinor),
    cae: f.cae,
    vencimientoCae: fechaFiscal(f.caeExpires),
    qrUrl,
    /** Nota de débito: el número de la factura a la que se suma. */
    asociado: texto(foto.originalNumber) || null,
  };
}

export type FacturaDelPortal = NonNullable<
  ReturnType<typeof facturaParaElPortal>
>;
