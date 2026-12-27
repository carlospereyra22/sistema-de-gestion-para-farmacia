import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Bell,
  CheckCheck,
  CloudOff,
  Package,
  CalendarClock,
  MessagesSquare,
  RefreshCw,
  TrendingUp,
  Truck,
  X,
} from "lucide-react";
import {
  EVENTO_ABRIR_PARA_REVISAR,
  EVENTO_PRECIOS_REVISADOS,
  getCantidadParaRevisar,
  type CantidadParaRevisar,
} from "./lib/precios-revisar-api";
import {
  EVENTO_MERCADERIA_RECIBIDA,
  getPorRecibir,
} from "./lib/transferencias-entre-empresas-api";
import { AvisoPadronAtrasado } from "./aviso-padron-atrasado";
import { IconoMercadoPago } from "./icono-mercado-pago";
import { getOfflineIssues } from "./lib/api";
import { alcanceDe, TOKEN_SIN_CONEXION } from "./lib/cache-local";
import { useBandejaVentas } from "./lib/bandeja-ventas";
import { SincronizacionPanel } from "./sincronizacion-panel";
import {
  getAccountDueDates,
  type AccountDueRow,
} from "./lib/account-due-dates";
import {
  accountAlerts,
  alertasDeStockDelServidor,
} from "./lib/workspace-alerts";
import { alertasDeStock } from "./lib/productos-api";
import { useMinimosGuardados } from "./use-minimos-de-stock";
import type { WorkspaceView } from "./lib/workspace-location";
import { alertVersion, readSeenAlerts } from "./lib/seen-alerts";

/** Avisos que se dibujan en el panel (SISTEMA-175). */
const AVISOS_EN_PANEL = 50;
/** Avisos vistos que se recuerdan en el navegador. */
const VISTAS_GUARDADAS = 500;
import {
  addAlertHistory,
  readAlertHistory,
  recentAlertHistory,
} from "./lib/alert-history";
import type { WorkspaceAlert } from "./lib/workspace-alerts";
import { Espera } from "./espera";

export function NotificationBell({
  token,
  organizationId,
  branchId,
  branchName,
  userKey,
  recarga,
  onNavigate,
  mensajesSinLeer = 0,
  onVerMensajes,
  pendientesMp = 0,
  puedeRevisarPrecios = false,
  onPreciosParaRevisar,
  puedeRecibir = false,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  userKey: string;
  /**
   * Cambia cuando el shell actualiza el stock: se vuelven a pedir los avisos.
   * Los cuenta el servidor (SISTEMA-177); antes se recorrían el catálogo y el
   * stock enteros en cada PC.
   */
  recarga?: unknown;
  onNavigate: (view: WorkspaceView) => void;
  /** Conversaciones del chat del catálogo sin leer (SISTEMA-135). */
  mensajesSinLeer?: number;
  /** Abre Catálogo online en la pestaña Mensajes. */
  onVerMensajes?: () => void;
  /** Cobros de Mercado Pago sin venta o devoluciones pendientes (SISTEMA-136). */
  pendientesMp?: number;
  /** Cambia precios (CATALOG_PRICE): ve los precios para revisar (SISTEMA-161). */
  puedeRevisarPrecios?: boolean;
  /** Lo que contó, para el menú y la pestaña: una sola consulta (SISTEMA-209). */
  onPreciosParaRevisar?: (cantidad: CantidadParaRevisar) => void;
  /** Mueve inventario: ve lo que mandó otra empresa y falta recibir (SISTEMA-203). */
  puedeRecibir?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const storageKey = `seen-alerts:${encodeURIComponent(userKey)}:${organizationId}:${branchId}`;
  const [seen, setSeen] = useState<string[]>(() => readSeenAlerts(storageKey));
  const historyKey = `${storageKey}:history`;
  const [history, setHistory] = useState(() => readAlertHistory(historyKey));
  const [view, setView] = useState<"new" | "history">("new");
  useEffect(() => {
    const timer = window.setInterval(
      () => setHistory((current) => recentAlertHistory(current)),
      60000,
    );
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    try {
      // Los más recientes (SISTEMA-175): con miles de avisos el historial
      // pesaba megas y se reescribía cada minuto.
      localStorage.setItem(
        historyKey,
        JSON.stringify(history.slice(0, VISTAS_GUARDADAS)),
      );
    } catch {
      /* History remains available in memory if storage is unavailable. */
    }
  }, [historyKey, history]);
  const [openedVersions, setOpenedVersions] = useState<string[]>([]);
  const [rows, setRows] = useState<AccountDueRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState<Date>();
  // Ventas sin conexión (SISTEMA-64): lo que falta enviar y lo que quedó para
  // revisar. Siempre se muestra hasta resolverse, no se "lee".
  const alcance = alcanceDe({ email: userKey });
  const bandeja = useBandejaVentas(alcance);
  const sinEnviar = bandeja.ventas.filter(
    (venta) =>
      venta.organizationId === organizationId &&
      venta.branchId === branchId &&
      venta.estado !== "ENVIADA",
  );
  const rechazadas = sinEnviar.filter(
    (venta) => venta.estado === "RECHAZADA",
  ).length;
  const [avisosAbiertos, setAvisosAbiertos] = useState(0);
  const [panelSinConexion, setPanelSinConexion] = useState(false);
  const sinConexionTotal = sinEnviar.length + avisosAbiertos;
  // Lo que se cuenta en el numerito: lo sin conexión, los mensajes del chat y
  // lo de Mercado Pago sin resolver.
  // Precios para revisar (SISTEMA-161): como en la droguería, se muestran
  // hasta resolverse, no se "leen".
  const [preciosParaRevisar, setPreciosParaRevisar] = useState(0);
  // Los precios oficiales no se actualizan hace más de un día (SISTEMA-165).
  const [padronAtrasado, setPadronAtrasado] = useState<string | null>(null);
  const [porRecibir, setPorRecibir] = useState(0);
  const avisosFijos =
    sinConexionTotal +
    mensajesSinLeer +
    pendientesMp +
    preciosParaRevisar +
    porRecibir +
    (padronAtrasado ? 1 : 0);
  const [filter, setFilter] = useState<"all" | "accounts" | "stock">("all");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  const pending = useRef(false);
  // Si llega un aviso mientras se consulta, se vuelve a consultar al terminar.
  const repetir = useRef(false);
  const contaronPrecios = useRef(onPreciosParaRevisar);
  useEffect(() => {
    contaronPrecios.current = onPreciosParaRevisar;
  }, [onPreciosParaRevisar]);
  const panelId = useId();
  const refresh = useCallback(async () => {
    if (pending.current) {
      repetir.current = true;
      return;
    }
    pending.current = true;
    repetir.current = false;
    setLoading(true);
    try {
      const [due, offlineIssues, paraRevisar, llegan] =
        await Promise.allSettled([
          getAccountDueDates(token, organizationId, branchId),
          token === TOKEN_SIN_CONEXION
            ? Promise.reject(new Error("Sin conexión"))
            : getOfflineIssues(token, organizationId, branchId),
          token === TOKEN_SIN_CONEXION || !puedeRevisarPrecios
            ? Promise.reject(new Error("Sin conexión o sin permiso"))
            : getCantidadParaRevisar(token, organizationId),
          token === TOKEN_SIN_CONEXION || !puedeRecibir
            ? Promise.reject(new Error("Sin conexión o sin permiso"))
            : getPorRecibir({ token, organizationId, branchId }),
        ]);
      if (!mounted.current) return;
      if (paraRevisar.status === "fulfilled") {
        setPreciosParaRevisar(paraRevisar.value.cantidad);
        setPadronAtrasado(paraRevisar.value.padronAtrasadoDesde ?? null);
        contaronPrecios.current?.(paraRevisar.value);
      }
      // Sin conexión o sin permiso se conserva el último número conocido.
      if (llegan.status === "fulfilled") setPorRecibir(llegan.value);
      if (offlineIssues.status === "fulfilled")
        setAvisosAbiertos(offlineIssues.value.length);
      const failed: string[] = [];
      if (due.status === "fulfilled") setRows(due.value.rows);
      else {
        setRows([]);
        failed.push(
          "No se pudieron consultar las cuentas corrientes. Revisá la conexión y tus permisos.",
        );
      }
      setErrors(failed);
      setUpdated(new Date());
    } finally {
      pending.current = false;
      if (mounted.current) setLoading(false);
    }
    if (repetir.current && mounted.current) void refrescar.current();
  }, [token, organizationId, branchId, puedeRevisarPrecios, puedeRecibir]);
  const refrescar = useRef(refresh);
  useEffect(() => {
    refrescar.current = refresh;
  }, [refresh]);
  useEffect(() => {
    // Revisados en Listas de precios o recibida en Transferencias: el número se
    // actualiza enseguida.
    const contar = () => void refresh();
    window.addEventListener(EVENTO_PRECIOS_REVISADOS, contar);
    window.addEventListener(EVENTO_MERCADERIA_RECIBIDA, contar);
    return () => {
      window.removeEventListener(EVENTO_PRECIOS_REVISADOS, contar);
      window.removeEventListener(EVENTO_MERCADERIA_RECIBIDA, contar);
    };
  }, [refresh]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const update = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [refresh]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  // Se calcula una vez por cambio de datos (SISTEMA-175): antes, en cada
  // dibujo, cada aviso se comparaba contra la lista entera de vistos y su
  // huella se recalculaba letra por letra; con miles de avisos trababa todo.
  const [avisosDeStock, setAvisosDeStock] = useState<WorkspaceAlert[]>([]);
  // Al guardar mínimos de stock, los avisos se vuelven a pedir.
  const minimosGuardados = useMinimosGuardados();
  useEffect(() => {
    let current = true;
    const cargar = () =>
      void alertasDeStock(token, organizationId, branchId)
        .then((datos) => {
          if (current) setAvisosDeStock(alertasDeStockDelServidor(datos));
        })
        .catch(() => {});
    cargar();
    const timer = window.setInterval(cargar, 2 * 60_000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [token, organizationId, branchId, recarga, minimosGuardados]);
  const alerts = useMemo(
    () => [...accountAlerts(rows), ...avisosDeStock],
    [rows, avisosDeStock],
  );
  const versiones = useMemo(
    () => new Map(alerts.map((alert) => [alert, alertVersion(alert)])),
    [alerts],
  );
  const version = (alert: WorkspaceAlert) =>
    versiones.get(alert) ?? alertVersion(alert);
  const vistas = useMemo(() => new Set(seen), [seen]);
  const abiertas = useMemo(() => new Set(openedVersions), [openedVersions]);
  const unread = useMemo(
    () => alerts.filter((alert) => !vistas.has(versiones.get(alert)!)),
    [alerts, vistas, versiones],
  );
  const unreadSnapshot = useMemo(() => JSON.stringify(unread), [unread]);
  useEffect(() => {
    if (!open || view !== "new") return;
    const entries = JSON.parse(unreadSnapshot) as WorkspaceAlert[];
    const versions = entries.map(alertVersion);
    if (!versions.length) return;
    setHistory((current) => addAlertHistory(current, entries));
    setOpenedVersions((current) => [...new Set([...current, ...versions])]);
    setSeen((current) => [...new Set([...current, ...versions])]);
  }, [open, view, unreadSnapshot]);
  useEffect(() => {
    try {
      // Sólo los últimos: la lista no crece sin límite en el navegador.
      localStorage.setItem(
        storageKey,
        JSON.stringify(seen.slice(-VISTAS_GUARDADAS)),
      );
    } catch {
      /* Keep read state in memory when browser storage is unavailable. */
    }
  }, [seen, storageKey]);
  const visible = alerts.filter(
    (alert) =>
      (abiertas.has(version(alert)) || !vistas.has(version(alert))) &&
      (filter === "all" || alert.category === filter),
  );
  const historyVisible = recentAlertHistory(history).filter(
    (alert) => filter === "all" || alert.category === filter,
  );
  const todas = view === "history" ? historyVisible : visible;
  // Como mucho 50 en el panel (SISTEMA-175); el resto, en Inventario.
  const displayed = todas.slice(0, AVISOS_EN_PANEL);
  return (
    <div
      ref={container}
      className="relative shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={`Notificaciones: ${unread.length} sin leer${errors.length ? ", consulta incompleta" : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (!open) {
            setOpenedVersions([]);
            setFilter("all");
            setView("new");
            setHistory((current) => recentAlertHistory(current));
          }
          setOpen(!open);
          if (!open) void refresh();
        }}
        className="relative flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
      >
        <Bell size={20} />
        {unread.length + avisosFijos > 0 && (
          <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold leading-4 text-white">
            {unread.length + avisosFijos > 99
              ? "99+"
              : unread.length + avisosFijos}
          </span>
        )}
      </button>
      {panelSinConexion && (
        <SincronizacionPanel
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          alcance={alcance}
          onClose={() => {
            setPanelSinConexion(false);
            void refresh();
          }}
        />
      )}
      {open && (
        <section
          id={panelId}
          aria-label="Notificaciones de la sucursal"
          className="fixed left-3 right-3 top-[78px] z-[70] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-[380px]"
        >
          <header className="flex items-center justify-between gap-2 border-b border-slate-100 p-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-800">
                Notificaciones
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {branchName} ·{" "}
                {view === "history" ? "últimos 7 días" : "avisos nuevos"}
              </p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label="Actualizar notificaciones"
                onClick={() => void refresh()}
                className="rounded-lg p-2 text-teal-700 hover:bg-teal-50"
              >
                <RefreshCw
                  size={16}
                  className={loading ? "gira-si-tarda" : ""}
                />
              </button>
              <button
                type="button"
                aria-label="Cerrar notificaciones"
                onClick={() => {
                  setOpen(false);
                  trigger.current?.focus();
                }}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
              >
                <X size={16} />
              </button>
            </div>
          </header>
          <div
            role="group"
            aria-label="Vista de notificaciones"
            className="mx-4 mt-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs"
          >
            {(
              [
                { id: "new", label: "Nuevas" },
                { id: "history", label: "Historial" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={view === item.id}
                onClick={() => setView(item.id)}
                className={`rounded-md px-3 py-2 font-medium ${view === item.id ? "bg-white text-teal-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 px-4 py-3 text-xs">
            {(
              [
                { id: "all", label: "Todas" },
                { id: "accounts", label: "Cuentas" },
                { id: "stock", label: "Inventario" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
                className={`rounded-lg px-3 py-1.5 ${filter === item.id ? "bg-teal-50 font-medium text-teal-700" : "text-slate-500 hover:bg-slate-50"}`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div
            className="max-h-[min(55dvh,420px)] overflow-y-auto px-2 pb-2"
            aria-busy={loading}
          >
            {/* Mensajes del chat del catálogo (SISTEMA-135): se ven hasta leerlos. */}
            {mensajesSinLeer > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onVerMensajes?.();
                }}
                className="mb-2 flex w-full items-start gap-3 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-left hover:bg-teal-50"
              >
                <span className="mt-0.5 rounded-lg bg-white p-2 text-teal-700">
                  <MessagesSquare size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <strong className="block text-xs font-semibold text-slate-700">
                    Mensajes sin leer
                  </strong>
                  <span className="mt-1 block text-[11px] leading-5 text-slate-600">
                    {mensajesSinLeer === 1
                      ? "1 cliente te escribió por el chat"
                      : `${mensajesSinLeer} clientes te escribieron por el chat`}
                  </span>
                </span>
              </button>
            )}
            {padronAtrasado && <AvisoPadronAtrasado desde={padronAtrasado} />}
            {preciosParaRevisar > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate("Listas de precios");
                  window.dispatchEvent(new Event(EVENTO_ABRIR_PARA_REVISAR));
                }}
                className="mb-2 flex w-full items-start gap-3 rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-left hover:bg-amber-50"
              >
                <span className="mt-0.5 rounded-lg bg-white p-2 text-amber-700">
                  <TrendingUp size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <strong className="block text-xs font-semibold text-slate-700">
                    Subió el costo: precios para revisar
                  </strong>
                  <span className="mt-1 block text-[11px] leading-5 text-slate-600">
                    {preciosParaRevisar === 1
                      ? "1 producto: elegí si mantenés el margen o dejás el precio"
                      : `${preciosParaRevisar} productos: elegí si mantenés el margen o dejás el precio`}
                  </span>
                </span>
              </button>
            )}
            {porRecibir > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate("Transferencias");
                }}
                className="mb-2 flex w-full items-start gap-3 rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-left hover:bg-teal-50"
              >
                <span className="mt-0.5 rounded-lg bg-white p-2 text-teal-700">
                  <Truck size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <strong className="block text-xs font-semibold text-slate-700">
                    Mercadería por recibir
                  </strong>
                  <span className="mt-1 block text-[11px] leading-5 text-slate-600">
                    {porRecibir === 1
                      ? "1 envío de otra empresa espera que lo recibas"
                      : `${porRecibir} envíos de otras empresas esperan que los recibas`}
                  </span>
                </span>
              </button>
            )}
            {pendientesMp > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate("Ventas");
                }}
                className="mb-2 flex w-full items-start gap-3 rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-left hover:bg-amber-50"
              >
                <span className="mt-0.5 rounded-lg bg-white p-2 text-amber-700">
                  <IconoMercadoPago size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <strong className="block text-xs font-semibold text-slate-700">
                    Mercado Pago sin resolver
                  </strong>
                  <span className="mt-1 block text-[11px] leading-5 text-slate-600">
                    {pendientesMp === 1
                      ? "1 cobro sin venta o devolución pendiente"
                      : `${pendientesMp} cobros sin venta o devoluciones pendientes`}
                  </span>
                </span>
              </button>
            )}
            {sinConexionTotal > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setPanelSinConexion(true);
                }}
                className="mb-2 flex w-full items-start gap-3 rounded-xl border border-amber-100 bg-amber-50/60 p-3 text-left hover:bg-amber-50"
              >
                <span className="mt-0.5 rounded-lg bg-white p-2 text-amber-700">
                  <CloudOff size={17} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <strong className="block text-xs font-semibold text-slate-700">
                    Ventas sin conexión
                  </strong>
                  <span className="mt-1 block text-[11px] leading-5 text-slate-600">
                    {[
                      sinEnviar.length - rechazadas
                        ? `${sinEnviar.length - rechazadas} por enviar`
                        : "",
                      rechazadas ? `${rechazadas} rechazadas` : "",
                      avisosAbiertos ? `${avisosAbiertos} para revisar` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            )}
            {errors.map((error) => (
              <p
                key={error}
                role="status"
                className="mx-2 mb-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800"
              >
                {error}
              </p>
            ))}
            {!displayed.length && (
              <div className="px-4 py-7 text-center text-xs text-slate-500">
                <CheckCheck size={25} className="mx-auto mb-2 text-teal-600" />
                {view === "history" ? (
                  "No hay notificaciones vistas en los últimos 7 días para este filtro."
                ) : loading ? (
                  <Espera>Consultando alertas…</Espera>
                ) : errors.length ? (
                  "No hay avisos en los datos disponibles."
                ) : (
                  "Estás al día. No hay notificaciones nuevas."
                )}
              </div>
            )}
            {displayed.map((alert) => {
              const Icon =
                alert.category === "accounts" ? CalendarClock : Package;
              return (
                <button
                  key={version(alert)}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onNavigate(
                      alert.category === "accounts"
                        ? "Cuentas corrientes"
                        : "Inventario",
                    );
                  }}
                  className="flex w-full items-start gap-3 rounded-xl p-3 text-left hover:bg-slate-50"
                >
                  <span
                    className={`mt-0.5 rounded-lg p-2 ${alert.urgent ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"}`}
                  >
                    <Icon size={17} />
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-xs font-semibold text-slate-700">
                      {alert.title}
                    </strong>
                    <span className="mt-1 block text-[11px] leading-5 text-slate-500">
                      {alert.detail}
                    </span>
                    {"seenAt" in alert && typeof alert.seenAt === "number" && (
                      <span className="mt-1 block text-[10px] text-slate-400">
                        Vista el{" "}
                        {new Date(alert.seenAt).toLocaleString("es-AR", {
                          hourCycle: "h23",
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        · Puede haber cambiado
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <footer className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
            {view === "history" && (
              <p className="text-[11px] text-slate-500">
                Últimas 6 notificaciones vistas. Se eliminan del historial a los
                7 días. Guardadas en este navegador.
              </p>
            )}
            <p className="text-[10px] text-slate-400">
              {updated
                ? `Consultado ${updated.toLocaleTimeString("es-AR", { hourCycle: "h23", hour: "2-digit", minute: "2-digit" })} · `
                : ""}
              Actualización cada minuto. Stock bajo según el mínimo de cada
              producto (Organización › Stock mínimo).
            </p>
          </footer>
        </section>
      )}
    </div>
  );
}
