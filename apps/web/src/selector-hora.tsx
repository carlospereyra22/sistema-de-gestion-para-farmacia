import { horasDelDia } from "./lib/mensajes";
import { ProductFilterSelect } from "./product-filter-select";

/** Una hora de a media hora, con el selector del sistema (DRO-39). */
export function SelectorHora({
  etiqueta,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  valor: string;
  onCambiar: (valor: string) => void;
}) {
  return (
    <div className="w-[6.5rem]">
      <ProductFilterSelect
        compact
        label={etiqueta}
        value={valor}
        icon={null}
        options={horasDelDia(valor).map((hora) => ({
          value: hora,
          label: hora,
        }))}
        onChange={onCambiar}
      />
    </div>
  );
}
