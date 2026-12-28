import {
  BadgePercent,
  Box,
  CalendarDays,
  FilterX,
  Image,
  ListOrdered,
  Layers,
  Link,
  Package,
  Pill,
  Printer,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Tag,
} from "lucide-react";
import { IconoLaboratorio } from "./icono-laboratorio";
import { useState } from "react";
import {
  emptyCatalogAdditionalFilters,
  type CatalogAdditionalFilters,
} from "./lib/catalog-additional-filters";
import type { CatalogOptions } from "./lib/api";
import { ProductFilterSelect } from "./product-filter-select";
import { useModulo, useTextosDelRubro } from "./lib/empresas";

export type ProductCatalogFilters = {
  query: string;
  category: string;
  laboratory: string;
  status: string;
  stock: string;
  expiry: string;
  reference: string;
  lot: string;
  priceList: string;
  // "active": sólo los que tienen una oferta vigente.
  offer: string;
};
export function ProductCatalogToolbar({
  filters,
  onChange,
  options,
  additional = emptyCatalogAdditionalFilters,
  onAdditionalChange,
  priceLists = [],
  onPrint,
}: {
  filters: ProductCatalogFilters;
  onChange: (filters: ProductCatalogFilters) => void;
  options?: CatalogOptions;
  additional?: CatalogAdditionalFilters;
  onAdditionalChange: (filters: CatalogAdditionalFilters) => void;
  priceLists?: { id: string; name: string }[];
  /** Imprimir un pedido de cotización para las droguerías (SISTEMA-178). */
  onPrint?: () => void;
}) {
  const t = useTextosDelRubro();
  const conMedicamentos = useModulo("MEDICAMENTOS");
  // Cuenta todo lo que se aparta de la vista inicial, incluida la búsqueda.
  const count =
    Object.values(filters).filter(Boolean).length +
    Object.values(additional).filter(Boolean).length;
  // Estado, Lista de precios, Precio automático, Foto y Código de barras se
  // usan menos: quedan detrás de "Más filtros"; Tipo va arriba (SISTEMA-132)
  // y Ofertas ocupa el lugar de Estado (SISTEMA-178, pedidos del usuario).
  // Sin Medicamentos no hay Tipo y Estado vuelve a la fila principal, para
  // no dejar un hueco. Arranca abierto si alguno ya está activo.
  const estadoArriba = !conMedicamentos;
  const moreCount =
    (filters.status && !estadoArriba ? 1 : 0) +
    (filters.priceList ? 1 : 0) +
    [additional.reference, additional.image, additional.barcode].filter(Boolean)
      .length;
  const [moreOpen, setMoreOpen] = useState(moreCount > 0);
  const update = (key: keyof ProductCatalogFilters, value: string) =>
    onChange({ ...filters, [key]: value });
  const updateAdditional = (
    key: "kind" | "reference" | "image" | "barcode",
    value: string,
  ) => onAdditionalChange({ ...additional, [key]: value });
  const estado = (
    <ProductFilterSelect
      label="Estado"
      icon={<Tag size={18} />}
      value={filters.status}
      onChange={(v) => update("status", v)}
      options={[
        { value: "", label: "Activos" },
        { value: "inactive", label: "Archivados" },
      ]}
    />
  );
  return (
    <div className="product-catalog-toolbar rounded-2xl border border-slate-200/80 bg-gradient-to-r from-white to-teal-50/30 px-4 pb-4 pt-4 shadow-[0_8px_20px_-18px_color-mix(in_oklab,var(--color-marca-386)_30%,transparent)]">
      <div className="product-catalog-controls grid grid-cols-2 gap-3">
        <label className="product-catalog-search col-span-2 flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:ring-2 focus-within:ring-teal-500">
          <Search size={17} className="shrink-0 text-teal-600" />
          <input
            aria-label="Buscar productos"
            value={filters.query}
            onChange={(e) => update("query", e.target.value)}
            placeholder={t(
              "Buscar por nombre, droga, código de barras, laboratorio...",
            )}
            className="h-12 w-full min-w-0 border-0 bg-transparent p-0 !text-sm shadow-none outline-none"
          />
        </label>
        <label className="product-catalog-lot-search col-span-2 flex min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:ring-2 focus-within:ring-teal-500">
          <Layers size={17} className="shrink-0 text-teal-600" />
          <input
            aria-label="Buscar por lote"
            value={filters.lot}
            onChange={(e) => update("lot", e.target.value)}
            placeholder="Buscar por lote..."
            className="h-12 w-full min-w-0 border-0 bg-transparent p-0 !text-sm shadow-none outline-none"
          />
        </label>
        {/* Imprimir, Más filtros y Limpiar juntos en dos columnas, más
            angostos (SISTEMA-178, pedido del usuario). */}
        {/* Con poco lugar las etiquetas se acortan (Filtros, Limpiar): antes
            «Limpiar filtros» y su contador se salían del botón. La letra va en
            un span porque button { font: inherit } le gana a text-sm
            (SISTEMA-182). */}
        <div className="product-catalog-actions @container/acciones col-span-2 flex min-w-0 gap-2">
          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              title={t("Pedido de cotización para las droguerías")}
              className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-600 shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50"
            >
              <Printer size={16} className="shrink-0" />
              <span className="text-sm">Imprimir</span>
            </button>
          )}
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="product-catalog-more-filters"
            onClick={() => setMoreOpen((open) => !open)}
            className={`inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2 text-sm font-medium shadow-sm transition-colors ${moreOpen ? "border-teal-300 bg-teal-50 text-teal-800" : "border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:bg-teal-50"}`}
          >
            <SlidersHorizontal size={16} className="shrink-0" />
            <span className="text-sm">
              <span className="hidden @min-[26rem]/acciones:inline">
                {moreOpen ? "Menos filtros" : "Más filtros"}
              </span>
              <span
                className="@min-[26rem]/acciones:hidden"
                aria-label={moreOpen ? "Menos filtros" : "Más filtros"}
              >
                Filtros
              </span>
            </span>
            {moreCount > 0 && (
              <span className="rounded bg-teal-100 px-1.5 py-0.5 text-xs text-teal-800">
                {moreCount}
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={!count}
            onClick={() => {
              onChange(emptyCatalogFilters);
              onAdditionalChange(emptyCatalogAdditionalFilters);
            }}
            className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-600 shadow-sm hover:border-teal-300 hover:bg-teal-50 disabled:cursor-default disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:bg-white"
          >
            <FilterX size={16} className="shrink-0" />
            <span className="text-sm">
              <span className="hidden @min-[26rem]/acciones:inline">
                Limpiar filtros
              </span>
              <span
                className="@min-[26rem]/acciones:hidden"
                aria-label="Limpiar filtros"
              >
                Limpiar
              </span>
            </span>
            {count > 0 && (
              <span className="rounded bg-teal-50 px-1.5 py-0.5 text-xs text-teal-700">
                {count}
              </span>
            )}
          </button>
        </div>
        <ProductFilterSelect
          label="Categoría"
          icon={<Box size={18} />}
          value={filters.category}
          onChange={(v) => update("category", v)}
          options={[
            { value: "", label: "Todas" },
            ...(options?.categories.map((v) => ({
              value: v.id,
              label: v.path ?? v.name,
            })) ?? []),
          ]}
        />
        <ProductFilterSelect
          label={t("Laboratorio")}
          icon={<IconoLaboratorio size={18} />}
          value={filters.laboratory}
          onChange={(v) => update("laboratory", v)}
          options={[
            // "Marca: Todas" donde el laboratorio es la marca.
            { value: "", label: conMedicamentos ? "Todos" : "Todas" },
            ...(options?.laboratories.map((v) => ({
              value: v.id,
              label: v.name,
            })) ?? []),
          ]}
        />
        <ProductFilterSelect
          label="Ofertas"
          icon={<BadgePercent size={18} />}
          value={filters.offer}
          onChange={(v) => update("offer", v)}
          options={[
            { value: "", label: "Todos" },
            { value: "active", label: "Con oferta vigente" },
          ]}
        />
        <ProductFilterSelect
          label="Stock"
          icon={<Package size={18} />}
          value={filters.stock}
          onChange={(v) => update("stock", v)}
          options={[
            { value: "", label: "Todos" },
            { value: "available", label: "Con stock" },
            { value: "out", label: "Sin stock" },
            { value: "low", label: "Stock bajo" },
          ]}
        />
        <ProductFilterSelect
          label="Vencimiento"
          icon={<CalendarDays size={18} />}
          value={filters.expiry}
          onChange={(v) => update("expiry", v)}
          options={[
            { value: "", label: "Todos" },
            { value: "expired", label: "Vencidos" },
            { value: "expiring-30", label: "Próximos 30 días" },
            { value: "expiring-60", label: "Próximos 60 días" },
            { value: "expiring", label: "Próximos 90 días" },
            { value: "undated", label: "Sin fecha" },
          ]}
        />
        {estadoArriba && estado}
        {conMedicamentos && (
          <ProductFilterSelect
            label="Tipo"
            icon={<Pill size={18} />}
            value={additional.kind ?? ""}
            onChange={(v) => updateAdditional("kind", v)}
            options={[
              { value: "", label: "Todos" },
              { value: "medicine", label: "Medicamentos" },
              { value: "other", label: "Otros productos" },
            ]}
          />
        )}
      </div>
      {moreOpen ? (
        <div
          id="product-catalog-more-filters"
          className="product-catalog-more mt-3 grid grid-cols-2 gap-3"
        >
          {!estadoArriba && estado}
          <ProductFilterSelect
            label="Lista de precios"
            icon={<ListOrdered size={18} />}
            value={filters.priceList}
            onChange={(v) => update("priceList", v)}
            options={[
              { value: "", label: "Público" },
              ...priceLists.map((list) => ({
                value: list.id,
                label: list.name,
              })),
            ]}
          />
          <ProductFilterSelect
            label="Precio automático"
            icon={<Link size={18} />}
            value={additional.reference}
            onChange={(v) => updateAdditional("reference", v)}
            options={[
              { value: "", label: "Todos" },
              { value: "linked", label: "Se actualiza solo" },
              { value: "unlinked", label: "Precio manual" },
            ]}
          />
          <ProductFilterSelect
            label="Foto"
            icon={<Image size={18} />}
            value={additional.image}
            onChange={(v) => updateAdditional("image", v)}
            options={[
              { value: "", label: "Todos" },
              { value: "with", label: "Con foto" },
              { value: "without", label: "Sin foto" },
            ]}
          />
          <ProductFilterSelect
            label="Código de barras"
            icon={<ScanBarcode size={18} />}
            value={additional.barcode}
            onChange={(v) => updateAdditional("barcode", v)}
            options={[
              { value: "", label: "Todos" },
              { value: "with", label: "Con código" },
              { value: "without", label: "Sin código" },
            ]}
          />
        </div>
      ) : null}
    </div>
  );
}

const emptyCatalogFilters: ProductCatalogFilters = {
  query: "",
  category: "",
  laboratory: "",
  status: "",
  stock: "",
  expiry: "",
  reference: "",
  lot: "",
  priceList: "",
  offer: "",
};
