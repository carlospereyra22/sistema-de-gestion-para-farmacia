import { useEffect, useState } from "react";

import { CatalogoConfiguracion } from "./catalogo-configuracion";
import { CatalogoJuegos } from "./catalogo-juegos";
import { CatalogoPedidos } from "./catalogo-pedidos";
import { CatalogoUsuarios } from "./catalogo-usuarios";
import { CatalogoVitrina } from "./catalogo-vitrina";
import { pestanasVisibles, type PestanaCatalogo } from "./lib/catalogo-online";
import { EVENTO_VER_PEDIDOS } from "./lib/pedidos-catalogo-sin-ver";

/**
 * Catálogo online desde la gestión (SISTEMA-107): pedidos que llegan, usuarios
 * del portal y configuración de la página pública.
 */
export function CatalogoOnlineWorkspace({
  token,
  organizationId,
  branches,
  canSeeOrders,
  canManageOrders,
  canConfigure,
  incrustado = false,
  juegosHabilitados = false,
  onError,
}: {
  token: string;
  organizationId: string;
  branches: { id: string; name: string }[];
  canSeeOrders: boolean;
  canManageOrders: boolean;
  canConfigure: boolean;
  /** Dentro de Pedidos (SISTEMA-119): sin margen propio. */
  incrustado?: boolean;
  /** Módulo Juegos habilitado por la plataforma (SISTEMA-133). */
  juegosHabilitados?: boolean;
  onError: (message: string) => void;
}) {
  const pestanas = pestanasVisibles(
    canSeeOrders,
    canConfigure,
    juegosHabilitados,
  );
  const [pestana, setPestana] = useState<PestanaCatalogo>(
    pestanas[0]?.id ?? "pedidos",
  );
  // "Ver" del aviso de pedido nuevo (SISTEMA-132): vuelve a la pestaña Pedidos.
  useEffect(() => {
    if (!canSeeOrders) return;
    const ver = () => setPestana("pedidos");
    window.addEventListener(EVENTO_VER_PEDIDOS, ver);
    return () => window.removeEventListener(EVENTO_VER_PEDIDOS, ver);
  }, [canSeeOrders]);
  return (
    <div
      className={`flex min-h-0 flex-1 flex-col gap-4 ${incrustado ? "" : "p-6"}`}
    >
      <div
        role="tablist"
        aria-label="Secciones del catálogo online"
        className="flex flex-wrap gap-6 border-b border-slate-200"
      >
        {pestanas.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pestana === id}
            onClick={() => setPestana(id)}
            className={`-mb-px border-b-2 px-1 pb-3 text-sm transition-colors ${
              pestana === id
                ? "border-teal-600 font-semibold text-teal-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {pestana === "pedidos" && canSeeOrders ? (
        <CatalogoPedidos
          token={token}
          organizationId={organizationId}
          canManage={canManageOrders}
          onError={onError}
        />
      ) : null}
      {pestana === "usuarios" && canConfigure ? (
        <CatalogoUsuarios
          token={token}
          organizationId={organizationId}
          onError={onError}
        />
      ) : null}
      {pestana === "vitrina" && canConfigure ? (
        <CatalogoVitrina
          token={token}
          organizationId={organizationId}
          onError={onError}
        />
      ) : null}
      {pestana === "juegos" && (canConfigure || canSeeOrders) ? (
        <CatalogoJuegos
          token={token}
          organizationId={organizationId}
          canConfigure={canConfigure}
          onError={onError}
        />
      ) : null}
      {pestana === "configuracion" && canConfigure ? (
        <CatalogoConfiguracion
          token={token}
          organizationId={organizationId}
          branches={branches}
          onError={onError}
        />
      ) : null}
    </div>
  );
}
