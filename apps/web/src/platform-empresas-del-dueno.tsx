import { useEffect, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import type { Rubro } from "@gestion/contracts";
import { getPlatformCuenta } from "./lib/platform-api";
import { nombreDelRubro } from "./lib/platform-rubro";
import { IconoDelRubro } from "./platform-rubro";

type Empresa = { id: string; name: string; rubro?: Rubro };

/**
 * Las empresas que maneja un dueño con su cuenta (SISTEMA-178): la que se está
 * viendo, las otras (se abren con un clic) y el atajo para sumarle una más.
 */
export function EmpresasDelDueno({
  token,
  correo,
  titulo,
  actual,
  onAbrir,
  onSumar,
}: {
  token: string;
  correo: string;
  titulo: string;
  actual: Empresa;
  onAbrir?: (organizationId: string) => void;
  onSumar: (correo: string) => void;
}) {
  // Mientras llega, sólo la actual: el bloque no salta al cargar.
  const [empresas, setEmpresas] = useState<Empresa[]>([actual]);
  useEffect(() => {
    let vigente = true;
    getPlatformCuenta(token, correo)
      .then((cuenta) => {
        if (vigente && cuenta.existe && cuenta.empresas.length)
          setEmpresas(cuenta.empresas);
      })
      .catch(() => {
        /* Sin la lista se ve la actual; el alta revisa la cuenta igual. */
      });
    return () => {
      vigente = false;
    };
  }, [token, correo]);
  const ordenadas = [actual, ...empresas.filter(({ id }) => id !== actual.id)];
  return (
    <div className="border-t border-marca-927 px-3 py-3">
      <p className="mb-2 text-xs font-semibold text-slate-600">
        {titulo}
        <span className="font-normal text-slate-500">
          {" "}
          · entra a todas con la misma cuenta
        </span>
      </p>
      <ul className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
        {ordenadas.map((empresa) => {
          const esta = empresa.id === actual.id;
          const contenido = (
            <>
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
                <IconoDelRubro rubro={empresa.rubro} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">
                  {empresa.name}
                </span>
                <span className="block text-xs text-slate-500">
                  {nombreDelRubro(empresa.rubro)}
                  {esta ? " · Esta empresa" : ""}
                </span>
              </span>
            </>
          );
          return (
            <li key={empresa.id}>
              {esta || !onAbrir ? (
                <div
                  className={`flex h-full items-center gap-3 rounded-xl border bg-white px-3 py-2.5 ${esta ? "border-marca-908" : "border-slate-200"}`}
                >
                  {contenido}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onAbrir(empresa.id)}
                  title={`Abrir la ficha de ${empresa.name}`}
                  className="group flex h-full w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-marca-908 hover:bg-marca-971"
                >
                  {contenido}
                  <ChevronRight
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-slate-400 group-hover:text-marca-535"
                  />
                </button>
              )}
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => onSumar(correo)}
            className="group flex h-full w-full items-center gap-3 rounded-xl border border-dashed border-marca-908 bg-white/60 px-3 py-2.5 text-left transition-colors hover:border-teal-600 hover:bg-marca-970"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-dashed border-marca-908 text-marca-535 group-hover:border-teal-600">
              <Plus size={18} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-marca-535">
                Sumar otra empresa
              </span>
              <span className="block text-xs text-slate-500">
                Farmacia, pañalera, veterinaria, óptica o comercio, con esta
                misma cuenta
              </span>
            </span>
          </button>
        </li>
      </ul>
    </div>
  );
}
