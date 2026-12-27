import { Building2 } from "lucide-react";
import type { EmpresaDestino } from "@gestion/contracts";

import type { BranchListItem } from "./lib/api";
import type { destinoElegido } from "./lib/destino-de-transferencia";
import { useEmpresas } from "./lib/empresas";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";

const etiqueta = "text-sm font-medium text-slate-600";
const detalle = "mt-1.5 text-sm leading-5";

/** Empresa y sucursal a las que va la transferencia (SISTEMA-203). */
export function DestinoDeTransferencia({
  empresas,
  fallo,
  onReintentar,
  propias,
  destino,
  onChange,
}: {
  /** Las otras empresas del dueño; undefined si todavía no se sabe. */
  empresas: EmpresaDestino[] | undefined;
  fallo: boolean;
  onReintentar: () => void;
  /** Las otras sucursales activas de esta empresa. */
  propias: BranchListItem[];
  destino: ReturnType<typeof destinoElegido>;
  onChange: (empresaId: string, sucursalId: string) => void;
}) {
  const { empresas: delUsuario, actualId } = useEmpresas();
  // Quien entra a varias empresas ve el campo desde el principio: así no
  // aparece después, corriendo lo de abajo.
  const variasEmpresas = empresas ? empresas.length > 0 : delUsuario.length > 1;
  const estaEmpresa =
    delUsuario.find(({ id }) => id === actualId)?.nombre ?? "Esta empresa";
  const { otra, sucursales, sucursal } = destino;
  const sinEmpresa = !otra && !propias.length && variasEmpresas;
  return (
    <div
      className={`mt-3 grid gap-x-4 gap-y-3 ${variasEmpresas ? "@lg:grid-cols-2" : "max-w-xl"}`}
    >
      {variasEmpresas ? (
        <div className="min-w-0">
          <p className={`mb-1 ${etiqueta}`}>Empresa destino</p>
          <ProductFilterSelect
            compact
            label="Empresa destino"
            icon={<Building2 size={16} aria-hidden />}
            value={otra?.id ?? ""}
            options={[
              // Sin otra sucursal acá, esta empresa no es un destino posible.
              ...(propias.length ? [{ value: "", label: estaEmpresa }] : []),
              ...(empresas ?? []).map(({ id, name }) => ({
                value: id,
                label: name,
              })),
            ]}
            onChange={(empresaId) => onChange(empresaId, "")}
          />
          {!empresas && fallo ? (
            <p className={`${detalle} text-slate-500`}>
              No se pudieron traer las otras empresas.{" "}
              <button
                type="button"
                onClick={onReintentar}
                className="font-semibold text-teal-700 underline"
              >
                Reintentar
              </button>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="min-w-0">
        <p className={etiqueta}>Sucursal destino</p>
        <SearchableSaleSelect
          label="Sucursal destino"
          value={sucursal?.id ?? ""}
          onChange={(id) => onChange(otra?.id ?? "", id)}
          disabled={sinEmpresa}
          placeholder={
            sinEmpresa ? "Primero elegí la empresa" : "Buscar sucursal…"
          }
          floatingOptions
          options={sucursales.map(({ id, name }) => ({
            value: id,
            label: name,
          }))}
        />
        {otra?.motivo ? (
          <p className={`${detalle} text-amber-700`}>
            {otra.name} no puede recibir ahora. {otra.motivo}
          </p>
        ) : otra ? (
          <p className={`${detalle} text-slate-500`}>
            Entra a su stock cuando la reciban allá.
          </p>
        ) : propias.find(({ id }) => id === sucursal?.id)?.canAccess ===
          false ? (
          <p className={`${detalle} text-slate-500`}>
            Podés enviar a esta sucursal. Para recibir, un administrador debe
            asignarte acceso desde Usuarios.
          </p>
        ) : null}
      </div>
    </div>
  );
}
