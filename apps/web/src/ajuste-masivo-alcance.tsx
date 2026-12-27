import { Pill, X } from "lucide-react";
import { FilaConLlave } from "./fila-con-llave";
import {
  conAlcance,
  filtrosQueSiguen,
  type AlcanceDelAjuste,
} from "./lib/ajuste-masivo";
import { useModulo, useTextosDelRubro } from "./lib/empresas";
import { SearchableSaleSelect } from "./searchable-sale-select";

type Opcion = readonly [id: string, nombre: string];

/**
 * A qué productos va el ajuste masivo (SISTEMA-209): una categoría entera, un
 * laboratorio (la marca, fuera de una farmacia) y, en farmacia, sólo los
 * genéricos. Arranca con los filtros de la lista y se puede cambiar acá.
 */
export function AjusteMasivoAlcance({
  alcance,
  categorias,
  laboratorios,
  disabled = false,
  onCambiar,
}: {
  alcance: AlcanceDelAjuste;
  categorias: readonly Opcion[];
  laboratorios: readonly Opcion[];
  disabled?: boolean;
  onCambiar: (alcance: AlcanceDelAjuste) => void;
}) {
  const t = useTextosDelRubro();
  const conMedicamentos = useModulo("MEDICAMENTOS");
  const deLaLista = filtrosQueSiguen(alcance);
  return (
    <fieldset disabled={disabled} className="rounded-xl bg-slate-50 p-4">
      <legend className="sr-only">¿A qué productos?</legend>
      <p aria-hidden className="mb-2 text-sm font-medium">
        ¿A qué productos?
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <div className="min-w-0 text-sm">
          <p>Categoría</p>
          <SearchableSaleSelect
            floatingOptions
            label="Categoría del ajuste"
            placeholder="Buscar categoría…"
            value={alcance.categoryId ?? ""}
            disabled={disabled}
            options={[
              { value: "", label: "Todas" },
              // Por ruta: cada subcategoría queda debajo de la suya.
              ...[...categorias]
                .sort(([, a], [, b]) => a.localeCompare(b, "es"))
                .map(([value, label]) => ({ value, label })),
            ]}
            onChange={(categoryId) =>
              onCambiar(conAlcance(alcance, { categoryId }))
            }
          />
        </div>
        <div className="min-w-0 text-sm">
          <p>{t("Laboratorio")}</p>
          <SearchableSaleSelect
            floatingOptions
            label={t("Laboratorio del ajuste")}
            placeholder={t("Buscar laboratorio…")}
            value={alcance.laboratoryId ?? ""}
            disabled={disabled}
            options={[
              // "Marca: Todas" donde el laboratorio es la marca.
              { value: "", label: conMedicamentos ? "Todos" : "Todas" },
              ...laboratorios.map(([value, label]) => ({ value, label })),
            ]}
            onChange={(laboratoryId) =>
              onCambiar(conAlcance(alcance, { laboratoryId }))
            }
          />
        </div>
      </div>
      {conMedicamentos && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 shadow-sm">
          <FilaConLlave
            icono={<Pill size={17} />}
            texto="Sólo genéricos"
            valor={alcance.generico ?? false}
            onCambio={(generico) =>
              onCambiar(conAlcance(alcance, { generico }))
            }
          />
        </div>
      )}
      {deLaLista.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          También filtra la lista:
          {deLaLista.map(({ clave, texto }) => (
            <button
              key={clave}
              type="button"
              aria-label={`Quitar el filtro ${texto}`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 hover:bg-slate-100"
              onClick={() => onCambiar(conAlcance(alcance, { [clave]: "" }))}
            >
              <span className="truncate">{texto}</span>
              <X size={14} aria-hidden className="shrink-0" />
            </button>
          ))}
        </p>
      )}
    </fieldset>
  );
}
