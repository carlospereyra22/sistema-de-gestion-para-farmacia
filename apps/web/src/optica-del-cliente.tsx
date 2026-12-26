import { useState } from "react";
import { ChevronRight, Glasses, Plus } from "lucide-react";
import type {
  PaginaDeRecetas,
  PaginaDeTrabajos,
  RecetaDeOptica,
} from "@gestion/contracts";

import { fechaCorta } from "./lib/finanzas";
import {
  graduacionEnTexto,
  nombreDeEstado,
  nombreDeUso,
  TONO_DE_ESTADO,
} from "./lib/optica";
import { EditorDeReceta } from "./optica-receta";
import { DetalleDeReceta } from "./optica-receta-detalle";
import { EditorDeTrabajo } from "./optica-trabajo-editor";
import { Marca } from "./optica-trabajo-ficha";

/** Lo que hace falta para trabajar desde la ficha de un cliente. */
export type OpticaEnLaFicha = {
  branchId?: string;
  empresa: string;
  veCostos: boolean;
  onAbrirTrabajo: (id: string) => void;
};

/** Las recetas y los trabajos de un cliente, en su ficha (SISTEMA-206). */
export function OpticaDelCliente({
  token,
  organizationId,
  cliente,
  optica: { branchId, empresa, veCostos, onAbrirTrabajo },
  recetas,
  trabajos,
  onCambio,
}: {
  token: string;
  organizationId: string;
  cliente: { id: string; name: string; active: boolean };
  optica: OpticaEnLaFicha;
  /** Sin respuesta (falló): no se dice que no tiene. */
  recetas: PaginaDeRecetas | undefined;
  trabajos: PaginaDeTrabajos | undefined;
  onCambio: (mensaje: string) => void;
}) {
  const [que, setQue] = useState<"receta" | "trabajo">();
  const [vista, setVista] = useState<RecetaDeOptica>();
  const vigentes = recetas?.items.filter(({ anulada }) => !anulada) ?? [];
  const puedeCambiar = Boolean(recetas?.puedeCambiar && cliente.active);
  const listo = (mensaje: string) => {
    setQue(undefined);
    setVista(undefined);
    onCambio(mensaje);
    return Promise.resolve();
  };
  const agregar = (texto: string, cual: "receta" | "trabajo") => (
    <button
      type="button"
      onClick={() => setQue(cual)}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-teal-700 hover:bg-teal-50"
    >
      <Plus size={14} aria-hidden />
      <span className="text-sm font-medium">{texto}</span>
    </button>
  );
  const renglon =
    "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-marca-970";
  const flecha = (
    <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-400" />
  );
  return (
    <section
      aria-label={`Recetas y trabajos de ${cliente.name}`}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto flex items-center gap-2 text-base font-semibold text-slate-800">
          <Glasses size={17} aria-hidden className="text-teal-600" />
          Recetas y trabajos
        </h3>
        {puedeCambiar ? agregar("Receta", "receta") : null}
        {puedeCambiar && branchId ? agregar("Trabajo", "trabajo") : null}
      </div>
      {vigentes.length ? (
        <ul className="-mx-2">
          {vigentes.slice(0, 3).map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setVista(r)}
                className={renglon}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">
                    {fechaCorta(r.fecha)} · {nombreDeUso(r.uso)}
                  </span>
                  <span className="block truncate text-xs text-slate-500 tabular-nums">
                    {graduacionEnTexto(r.graduacion)}
                  </span>
                </span>
                {flecha}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-1 text-sm text-slate-500">
          {recetas
            ? "Todavía no tiene recetas cargadas."
            : "No se pudieron traer sus recetas."}
        </p>
      )}
      {branchId ? (
        trabajos?.items.length ? (
          <ul className="-mx-2 mt-1 border-t border-slate-100 pt-1">
            {trabajos.items.slice(0, 5).map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onAbrirTrabajo(t.id)}
                  className={renglon}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      Trabajo N° {t.numero}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {t.resumen}
                    </span>
                  </span>
                  <Marca tono={TONO_DE_ESTADO[t.estado]}>
                    {nombreDeEstado(t.estado)}
                  </Marca>
                  {flecha}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 border-t border-slate-100 pt-2 text-sm text-slate-500">
            {trabajos
              ? "No tiene trabajos en esta sucursal."
              : "No se pudieron traer sus trabajos."}
          </p>
        )
      ) : null}
      {que === "receta" ? (
        <EditorDeReceta
          token={token}
          organizationId={organizationId}
          cliente={cliente}
          onCerrar={() => setQue(undefined)}
          onGuardada={listo}
        />
      ) : null}
      {que === "trabajo" && branchId ? (
        <EditorDeTrabajo
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          veCostos={veCostos}
          cliente={cliente}
          onCerrar={() => setQue(undefined)}
          onGuardado={(_, id) => {
            setQue(undefined);
            onAbrirTrabajo(id);
            return Promise.resolve();
          }}
        />
      ) : null}
      {vista ? (
        <DetalleDeReceta
          token={token}
          organizationId={organizationId}
          {...(branchId ? { branchId } : {})}
          empresa={empresa}
          veCostos={veCostos}
          receta={vista}
          puedeCambiar={puedeCambiar}
          onAbrir={onAbrirTrabajo}
          onCerrar={() => setVista(undefined)}
          onCambio={listo}
        />
      ) : null}
    </section>
  );
}
