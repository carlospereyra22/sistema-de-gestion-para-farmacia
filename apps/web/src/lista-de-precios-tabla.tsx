import type { ReactNode } from "react";
import { Pencil, Trash2, TrendingUp } from "lucide-react";
import {
  CellText,
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableEsperando,
  DataTableRow,
  RowIconAction,
} from "./data-table";
import type { CatalogProduct } from "./lib/api";
import {
  diferenciaDePrecio,
  type Diferencia,
} from "./lib/diferencia-de-precio";
import { useTextosDelRubro } from "./lib/empresas";
import { fichaDeProducto } from "./lib/ficha-producto";
import type { PriceChange } from "./lib/price-lists-api";
import { ListPriceInput } from "./list-price-input";
import { ProductThumbnail } from "./product-image";

const importe = (valor: string | undefined) =>
  valor === undefined
    ? "Sin precio"
    : new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
      }).format(Number(valor) / 100);

const COLOR: Record<Diferencia["tipo"], string> = {
  sube: "bg-emerald-50 text-emerald-700",
  baja: "bg-orange-50 text-orange-700",
  igual: "bg-slate-100 text-slate-600",
  nuevo: "bg-sky-50 text-sky-700",
};

/**
 * Los productos de una lista (SISTEMA-209): la misma tabla que Productos, con
 * el precio nuevo para escribir y cuánto cambia antes de guardarlo. Con poco
 * lugar, la categoría y el laboratorio pasan debajo del nombre.
 */
export function ListaDePreciosTabla({
  token,
  organizationId,
  filas,
  precios,
  borrador,
  elegidos,
  ocupado,
  cargando,
  vacio,
  pie,
  onElegir,
  onElegirPagina,
  onPrecio,
  onEditar,
  onAjustar,
  onQuitar,
}: {
  token: string;
  organizationId: string;
  filas: readonly CatalogProduct[];
  precios: ReadonlyMap<string, string>;
  borrador: Readonly<Record<string, PriceChange>>;
  elegidos: ReadonlySet<string>;
  ocupado: boolean;
  /** Llega otra página: las filas de antes siguen a la vista. */
  cargando: boolean;
  /** Qué decir sin filas; sin definir, todavía no se sabe (filas grises). */
  vacio?: ReactNode;
  pie: ReactNode;
  onElegir: (id: string, elegido: boolean) => void;
  onElegirPagina: (elegidos: boolean) => void;
  onPrecio: (producto: CatalogProduct, monto: string | null) => void;
  onEditar: (producto: CatalogProduct) => void;
  onAjustar: (id: string) => void;
  /** Sin definir en el Precio general: de ahí no se quita nada. */
  onQuitar?: (id: string) => void;
}) {
  const t = useTextosDelRubro();
  return (
    <DataTable
      label="Productos de la lista"
      minWidthClass="min-w-[620px]"
      busy={cargando}
      atenuar={false}
      columns={[
        {
          label: (
            <input
              type="checkbox"
              className="size-4 align-middle accent-teal-700"
              aria-label="Elegir los productos de la página"
              disabled={!filas.length}
              checked={
                filas.length > 0 && filas.every((p) => elegidos.has(p.id))
              }
              onChange={(e) => onElegirPagina(e.target.checked)}
            />
          ),
          className: "w-10 pr-0",
        },
        { label: "Producto" },
        { label: "Categoría", className: "hidden @min-[1080px]:table-cell" },
        {
          label: t("Laboratorio"),
          className: "hidden @min-[1080px]:table-cell",
        },
        { label: "Precio actual", align: "right" },
        { label: "Nuevo precio", align: "right" },
        {
          label: "Cambio",
          align: "center",
          className: "w-32",
          hint: {
            title: "Cambio",
            text: "Cuánto sube o baja el precio que escribiste. Se aplica recién con «Guardar cambios».",
          },
        },
        { label: "Acciones", align: "center" },
      ]}
      footer={pie}
    >
      {!filas.length && vacio === undefined ? (
        <DataTableEsperando filas={10} columnas={8} />
      ) : null}
      {!filas.length && vacio !== undefined ? (
        <DataTableEmpty colSpan={8}>{vacio}</DataTableEmpty>
      ) : null}
      {filas.map((producto) => {
        const actual = precios.get(producto.id);
        const nuevo = borrador[producto.id]?.amountMinor;
        const diferencia =
          nuevo == null ? undefined : diferenciaDePrecio(actual, nuevo);
        const categoria =
          producto.category?.path ?? producto.category?.name ?? "Sin categoría";
        const laboratorio = producto.laboratory?.name ?? t("Sin laboratorio");
        return (
          <DataTableRow key={producto.id}>
            <DataTableCell className="w-10 pr-0">
              <input
                type="checkbox"
                className="size-4 align-middle accent-teal-700"
                aria-label={`Elegir ${producto.name}`}
                checked={elegidos.has(producto.id)}
                onChange={(e) => onElegir(producto.id, e.target.checked)}
              />
            </DataTableCell>
            <DataTableCell>
              <div className="flex min-w-52 items-center gap-3">
                <span className="hidden shrink-0 @min-[760px]:block">
                  <ProductThumbnail
                    token={token}
                    organizationId={organizationId}
                    productId={producto.id}
                    name={producto.name}
                    version={producto.image?.updatedAt}
                    ficha={fichaDeProducto(producto)}
                  />
                </span>
                <div className="min-w-0">
                  <CellText
                    primary={
                      <span className="font-semibold">{producto.name}</span>
                    }
                    secondary={producto.presentation}
                  />
                  <span className="mt-0.5 block text-xs text-slate-500 @min-[1080px]:hidden">
                    {categoria} · {laboratorio}
                  </span>
                </div>
              </div>
            </DataTableCell>
            <DataTableCell className="hidden text-slate-600 @min-[1080px]:table-cell">
              {categoria}
            </DataTableCell>
            <DataTableCell className="hidden text-slate-600 @min-[1080px]:table-cell">
              {laboratorio}
            </DataTableCell>
            <DataTableCell align="right" numeric>
              <span
                className={
                  diferencia && diferencia.tipo !== "nuevo"
                    ? "text-slate-500"
                    : "font-semibold text-slate-800"
                }
              >
                {importe(actual)}
              </span>
            </DataTableCell>
            <DataTableCell align="right" numeric>
              <ListPriceInput
                name={producto.name}
                amount={nuevo}
                disabled={ocupado}
                onChange={(monto) => onPrecio(producto, monto)}
              />
            </DataTableCell>
            <DataTableCell align="center" numeric>
              {diferencia ? (
                <span
                  className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${COLOR[diferencia.tipo]}`}
                >
                  {diferencia.texto}
                </span>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </DataTableCell>
            <DataTableCell>
              <div className="flex justify-center gap-1.5">
                <RowIconAction
                  label={`Editar producto ${producto.name}`}
                  title="Editar los datos del producto"
                  tone="edit"
                  disabled={ocupado}
                  onClick={() => onEditar(producto)}
                >
                  <Pencil size={16} />
                </RowIconAction>
                <RowIconAction
                  label={`Ajustar el precio de ${producto.name}`}
                  title="Subir o bajar por porcentaje o monto"
                  tone="neutral"
                  disabled={ocupado}
                  onClick={() => onAjustar(producto.id)}
                >
                  <TrendingUp size={16} />
                </RowIconAction>
                {onQuitar && (
                  <RowIconAction
                    label={`Quitar ${producto.name} de esta lista`}
                    title="Quitar de esta lista"
                    tone="danger"
                    disabled={ocupado}
                    onClick={() => onQuitar(producto.id)}
                  >
                    <Trash2 size={16} />
                  </RowIconAction>
                )}
              </div>
            </DataTableCell>
          </DataTableRow>
        );
      })}
    </DataTable>
  );
}
