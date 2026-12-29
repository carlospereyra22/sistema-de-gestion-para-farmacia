import { Undo2, X } from "lucide-react";
import { Espera } from "./espera";
import type { VistaPreviaDelAjuste } from "./lib/ajuste-masivo";
import { money } from "./lib/importe-en-pesos";

/**
 * Cómo quedan los precios del ajuste masivo. Con la cruz se saca un producto
 * que no se quiere ajustar (SISTEMA-221); se puede volver a poner.
 */
export function AjusteMasivoVista({
  vista,
  cargando,
  conAjuste,
  baja,
  sacados,
  disabled = false,
  onSacar,
  onDeshacer,
  onVolverTodos,
}: {
  vista: VistaPreviaDelAjuste | null;
  cargando: boolean;
  conAjuste: boolean;
  baja: boolean;
  /** Cuántos se sacaron. */
  sacados: number;
  disabled?: boolean;
  /** Sin esto no se muestra la cruz. */
  onSacar?: (productId: string) => void;
  onDeshacer: () => void;
  onVolverTodos: () => void;
}) {
  // El único que queda no se saca: para eso está Cancelar.
  const conCruz = Boolean(onSacar) && (vista?.cantidad ?? 0) > 1;
  const enlace =
    "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50";
  return (
    <>
      <div
        aria-busy={cargando}
        className={`mt-2 h-72 overflow-auto rounded-xl border border-slate-200 transition-opacity lg:h-auto lg:min-h-72 lg:flex-[1_0_0px] ${cargando && vista ? "opacity-60 delay-500" : ""}`}
      >
        <table className="w-full text-sm tabular-nums">
          <thead className="sticky top-0 z-10 bg-niebla-973 text-xs uppercase tracking-wide text-slate-500">
            <tr className="text-left">
              <th className="px-3 py-2.5 font-semibold">Producto</th>
              <th className="hidden whitespace-nowrap px-3 py-2.5 text-right font-semibold sm:table-cell">
                Actual
              </th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                Nuevo
              </th>
              {conCruz && (
                <th className="w-10">
                  <span className="sr-only">Sacar</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {/* Unos ejemplos (SISTEMA-175): el ajuste vale para todos. */}
            {(vista?.ejemplos ?? []).map((fila) => (
              <tr key={fila.productId}>
                <td className="px-3 py-2.5 text-slate-700">
                  {fila.name}
                  {/* En el celular va acá, para que entre la cruz. */}
                  <span className="block text-xs text-slate-500 sm:hidden">
                    {money(fila.expectedMinor)}
                  </span>
                </td>
                <td className="hidden whitespace-nowrap px-3 py-2.5 text-right text-slate-500 sm:table-cell">
                  {money(fila.expectedMinor)}
                </td>
                <td
                  data-signo="bien"
                  className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold ${fila.amountMinor === fila.expectedMinor ? "text-slate-600" : baja ? "text-orange-700" : "text-teal-700"}`}
                >
                  {conAjuste ? money(fila.amountMinor) : "—"}
                </td>
                {conCruz && (
                  <td className="py-1 pr-2 text-right">
                    <button
                      type="button"
                      title="No ajustar"
                      aria-label={`No ajustar ${fila.name}`}
                      disabled={disabled}
                      className="inline-flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                      onClick={() => onSacar?.(fila.productId)}
                    >
                      <X size={16} aria-hidden />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {vista?.cantidad === 0 && (
              <tr>
                <td
                  colSpan={3}
                  className="px-3 py-8 text-center text-slate-500"
                >
                  No hay productos con esa elección.
                </td>
              </tr>
            )}
            {!vista && (
              <tr>
                <td
                  colSpan={3}
                  className="px-3 py-8 text-center text-slate-500"
                >
                  {cargando ? (
                    <Espera>Buscando los productos…</Espera>
                  ) : (
                    "No se pudieron mostrar los productos."
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {vista?.listaActualizada && vista.cantidad > vista.ejemplos.length ? (
          <p className="border-t border-slate-100 px-3 py-2.5 text-xs text-slate-500">
            Y {(vista.cantidad - vista.ejemplos.length).toLocaleString("es-AR")}{" "}
            productos más{conAjuste ? " con el mismo ajuste" : ""}.
          </p>
        ) : null}
      </div>
      {sacados > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-1 text-sm text-slate-600">
          <span role="status" className="mr-auto">
            {sacados === 1
              ? "1 producto no se ajusta"
              : `${sacados.toLocaleString("es-AR")} productos no se ajustan`}
          </span>
          <button
            type="button"
            disabled={disabled}
            className={enlace}
            onClick={onDeshacer}
          >
            <Undo2 size={15} aria-hidden />
            Deshacer
          </button>
          {sacados > 1 && (
            <button
              type="button"
              disabled={disabled}
              className={enlace}
              onClick={onVolverTodos}
            >
              Volver a poner todos
            </button>
          )}
        </div>
      )}
    </>
  );
}
