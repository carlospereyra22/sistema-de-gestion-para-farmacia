import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { saleCostTooltipController } from "./lib/sale-cost-tooltip";
import {
  ChevronDown,
  KeyRound,
  LogOut,
  MapPin,
  MonitorSmartphone,
  UserRound,
} from "lucide-react";
import { FullscreenMenuButton } from "./fullscreen-menu-button";
import { StatusToast } from "./status-toast";
import { InstallMenuButton } from "./install-menu-button";
import { passwordChangedMessage } from "./lib/password-change";
import { OwnPasswordDialog } from "./own-password-dialog";
import {
  cerrarOtrasSesiones,
  cerrarSesionPropia,
  listarSesionesPropias,
} from "./lib/api";
import { idDeEstaPc } from "./lib/venta-sin-conexion";
import { SesionesAbiertasDialog } from "./sesiones-abiertas-dialog";
import { cambiarTema } from "./lib/tema";
import { TemaSwitch } from "./tema-switch";
import { useTema } from "./use-tema";

export function AccountMenu({
  email,
  displayName,
  organizationName,
  branchName,
  branchSelector,
  companySelector,
  accessToken,
  placeIcon,
  extraItems,
  onLogout,
}: {
  email: string;
  displayName?: string;
  organizationName?: string;
  branchName: string;
  branchSelector?: ReactNode;
  /** Sólo para quien entra a más de una empresa (SISTEMA-178). */
  companySelector?: ReactNode;
  accessToken?: string;
  /** Ícono de la línea de ubicación; por defecto, el de la sucursal. */
  placeIcon?: ReactNode;
  /** Accesos propios de la farmacia arriba del menú (ej.: Preventa celular). */
  extraItems?: (cerrar: () => void) => ReactNode;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const tema = useTema();
  const [fullscreenError, setFullscreenError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [viendoSesiones, setViendoSesiones] = useState(false);
  const cargarSesiones = useCallback(
    () => listarSesionesPropias(accessToken ?? ""),
    [accessToken],
  );
  const [notice, setNotice] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useLayoutEffect(() => {
    if (open) return saleCostTooltipController.suspend();
  }, [open]);
  const label =
    displayName?.trim() ||
    organizationName?.trim() ||
    email.split("@")[0] ||
    "Mi cuenta";
  // Con varias empresas se ve en cuál se está trabajando sin abrir el menú.
  const lugar =
    companySelector && organizationName?.trim()
      ? `${organizationName.trim()} · ${branchName}`
      : branchName;
  const words = label.split(/[\s._-]+/).filter(Boolean);
  const initials = (
    words.length > 1
      ? `${words[0]?.[0] ?? ""}${words.at(-1)?.[0] ?? ""}`
      : label.slice(0, 2)
  ).toLocaleUpperCase("es-AR");

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div
      ref={container}
      className="relative shrink-0"
      data-account-menu-open={open ? "true" : undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={`Cuenta de ${label}`}
        title={`Cuenta de ${label} · ${lugar}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={`workspace-account-trigger flex items-center gap-3 rounded-xl border px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 lg:w-44 lg:px-3 xl:w-60 ${open ? "border-teal-100 bg-teal-50/60" : "border-transparent hover:border-slate-100 hover:bg-slate-50"}`}
      >
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-marca-958 text-sm font-bold tracking-wide text-marca-535"
        >
          {initials}
        </span>
        {/* Ancho fijo, el del menú (pedido de Carlos): al cambiar de empresa el
            botón no cambia de tamaño. El círculo y el nombre arrancan en el
            borde, alineados con el menú, y la flecha queda fija a la derecha.
            Un nombre largo se corta con «…». */}
        <span className="workspace-account-label hidden min-w-0 flex-1 lg:block">
          <span
            className="block truncate text-[13px] font-semibold leading-5 text-slate-800"
            title={label}
          >
            {label}
          </span>
          <span
            className="block truncate text-[11px] leading-4 text-slate-500"
            title={lugar}
          >
            {lugar}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          size={15}
          className={`shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          id={panelId}
          className="workspace-account-panel absolute right-0 top-full z-40 mt-2 w-60 max-w-[calc(100vw-24px)] rounded-xl border border-slate-200 bg-white shadow-[0_12px_40px_rgb(25_56_74_/_12%)]"
        >
          <div className="rounded-t-xl border-b border-slate-100 bg-slate-50/70 px-4 py-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <UserRound size={16} className="shrink-0 text-teal-700" />
              <span className="break-words">
                {displayName?.trim() || "Mi cuenta"}
              </span>
            </p>
            <p className="mt-1.5 break-all text-xs text-slate-500">{email}</p>
            {companySelector && (
              <>
                <p className="mb-2 mt-3 text-xs font-semibold text-slate-700">
                  Empresa
                </p>
                {companySelector}
              </>
            )}
            {branchSelector ? (
              <p className="mt-3 text-xs font-semibold text-slate-700">
                Sucursal
              </p>
            ) : (
              organizationName && (
                <p className="mt-3 break-words text-xs font-medium text-slate-700">
                  {organizationName}
                </p>
              )
            )}
            <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
              {!branchSelector &&
                (placeIcon ?? <MapPin size={13} className="mt-0.5 shrink-0" />)}
              {branchSelector ?? (
                <span className="break-words">{branchName}</span>
              )}
            </div>
          </div>
          <div className="p-2">
            {extraItems?.(() => setOpen(false))}
            <TemaSwitch tema={tema} onChange={cambiarTema} />
            <InstallMenuButton
              onDone={() => setOpen(false)}
              onError={(message) => {
                setFullscreenError(message);
                setOpen(false);
                trigger.current?.focus();
              }}
            />
            <FullscreenMenuButton
              onDone={() => {
                setFullscreenError("");
                setOpen(false);
                trigger.current?.focus();
              }}
              onError={(message) => {
                setFullscreenError(message);
                setOpen(false);
                trigger.current?.focus();
              }}
            />
            {accessToken && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setChangingPassword(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <KeyRound size={17} />
                Cambiar contraseña
              </button>
            )}
            {accessToken && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setViendoSesiones(true);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <MonitorSmartphone size={17} />
                Sesiones abiertas
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 outline-none hover:bg-rose-50 hover:text-rose-700 focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <LogOut size={17} />
              Cerrar sesión
            </button>
          </div>
        </div>
      )}
      {fullscreenError && (
        <StatusToast
          variant="error"
          message={fullscreenError}
          onClose={() => setFullscreenError("")}
        />
      )}
      {changingPassword && accessToken && (
        <OwnPasswordDialog
          token={accessToken}
          email={email}
          onClose={() => setChangingPassword(false)}
          onDone={(revokedSessions) => {
            setChangingPassword(false);
            setNotice(passwordChangedMessage(revokedSessions));
          }}
        />
      )}
      {viendoSesiones && accessToken && (
        <SesionesAbiertasDialog
          titulo="Sesiones abiertas"
          subtitulo="Las PC y navegadores donde tu usuario tiene la sesión iniciada."
          idDeEstaPc={idDeEstaPc()}
          textoCerrarTodas="Cerrar todas las demás"
          cargar={cargarSesiones}
          cerrarUna={(id) => cerrarSesionPropia(accessToken, id)}
          cerrarTodas={() => cerrarOtrasSesiones(accessToken)}
          onClose={() => setViendoSesiones(false)}
        />
      )}
      {notice && (
        <StatusToast
          variant="success"
          message={notice}
          onClose={() => setNotice("")}
        />
      )}
    </div>
  );
}
