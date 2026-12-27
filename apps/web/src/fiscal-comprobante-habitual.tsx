import { FileCheck2, ReceiptText } from "lucide-react";
import type { ContextoFiscal } from "./lib/alta-fiscal";
import { elegirComprobanteHabitual } from "./lib/vinculo-arca-api";

const OPCIONES = [
  { factura: false, nombre: "Comprobante interno", Icono: ReceiptText },
  { factura: true, nombre: "Factura", Icono: FileCheck2 },
];

/** Con qué comprobante arranca cada cobro, sucursal por sucursal (SISTEMA-207). */
export function ComprobanteHabitual({
  token,
  organizationId,
  vinculo: { sucursales },
  poner,
  tarea,
}: ContextoFiscal) {
  // Sin punto de venta no se puede facturar: no hay qué elegir.
  const conPunto = sucursales.filter(({ punto }) => punto !== null);
  if (!conPunto.length) return null;
  const elegir = (branchId: string, nombre: string, factura: boolean) =>
    tarea.hacer(async () => {
      poner(
        await elegirComprobanteHabitual(
          token,
          organizationId,
          branchId,
          factura,
        ),
      );
      return `${nombre}: cada cobro empieza con ${factura ? "Factura" : "comprobante interno"}.`;
    });
  return (
    <section
      aria-labelledby="comprobante-habitual"
      className="border-t border-slate-100 pt-5"
    >
      <h4
        id="comprobante-habitual"
        className="text-base font-semibold text-slate-900"
      >
        Al cobrar, empezar con
      </h4>
      <p className="mt-1 text-sm text-slate-600">
        {sucursales.length > 1 && "Cada sucursal elige el suyo. "}
        Vale en Ventas y al entregar pedidos. En cada venta se puede cambiar
        antes de cobrar.
      </p>
      <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
        {conPunto.map(({ id, nombre, facturaPorDefecto }) => (
          <li
            key={id}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4"
          >
            <span className="min-w-0 break-words text-base font-semibold text-slate-900">
              {nombre}
            </span>
            <div
              role="group"
              aria-label={`Comprobante de ${nombre}`}
              className="flex flex-wrap gap-2"
            >
              {OPCIONES.map((opcion) => {
                const elegida = facturaPorDefecto === opcion.factura;
                return (
                  <button
                    key={opcion.nombre}
                    type="button"
                    aria-pressed={elegida}
                    disabled={tarea.enviando}
                    onClick={() => {
                      if (!elegida) void elegir(id, nombre, opcion.factura);
                    }}
                    className={`flex min-h-10 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed ${elegida ? "border-teal-500 bg-teal-50 text-teal-900 ring-1 ring-teal-500" : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/40"}`}
                  >
                    <opcion.Icono size={16} aria-hidden="true" />
                    {opcion.nombre}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      {conPunto.length < sucursales.length && (
        <p className="mt-3 text-sm text-slate-500">
          Las sucursales sin punto de venta cobran con comprobante interno.
        </p>
      )}
    </section>
  );
}
