import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { FileText, ReceiptText } from "lucide-react";

import type { DocumentosDeComprobante } from "./lib/api";
import { rutaDelDocumento, rutaDelRecibo } from "./lib/cuenta";

/**
 * Piezas de Mi cuenta que usan la cuenta corriente y todos los movimientos
 * (SISTEMA-139).
 */

export function Vacio({
  icono,
  titulo,
  texto,
}: {
  icono: ReactNode;
  titulo: string;
  texto: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
        {icono}
      </span>
      <p className="font-semibold">{titulo}</p>
      <p className="max-w-sm text-sm text-slate-500">{texto}</p>
    </div>
  );
}

/** Botones para abrir el remito y la factura de un comprobante. */
export function BotonesDocumento({
  slug,
  documentos,
}: {
  slug: string;
  documentos: NonNullable<DocumentosDeComprobante>;
}) {
  const clase =
    "inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800";
  return (
    <>
      {documentos.remito ? (
        <Link
          to={rutaDelDocumento(slug, documentos.saleId, "remito")}
          className={clase}
        >
          <FileText size={15} aria-hidden /> Ver remito
        </Link>
      ) : documentos.interno ? (
        <Link
          to={rutaDelDocumento(slug, documentos.saleId, "interno")}
          className={clase}
        >
          <FileText size={15} aria-hidden /> Ver comprobante
        </Link>
      ) : null}
      {documentos.factura ? (
        <Link
          to={rutaDelDocumento(slug, documentos.saleId, "factura")}
          className={clase}
        >
          <ReceiptText size={15} aria-hidden /> Ver factura
        </Link>
      ) : null}
    </>
  );
}

/** El nombre del comprobante; si tiene remito o factura, abre el documento. */
export function EnlaceDocumento({
  slug,
  documentos,
  reciboId,
  className,
  children,
}: {
  slug: string;
  documentos: DocumentosDeComprobante;
  /** Un pago abre su recibo. */
  reciboId?: string | null;
  className: string;
  children: ReactNode;
}) {
  const destino = reciboId
    ? rutaDelRecibo(slug, reciboId)
    : documentos
      ? rutaDelDocumento(
          slug,
          documentos.saleId,
          documentos.remito
            ? "remito"
            : documentos.factura
              ? "factura"
              : "interno",
        )
      : null;
  if (!destino) return <span className={className}>{children}</span>;
  return (
    <Link
      to={destino}
      className={`${className} font-medium text-teal-700 underline decoration-teal-300 underline-offset-2 hover:decoration-teal-700`}
    >
      {children}
    </Link>
  );
}
