import type { FiscalProfile } from "./lib/api";
import { formatearCuit } from "./lib/cuit";
import { NOMBRE_DE_CONDICION } from "./lib/datos-fiscales";
import { logoPreview } from "./lib/ticket-logo";

/** Cómo va a salir la factura con los datos que se están cargando. */
export function InvoiceDesignPreview({
  profile,
  logo,
}: {
  profile: FiscalProfile;
  logo?: string;
}) {
  return (
    <aside className="rounded-xl bg-slate-100 p-4">
      <h3 className="mb-2 text-sm font-semibold">Diseño térmico · 80 mm</h3>
      <p className="mb-4 text-xs text-slate-500">
        Maqueta visual; no se envía a la impresora ni a ARCA.
      </p>
      <div className="tema-claro mx-auto max-w-[80mm] bg-white p-4 font-mono text-xs text-black shadow-sm">
        <p className="border-2 border-black p-2 text-center font-bold">
          MUESTRA · SIN VALIDEZ FISCAL
        </p>
        <img
          src={logoPreview(logo)}
          alt="Logo del emisor"
          className="mx-auto my-4 size-16 object-contain"
        />
        <h4 className="text-center text-lg font-bold break-words uppercase">
          {profile.legalName || "Razón social del emisor"}
        </h4>
        <p className="text-center break-words">
          CUIT: {formatearCuit(profile.cuit) || "Sin configurar"}
        </p>
        <p className="text-center break-words">
          {profile.address || "Domicilio fiscal"}
        </p>
        <p className="text-center">
          {[profile.city, profile.province].filter(Boolean).join(", ")}
        </p>
        <p className="text-center">
          {NOMBRE_DE_CONDICION[profile.vatCondition] ??
            "Condición IVA pendiente"}
        </p>
        {profile.grossIncomeId && (
          <p className="text-center break-words">
            IIBB: {profile.grossIncomeId}
          </p>
        )}
        {profile.activityStart && (
          <p className="text-center">Inicio: {profile.activityStart}</p>
        )}
        <div className="my-3 border-y border-dashed border-black py-3 text-center">
          <strong className="text-xl">FACTURA</strong>
          <p>
            Tipo, punto de venta y número
            <br />
            pendientes de configuración
          </p>
        </div>
        <p>CLIENTE: Datos del receptor</p>
        <div className="my-3 border-y border-dashed border-black py-3">
          <div className="flex justify-between font-bold">
            <span>PRODUCTO</span>
            <span>IMPORTE</span>
          </div>
          <p className="mt-3">ARTÍCULO DE EJEMPLO</p>
          <p className="flex justify-between">
            <span>1 x $ 1.000,00</span>
            <span>$ 1.000,00</span>
          </p>
        </div>
        <p className="text-lg font-bold">TOTAL $ 1.000,00</p>
        <p className="mt-2">Impuestos: desglose pendiente</p>
        <div className="mt-4 border-t border-dashed border-black pt-3">
          <p>CAE: NO EMITIDO</p>
          <p>Vencimiento: NO EMITIDO</p>
          <p className="my-3 border border-dashed p-3 text-center">
            QR fiscal disponible únicamente
            <br />
            con autorización real
          </p>
          <p className="text-center font-bold">MUESTRA · NO ES UNA FACTURA</p>
        </div>
      </div>
    </aside>
  );
}
