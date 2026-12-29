import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Loader2, Shirt } from "lucide-react";

import type { CatalogProduct } from "./lib/api";
import { ejesDe, borradorDeModelo, type GrupoDeModelo } from "./lib/modelos";
import { chipAccion, chipTexto } from "./lib/chip-venta";
import { PayableDialog } from "./supplier-payables/dialog";

const money = (minor: string | number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );
const cantidad = (n: number) => n.toLocaleString("es-AR");

/** El cuadro de abajo de Ventas cuando lo elegido es un modelo. */
export function SaleModeloDetail({
  grupo,
  precio,
  foto,
  onElegir,
  onLimpiar,
}: {
  grupo: GrupoDeModelo;
  precio?: string;
  foto: ReactNode;
  onElegir: () => void;
  onLimpiar: () => void;
}) {
  return (
    <div
      aria-label="Modelo elegido"
      className="sale-product-detail @container/detalle flex min-h-[108px] shrink-0 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-1"
    >
      <div className="shrink-0 @max-[27rem]/detalle:hidden">{foto}</div>
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-base font-semibold text-slate-900"
          title={grupo.nombre}
        >
          {grupo.nombre}
        </p>
        <p className="text-sm text-slate-500">
          {cantidad(grupo.combinaciones)} talles y colores ·{" "}
          {grupo.disponible > 0
            ? `${cantidad(grupo.disponible)} disponibles`
            : "Sin stock vendible"}
        </p>
        <p className="mt-1 text-lg font-bold tabular-nums text-teal-800">
          {grupo.variosPrecios
            ? "Precio según talle"
            : precio === undefined
              ? "—"
              : money(precio)}
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-1.5">
        <button
          type="button"
          onClick={onElegir}
          className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-[0.65rem] bg-teal-700 px-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
        >
          <Shirt size={16} /> Elegir talle
          <kbd className="@max-[31rem]/detalle:hidden rounded border border-blanco/60 px-1 text-[10px] font-medium">
            Enter
          </kbd>
        </button>
        <button
          type="button"
          onClick={onLimpiar}
          className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-[0.65rem] border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Limpiar
          <kbd className="@max-[31rem]/detalle:hidden rounded border border-slate-300 px-1 text-[10px] font-medium">
            Esc
          </kbd>
        </button>
      </div>
    </div>
  );
}

/** En el cuadro de una combinación: cambiar a otro talle o color. */
export function OtroTallePastilla({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={chipAccion}>
      <Shirt size={13} aria-hidden />
      <span className={chipTexto}>Otro talle o color</span>
    </button>
  );
}

/**
 * Talle y color de la prenda que se vende: cada casillero muestra cuántas
 * quedan. Tocarlo la suma a la venta. Con el teclado, flechas y Enter.
 */
export function ElegirCombinacionDialog({
  nombre,
  productos,
  cargando,
  error,
  disponible,
  enVenta,
  onElegir,
  onClose,
}: {
  nombre: string;
  /** Las combinaciones activas, con el precio de esta venta. */
  productos: readonly CatalogProduct[];
  cargando: boolean;
  error?: string;
  disponible: (productId: string) => number;
  enVenta: (productId: string) => number;
  onElegir: (productId: string) => void;
  onClose: () => void;
}) {
  const tabla = useRef<HTMLTableElement>(null);
  const { talles, colores } = ejesDe(
    borradorDeModelo({
      id: "",
      nombre,
      categoryId: null,
      laboratoryId: null,
      combinaciones: productos.map((p) => ({
        productId: p.id,
        talle: p.talle ?? null,
        color: p.color ?? null,
        activo: true,
        priceMinor: null,
        barcode: null,
        disponible: 0,
      })),
    }),
  );
  const de = (talle: string, color: string) =>
    productos.find(
      (p) =>
        (p.talle ?? "").toLowerCase() === talle.toLowerCase() &&
        (p.color ?? "").toLowerCase() === color.toLowerCase(),
    );
  const precios = new Set(productos.map((p) => p.prices[0]?.amountMinor));
  const unPrecio = precios.size === 1 ? [...precios][0] : undefined;
  useEffect(() => {
    if (!cargando)
      tabla.current
        ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
        ?.focus();
  }, [cargando]);
  // Las flechas saltan los casilleros vacíos y los que no tienen stock.
  const mover = (event: KeyboardEvent<HTMLTableElement>) => {
    const paso = {
      ArrowRight: [0, 1],
      ArrowLeft: [0, -1],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
    }[event.key];
    const actual = (event.target as HTMLElement).closest("button");
    if (!paso || !actual) return;
    event.preventDefault();
    // Primero en la misma línea; si ahí no queda ninguno, el más cercano de la
    // siguiente: así se llega a todos con las flechas.
    const lugar = (boton: HTMLButtonElement) => {
      const filas = Number(boton.dataset.fila) - Number(actual.dataset.fila);
      const columnas =
        Number(boton.dataset.columna) - Number(actual.dataset.columna);
      const avance = filas * paso[0]! + columnas * paso[1]!;
      const desvio = Math.abs(paso[0] ? columnas : filas);
      return { boton, avance, desvio };
    };
    [
      ...(tabla.current?.querySelectorAll<HTMLButtonElement>(
        "button[data-fila]:not(:disabled)",
      ) ?? []),
    ]
      .map(lugar)
      .filter(({ avance }) => avance > 0)
      .sort(
        (a, b) =>
          Number(a.desvio > 0) - Number(b.desvio > 0) ||
          a.avance - b.avance ||
          a.desvio - b.desvio,
      )[0]
      ?.boton.focus();
  };
  return (
    <PayableDialog title={nombre} icono={<Shirt size={20} />} onClose={onClose}>
      <p className="-mt-2 mb-4 text-sm text-slate-500">
        Tocá el talle y color que llevás a la venta. El número es lo que queda.
        {unPrecio && (
          <>
            {" "}
            Precio:{" "}
            <strong className="tabular-nums text-teal-800">
              {money(unPrecio)}
            </strong>
          </>
        )}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      ) : cargando ? (
        <p className="aparece-si-tarda flex items-center gap-2 py-6 text-sm text-slate-500">
          <Loader2 size={15} className="animate-spin" /> Cargando talles…
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table ref={tabla} onKeyDown={mover} className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 text-left font-semibold"
                >
                  Talle
                </th>
                {colores.map((color) => (
                  <th
                    key={color}
                    scope="col"
                    className="min-w-24 px-2 py-2.5 text-center font-semibold"
                  >
                    {color || (colores.length > 1 ? "Sin color" : "Quedan")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {talles.map((talle, fila) => (
                <tr key={talle}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 whitespace-nowrap bg-white px-3 py-2 text-left font-medium text-slate-800"
                  >
                    {talle || "Único"}
                  </th>
                  {colores.map((color, columna) => {
                    const producto = de(talle, color);
                    if (!producto)
                      return (
                        <td
                          key={color}
                          className="px-2 py-2 text-center text-slate-400"
                        >
                          —
                        </td>
                      );
                    const llevadas = enVenta(producto.id);
                    const quedan = disponible(producto.id) - llevadas;
                    const precio = producto.prices[0]?.amountMinor;
                    return (
                      <td key={color} className="px-2 py-2">
                        <button
                          type="button"
                          data-fila={fila}
                          data-columna={columna}
                          disabled={quedan <= 0 || precio === undefined}
                          aria-label={`${producto.name}, ${quedan > 0 ? `quedan ${quedan}` : "sin stock"}`}
                          onClick={() => onElegir(producto.id)}
                          className="flex min-h-12 w-full flex-col items-center justify-center rounded-lg border border-marca-908 bg-marca-970 px-2 py-1.5 text-marca-535 transition-colors hover:border-teal-300 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                        >
                          <span className="text-base font-bold tabular-nums">
                            {quedan > 0 ? cantidad(quedan) : "Sin stock"}
                          </span>
                          {!unPrecio && precio !== undefined && (
                            <span className="text-sm tabular-nums">
                              {money(precio)}
                            </span>
                          )}
                          {llevadas > 0 && (
                            <span className="text-sm">
                              {cantidad(llevadas)} en la venta
                            </span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PayableDialog>
  );
}
