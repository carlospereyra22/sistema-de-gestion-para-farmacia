import { useState, type ReactElement } from "react";
import { ChevronDown, Link2 } from "lucide-react";
import { useTextosDelRubro } from "./lib/empresas";
import { cambiarPermiso, textoDeLaCascada } from "./lib/permisos-en-cascada";
import {
  modulesByCode,
  rolePermissionLabel,
  seccionesDisponibles,
  type ModulosDeLaFarmacia,
} from "./lib/role-permissions";

export function RolePermissionPicker({
  value,
  onChange,
  disabled = false,
  modulos,
}: {
  value: readonly string[];
  onChange: (code: string, enabled: boolean) => void;
  disabled?: boolean;
  /** Módulos de la farmacia (SISTEMA-152): lo que no tiene no se muestra. */
  modulos?: ModulosDeLaFarmacia;
}): ReactElement {
  const t = useTextosDelRubro();
  const secciones = seccionesDisponibles(modulos);
  const visibles = new Set(secciones.map(({ title }) => title));
  // Lo que se marcó o sacó solo (SISTEMA-163), debajo del módulo tocado.
  const [aviso, setAviso] = useState<{ modulo: string; texto: string }>();
  const nombre = (codigo: string) =>
    t(
      secciones
        .flatMap(({ permissions }) => permissions)
        .find((p) => p.code === codigo)?.label ?? rolePermissionLabel(codigo),
    );
  return (
    <div className="space-y-2">
      {secciones.map((module) => {
        const selected = module.permissions.filter(({ code }) =>
          value.includes(code),
        ).length;
        const Icon = module.icon;
        return (
          <details
            key={module.title}
            className="group rounded-xl border border-slate-200 bg-white open:border-teal-600 open:shadow-sm"
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2 marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-teal-700">
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium text-slate-800">
                {t(module.title)}
              </span>
              {module.permissions.length > 0 && (
                <span className="text-xs tabular-nums text-slate-500">
                  {selected}/{module.permissions.length}
                </span>
              )}
              <ChevronDown
                aria-hidden="true"
                size={16}
                className="shrink-0 text-slate-400 group-open:rotate-180"
              />
            </summary>
            <div className="space-y-2 border-t border-slate-100 px-3 py-3">
              {module.description && (
                <p className="text-xs leading-5 text-slate-600">
                  {t(module.description)}
                </p>
              )}
              {module.permissions.map(({ code, label }) => {
                const shared = (modulesByCode.get(code) ?? []).filter(
                  (title) => title !== module.title && visibles.has(title),
                );
                return (
                  <label
                    key={code}
                    className={`flex items-start gap-2.5 rounded-lg px-2 py-1.5 ${disabled ? "cursor-default" : "cursor-pointer hover:bg-slate-50"}`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-teal-700"
                      disabled={disabled}
                      checked={value.includes(code)}
                      onChange={(event) => {
                        const activo = event.target.checked;
                        const texto = textoDeLaCascada(
                          cambiarPermiso(value, code, activo),
                          nombre,
                        );
                        setAviso(
                          texto ? { modulo: module.title, texto } : undefined,
                        );
                        onChange(code, activo);
                      }}
                    />
                    <span className="min-w-0 text-sm text-slate-700">
                      <span className="block font-medium">{t(label)}</span>
                      {shared.length > 0 && (
                        <span className="mt-0.5 block text-xs leading-4 text-slate-500">
                          También habilita: {t(shared.join(", "))}.
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
              {aviso?.modulo === module.title ? (
                <p
                  role="status"
                  className="flex items-start gap-2 rounded-lg bg-teal-50 px-2.5 py-2 text-xs leading-5 text-teal-800"
                >
                  <Link2 size={14} aria-hidden className="mt-0.5 shrink-0" />
                  {aviso.texto}
                </p>
              ) : null}
            </div>
          </details>
        );
      })}
    </div>
  );
}
