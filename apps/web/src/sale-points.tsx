import { useEffect, useState } from "react";
import { Store } from "lucide-react";

import { ProductFilterSelect } from "./product-filter-select";
import type { PedidoCatalogoParaVender } from "./lib/puntos-api";

const money = (minor: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    minor / 100,
  );

/**
 * Puntos del cliente en el pie de la venta (SISTEMA-129). Sólo con un cliente
 * cargado (nunca Público general), con conexión y con el canal activo. Se usan
 * como descuento: la API revalida saldo, mínimo y tope al cobrar.
 */
export function SalePoints({
  disponibles,
  maximo,
  minimo,
  usados,
  descuentoMinor,
  disabled,
  sinConexion,
  canalActivo,
  pedidos,
  pedidoId,
  onUsar,
  onPedido,
}: {
  /** Puntos que puede usar en esta venta (con los del pedido elegido). */
  disponibles: number;
  /** Lo máximo que se puede usar en esta compra (tope y saldo). */
  maximo: number;
  minimo: number;
  usados: number;
  descuentoMinor: number;
  disabled: boolean;
  sinConexion: boolean;
  /** El canal de esta venta (Farmacia, o Catálogo si vende un pedido) está activo. */
  canalActivo: boolean;
  pedidos: PedidoCatalogoParaVender[];
  pedidoId: string;
  onUsar: (puntos: number) => void;
  onPedido: (id: string) => void;
}) {
  const [texto, setTexto] = useState(usados ? String(usados) : "");
  useEffect(() => {
    setTexto(usados ? String(usados) : "");
  }, [usados]);
  const aplicar = (valor: string) => {
    const numero = valor ? Number(valor) : 0;
    onUsar(Number.isInteger(numero) ? Math.min(numero, maximo) : 0);
  };
  const bloqueado = disabled || sinConexion || !canalActivo || maximo <= 0;
  const ayuda = sinConexion
    ? "Sin conexión no se usan puntos"
    : !canalActivo
      ? "Los puntos están en pausa"
      : maximo <= 0
        ? minimo > disponibles
          ? `Necesita ${minimo.toLocaleString("es-AR")} para canjear`
          : "No alcanza para canjear"
        : `Hasta ${maximo.toLocaleString("es-AR")} en esta compra`;
  return (
    <div className="sale-points">
      <p className="text-xs font-semibold text-slate-700">
        Puntos del cliente{" "}
        <span className="font-normal text-slate-500">
          · {disponibles.toLocaleString("es-AR")} disponibles
        </span>
      </p>
      <div className="mt-1.5 flex items-center gap-1.5">
        <label className="flex h-9 w-24 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm tabular-nums focus-within:border-marca-550">
          <input
            aria-label="Puntos a usar"
            type="text"
            inputMode="numeric"
            disabled={bloqueado}
            value={texto}
            placeholder="0"
            onChange={(event) =>
              setTexto(event.target.value.replace(/\D/g, ""))
            }
            onBlur={() => aplicar(texto)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.ctrlKey) {
                event.preventDefault();
                event.stopPropagation();
                aplicar(texto);
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-right outline-none disabled:opacity-50"
          />
          <span aria-hidden className="text-xs text-slate-500">
            pts
          </span>
        </label>
        {!bloqueado && usados !== maximo ? (
          <button
            type="button"
            onClick={() => onUsar(maximo)}
            className="h-9 rounded-lg px-2 text-teal-700 hover:bg-teal-50"
          >
            {/* En un span: "font: inherit" de los botones pisaría el tamaño. */}
            <span className="text-xs font-semibold whitespace-nowrap">
              Usar todos
            </span>
          </button>
        ) : null}
        {descuentoMinor > 0 ? (
          <span
            aria-live="polite"
            className="ml-1 whitespace-nowrap text-sm font-semibold tabular-nums text-teal-700"
          >
            −{money(descuentoMinor)}
          </span>
        ) : (
          <span className="ml-1 whitespace-nowrap text-xs text-slate-500">
            {ayuda}
          </span>
        )}
      </div>
      {pedidos.length ? (
        <div className="mt-2 w-60">
          <ProductFilterSelect
            compact
            label="Pedido del catálogo"
            value={pedidoId}
            icon={<Store size={15} />}
            disabled={disabled}
            options={[
              { value: "", label: "Sin pedido del catálogo" },
              ...pedidos.map((pedido) => ({
                value: pedido.id,
                label: `Pedido #${pedido.number}${pedido.pointsReserved ? ` · ${pedido.pointsReserved.toLocaleString("es-AR")} pts apartados` : ""}`,
              })),
            ]}
            onChange={onPedido}
          />
        </div>
      ) : null}
    </div>
  );
}
