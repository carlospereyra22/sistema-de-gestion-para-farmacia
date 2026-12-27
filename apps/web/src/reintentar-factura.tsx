import { useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, X } from "lucide-react";
import type { SaleFiscalCapabilities } from "@gestion/contracts";
import { Boton } from "./boton";
import { requeueSaleInvoice, type Sale } from "./lib/api";
import type { ClienteAFacturar } from "./lib/sale-fiscal-options";
import {
  propuestaAlReintentar,
  useFacturaDeLaVenta,
} from "./lib/use-factura-de-la-venta";
import { useUnaVez } from "./lib/una-vez";
import { ReceptorDeLaFactura } from "./receptor-de-la-factura";
import { PayableDialog } from "./supplier-payables/dialog";

/**
 * Volver a emitir una factura rechazada eligiendo a quién se factura, igual
 * que al vender (SISTEMA-129): consumidor final (con nombre y DNI/CUIT si se
 * quiere) o los datos fiscales del cliente. Misma venta, sin otro cobro.
 */
export function ReintentarFactura({
  token,
  organizationId,
  branchId,
  sale,
  capabilities,
  cliente,
  onClose,
  onDone,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  sale: Sale;
  capabilities: SaleFiscalCapabilities | null | undefined;
  cliente?: ClienteAFacturar;
  onClose: () => void;
  onDone: () => void;
}) {
  const factura = useFacturaDeLaVenta(
    capabilities,
    cliente,
    propuestaAlReintentar(cliente),
  );
  const { enviando: ocupado, unaVez } = useUnaVez();
  const [error, setError] = useState("");
  const cerrar = () => {
    if (!ocupado) onClose();
  };
  const reintentar = () =>
    unaVez(async () => {
      setError("");
      try {
        await requeueSaleInvoice(
          token,
          organizationId,
          branchId,
          sale.id,
          factura.paraEnviar(),
        );
        onDone();
      } catch (causa) {
        factura.alFallar(causa);
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudo volver a emitir la factura.",
        );
      }
    });
  return createPortal(
    <PayableDialog
      title="Reintentar facturar"
      icono={<RotateCcw size={20} />}
      onClose={cerrar}
    >
      <p className="mb-4 text-sm leading-6 text-slate-600">
        Elegí a quién se factura y se vuelve a enviar a ARCA. Es la misma venta:
        no se registra otro cobro.
      </p>
      <ReceptorDeLaFactura
        value={factura.opciones}
        cliente={cliente}
        capabilities={capabilities}
        tipo={factura.tipo}
        onChange={factura.elegir}
      />
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}
      <footer className="mt-5 flex flex-wrap justify-end gap-2">
        <Boton icono={<X size={15} />} disabled={ocupado} onClick={cerrar}>
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          icono={<RotateCcw size={15} />}
          disabled={ocupado}
          onClick={() => void reintentar()}
        >
          {ocupado ? "Enviando…" : "Reintentar facturar"}
        </Boton>
      </footer>
    </PayableDialog>,
    document.body,
  );
}
