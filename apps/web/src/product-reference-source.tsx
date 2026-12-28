import type { FuenteDeBusqueda } from "./lib/api";
import { useModulo } from "./lib/empresas";
import { ProductFilterSelect } from "./product-filter-select";

const productReferenceSources = [
  { value: "official", label: "Medicamentos" },
  { value: "alfabeta", label: "AlfaBeta" },
  { value: "feb", label: "FEB" },
] as const;

export function ProductReferenceSource({
  value,
  onChange,
}: {
  value: FuenteDeBusqueda;
  onChange: (source: FuenteDeBusqueda) => void;
}) {
  // La misma base tiene los pañales y la perfumería (SISTEMA-216).
  const conMedicamentos = useModulo("MEDICAMENTOS");
  return (
    <div className="w-[152px] shrink-0">
      <ProductFilterSelect
        compact
        label="Fuente para buscar por nombre"
        icon={null}
        value={value}
        options={productReferenceSources.map((item) =>
          item.value === "official" && !conMedicamentos
            ? { ...item, label: "Nuestra base" }
            : item,
        )}
        onChange={(selected) => {
          const source = productReferenceSources.find(
            (item) => item.value === selected,
          );
          if (source) onChange(source.value);
        }}
      />
    </div>
  );
}
