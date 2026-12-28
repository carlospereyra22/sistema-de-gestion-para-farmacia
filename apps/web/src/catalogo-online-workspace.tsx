import { useCallback, useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";

import { Boton } from "./boton";
import { CatalogoConfiguracion } from "./catalogo-configuracion";
import { CatalogoContactos } from "./catalogo-contactos";
import { CatalogoJuegos } from "./catalogo-juegos";
import { CatalogoPedidos } from "./catalogo-pedidos";
import { CatalogoUsuarios } from "./catalogo-usuarios";
import { CatalogoVitrina } from "./catalogo-vitrina";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import {
  direccionDelCatalogo,
  pestanasVisibles,
  sitioDelCatalogo,
  type PestanaCatalogo,
} from "./lib/catalogo-online";
import {
  getConfiguracionCatalogo,
  getResumenDeContactos,
  type ConfiguracionCatalogo,
  type ResumenDeContactos,
} from "./lib/catalogo-online-api";
import { MensajesWorkspace } from "./mensajes-workspace";
import { EVENTO_VER_PEDIDOS } from "./lib/pedidos-catalogo-sin-ver";
import { usePestanaALaVista } from "./use-pestana-a-la-vista";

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
  canTeachAssistant = false,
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
  /** Enseñarle al asistente lo que contestó el equipo: quien administra. */
  canTeachAssistant?: boolean;
  /** Conversaciones sin leer: numerito de la pestaña. */
  mensajesSinLeer?: number;
  /** Pedido de abrir Mensajes (desde el aviso o la campanita), con su chat. */
  irAMensajes?: { chatId?: string };
  onIrAMensajesUsado?: () => void;
  onError: (message: string) => void;
}) {
  // Contactos (SISTEMA-189): la pestaña aparece cuando el pie los pide o ya hay.
  // Si no se puede consultar, no aparece: no es motivo para avisar un error.
  const [contactos, setContactos] = useRecordado<ResumenDeContactos>(
    "resumen-de-contactos",
  );
  const verContactos = useCallback(() => {
    if (!canConfigure) return;
    getResumenDeContactos(token, organizationId)
      .then(setContactos)
      .catch(() => undefined);
  }, [token, organizationId, canConfigure, setContactos]);
  const pestanas = pestanasVisibles(
    canSeeOrders,
    canConfigure,
    // Canjear premios es de quien vende (SISTEMA-216): sólo mirar no alcanza.
    juegosHabilitados && (canConfigure || canManageOrders),
    canSeeMessages,
    contactos?.enUso ?? false,
  );
  // «Ver pedido» desde otra pantalla (SISTEMA-182): ?pedido=<id> abre Pedidos
  // con ese pedido elegido.
  const [pedidoDelEnlace] = useState(() =>
    // Sin navegador (render en el servidor o en los tests) no hay dirección.
    typeof window === "undefined"
      ? undefined
      : (new URLSearchParams(window.location.search).get("pedido") ??
        undefined),
  );
  const [pedidoInicial, setPedidoInicial] = useState(pedidoDelEnlace);
  const olvidarPedidoInicial = useCallback(
    () => setPedidoInicial(undefined),
    [],
  );
  // Al volver, la pestaña en la que se estaba (SISTEMA-194), si sigue estando.
  const [puesta, setPestana] = useEnPantalla<PestanaCatalogo | undefined>(
    pedidoDelEnlace ? undefined : "catalogo.pestana",
    pedidoDelEnlace && canSeeOrders ? "pedidos" : undefined,
  );
  const pestana =
    puesta && pestanas.some(({ id }) => id === puesta)
      ? puesta
      : (pestanas[0]?.id ?? "pedidos");
  // "Ver" del aviso de pedido nuevo (SISTEMA-132): vuelve a la pestaña Pedidos.
  useEffect(() => {
    if (!canSeeOrders) return;
    const ver = () => setPestana("pedidos");
    window.addEventListener(EVENTO_VER_PEDIDOS, ver);
    return () => window.removeEventListener(EVENTO_VER_PEDIDOS, ver);
  }, [canSeeOrders, setPestana]);
  // Al cambiar de pestaña, por si recién se prendió en el diseño.
  useEffect(verContactos, [verContactos, pestana]);
  // El link del catálogo, a mano en todas las secciones (SISTEMA-218). En
  // Configuración ya lo lee esa pantalla, que además avisa si lo cambian.
  const [configuracion, setConfiguracion] = useRecordado<ConfiguracionCatalogo>(
    "configuracion-del-catalogo",
  );
  const faltaLeer =
    canConfigure && !configuracion && pestana !== "configuracion";
  useEffect(() => {
    if (!faltaLeer) return;
    let activo = true;
    getConfiguracionCatalogo(token, organizationId)
      .then((leida) => {
        if (activo) setConfiguracion(leida);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [faltaLeer, token, organizationId, setConfiguracion]);
  const sitio = sitioDelCatalogo();
  const direccion =
    canConfigure && sitio && configuracion?.exists
      ? direccionDelCatalogo(sitio, configuracion.slug)
      : "";
  const [chatInicial, setChatInicial] = useState<string>();
  useEffect(() => {
    if (!irAMensajes || !canSeeMessages) return;
    setPestana("mensajes");
    setChatInicial(irAMensajes.chatId);
    onIrAMensajesUsado?.();
  }, [irAMensajes, canSeeMessages, onIrAMensajesUsado, setPestana]);
  const lista = usePestanaALaVista(pestana);
  return (
    <div
      className={`flex min-h-0 flex-1 flex-col gap-4 ${incrustado ? "" : `max-md:pt-1 md:p-6 ${pestana === "mensajes" ? "md:pb-0" : ""}`}`}
    >
      <div
        className={`flex items-end gap-4 border-b border-slate-200 ${canConfigure ? "min-h-12" : ""}`}
      >
        <div
          role="tablist"
          aria-label="Secciones de la tienda online"
          ref={lista}
          className="pestanas-deslizables flex min-w-0 flex-1 flex-wrap gap-x-6"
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
              {id === "contactos" && contactos?.pendientes ? (
                <span
                  aria-label={`${contactos.pendientes} sin atender`}
                  className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold leading-5 text-white"
                >
                  {contactos.pendientes > 99 ? "99+" : contactos.pendientes}
                </span>
              ) : null}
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
        {direccion ? (
          <Boton
            className="mb-2"
            icono={<ExternalLink size={15} aria-hidden />}
            // En el celular, el lugar es de las pestañas.
            soloIcono={{
              boton: "max-md:w-10 max-md:justify-center max-md:px-0!",
              texto: "max-md:sr-only",
            }}
            title={direccion}
            onClick={() => window.open(direccion, "_blank", "noopener")}
          >
            Abrir tienda
          </Boton>
        ) : null}
      </div>
      {pestana === "mensajes" && canSeeMessages ? (
        <MensajesWorkspace
          token={token}
          organizationId={organizationId}
          branches={verTodasLasSucursales ? branches : []}
          puedeEnsenar={canTeachAssistant}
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
          onPedidoInicialUsado={olvidarPedidoInicial}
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
      {pestana === "contactos" && canConfigure && contactos ? (
        <CatalogoContactos
          token={token}
          organizationId={organizationId}
          resumen={contactos}
          onCambio={verContactos}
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
          onLeida={setConfiguracion}
          onError={onError}
        />
      ) : null}
    </div>
  );
}
