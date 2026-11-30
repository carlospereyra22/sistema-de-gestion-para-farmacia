import { useState } from "react";
import { Check, Pencil, Plus, Trash2, Users, X } from "lucide-react";

import { Boton } from "./boton";
import {
  borrarGrupoDeClientes,
  crearGrupoDeClientes,
  renombrarGrupoDeClientes,
  type GrupoDeClientes,
} from "./lib/catalogo-online-api";
import { VentanaPopup } from "./ventana-popup";

/**
 * Grupos de clientes (SISTEMA-127, de DRO-30 de la droguería): crear,
 * renombrar y dar de baja. El grupo de cada cliente se elige en la tabla de
 * Usuarios del portal; los banners de la vitrina se dirigen a uno o varios.
 */
export function CatalogoGrupos({
  token,
  organizationId,
  grupos,
  onCambio,
  onCerrar,
}: {
  token: string;
  organizationId: string;
  grupos: GrupoDeClientes[];
  /** Algo cambió: volver a pedir los grupos y los usuarios. */
  onCambio: (aviso: string) => Promise<void>;
  onCerrar: () => void;
}) {
  const [nuevo, setNuevo] = useState("");
  const [editando, setEditando] = useState<{ id: string; name: string }>();
  const [borrando, setBorrando] = useState<string>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  const hacer = async (accion: () => Promise<string>) => {
    if (ocupado) return;
    setOcupado(true);
    setError("");
    try {
      await onCambio(await accion());
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setOcupado(false);
    }
  };

  return (
    <VentanaPopup
      titulo="Grupos de clientes"
      subtitulo="Agrupá clientes para mostrarles banners de la vitrina sólo a ellos."
      icono={<Users size={20} />}
      ancho="640px"
      ocupado={ocupado}
      onCerrar={onCerrar}
      pie={
        <>
          {error ? (
            <p role="alert" className="mr-auto text-sm text-rose-700">
              {error}
            </p>
          ) : null}
          <Boton
            icono={<X size={15} />}
            tecla="Esc"
            disabled={ocupado}
            onClick={onCerrar}
          >
            Cerrar
          </Boton>
        </>
      }
    >
      <div className="flex flex-col gap-4 p-1">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const nombre = nuevo.trim();
            if (!nombre) return;
            void hacer(async () => {
              const creado = await crearGrupoDeClientes(
                token,
                organizationId,
                nombre,
              );
              setNuevo("");
              return `Grupo "${creado.name}" creado.`;
            });
          }}
        >
          <input
            aria-label="Nombre del grupo nuevo"
            value={nuevo}
            maxLength={80}
            onChange={(event) => setNuevo(event.target.value)}
            placeholder="Por ejemplo: Clientes del barrio"
            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
          />
          <Boton
            type="submit"
            variante="primario"
            icono={<Plus size={15} />}
            disabled={ocupado || !nuevo.trim()}
          >
            Crear grupo
          </Boton>
        </form>

        {grupos.length ? (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {grupos.map((grupo) => (
              <li
                key={grupo.id}
                className="flex items-center gap-3 px-4 py-2.5"
              >
                {editando?.id === grupo.id ? (
                  <input
                    aria-label={`Nuevo nombre de ${grupo.name}`}
                    autoFocus
                    value={editando.name}
                    maxLength={80}
                    onChange={(event) =>
                      setEditando({ id: grupo.id, name: event.target.value })
                    }
                    className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
                  />
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {grupo.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {grupo.clientes === 1
                        ? "1 cliente"
                        : `${grupo.clientes} clientes`}
                    </p>
                  </div>
                )}
                {editando?.id === grupo.id ? (
                  <>
                    <Boton
                      icono={<Check size={15} />}
                      variante="primario"
                      disabled={ocupado || !editando.name.trim()}
                      onClick={() =>
                        void hacer(async () => {
                          const cambiado = await renombrarGrupoDeClientes(
                            token,
                            organizationId,
                            grupo.id,
                            editando.name,
                          );
                          setEditando(undefined);
                          return `Ahora se llama "${cambiado.name}".`;
                        })
                      }
                    >
                      Guardar
                    </Boton>
                    <Boton
                      icono={<X size={15} />}
                      disabled={ocupado}
                      onClick={() => setEditando(undefined)}
                    >
                      Cancelar
                    </Boton>
                  </>
                ) : borrando === grupo.id ? (
                  <>
                    <span className="text-xs text-slate-600">
                      Sus clientes quedan sin grupo.
                    </span>
                    <Boton
                      icono={<Trash2 size={15} />}
                      variante="peligro"
                      disabled={ocupado}
                      onClick={() =>
                        void hacer(async () => {
                          await borrarGrupoDeClientes(
                            token,
                            organizationId,
                            grupo.id,
                          );
                          setBorrando(undefined);
                          return `Grupo "${grupo.name}" dado de baja.`;
                        })
                      }
                    >
                      Dar de baja
                    </Boton>
                    <Boton
                      icono={<X size={15} />}
                      disabled={ocupado}
                      onClick={() => setBorrando(undefined)}
                    >
                      No
                    </Boton>
                  </>
                ) : (
                  <>
                    <Boton
                      icono={<Pencil size={15} />}
                      disabled={ocupado}
                      onClick={() =>
                        setEditando({ id: grupo.id, name: grupo.name })
                      }
                    >
                      Renombrar
                    </Boton>
                    <Boton
                      icono={<Trash2 size={15} />}
                      disabled={ocupado}
                      onClick={() => setBorrando(grupo.id)}
                    >
                      Dar de baja
                    </Boton>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
            Todavía no hay grupos. Creá uno y después elegilo en la columna
            Grupo de cada cliente.
          </p>
        )}
      </div>
    </VentanaPopup>
  );
}
