import { useEffect, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { Boxes, ChevronDown, Plus } from "lucide-react";

import { InventorySearchSelect } from "./inventory-search-select";
import { getParties } from "./lib/api";
import {
  inventorySupplierOption,
  noSupplierOption,
  type InventoryOption,
} from "./lib/inventory-search";
import type { ReglasDeLote } from "./lib/lote-interno";
import type { BorradorStockInicial } from "./lib/stock-inicial";
import { MoneyInput } from "./money-input";
import { SupplierEditor } from "./proveedor-editor";
import { SelectorVencimiento } from "./selector-vencimiento";

const etiqueta = "block text-xs font-semibold text-slate-600";
const campo =
  "mt-1 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal text-slate-800 placeholder:text-slate-400";

/**
 * "Stock inicial" de un producto nuevo (SISTEMA-183): cerrada, la vista queda
 * igual. Pide sólo lo que el producto lleva y se guarda junto con él. Al editar
 * uno sin stock es «Cargar stock» (SISTEMA-205).
 */
export function ProductStockInicial({
  token,
  organizationId,
  sucursal,
  valor,
  onChange,
  reglas,
  pideCosto,
  costo,
  titulo = "Stock inicial",
  ayuda = "Opcional",
  abiertaAlEmpezar = false,
  branchId,
  puedeCrearProveedor = false,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  /** «Crear proveedor» sin salir del producto (SISTEMA-211). */
  puedeCrearProveedor?: boolean;
  sucursal: string;
  valor: BorradorStockInicial;
  onChange: (valor: BorradorStockInicial) => void;
  reglas: ReglasDeLote;
  /** Quien no ve costos no tiene el campo Costo arriba: lo carga acá. */
  pideCosto: boolean;
  /** Costo del producto ya con formato; null si falta. */
  costo: string | null;
  titulo?: string;
  /** Al lado del título mientras no se escribió una cantidad. */
  ayuda?: string;
  abiertaAlEmpezar?: boolean;
}): ReactElement {
  const [abierta, setAbierta] = useState(abiertaAlEmpezar);
  const [proveedores, setProveedores] = useState<InventoryOption[]>([]);
  const [falloProveedores, setFalloProveedores] = useState(false);
  const [creando, setCreando] = useState(false);
  const [avisoDelProveedor, setAvisoDelProveedor] = useState("");
  const crear = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierta) return;
    let vigente = true;
    getParties(token, organizationId, "suppliers")
      .then((lista) => {
        if (!vigente) return;
        setProveedores(
          lista.filter((p) => p.active).map(inventorySupplierOption),
        );
        setFalloProveedores(false);
      })
      .catch(() => vigente && setFalloProveedores(true));
    return () => {
      vigente = false;
    };
  }, [abierta, token, organizationId]);
  // Al volver, el foco queda en el botón: en el campo abriría la lista y taparía
  // el proveedor recién puesto.
  const cerrarProveedor = () => {
    setCreando(false);
    window.requestAnimationFrame(() => crear.current?.focus());
  };
  const cambiar = (cambio: Partial<BorradorStockInicial>) =>
    onChange({ ...valor, ...cambio });
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        aria-expanded={abierta}
        onClick={() => setAbierta(!abierta)}
        className="flex w-full items-center gap-2.5 rounded-xl px-4 py-4 text-left text-sm sm:px-5"
      >
        <Boxes size={17} className="shrink-0 text-teal-700" aria-hidden />
        <span className="text-sm font-semibold text-slate-700">{titulo}</span>
        <span className="min-w-0 flex-1 text-sm text-slate-500">
          {!abierta && valor.cantidad ? `${valor.cantidad} un.` : ayuda}
        </span>
        <ChevronDown
          size={18}
          aria-hidden
          className={`shrink-0 text-slate-500 transition-transform ${abierta ? "rotate-180" : ""}`}
        />
      </button>
      {abierta && (
        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <label className={etiqueta}>
              Cantidad
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={valor.cantidad}
                placeholder="Ej. 50"
                onChange={(event) => cambiar({ cantidad: event.target.value })}
                className={campo}
              />
            </label>
            {/* El selector trae su propio margen de arriba. */}
            <div className="relative -mt-4 min-w-0">
              <InventorySearchSelect
                label="Proveedor"
                labelClassName={etiqueta}
                value={valor.proveedor}
                options={[noSupplierOption, ...proveedores]}
                placeholder="Elegí el proveedor"
                onChange={(proveedor) => cambiar({ proveedor })}
              />
              {puedeCrearProveedor ? (
                <button
                  ref={crear}
                  type="button"
                  onClick={() => {
                    setAvisoDelProveedor("");
                    setCreando(true);
                  }}
                  className="absolute right-0 top-4 flex items-center gap-1 text-xs! leading-4 font-semibold text-teal-700 hover:underline"
                >
                  <Plus size={13} aria-hidden /> Crear proveedor
                </button>
              ) : null}
            </div>
            {!reglas.sinLote && (
              <label className={etiqueta}>
                Número de lote
                <input
                  value={valor.lote}
                  placeholder="Ej. A-123"
                  autoComplete="off"
                  onChange={(event) => cambiar({ lote: event.target.value })}
                  className={campo}
                />
              </label>
            )}
            {!reglas.sinVencimiento && (
              <div className={etiqueta}>
                <span aria-hidden="true">Vencimiento</span>
                <div className="mt-1 font-normal">
                  <SelectorVencimiento
                    label="Vencimiento"
                    value={valor.vence}
                    onChange={(vence) => cambiar({ vence })}
                    className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
            )}
            {pideCosto && (
              <MoneyInput
                label="Costo unitario"
                labelClassName={etiqueta}
                required={false}
                value={valor.costo}
                onChange={(nuevo) => cambiar({ costo: nuevo })}
              />
            )}
          </div>
          <p className="mt-3 text-sm text-slate-500">
            Entran en {sucursal}
            {pideCosto
              ? "."
              : costo
                ? ` con el costo de arriba (${costo}).`
                : ". Cargá también el Costo, arriba."}
            {falloProveedores &&
              " No se pudieron traer los proveedores: podés guardar sin proveedor."}
          </p>
          {avisoDelProveedor ? (
            <p role="status" className="mt-1 text-sm text-amber-700">
              {avisoDelProveedor}
            </p>
          ) : null}
        </div>
      )}
      {creando
        ? // Afuera del formulario del producto: es otro formulario.
          createPortal(
            <SupplierEditor
              readOnly={false}
              token={token}
              organizationId={organizationId}
              {...(branchId ? { branchId } : {})}
              onClose={cerrarProveedor}
              onSaved={(_donde, aviso, guardado) => {
                setProveedores((antes) => [
                  ...antes.filter((p) => p.value !== guardado.id),
                  inventorySupplierOption(guardado),
                ]);
                cambiar({ proveedor: guardado.id });
                setAvisoDelProveedor(aviso ?? "");
                cerrarProveedor();
              }}
            />,
            document.body,
          )
        : null}
    </section>
  );
}
