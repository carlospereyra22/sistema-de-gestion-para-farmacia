import { useState } from "react";
import { Boxes, Check, Pencil, X } from "lucide-react";
import {
  MODULOS_DE_FARMACIA,
  MODULOS_DE_GESTION,
  RUBROS,
  type ModuloDeGestion,
  type Rubro,
} from "@gestion/contracts";
import { Boton } from "./boton";
import { updatePlatformGestion } from "./lib/platform-api";
import { TEXTO_DEL_MODULO, nombreDelRubro } from "./lib/platform-rubro";
import { PlatformPanel } from "./platform-ui";

/**
 * Rubro y módulos de la gestión de una empresa (SISTEMA-178). El rubro sólo
 * define con qué arranca: cambiarlo después no prende ni apaga nada.
 */
export function PlatformGestion({
  token,
  organizationId,
  rubro,
  apagados,
  onChanged,
  onError,
}: {
  token: string;
  organizationId: string;
  rubro: Rubro;
  apagados: readonly ModuloDeGestion[];
  onChanged: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [guardando, setGuardando] = useState(false);
  // El rubro casi nunca cambia: se muestra fijo y se edita aparte, para que
  // no parezca una lista de empresas.
  const [eligiendo, setEligiendo] = useState<Rubro>();
  const guardar = async (
    cambio: Parameters<typeof updatePlatformGestion>[2],
    aviso: string,
  ) => {
    setGuardando(true);
    try {
      await updatePlatformGestion(token, organizationId, cambio);
      onChanged(aviso);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <PlatformPanel
      icon={<Boxes size={16} />}
      title="Tipo de negocio y módulos"
      description="Qué partes del sistema usa esta empresa. Apagar una no borra nada: vuelve como estaba al prenderla. La empresa lo ve al volver a entrar o recargar la página."
    >
      <div className="pb-4">
        {eligiendo ? (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            <p className="text-sm text-slate-700">
              ¿Qué tipo de negocio es <strong>esta</strong> empresa? Cambiarlo
              no prende ni apaga módulos: sólo cambia cómo la nombra el sistema
              (por ejemplo, cómo se presenta la IA). Para sumarle otro negocio
              al dueño usá «Crear otra empresa para este dueño».
            </p>
            <div
              role="radiogroup"
              aria-label="Tipo de negocio"
              className="flex flex-wrap gap-2"
            >
              {RUBROS.map(({ codigo, nombre }) => (
                <button
                  key={codigo}
                  type="button"
                  role="radio"
                  aria-checked={eligiendo === codigo}
                  onClick={() => setEligiendo(codigo)}
                  className={`h-10 rounded-lg border px-4 text-sm font-medium ${
                    eligiendo === codigo
                      ? "border-teal-600 bg-marca-970 text-marca-535"
                      : "border-slate-200 bg-white text-slate-700 hover:border-marca-908"
                  }`}
                >
                  {nombre}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Boton
                variante="primario"
                icono={<Check size={15} />}
                disabled={guardando || eligiendo === rubro}
                onClick={() => {
                  const nuevo = eligiendo;
                  setEligiendo(undefined);
                  void guardar(
                    { rubro: nuevo },
                    `Ahora es ${nombreDelRubro(nuevo)}. Los módulos quedaron como estaban.`,
                  );
                }}
              >
                Guardar
              </Boton>
              <Boton
                icono={<X size={15} />}
                onClick={() => setEligiendo(undefined)}
              >
                Cancelar
              </Boton>
            </div>
          </div>
        ) : (
          <p className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
            <span>
              Tipo de negocio:{" "}
              <strong className="text-slate-900">
                {nombreDelRubro(rubro)}
              </strong>
            </span>
            <button
              type="button"
              disabled={guardando}
              onClick={() => setEligiendo(rubro)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-marca-535 hover:underline disabled:opacity-60"
            >
              <Pencil size={13} aria-hidden="true" />
              Cambiar
            </button>
          </p>
        )}
      </div>
      <ul className="grid gap-x-8 border-t border-slate-100 pt-2 lg:grid-cols-2">
        {MODULOS_DE_GESTION.filter(
          // En otro rubro no existen: no se ofrecen (SISTEMA-192).
          (modulo) =>
            rubro === "FARMACIA" || !MODULOS_DE_FARMACIA.includes(modulo),
        ).map((modulo) => {
          const { nombre, detalle } = TEXTO_DEL_MODULO[modulo];
          const prendido = !apagados.includes(modulo);
          return (
            <li
              key={modulo}
              className="flex items-start justify-between gap-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-800">{nombre}</p>
                <p className="text-xs text-slate-500">{detalle}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={prendido}
                aria-label={nombre}
                disabled={guardando}
                onClick={() =>
                  void guardar(
                    { modulo, prendido: !prendido },
                    prendido
                      ? `${nombre}: apagado. No se borró nada de lo cargado.`
                      : `${nombre}: prendido.`,
                  )
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
                  prendido ? "bg-teal-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${
                    prendido ? "left-[22px]" : "left-0.5"
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </PlatformPanel>
  );
}
