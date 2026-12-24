import { useState } from "react";
import { ChevronRight, PawPrint, Plus } from "lucide-react";
import type { PaginaDeMascotas } from "@gestion/contracts";

import { cuandoLeToca, descripcion, hoyEnArgentina } from "./lib/mascotas";
import { TONOS } from "./lib/mascotas-estilo";
import { EditorDeMascota } from "./mascota-dialogos";

/** Las mascotas de un cliente, en su ficha (SISTEMA-202). */
export function MascotasDelCliente({
  token,
  organizationId,
  cliente,
  mascotas,
  onVer,
}: {
  token: string;
  organizationId: string;
  cliente: { id: string; name: string; active: boolean };
  /** Sin respuesta (falló): no se dice que no tiene. */
  mascotas: PaginaDeMascotas | undefined;
  onVer: (id: string) => void;
}) {
  const [nueva, setNueva] = useState(false);
  const hoy = hoyEnArgentina();
  return (
    <section
      aria-label={`Mascotas de ${cliente.name}`}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <PawPrint size={17} aria-hidden className="text-teal-600" />
          Mascotas
        </h3>
        {mascotas?.puedeCambiar && cliente.active ? (
          <button
            type="button"
            onClick={() => setNueva(true)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-teal-700 hover:bg-teal-50"
          >
            <Plus size={14} aria-hidden />
            <span className="text-sm font-medium">Agregar</span>
          </button>
        ) : null}
      </div>
      {mascotas?.items.length ? (
        <ul className="-mx-2">
          {mascotas.items.map((m) => {
            const toca = m.proximo ? cuandoLeToca(m.proximo) : null;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onVer(m.id)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-marca-970"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {m.name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {descripcion(m, hoy)}
                    </span>
                  </span>
                  {toca && toca.tono !== "verde" ? (
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium ${TONOS[toca.tono]}`}
                    >
                      {toca.texto}
                    </span>
                  ) : null}
                  <ChevronRight
                    size={16}
                    aria-hidden
                    className="shrink-0 text-slate-400"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">
          {mascotas
            ? "Todavía no tiene mascotas cargadas."
            : "No se pudieron traer sus mascotas."}
        </p>
      )}
      {mascotas && mascotas.total > mascotas.items.length ? (
        <p className="mt-2 text-xs text-slate-500">
          Se ven {mascotas.items.length} de {mascotas.total}. Las demás, en
          Mascotas buscando por el nombre del cliente.
        </p>
      ) : null}
      {nueva ? (
        <EditorDeMascota
          token={token}
          organizationId={organizationId}
          dueno={cliente}
          onCerrar={() => setNueva(false)}
          onGuardada={(_, id) => {
            setNueva(false);
            onVer(id);
            return Promise.resolve();
          }}
        />
      ) : null}
    </section>
  );
}
