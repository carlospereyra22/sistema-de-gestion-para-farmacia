import { useState } from "react";
import { createPortal } from "react-dom";
import { resumenDeLaFactura } from "./lib/sale-fiscal-options";
import type { ComprobanteElegido } from "./lib/use-comprobante-del-pedido";
import { SaleDocumentChoice } from "./sale-document-choice";
import { SaleFiscalSettings } from "./sale-fiscal-settings";

/** Factura o comprobante interno al entregar un pedido (SISTEMA-207). */
export function ComprobanteDelPedido({
  comprobante: { datos, factura, tipo, elegir },
  disabled,
  sinCobro = false,
}: {
  comprobante: ComprobanteElegido;
  disabled: boolean;
  /** No se cobra nada ahora: la factura no espera ninguna caja. */
  sinCobro?: boolean;
}) {
  const [configurando, setConfigurando] = useState(false);
  if (!datos) return null;
  const { capabilities, cliente, esperaCaja } = datos;
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-slate-700">Comprobante</p>
      <SaleDocumentChoice
        angosto
        value={tipo}
        onChange={elegir}
        disabled={disabled}
        onConfigure={() => setConfigurando(true)}
        environment={capabilities.environment}
        summary={resumenDeLaFactura(
          capabilities,
          factura.opciones,
          factura.tipo,
          cliente,
        )}
        sinCaja={esperaCaja && !sinCobro}
      />
      {configurando &&
        createPortal(
          <SaleFiscalSettings
            value={factura.opciones}
            capabilities={capabilities}
            cliente={cliente}
            onClose={() => setConfigurando(false)}
            onSave={(opciones) => {
              factura.elegir(opciones);
              setConfigurando(false);
            }}
          />,
          document.body,
        )}
    </div>
  );
}
