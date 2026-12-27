import { useEffect, useState } from "react";
import { CalendarClock, Check, Plus, Save, Trash2, X } from "lucide-react";
import type { PlazoDeProveedor, TipoDePlazo } from "@gestion/contracts";

import { Boton } from "./boton";
import {
  getCatalogOptions,
  guardarPlazosDeProveedor,
  type CatalogOptions,
  type Party,
} from "./lib/api";
import { useTextosDelRubro } from "./lib/empresas";
import {
  leerPlazos,
  type FilaDePlazo as Fila,
} from "./lib/plazos-de-proveedor";
import { useUnaVez } from "./lib/una-vez";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { BuscarProducto } from "./stock-minimos-config";
import { PayableDialog, field } from "./supplier-payables/dialog";

const NOMBRES: Record<TipoDePlazo, string> = {
  PRODUCTO: "Producto",
  LABORATORIO: "Laboratorio",
  CATEGORIA: "Categoría",
};
/**
 * Plazos de pago distintos del habitual para un producto, un laboratorio o una
 * categoría (SISTEMA-204). Al recibir una compra, la deuda se separa en un
 * vencimiento por plazo.
 */
export function PlazosDeProveedor({
  token,
  organizationId,
  proveedor,
  onCerrar,
  onGuardado,
  onListo,
}: {
  token: string;
  organizationId: string;
  proveedor: Pick<Party, "name" | "accountTermDays" | "plazos"> &
    Partial<Party>;
  onCerrar: () => void;
  onGuardado?: () => void;
  /**
   * Desde «Editar proveedor» (SISTEMA-211): devuelve la lista y se guarda junto
   * con el resto de la ficha.
   */
  onListo?: (plazos: PlazoDeProveedor[]) => void;
}) {
  const t = useTextosDelRubro();
  const [filas, setFilas] = useState<Fila[]>(() =>
    (proveedor.plazos ?? []).map((p) => ({ ...p, dias: String(p.dias) })),
  );
  const [tipo, setTipo] = useState<TipoDePlazo>("PRODUCTO");
  const [opciones, setOpciones] = useState<CatalogOptions>();
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  useEffect(() => {
    let activo = true;
    void getCatalogOptions(token, organizationId)
      .then((o) => activo && setOpciones(o))
      .catch(
        () =>
          activo &&
          setError("No se pudieron cargar las categorías y los laboratorios."),
      );
    return () => {
      activo = false;
    };
  }, [token, organizationId]);

  const sumar = (id: string, nombre: string) => {
    setError("");
    if (filas.some((f) => f.tipo === tipo && f.id === id)) {
      setError(`«${nombre}» ya está en la lista.`);
      return;
    }
    setFilas([...filas, { tipo, id, nombre, dias: "" }]);
  };
  const guardar = () =>
    unaVez(async () => {
      const leido = leerPlazos(filas);
      if ("error" in leido) return setError(leido.error);
      setError("");
      if (onListo) return onListo(leido.plazos);
      try {
        await guardarPlazosDeProveedor(
          token,
          organizationId,
          proveedor as Party,
          leido.plazos,
        );
        onGuardado?.();
      } catch (causa) {
        setError(
          causa instanceof Error
            ? causa.message
            : "No se pudieron guardar los plazos.",
        );
      }
    });
  const elegibles =
    tipo === "CATEGORIA" ? opciones?.categories : opciones?.laboratories;

  return (
    <PayableDialog
      icono={<CalendarClock size={20} />}
      title={`Plazos por producto${proveedor.name ? ` · ${proveedor.name}` : ""}`}
      onClose={() => {
        if (!enviando) onCerrar();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void guardar();
        }}
      >
        <p className="text-sm text-slate-600">
          Lo que no esté acá vence a los{" "}
          <strong>{proveedor.accountTermDays} días</strong>, el plazo habitual.
          Si un producto entra en más de uno, vale el suyo, después el de su{" "}
          {t("laboratorio")} y al final el de su categoría.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <div className="text-sm text-slate-500">
            <p className="mb-1">Plazo para un…</p>
            <ProductFilterSelect
              compact
              label="Tipo de plazo"
              icon={null}
              options={(Object.keys(NOMBRES) as TipoDePlazo[]).map((value) => ({
                value,
                label: t(NOMBRES[value]),
              }))}
              value={tipo}
              onChange={(value) => setTipo(value as TipoDePlazo)}
            />
          </div>
          <div className="text-sm text-slate-500">
            {tipo === "PRODUCTO" ? (
              <>
                <p className="mb-1">Buscar y agregar</p>
                <BuscarProducto
                  token={token}
                  organizationId={organizationId}
                  onElegir={sumar}
                />
              </>
            ) : (
              <SearchableSaleSelect
                key={tipo}
                compact
                floatingOptions
                label="Buscar y agregar"
                placeholder="Escribí el nombre"
                value=""
                options={(elegibles ?? []).map((o) => ({
                  value: o.id,
                  label: o.path ?? o.name,
                }))}
                onChange={(id) => {
                  const elegida = elegibles?.find((o) => o.id === id);
                  if (elegida) sumar(id, elegida.name);
                }}
              />
            )}
          </div>
        </div>
        {filas.length ? (
          <ul
            aria-label="Plazos cargados"
            className="mt-4 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200"
          >
            {filas.map((fila) => {
              const esta = (f: Fila) =>
                f.tipo === fila.tipo && f.id === fila.id;
              return (
                <li
                  key={`${fila.tipo}:${fila.id}`}
                  className="flex items-center gap-3 px-3 py-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-medium text-slate-800">
                      {fila.nombre}
                    </span>
                    <span className="text-xs text-slate-500">
                      {t(NOMBRES[fila.tipo])}
                    </span>
                  </span>
                  <span className="relative block w-28 shrink-0">
                    <input
                      aria-label={`Días de ${fila.nombre}`}
                      inputMode="numeric"
                      maxLength={4}
                      autoFocus={!fila.dias}
                      value={fila.dias}
                      onChange={(event) => {
                        const dias = event.target.value.replace(/\D/g, "");
                        setFilas((antes) =>
                          antes.map((f) => (esta(f) ? { ...f, dias } : f)),
                        );
                      }}
                      className={`${field} pr-12 tabular-nums`}
                    />
                    <span className="pointer-events-none absolute right-3 top-3 text-xs text-slate-400">
                      días
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Quitar el plazo de ${fila.nombre}`}
                    onClick={() =>
                      setFilas((antes) => antes.filter((f) => !esta(f)))
                    }
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            <Plus size={16} aria-hidden /> Agregá el primero con el buscador de
            arriba.
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Vale para las próximas recepciones. Las deudas ya registradas no
          cambian.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {error}
          </p>
        )}
        <footer className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <Boton
            type="button"
            icono={<X size={15} />}
            tecla="Esc"
            disabled={enviando}
            onClick={onCerrar}
          >
            Cancelar
          </Boton>
          <Boton
            type="submit"
            variante="primario"
            icono={onListo ? <Check size={15} /> : <Save size={15} />}
            disabled={enviando}
          >
            {onListo ? "Listo" : enviando ? "Guardando…" : "Guardar plazos"}
          </Boton>
        </footer>
      </form>
    </PayableDialog>
  );
}
