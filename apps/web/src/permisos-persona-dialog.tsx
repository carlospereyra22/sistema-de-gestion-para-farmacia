import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { Minus, Plus, RotateCcw, Save, ShieldCheck, X } from "lucide-react";
import { Boton } from "./boton";
import { ajustesDesde, textoDeAjustes } from "./lib/permisos-de-persona";
import {
  rolePermissionLabel,
  type ModulosDeLaFarmacia,
} from "./lib/role-permissions";
import { RolePermissionPicker } from "./role-permission-picker";

/**
 * Permisos de una persona (SISTEMA-152), en una ventana grande: a la izquierda
 * lo que se le suma y se le saca respecto de su rol; a la derecha, todos los
 * permisos. La persona sigue siendo de su rol.
 */
export function PermisosPersonaDialog({
  nombre,
  rol,
  codigosDelRol,
  inicial,
  modulos,
  onClose,
  onGuardar,
}: {
  nombre: string;
  rol: string;
  codigosDelRol: readonly string[];
  inicial: readonly string[];
  modulos?: ModulosDeLaFarmacia;
  onClose: () => void;
  /** null: vuelve a los permisos del rol. */
  onGuardar: (codigos: string[] | null) => Promise<void>;
}): ReactElement {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [elegidos, setElegidos] = useState<string[]>([...inicial]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const ajustes = ajustesDesde(codigosDelRol, elegidos);
  const cambiado =
    ajustesDesde(inicial, elegidos).agregados.length > 0 ||
    ajustesDesde(inicial, elegidos).quitados.length > 0;
  const guardar = async () => {
    setBusy(true);
    setError("");
    try {
      await onGuardar(
        ajustes.agregados.length || ajustes.quitados.length ? elegidos : null,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudieron guardar los permisos.",
      );
      setBusy(false);
    }
  };
  const lista = (codigos: readonly string[], tono: "suma" | "saca") => (
    <ul className="mt-1.5 space-y-1">
      {codigos.map((codigo) => (
        <li
          key={codigo}
          className={`flex items-start gap-1.5 text-xs ${tono === "suma" ? "text-emerald-800" : "text-rose-700"}`}
        >
          {tono === "suma" ? (
            <Plus size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
          ) : (
            <Minus size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
          )}
          {rolePermissionLabel(codigo)}
        </li>
      ))}
    </ul>
  );
  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto flex h-[min(90dvh,860px)] w-[min(96vw,1080px)] max-w-none flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-velo/40 backdrop:backdrop-blur-sm"
    >
      <header className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535">
            <ShieldCheck size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-lg font-semibold">
              Permisos de {nombre}
            </h2>
            <p className="text-sm text-slate-500">
              Sigue siendo {rol}. Ajustá lo que esta persona puede hacer de más
              o de menos.
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Cerrar"
          disabled={busy}
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={18} />
        </button>
      </header>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-4 overflow-y-auto border-b border-slate-100 bg-slate-50/60 p-5 lg:border-r lg:border-b-0">
          <div className="rounded-xl border border-marca-908 bg-white p-4">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Rol
            </p>
            <p className="mt-0.5 text-base font-semibold text-slate-900">
              {rol}
            </p>
            <p className="mt-1 text-sm text-marca-535">
              {textoDeAjustes(ajustes)}
            </p>
          </div>
          {ajustes.agregados.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-800">
                Además del rol puede
              </h3>
              {lista(ajustes.agregados, "suma")}
            </section>
          )}
          {ajustes.quitados.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-slate-800">
                No puede, aunque el rol sí
              </h3>
              {lista(ajustes.quitados, "saca")}
            </section>
          )}
          {ajustes.agregados.length === 0 && ajustes.quitados.length === 0 && (
            <p className="text-sm leading-6 text-slate-500">
              Tiene los mismos permisos que cualquier {rol.toLowerCase()}. Tildá
              o destildá a la derecha para darle más o menos.
            </p>
          )}
          <p className="text-xs leading-5 text-slate-500">
            Si después cambiás el rol {rol}, el cambio también le llega, salvo
            lo que ajustes acá.
          </p>
          {(ajustes.agregados.length > 0 || ajustes.quitados.length > 0) && (
            <Boton
              icono={<RotateCcw size={15} />}
              disabled={busy}
              onClick={() => setElegidos([...codigosDelRol])}
            >
              Volver a los del rol
            </Boton>
          )}
        </aside>
        <div className="min-h-0 overflow-y-auto p-5">
          <RolePermissionPicker
            value={elegidos}
            modulos={modulos}
            disabled={busy}
            onChange={(codigo, activo) =>
              setElegidos((actuales) =>
                activo
                  ? [...new Set([...actuales, codigo])]
                  : actuales.filter((actual) => actual !== codigo),
              )
            }
          />
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-3">
        <p role={error ? "alert" : undefined} className="text-sm text-rose-700">
          {error}
        </p>
        <div className="flex gap-2">
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Save size={15} />}
            disabled={busy || !cambiado}
            onClick={() => void guardar()}
          >
            {busy ? "Guardando…" : "Guardar permisos"}
          </Boton>
        </div>
      </footer>
    </dialog>
  );
}
