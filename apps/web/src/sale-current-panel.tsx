import type { ReactNode } from "react";
import { ShoppingCart, Trash2, WalletCards } from "lucide-react";

const money = (minor: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    minor / 100,
  );

export function SaleCurrentPanel({
  lineCount,
  unitCount,
  totalMinor,
  offerSavingsMinor = 0,
  offerControl,
  offerNotice,
  checkoutDisabled,
  submitting,
  headerActions,
  context,
  lines,
  discount,
  points,
  prize,
  onClear,
  onCheckout,
}: {
  lineCount: number;
  unitCount: number;
  totalMinor: number;
  /** Ahorro por ofertas (SISTEMA-103), aparte del descuento general. */
  offerSavingsMinor?: number;
  /** Ver y quitar las ofertas de la venta, junto al ahorro. */
  offerControl?: ReactNode;
  /** "Agregá 1 más y llevás 3x2" y avisos de ofertas que cambiaron. */
  offerNotice?: ReactNode;
  checkoutDisabled: boolean;
  submitting: boolean;
  headerActions?: ReactNode;
  context: ReactNode;
  lines: ReactNode;
  discount: ReactNode;
  /** Puntos del cliente (SISTEMA-129); sin cliente o sin el módulo, nada. */
  points?: ReactNode;
  /** Premio canjeado en esta venta (SISTEMA-132): franja sobre el pie. */
  prize?: ReactNode;
  onClear: () => void;
  onCheckout: () => void;
}) {
  return (
    <section
      aria-labelledby="sale-current-title"
      className="sale-current-panel flex flex-col overflow-hidden sm:min-h-[585px] rounded-2xl border border-slate-200 bg-white shadow-sm lg:h-full lg:min-h-0"
    >
      <header className="flex items-center gap-3 px-5 pb-3 pt-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-marca-970 text-marca-535">
          <ShoppingCart size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="sale-current-title"
            className="text-lg font-semibold leading-6 text-slate-900"
          >
            Venta actual
          </h2>
          <p className="truncate text-xs text-slate-500">
            {lineCount
              ? `${lineCount} producto${lineCount === 1 ? "" : "s"} en el carrito · ${unitCount} unidad${unitCount === 1 ? "" : "es"}`
              : "Agregá productos para comenzar"}
          </p>
        </div>
        {/* "Vaciar venta" aparece a la izquierda: el "⋯" queda siempre en el
            mismo lugar, a la derecha (SISTEMA-132). */}
        {lineCount ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Vaciar venta"
            title="Vaciar venta"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white text-sm max-sm:w-9 sm:px-3 font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 size={15} aria-hidden />
            <span className="hidden sm:inline">Vaciar venta</span>
          </button>
        ) : null}
        {headerActions}
      </header>
      <div className="sale-current-context grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-3 border-b border-slate-200 px-5 pb-4">
        {context}
      </div>
      {lines}
      {offerNotice}
      {prize}
      {/* Pie en una sola fila si entra: deja el alto disponible para las
          líneas. El total y Cobrar son un solo bloque (SISTEMA-137): si el
          panel es angosto (monitores de 19", zoom) bajan juntos de renglón en
          vez de quedar Cobrar recortado por el borde del panel. */}
      {/* El pie mide su propio ancho (container query `pie`, SISTEMA-137):
          si no entra en una fila (monitores de 19", zoom), el ahorro por
          ofertas pasa a una línea chica debajo del descuento y el total con
          Cobrar siguen a la derecha, en vez de armar un bloque de tres pisos.
          Más angosto todavía, el total y Cobrar se achican un poco. */}
      <footer className="sale-current-footer @container/pie flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 @max-[39rem]/pie:flex-col @max-[39rem]/pie:items-start">
          {discount}
          {points}
          {(offerSavingsMinor > 0 || offerControl) && (
            <div className="text-xs font-semibold text-rose-700 @max-[39rem]/pie:flex @max-[39rem]/pie:items-baseline @max-[39rem]/pie:gap-1.5">
              {offerControl ?? <span>Ahorro por ofertas</span>}
              {offerSavingsMinor > 0 && (
                <span className="block whitespace-nowrap text-base tabular-nums @max-[39rem]/pie:text-sm">
                  −{money(offerSavingsMinor)}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="sale-current-checkout ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-2 @max-[31rem]/pie:gap-x-3">
          <div className="text-right">
            <p className="whitespace-nowrap text-xs font-semibold text-slate-600">
              Total a cobrar
              {/* Lo más angosto (1024 px): las unidades ya están arriba, en
                  «N productos en el carrito · N unidades». */}
              <span className="@max-[31rem]/pie:hidden">
                {" "}
                ({unitCount} unidad{unitCount === 1 ? "" : "es"})
              </span>
            </p>
            <strong className="sale-current-total block whitespace-nowrap text-[28px] font-bold leading-9 tracking-tight tabular-nums text-marca-535 @max-[31rem]/pie:text-2xl @max-[31rem]/pie:leading-8">
              {money(totalMinor)}
            </strong>
          </div>
          <button
            type="button"
            disabled={checkoutDisabled}
            onClick={onCheckout}
            // El atajo funciona igual; se muestra como ayuda para no recargar el botón.
            title="Cobrar (Ctrl + Enter)"
            aria-keyshortcuts="Control+Enter"
            className="sale-checkout-button flex min-h-14 items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-teal-700 px-6 @max-[31rem]/pie:px-4 text-lg font-semibold text-white shadow-sm hover:bg-teal-800 disabled:bg-slate-400"
          >
            <WalletCards size={20} />
            {submitting ? "Confirmando…" : "Cobrar"}
          </button>
        </div>
      </footer>
    </section>
  );
}
