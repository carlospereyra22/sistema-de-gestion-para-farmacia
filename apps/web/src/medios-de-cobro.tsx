import { ConexionDeCobrosConfiguracion } from "./conexion-de-cobros";
import type { ProveedorDeCobros } from "./lib/cobros-online-api";
import { PROVEEDORES_DE_COBRO, type MedioDeCobro } from "./lib/cobros-online";
import { MercadoPagoConfiguracion } from "./mercado-pago-configuracion";
import { usePestanaALaVista } from "./use-pestana-a-la-vista";

/**
 * Pestaña «Medios de cobro» de Organización (SISTEMA-225, pedido del usuario):
 * un solo lugar para conectar las cuentas con las que cobra la empresa. Las
 * cuentas van en pestañas con la forma de Tienda online → Configuración. Con
 * una sola no hay qué elegir.
 */
export function MediosDeCobro({
  token,
  organizationId,
  medio,
  habilitados,
  onMedio,
}: {
  token: string;
  organizationId: string;
  medio: MedioDeCobro;
  /** Los que habilitó la plataforma, además de Mercado Pago. */
  habilitados: readonly ProveedorDeCobros[];
  onMedio: (medio: MedioDeCobro) => void;
}) {
  const pestanas = usePestanaALaVista(medio);
  return (
    <div className="flex flex-col gap-4">
      {habilitados.length ? (
        <div
          ref={pestanas}
          role="tablist"
          aria-label="Medios de cobro"
          className="sin-barra flex gap-5 overflow-x-auto border-b border-slate-200"
        >
          {(["MERCADO_PAGO", ...habilitados] as const).map((cual) => (
            <button
              key={cual}
              type="button"
              role="tab"
              aria-selected={cual === medio}
              onClick={() => onMedio(cual)}
              className={`inline-flex shrink-0 items-center border-b-2 px-1 pb-3 ${
                cual === medio
                  ? "border-teal-600 text-teal-700"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <span
                className={`text-sm ${cual === medio ? "font-semibold" : ""}`}
              >
                {cual === "MERCADO_PAGO"
                  ? "Mercado Pago"
                  : PROVEEDORES_DE_COBRO[cual].nombre}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {medio === "MERCADO_PAGO" ? (
        // Cobro con QR (SISTEMA-136): cada farmacia lo conecta sola.
        <MercadoPagoConfiguracion
          token={token}
          organizationId={organizationId}
        />
      ) : (
        <ConexionDeCobrosConfiguracion
          // Cada cuenta, con su formulario: no se comparte lo escrito.
          key={medio}
          token={token}
          organizationId={organizationId}
          proveedor={medio}
        />
      )}
    </div>
  );
}
