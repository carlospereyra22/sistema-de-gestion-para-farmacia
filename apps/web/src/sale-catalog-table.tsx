import { matizDeCategoria } from "./lib/matices";
import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { type ReactNode, useEffect, useRef } from "react";
import type { CatalogProduct } from "./lib/api";
import { useAvisoFlotante } from "./aviso-flotante";
import { ContenidoAviso } from "./contenido-aviso";
import { saleCatalogRowId, saleProductDetail } from "./lib/sale-catalog";
import type { GrupoDeModelo } from "./lib/modelos";
import { stockLevel } from "./lib/stock-level";
import { useMinimoDe } from "./lib/stock-minimos";
import { ProductThumbnail } from "./product-image";
import { useTextosDelRubro } from "./lib/empresas";
import { fichaDeModelo, fichaDeProducto } from "./lib/ficha-producto";
import { Espera } from "./espera";

const money = (minor: string | number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(
    Number(minor) / 100,
  );
const amount = (minor: string | number) =>
  new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(minor) / 100);

export type SaleCatalogRow = {
  product: CatalogProduct;
  available: number;
  expired: number;
  /** Etiqueta de la oferta vigente (SISTEMA-103), ej. "2x1". */
  offer?: string;
  /** La oferta y sus productos, para el aviso al pasar el mouse. */
  offerInfo?: { nombre: string; lineas: string[] };
  /** El renglón es un modelo: talle y color se eligen después (SISTEMA-184). */
  grupo?: GrupoDeModelo;
};

// La seleccion se maneja desde el buscador (aria-activedescendant): el foco
// queda en el campo para que el lector de codigos siga entrando ahi.
export function SaleCatalogTable({
  token,
  organizationId,
  idPrefix,
  rows,
  iniciales,
  clave,
  esperando = false,
  sinResultados,
  vacio = "No hay productos para esta búsqueda.",
  selectedId,
  hiddenCount = 0,
  onSelect,
  onAdd,
}: {
  token: string;
  organizationId: string;
  idPrefix: string;
  rows: SaleCatalogRow[];
  iniciales?: SaleCatalogRow[];
  clave?: string;
  esperando?: boolean;
  /** Por qué no hay filas, si no es que la búsqueda no encontró nada. */
  sinResultados?: ReactNode;
  /** Qué decir si contestó y no hay ninguno (`motivoSinProductos`). */
  vacio?: string;
  selectedId?: string;
  hiddenCount?: number;
  onSelect: (productId: string) => void;
  onAdd: (productId: string) => void;
}) {
  const t = useTextosDelRubro();
  // Mínimo para volver a pedir de cada producto en la sucursal (SISTEMA-178).
  const minimoDe = useMinimoDe();
  const memoria = useMemoriaDePantallas();
  // La instantánea sirve sólo para leer. Hasta recibir los precios y los lotes
  // actuales no se puede seleccionar ni agregar desde estas filas.
  useEffect(() => {
    if (memoria && clave && !esperando) {
      memoria.ventas = { clave, filas: rows };
      memoria.mostrador = undefined;
    }
  }, [memoria, clave, esperando, rows]);
  // Mientras llega otra búsqueda, otro filtro u otra lista de precios quedan
  // las filas anteriores, sin poder elegirlas: la lista cambia una sola vez y
  // no se vacía en el medio (SISTEMA-194).
  const ultimasRef = useRef<{ rows: SaleCatalogRow[]; hiddenCount: number }>(
    undefined,
  );
  useEffect(() => {
    if (!esperando) ultimasRef.current = { rows, hiddenCount };
  }, [esperando, rows, hiddenCount]);
  const ultimas = ultimasRef.current;
  const visibles = !esperando
    ? rows
    : clave && memoria?.ventas?.clave === clave
      ? memoria.ventas.filas
      : ultimas?.rows.length
        ? ultimas.rows
        : !memoria?.ventas && iniciales?.length
          ? iniciales
          : rows;
  const masFilas = esperando
    ? visibles === ultimas?.rows
      ? ultimas.hiddenCount
      : 0
    : hiddenCount;
  useEffect(() => {
    if (!selectedId) return;
    document
      .getElementById(saleCatalogRowId(idPrefix, selectedId))
      ?.scrollIntoView({ block: "nearest" });
  }, [idPrefix, selectedId]);
  return (
    // La tabla se adapta a su propio ancho (container query): angosta, oculta Categoría.
    <div
      data-posicion="ventas"
      className="sale-catalog-card @container min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-white"
    >
      <table
        id={idPrefix}
        role="grid"
        aria-busy={esperando}
        aria-label="Catálogo de productos"
        className="w-full table-fixed text-sm"
      >
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2.5 text-left">
              Producto
              {esperando && !!visibles.length && (
                <span
                  className="aparece-si-tarda ml-2 font-normal normal-case"
                  role="status"
                >
                  Actualizando…
                </span>
              )}
            </th>
            <th className="sale-catalog-category hidden w-32 px-2 py-2.5 text-left @min-[34rem]:table-cell">
              Categoría
            </th>
            <th className="w-16 px-2 py-2.5 text-right @max-[24rem]:w-14 @max-[24rem]:px-1 @min-[34rem]:w-[76px]">
              Stock
            </th>
            {/* Ancho para importes de hasta $ 99.999.999,99 sin cortar. */}
            <th className="w-[132px] px-3 py-2.5 text-right @max-[24rem]:w-[104px] @max-[24rem]:pl-1">
              Precio
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {visibles.map((fila) => {
            const { product, available, expired, grupo } = fila;
            // La oferta puede ser de un solo talle: se ve al elegirlo.
            const offer = grupo ? undefined : fila.offer;
            const offerInfo = fila.offerInfo;
            const nombre = grupo?.nombre ?? product.name;
            const level = stockLevel(available, minimoDe(product));
            const price = product.prices[0]?.amountMinor;
            const selected = product.id === selectedId;
            const detail = grupo
              ? `${grupo.combinaciones} talles y colores`
              : saleProductDetail(product);
            const stockLabel =
              level === "out" ? "sin stock" : `${available} disponibles`;
            return (
              <tr
                key={product.id}
                id={saleCatalogRowId(idPrefix, product.id)}
                aria-selected={selected}
                aria-label={`${nombre}, ${stockLabel}, ${grupo?.variosPrecios ? "precio según talle" : price === undefined ? "sin precio" : money(price)}`}
                aria-disabled={esperando || undefined}
                onClick={esperando ? undefined : () => onSelect(product.id)}
                onDoubleClick={esperando ? undefined : () => onAdd(product.id)}
                className={`cursor-pointer transition-colors ${selected ? "bg-teal-50/60 shadow-[inset_3px_0_0_var(--color-marca-600)]" : "hover:bg-slate-50/70"} ${level === "out" ? "opacity-75" : ""}`}
              >
                <td className="px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-3 @max-[24rem]:gap-2">
                    {/* Sin ampliar: un clic en la fila sólo la elige. */}
                    <ProductThumbnail
                      token={token}
                      organizationId={organizationId}
                      productId={product.id}
                      name={nombre}
                      version={product.image?.updatedAt}
                      preview={false}
                      ficha={
                        grupo
                          ? fichaDeModelo(product, grupo)
                          : fichaDeProducto(product, { stock: available })
                      }
                    />
                    <div className="min-w-0">
                      <span
                        className="block truncate text-[15px] font-medium text-slate-900 @max-[24rem]:line-clamp-2 @max-[24rem]:text-sm @max-[24rem]:whitespace-normal"
                        title={nombre}
                      >
                        {offer && (
                          <EtiquetaOferta label={offer} info={offerInfo} />
                        )}
                        {nombre}
                      </span>
                      {level === "out" && expired > 0 ? (
                        <span className="block truncate text-xs text-rose-600">
                          {expired} vencidas · no vendibles
                        </span>
                      ) : (
                        <span
                          className="block truncate text-xs text-slate-500"
                          title={detail || undefined}
                        >
                          {detail || t("Sin detalle farmacéutico")}
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="sale-catalog-category hidden px-2 py-2 @min-[34rem]:table-cell">
                  {product.category ? (
                    <span
                      className="texto-matiz block truncate text-sm text-slate-600"
                      data-matiz={matizDeCategoria(product.category.name)}
                      title={product.category.name}
                    >
                      {product.category.name}
                    </span>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-2 py-2 text-right tabular-nums @max-[24rem]:px-1">
                  {level === "out" ? (
                    <span className="inline-flex h-[22px] items-center whitespace-nowrap rounded-full bg-slate-100 px-2 text-[11px] font-medium text-slate-600 @max-[24rem]:h-auto @max-[24rem]:rounded-md @max-[24rem]:px-1.5 @max-[24rem]:py-1 @max-[24rem]:text-center @max-[24rem]:leading-3 @max-[24rem]:whitespace-normal">
                      Sin stock
                    </span>
                  ) : level === "low" ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                      <span
                        aria-hidden
                        className="size-[7px] rounded-full bg-ambar-798"
                      />
                      {available}
                    </span>
                  ) : (
                    available
                  )}
                </td>
                <td className="whitespace-nowrap py-2 pl-2 pr-3 text-right font-semibold tabular-nums">
                  {grupo?.variosPrecios ? (
                    <span className="text-sm font-medium text-slate-600">
                      Según talle
                    </span>
                  ) : price === undefined ? (
                    "—"
                  ) : (
                    // El importe reserva el ancho de 9.999.999,99: todos los $ quedan
                    // en la misma vertical y sólo un precio mayor corre el suyo.
                    <span className="inline-flex items-baseline gap-1">
                      <span aria-hidden>$</span>
                      <span className="inline-block min-w-[10.5ch] text-right @max-[24rem]:min-w-0">
                        {amount(price)}
                      </span>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!visibles.length && (
        <p className="px-3 py-8 text-center text-sm text-slate-500">
          {sinResultados ??
            (esperando ? <Espera>Buscando productos…</Espera> : vacio)}
        </p>
      )}
      {masFilas > 0 && (
        <p className="border-t border-slate-100 px-3 py-2 text-center text-xs text-slate-500">
          Hay {masFilas} productos más. Escribí para acotar la búsqueda.
        </p>
      )}
    </div>
  );
}

/** Etiqueta de la oferta con el aviso del sistema: nombre y productos. */
function EtiquetaOferta({
  label,
  info,
}: {
  label: string;
  info?: { nombre: string; lineas: string[] };
}) {
  const { disparadores, aviso } = useAvisoFlotante();
  return (
    <>
      <span
        {...(info ? disparadores : {})}
        className="mr-1.5 rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-bold text-rose-700"
      >
        {label}
      </span>
      {info &&
        aviso(
          <ContenidoAviso titulo={info.nombre}>
            <ul className="space-y-0.5">
              {info.lineas.map((linea) => (
                <li key={linea}>{linea}</li>
              ))}
            </ul>
          </ContenidoAviso>,
        )}
    </>
  );
}
