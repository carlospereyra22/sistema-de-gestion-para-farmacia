import { domicilioDelCliente, nombreDelTipo } from "@gestion/fiscal";
import type {
  SaleFiscalCapabilities,
  SaleFiscalOptions,
} from "@gestion/contracts";
import { FileCheck2, UserRound } from "lucide-react";
import { ConsumerFiscalFields } from "./consumer-fiscal-fields";
import { formatearCuit } from "./lib/cuit";
import { formatearPunto } from "./lib/puntos-de-venta";
import {
  faltaDelCliente,
  faltaElDomicilio,
  type ClienteAFacturar,
} from "./lib/sale-fiscal-options";
import { ProductFilterSelect } from "./product-filter-select";

/**
 * A quién se factura y qué factura sale (SISTEMA-207). La letra no se elige: sale
 * de la condición frente al IVA de la empresa y del cliente.
 */
export function ReceptorDeLaFactura({
  value,
  cliente,
  capabilities,
  tipo,
  onChange,
}: {
  value: SaleFiscalOptions;
  /** El de la venta, si tiene. */
  cliente?: ClienteAFacturar;
  capabilities: SaleFiscalCapabilities | null | undefined;
  /** La factura que corresponde a lo elegido. */
  tipo: number | undefined;
  onChange: (value: SaleFiscalOptions) => void;
}) {
  const aNombreDe = value.recipient === "CUSTOMER" ? cliente : undefined;
  const falta =
    aNombreDe &&
    (faltaDelCliente(aNombreDe) ?? faltaElDomicilio(aNombreDe, tipo));
  return (
    <div className="space-y-4">
      <div className="text-sm font-medium text-slate-700">
        <p>A nombre de quién</p>
        <div className="mt-1.5 font-normal">
          <ProductFilterSelect
            compact
            flotante
            label="A nombre de quién"
            value={value.recipient}
            icon={<UserRound size={16} aria-hidden="true" />}
            options={[
              { value: "FINAL_CONSUMER", label: "Consumidor final" },
              ...(cliente ? [{ value: "CUSTOMER", label: cliente.name }] : []),
            ]}
            onChange={(recipient) =>
              onChange({
                recipient: recipient as SaleFiscalOptions["recipient"],
              })
            }
          />
        </div>
      </div>
      {aNombreDe ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          <p className="break-words font-medium text-slate-900">
            {aNombreDe.billingName || aNombreDe.name}
          </p>
          <p className="mt-0.5">
            {[
              aNombreDe.billingVatCondition || "Consumidor final",
              documentoDe(aNombreDe),
              domicilioDelCliente(aNombreDe),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {falta && (
            <p role="alert" className="mt-2 text-amber-800">
              {falta}
            </p>
          )}
        </div>
      ) : (
        <ConsumerFiscalFields value={value} onChange={onChange} />
      )}
      {tipo !== undefined && (
        <div className="flex items-start gap-3 rounded-xl border border-marca-908 bg-marca-970/60 p-4">
          <FileCheck2
            size={20}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-marca-535"
          />
          <div className="min-w-0 text-sm text-slate-600">
            <p className="text-base font-semibold text-slate-900">
              Sale {nombreDelTipo(tipo)}
              {capabilities?.point !== undefined &&
                `, punto ${formatearPunto(capabilities.point)}`}
            </p>
            <p className="mt-0.5">
              El sistema elige la letra según la condición frente al IVA.
              {capabilities?.environment === "HOMOLOGATION" &&
                " Es de prueba: no tiene validez fiscal."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function documentoDe({ billingTaxId, document }: ClienteAFacturar) {
  const numero = (billingTaxId || document || "").replace(/[\s.-]/g, "");
  if (!numero) return "";
  return numero.length === 11
    ? `CUIT ${formatearCuit(numero)}`
    : `DNI ${numero}`;
}
