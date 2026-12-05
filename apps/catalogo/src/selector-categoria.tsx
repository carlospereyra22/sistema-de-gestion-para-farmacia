import { LayoutGrid } from "lucide-react";

import { SelectorFiltro } from "./selector-filtro";

/**
 * Selector de categoría con el mismo diseño que los filtros de la gestión
 * (ProductFilterSelect). Desde SISTEMA-124 usa el selector común del catálogo.
 */
export function SelectorCategoria({
  value,
  options,
  onChange,
  className,
  listaClassName,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
  listaClassName?: string;
}) {
  return (
    <SelectorFiltro
      etiqueta="Categoría"
      icono={<LayoutGrid size={17} aria-hidden />}
      value={value}
      options={options}
      onChange={onChange}
      className={className}
      listaClassName={listaClassName}
    />
  );
}
