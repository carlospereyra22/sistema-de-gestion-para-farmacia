import { useState } from "react";
import { createPortal } from "react-dom";
import { Send, X } from "lucide-react";
import type { SaleFiscalCapabilities } from "@gestion/contracts";
import { Ayuda } from "./ayuda";
import { Boton } from "./boton";
import { invoiceInternalSale, type Sale } from "./lib/api";
import { motivoParaNoEnviarAArca, usaElIvaDeHoy } from "./lib/enviar-a-arca";
import type { ClienteAFacturar } from "./lib/sale-fiscal-options";
import { useFacturaDeLaVenta } from "./lib/use-factura-de-la-venta";
import { useUnaVez } from "./lib/una-vez";
import { ReceptorDeLaFactura } from "./receptor-de-la-factura";
import { PayableDialog } from "./supplier-payables/dialog";

const pesos = (minor: string) =>
  (Number(minor) / 100).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
  });
const fechaYHora = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("es-AR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
    : "—";

/**
 * Botón "Enviar a ARCA" del detalle de una venta hecha con comprobante interno
 * (SISTEMA-65): emite su factura a mano, con confirmación, hasta 30 días
 * después. Nunca se hace solo.
 */
export function EnviarAArca({
  token,
  organizationId,
  branchId,
  sale,
  capabilities,
  cliente,
  onSent,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  sale: Sale;
  capabilities: SaleFiscalCapabilities | null | undefined;
  cliente?: ClienteAFacturar;
  onSent: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  if (sale.status !== "COMPLETED" || sale.documentType !== "INTERNAL")
    return null;
  const motivo = motivoParaNoEnviarAArca(sale, capabilities, Date.now());
  return (
    <>
      <span className="inline-flex items-center gap-1.5">
        <Boton
          icono={<Send size={15} />}
          disabled={Boolean(motivo)}
          onClick={() => setAbierto(true)}
        >
          Enviar a ARCA
        </Boton>
        {/* Por qué está apagado, sin un párrafo fijo en cada venta. */}
        {motivo ? (
          <Ayuda titulo="Por qué no se puede enviar">{motivo}</Ayuda>
        ) : null}
      </span>
      {abierto && capabilities && (
        <ConfirmarEnvio
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          sale={sale}
          capabilities={capabilities}
          cliente={cliente}
          onClose={() => setAbierto(false)}
          onSent={() => {
            setAbierto(false);
            onSent();
          }}
        />
      )}
    </>
  );
}

function ConfirmarEnvio({
  token,
  organizationId,
  branchId,
  sale,
  capabilities,
  cliente,
  onClose,
  onSent,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  sale: Sale;
  capabilities: SaleFiscalCapabilities;
  cliente?: ClienteAFacturar;
  onClose: () => void;
  onSent: () => void;
}) {
  const factura = useFacturaDeLaVenta(capabilities, cliente);
  // Una nota de débito interna sale a nombre de quien dice la factura a la que
  // se suma: no se elige (SISTEMA-207).
  const original = sale.notaDeDebitoDe?.factura;
  const { enviando: ocupado, unaVez } = useUnaVez();
  const [error, setError] = useState("");
  const cerrar = () => {
    if (!ocupado) onClose();
  };
  const enviar = () =>
    unaVez(async () => {
      setError("");
      try {
        await invoiceInternalSale(token, organizationId, branchId, sale.id, {
          fiscalEnvironment: capabilities.environment,
          fiscalOptions: original ? undefined : factura.paraEnviar(),
        });
        onSent();
      } catch (causa) {
        factura.alFallar(causa);
        setError(
          causa instanceof Error ? causa.message : "No se pudo enviar a ARCA.",
        );
      }
    });
  return createPortal(
    <PayableDialog
      title="Enviar a ARCA"
      icono={<Send size={20} />}
      onClose={cerrar}
    >
      <dl className="mb-4 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm">
        <div className="flex justify-between gap-3 py-2.5">
          <dt className="text-slate-500">
            {original ? "Nota de débito" : "Venta"}
          </dt>
          <dd className="font-medium">{fechaYHora(sale.completedAt)}</dd>
        </div>
        <div className="flex justify-between gap-3 py-2.5">
          <dt className="text-slate-500">Total</dt>
          <dd className="font-semibold">{pesos(sale.totalMinor)}</dd>
        </div>
      </dl>
      {original ? null : (
        <ReceptorDeLaFactura
          value={factura.opciones}
          cliente={cliente}
          capabilities={capabilities}
          tipo={factura.tipo}
          onChange={factura.elegir}
        />
      )}
      <div className="mt-4 space-y-2 text-sm leading-6 text-slate-600">
        <p>
          {original
            ? `Sale como nota de débito de la ${original}, a nombre del mismo cliente y con la fecha de hoy.`
            : "Sale con la fecha de hoy. La venta conserva la suya y queda marcada como facturada después. Si el cobro todavía no entró a una caja, la factura espera a que lo incorpores."}
        </p>
        {!original && usaElIvaDeHoy(sale, factura.tipo) && (
          <p className="text-amber-800">
            Esta venta es anterior a que el sistema guardara el IVA de cada
            producto: se usa el que tienen cargado hoy.
          </p>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
        </p>
      )}
      <footer className="mt-5 flex flex-wrap justify-end gap-2">
        <Boton
          icono={<X size={15} />}
          tecla="Esc"
          disabled={ocupado}
          onClick={cerrar}
        >
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          icono={<Send size={15} />}
          disabled={ocupado}
          onClick={() => void enviar()}
        >
          {ocupado ? "Enviando…" : "Enviar a ARCA"}
        </Boton>
      </footer>
    </PayableDialog>,
    document.body,
  );
}
