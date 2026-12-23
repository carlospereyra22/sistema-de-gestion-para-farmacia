import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Search, ShoppingCart, X } from "lucide-react";
import { Boton } from "./boton";
import type { CatalogProduct, StockLot } from "./lib/api";
import { SinConexionError } from "./lib/api-fetch";
import {
  buscarParaInicio,
  buscarParaInicioEnLaPc,
  MINIMO_PARA_BUSCAR,
  type ProductoDeInicio,
  type ResultadoDeInicio,
} from "./lib/buscador-de-inicio";
import { TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { useConectividad } from "./lib/conectividad";
import { fichaDeProducto } from "./lib/ficha-producto";
import { saleProductDetail } from "./lib/sale-catalog";
import { stockLevel } from "./lib/stock-level";
import { useMinimoDe } from "./lib/stock-minimos";
import { ESPERA_AL_ESCRIBIR_MS } from "./lib/use-productos-paginados";
import { ProductThumbnail } from "./product-image";

const COLOR_DEL_STOCK = {
  out: "text-rose-700",
  low: "text-amber-700",
  ok: "text-emerald-700",
};

const pesos = (minor: string) =>
  (Number(minor) / 100).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
  });

export function ResultadosDeProductos({
  filas,
  token,
  organizationId,
  onVender,
}: {
  filas: ProductoDeInicio[];
  token: string;
  organizationId: string;
  /** Sin él (no puede vender) no se muestra el botón. */
  onVender?: (productId: string) => void;
}) {
  const minimoDe = useMinimoDe();
  return (
    <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
      {filas.map(({ producto, precioMinor, disponible }) => {
        const detalle = [
          producto.laboratory?.name ?? producto.brand,
          saleProductDetail(producto),
          producto.category?.name,
        ]
          .filter(Boolean)
          .join(" · ");
        const codigo = (
          producto.barcodes.find(({ primary }) => primary) ??
          producto.barcodes[0]
        )?.code;
        return (
          <li
            key={producto.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-teal-50/40"
          >
            <ProductThumbnail
              token={token}
              organizationId={organizationId}
              productId={producto.id}
              version={producto.image?.updatedAt}
              name={producto.name}
              ficha={fichaDeProducto(producto, { stock: disponible })}
            />
            <div className="min-w-0 flex-1 basis-28 sm:basis-48">
              <p className="break-words text-sm font-semibold text-slate-900">
                {producto.name}
              </p>
              {detalle && (
                <p className="mt-0.5 break-words text-xs text-slate-500">
                  {detalle}
                </p>
              )}
              {codigo && (
                <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                  Código {codigo}
                </p>
              )}
            </div>
            <div className="ml-auto flex items-center gap-4">
              <div className="min-w-28 text-right">
                <p className="whitespace-nowrap text-base font-bold tabular-nums text-slate-900">
                  {precioMinor === null ? "Sin precio" : pesos(precioMinor)}
                </p>
                <p
                  className={`mt-0.5 text-xs font-medium tabular-nums ${COLOR_DEL_STOCK[stockLevel(disponible, minimoDe(producto))]}`}
                >
                  {disponible > 0
                    ? `${disponible.toLocaleString("es-AR")} en stock`
                    : "Sin stock"}
                </p>
              </div>
              {onVender && (
                <Boton
                  variante="suave"
                  icono={<ShoppingCart size={15} />}
                  aria-label={`Vender ${producto.name}`}
                  disabled={disponible <= 0 || precioMinor === null}
                  onClick={() => onVender(producto.id)}
                >
                  Vender
                </Boton>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

type Busqueda = ResultadoDeInicio & { texto: string; enLaPc: boolean };

/**
 * Buscador de Inicio de las empresas sin la base de medicamentos (SISTEMA-184):
 * ocupa el lugar del buscador de medicamentos y busca en sus productos.
 */
export function DashboardProductSearch({
  token,
  organizationId,
  branchId,
  products,
  stock,
  revisionDeStock = 0,
  active = true,
  onVender,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  /** Sólo tienen datos sin conexión: lo guardado en la PC. */
  products: CatalogProduct[];
  stock: StockLot[];
  /** Sube al cambiar el stock: se vuelve a buscar lo escrito. */
  revisionDeStock?: number;
  active?: boolean;
  onVender?: (productId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [busqueda, setBusqueda] = useState<Busqueda>();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const { enLinea } = useConectividad();
  const texto = query.trim();

  useEffect(() => {
    if (!active) return;
    setError("");
    if (texto.length < MINIMO_PARA_BUSCAR) {
      setBusqueda(undefined);
      setCargando(false);
      return;
    }
    const controlador = new AbortController();
    const { signal } = controlador;
    setCargando(true);
    const buscar = async () => {
      const enLaPc = async () => ({
        ...(await buscarParaInicioEnLaPc(products, stock, texto, signal)),
        enLaPc: true,
      });
      try {
        const resultado =
          !enLinea || token === TOKEN_SIN_CONEXION
            ? await enLaPc()
            : await buscarParaInicio(
                token,
                organizationId,
                branchId,
                texto,
                signal,
              )
                .then((datos) => ({ ...datos, enLaPc: false }))
                .catch((causa: unknown) => {
                  // Se cortó recién y la copia de la PC todavía no cargó.
                  if (causa instanceof SinConexionError && products.length)
                    return enLaPc();
                  throw causa;
                });
        if (!signal.aborted) setBusqueda({ ...resultado, texto });
      } catch (causa) {
        if (signal.aborted) return;
        setBusqueda(undefined);
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudieron buscar los productos.",
        );
      } finally {
        if (!signal.aborted) setCargando(false);
      }
    };
    const temporizador = window.setTimeout(
      () => void buscar(),
      ESPERA_AL_ESCRIBIR_MS,
    );
    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [
    active,
    texto,
    token,
    organizationId,
    branchId,
    products,
    stock,
    revisionDeStock,
    enLinea,
  ]);

  const limpiar = () => {
    setQuery("");
    campo.current?.focus();
  };

  return (
    <section aria-labelledby="product-search-title" className="cash-card p-0!">
      <div className="p-4">
        <div className="cash-card-heading">
          <span className="cash-icon">
            <Search size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 id="product-search-title">Buscador de productos</h2>
            <p className="text-xs text-slate-500">
              Consultá el precio y el stock de esta sucursal.
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:ring-2 focus-within:ring-teal-500">
            {cargando ? (
              <LoaderCircle
                size={17}
                aria-hidden="true"
                className="shrink-0 animate-spin text-teal-600"
              />
            ) : (
              <Search
                size={17}
                aria-hidden="true"
                className="shrink-0 text-teal-600"
              />
            )}
            <input
              ref={campo}
              type="text"
              aria-label="Nombre, marca o código del producto"
              autoComplete="off"
              value={query}
              maxLength={120}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  limpiar();
                }
              }}
              placeholder="Escribí el nombre o la marca, o escaneá el código…"
              className="h-12 w-full min-w-0 border-0! bg-transparent p-0 text-sm! shadow-none! outline-none!"
            />
            {query && (
              <button
                type="button"
                onClick={limpiar}
                aria-label="Borrar la búsqueda"
                className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
      <div
        aria-busy={cargando}
        className={
          busqueda || error ? "border-t border-niebla-935 p-3 sm:p-4" : ""
        }
      >
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
          >
            {error}
          </p>
        )}
        {busqueda?.enLaPc && (
          <p
            role="note"
            className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
          >
            Sin conexión: precio general y stock guardados en esta PC.
          </p>
        )}
        {busqueda && busqueda.filas.length > 0 && (
          <ResultadosDeProductos
            filas={busqueda.filas}
            token={token}
            organizationId={organizationId}
            onVender={onVender}
          />
        )}
        <p
          role="status"
          className={
            busqueda &&
            (!busqueda.filas.length || busqueda.total > busqueda.filas.length)
              ? `text-sm text-slate-600 ${busqueda.filas.length ? "mt-3" : ""}`
              : "sr-only"
          }
        >
          {!busqueda
            ? ""
            : !busqueda.filas.length
              ? `No hay productos que coincidan con “${busqueda.texto}”.`
              : busqueda.total > busqueda.filas.length
                ? `Se muestran ${busqueda.filas.length} de ${busqueda.total.toLocaleString("es-AR")}. Seguí escribiendo para precisar.`
                : `${busqueda.total} ${busqueda.total === 1 ? "producto encontrado" : "productos encontrados"}.`}
        </p>
      </div>
    </section>
  );
}
