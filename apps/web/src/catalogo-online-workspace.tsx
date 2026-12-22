import { useEffect, useState } from "react";

import { CatalogoConfiguracion } from "./catalogo-configuracion";
import { CatalogoJuegos } from "./catalogo-juegos";
import { CatalogoPedidos } from "./catalogo-pedidos";
import { CatalogoUsuarios } from "./catalogo-usuarios";
import { CatalogoVitrina } from "./catalogo-vitrina";
import { pestanasVisibles, type PestanaCatalogo } from "./lib/catalogo-online";
import { MensajesWorkspace } from "./mensajes-workspace";
import { EVENTO_VER_PEDIDOS } from "./lib/pedidos-catalogo-sin-ver";

/**
 * Catálogo online desde la gestión (SISTEMA-107): el chat con los clientes
 * (SISTEMA-135), pedidos que llegan, usuarios del portal y configuración de
 * la página pública.
 */
export function CatalogoOnlineWorkspace({
  token,
  organizationId,
  branches,
  canSeeOrders,
  canManageOrders,
  canConfigure,
  verTodasLasSucursales = false,
  incrustado = false,
  juegosHabilitados = false,
  canSeeMessages = false,
  mensajesSinLeer = 0,
  irAMensajes,
  onIrAMensajesUsado,
  onError,
}: {
  token: string;
  organizationId: string;
  branches: { id: string; name: string }[];
  canSeeOrders: boolean;
  canManageOrders: boolean;
  canConfigure: boolean;
  /**
   * "Ver todas las sucursales del catálogo" (SISTEMA-173): ve los pedidos y
   * mensajes de todas, con el filtro. Sin él, sólo los de su sucursal.
   */
  verTodasLasSucursales?: boolean;
  /** Dentro de Pedidos (SISTEMA-119): sin margen propio. */
  incrustado?: boolean;
  /** Módulo Juegos habilitado por la plataforma (SISTEMA-133). */
  juegosHabilitados?: boolean;
  /** Pestaña Mensajes: el chat con los clientes (SISTEMA-135). */
  canSeeMessages?: boolean;
  /** Conversaciones sin leer: numerito de la pestaña. */
  mensajesSinLeer?: number;
  /** Pedido de abrir Mensajes (desde el aviso o la campanita), con su chat. */
  irAMensajes?: { chatId?: string };
  onIrAMensajesUsado?: () => void;
  onError: (message: string) => void;
}) {
  const pestanas = pestanasVisibles(
    canSeeOrders,
    canConfigure,
    juegosHabilitados,
    canSeeMessages,
  );
  // «Ver pedido» desde otra pantalla (SISTEMA-182): ?pedido=<id> abre Pedidos
  // con ese pedido elegido.
  const [pedidoInicial] = useState(() =>
    // Sin navegador (render en el servidor o en los tests) no hay dirección.
    typeof window === "undefined"
      ? undefined
      : (new URLSearchParams(window.location.search).get("pedido") ??
        undefined),
  );
  const [pestana, setPestana] = useState<PestanaCatalogo>(
    pedidoInicial && canSeeOrders ? "pedidos" : (pestanas[0]?.id ?? "pedidos"),
  );
  // "Ver" del aviso de pedido nuevo (SISTEMA-132): vuelve a la pestaña Pedidos.
  useEffect(() => {
    if (!canSeeOrders) return;
    const ver = () => setPestana("pedidos");
    window.addEventListener(EVENTO_VER_PEDIDOS, ver);
    return () => window.removeEventListener(EVENTO_VER_PEDIDOS, ver);
  }, [canSeeOrders]);
  const [chatInicial, setChatInicial] = useState<string>();
  useEffect(() => {
    if (!irAMensajes || !canSeeMessages) return;
    setPestana("mensajes");
    setChatInicial(irAMensajes.chatId);
    onIrAMensajesUsado?.();
  }, [irAMensajes, canSeeMessages, onIrAMensajesUsado]);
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
            {id === "mensajes" && mensajesSinLeer > 0 ? (
              <span
                aria-label={`${mensajesSinLeer} sin leer`}
                className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold leading-5 text-white"
              >
                {mensajesSinLeer > 99 ? "99+" : mensajesSinLeer}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      {pestana === "mensajes" && canSeeMessages ? (
        <MensajesWorkspace
          token={token}
          organizationId={organizationId}
          branches={verTodasLasSucursales ? branches : []}
          chatInicial={chatInicial}
          onChatInicialUsado={() => setChatInicial(undefined)}
        />
      ) : null}
      {pestana === "pedidos" && canSeeOrders ? (
        <CatalogoPedidos
          token={token}
          organizationId={organizationId}
          branches={verTodasLasSucursales ? branches : []}
          canManage={canManageOrders}
          pedidoInicial={pedidoInicial}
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
