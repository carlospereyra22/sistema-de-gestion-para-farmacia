import { useState } from "react";
import type {
  SaleFiscalCapabilities,
  SaleFiscalOptions,
} from "@gestion/contracts";
import { Check, FileCheck2, X } from "lucide-react";
import { Boton } from "./boton";
import {
  facturaQueSale,
  opcionesParaEnviar,
  type ClienteAFacturar,
} from "./lib/sale-fiscal-options";
import { ReceptorDeLaFactura } from "./receptor-de-la-factura";
import { PayableDialog } from "./supplier-payables/dialog";

/** A nombre de quién sale la factura de la venta que se está cobrando. */
export function SaleFiscalSettings({
  value,
  capabilities,
  cliente,
  onSave,
  onClose,
}: {
  value: SaleFiscalOptions;
  capabilities: SaleFiscalCapabilities | null;
  cliente?: ClienteAFacturar;
  onSave: (value: SaleFiscalOptions) => void;
  onClose: () => void;
}) {
  const [borrador, setBorrador] = useState<SaleFiscalOptions>(
    value.recipient === "CUSTOMER" && !cliente
      ? { recipient: "FINAL_CONSUMER" }
      : value,
  );
  const puede = Boolean(capabilities?.voucherTypes.length);
  return (
    <PayableDialog
      title="Datos de la factura"
      icono={<FileCheck2 size={20} />}
      onClose={onClose}
    >
      <form
        className="space-y-5"
        onSubmit={(evento) => {
          evento.preventDefault();
          // La letra se vuelve a calcular con lo que haya al confirmar.
          onSave(opcionesParaEnviar(borrador, undefined));
        }}
      >
        {!puede && (
          <p
            role="alert"
            className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"
          >
            {capabilities?.reason ??
              "No se pudo consultar si la sucursal puede facturar. Cerrá y volvé a entrar a Ventas."}
          </p>
        )}
        {capabilities && puede && (
          <ReceptorDeLaFactura
            value={borrador}
            cliente={cliente}
            capabilities={capabilities}
            tipo={facturaQueSale(capabilities, borrador, cliente)}
            onChange={setBorrador}
          />
        )}
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-5">
          <p className="min-w-0 flex-1 basis-56 text-sm text-slate-500">
            Vale sólo para esta venta: no cambia el cliente ni su cuenta.
          </p>
          <Boton icono={<X size={15} />} onClick={onClose}>
            Cancelar
          </Boton>
          <Boton
            type="submit"
            variante="primario"
            icono={<Check size={15} />}
            disabled={!puede}
          >
            Guardar
          </Boton>
        </footer>
      </form>
    </PayableDialog>
  );
}
