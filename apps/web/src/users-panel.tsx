import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import {
  AtSign,
  Check,
  KeyRound,
  Mail,
  MonitorSmartphone,
  Pencil,
  Plus,
  Save,
  SlidersHorizontal,
  ShieldCheck,
  Store,
} from "lucide-react";
import {
  ajustarPermisosDeUsuario,
  cerrarSesionDeUsuario,
  createUser,
  listarSesionesDeUsuario,
  updateUser,
  type RoleListItem,
  type UserCreateOptions,
  type UserListItem,
} from "./lib/api";
import { bloqueoDeDueno, sePuedenAjustarPermisos } from "./lib/usuarios-dueno";
import {
  ajustesDesde,
  permisosEfectivos,
  textoDeAjustes,
} from "./lib/permisos-de-persona";
import { getSubscriptionStatus } from "./lib/subscription-status";
import type { ModulosDeLaFarmacia } from "./lib/role-permissions";
import { PermisosPersonaDialog } from "./permisos-persona-dialog";
import { faltantesDelUsuario } from "./lib/datos-del-usuario";
import { SesionesAbiertasDialog } from "./sesiones-abiertas-dialog";
import { StatusToast } from "./status-toast";
import { field, primary, secondary } from "./supplier-payables/dialog";
import { useFitToViewport } from "./use-fit-to-viewport";
import { UserPasswordDialog } from "./user-password-dialog";
import { usePage } from "./lib/use-page";
import { Pagination } from "./pagination";
import { useEnPantalla } from "./lib/en-pantalla";

/** Tarjetas por página en el listado (el bloque no crece sin fin). */
export const USUARIOS_POR_PAGINA = 5;

const minPasswordLength = 12;

function userInitials(item: UserListItem): string {
  const source = item.displayName?.trim() || item.user.email;
  const words = source
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2);
  return words.map((word) => word[0]!.toUpperCase()).join("") || "?";
}

function Chip({
  icon,
  children,
}: {
  icon: ReactElement;
  children: string;
}): ReactElement {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700">
      {icon}
      {children}
    </span>
  );
}

export function UserCard({
  item,
  selected,
  onSelect,
  onAjustar,
}: {
  item: UserListItem;
  selected: boolean;
  onSelect: () => void;
  /** Abre "Ajustar permisos" de esta persona, si se puede (SISTEMA-163). */
  onAjustar?: () => void;
}): ReactElement {
  const title = item.displayName || item.user.email;
  return (
    // Toda la tarjeta edita (el botón la cubre entera); "Ajustar permisos" va
    // encima, como un botón aparte (un botón no puede ir dentro de otro).
    <div
      className={`group relative flex w-full gap-4 rounded-xl border p-4 text-left transition-colors ${selected ? "border-teal-600 bg-teal-50/40 ring-1 ring-teal-600" : "border-slate-200 bg-white hover:border-teal-400 hover:shadow-sm"} ${item.active ? "" : "opacity-70"}`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`Editar usuario ${item.user.email}`}
        className="absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
      />
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-800">
        {userInitials(item)}
      </span>
      <span className="pointer-events-none min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 text-base font-semibold break-words text-slate-900">
            {title}
          </span>
          {item.isCurrentUser && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Vos
            </span>
          )}
          <span
            className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium ${item.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
          >
            {item.active ? "Activo" : "Inactivo"}
          </span>
        </span>
        {/* Con qué entra (SISTEMA-163): el usuario y el correo. */}
        {item.user.username || item.displayName ? (
          <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {item.user.username ? (
              <span
                title="Usuario para entrar"
                className="inline-flex items-center gap-1 font-medium text-slate-700"
              >
                <AtSign size={14} aria-hidden className="text-teal-600" />
                <span className="sr-only">Usuario: </span>
                {item.user.username}
              </span>
            ) : null}
            {item.displayName ? (
              <span className="inline-flex min-w-0 items-center gap-1 break-all text-slate-500">
                <Mail
                  size={14}
                  aria-hidden
                  className="shrink-0 text-slate-400"
                />
                {item.user.email}
              </span>
            ) : null}
          </span>
        ) : null}
        <span className="mt-3 flex flex-wrap items-center gap-1.5">
          {item.roles.map(({ role }) => (
            <Chip
              key={role.id}
              icon={
                <ShieldCheck
                  size={13}
                  className="text-teal-700"
                  aria-hidden="true"
                />
              }
            >
              {`${role.name ?? role.code}${item.ajustes ? " · ajustado" : ""}`}
            </Chip>
          ))}
          {item.branches.map(({ branch }) => (
            <Chip
              key={branch.id}
              icon={
                <Store size={13} className="text-teal-700" aria-hidden="true" />
              }
            >
              {branch.name}
            </Chip>
          ))}
          <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            {onAjustar ? (
              <button
                type="button"
                onClick={onAjustar}
                title={`Darle o sacarle permisos sin cambiar su rol (${item.roles[0]?.role.name ?? "rol"})`}
                className="pointer-events-auto relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-700 transition-colors hover:border-teal-400 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span className="whitespace-nowrap text-sm font-medium">
                  Ajustar permisos
                </span>
              </button>
            ) : null}
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium ${selected ? "bg-teal-700 text-white" : "text-teal-700 group-hover:bg-teal-50"}`}
            >
              <Pencil size={14} aria-hidden="true" />
              {selected ? "Editando" : "Editar usuario"}
            </span>
          </span>
        </span>
      </span>
    </div>
  );
}

function CheckOption({
  checked,
  disabled,
  onChange,
  title,
  detail,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  detail?: string;
}): ReactElement {
  return (
    <label
      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 ${checked ? "border-teal-600 bg-teal-50/40" : "border-slate-200 bg-white"} ${disabled ? "cursor-default" : "cursor-pointer hover:border-teal-400"}`}
    >
      <input
        type="checkbox"
        className="mt-0.5 size-4 accent-teal-700"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="min-w-0 text-sm text-slate-700">
        <span className="block font-medium">{title}</span>
        {detail && (
          <span className="block text-xs text-slate-500">{detail}</span>
        )}
      </span>
    </label>
  );
}

function toggle(current: readonly string[], id: string, enabled: boolean) {
  return enabled
    ? [...new Set([...current, id])]
    : current.filter((value) => value !== id);
}

export function UsersPanel({
  token,
  organizationId,
  users,
  options,
  onDone,
  onError,
  rolesConPermisos = [],
}: {
  /** Permisos de cada rol, para ajustar los de una persona (SISTEMA-152). */
  rolesConPermisos?: RoleListItem[];
  token: string;
  organizationId: string;
  users: UserListItem[];
  options?: UserCreateOptions;
  onDone: () => void;
  onError: (value: string) => void;
}): ReactElement {
  // El alta a medio cargar queda al ir a otra pantalla y volver (SISTEMA-194);
  // la contraseña no se guarda: se escribe de nuevo.
  const [editingId, setEditingId] = useEnPantalla<string | undefined>(
    "usuario.cual",
    undefined,
  );
  const [firstName, setFirstName] = useEnPantalla("usuario.nombre", "");
  const [lastName, setLastName] = useEnPantalla("usuario.apellido", "");
  const [documentNumber, setDocumentNumber] = useEnPantalla(
    "usuario.documento",
    "",
  );
  const [username, setUsername] = useEnPantalla("usuario.usuario", "");
  const [email, setEmail] = useEnPantalla("usuario.correo", "");
  const [ajustandoPermisos, setAjustandoPermisos] = useState(false);
  const memoria = useMemoriaDePantallas();
  const [modulos, setModulos] = useState<ModulosDeLaFarmacia | undefined>(
    memoria?.suscripcion?.modulos,
  );
  useEffect(() => {
    let vigente = true;
    void getSubscriptionStatus(token, organizationId)
      .then((estado) => {
        if (vigente) {
          if (memoria) memoria.suscripcion = estado;
          setModulos(estado.modulos);
        }
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, memoria]);
  const [password, setPassword] = useState("");
  const [roleIds, setRoleIds] = useEnPantalla<string[]>("usuario.roles", []);
  const [branchIds, setBranchIds] = useEnPantalla<string[]>(
    "usuario.sucursales",
    [],
  );
  const [active, setActive] = useEnPantalla("usuario.activo", true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [passwordUser, setPasswordUser] = useState<UserListItem>();
  const [sesionesDe, setSesionesDe] = useState<UserListItem>();
  const sesionesId = sesionesDe?.user.id;
  const cargarSesiones = useCallback(
    () => listarSesionesDeUsuario(token, organizationId, sesionesId ?? ""),
    [token, organizationId, sesionesId],
  );
  const { panelRef, panelHeight } = useFitToViewport<HTMLFormElement>();
  const editing = users.find(({ user }) => user.id === editingId);
  // Los accesos propios los cambia otro administrador; el nombre sí se edita.
  const ownAccess = Boolean(editing?.isCurrentUser);
  // Sólo un dueño cambia los accesos de otro dueño o da el rol de dueño.
  const { accesoBloqueado, rolDuenoBloqueado } = bloqueoDeDueno(users, editing);
  const accessLocked = ownAccess || accesoBloqueado;
  const roles = options?.roles ?? [];
  const branches = options?.branches ?? [];
  const startNew = () => {
    setEditingId(undefined);
    setFirstName("");
    setLastName("");
    setDocumentNumber("");
    setUsername("");
    setEmail("");
    setPassword("");
    setRoleIds([]);
    setBranchIds([]);
    setActive(true);
  };
  const select = (item: UserListItem) => {
    const activeBranches = new Set(branches.map(({ id }) => id));
    setEditingId(item.user.id);
    // Cuentas de antes sin nombre y apellido: el nombre visible va al nombre.
    setFirstName(item.user.firstName ?? item.displayName ?? "");
    setLastName(item.user.lastName ?? "");
    setDocumentNumber(item.user.documentNumber ?? "");
    setUsername(item.user.username ?? "");
    setEmail(item.user.email);
    setPassword("");
    setRoleIds(item.roles.map(({ role }) => role.id));
    // Solo se pueden asignar sucursales activas.
    setBranchIds(
      item.branches
        .map(({ branch }) => branch.id)
        .filter((id) => activeBranches.has(id)),
    );
    setActive(item.active);
  };
  // Permisos de la persona (SISTEMA-152): con un solo rol, que no sea dueño.
  const rolElegido =
    roleIds.length === 1
      ? rolesConPermisos.find(({ id }) => id === roleIds[0])
      : undefined;
  const codigosDelRol = (rolElegido?.permissions ?? []).map(
    ({ permission }) => permission.code,
  );
  const mismoRolQueAntes =
    editing?.roles.length === 1 && editing.roles[0]?.role.id === roleIds[0];
  const permisosActuales = permisosEfectivos(
    codigosDelRol,
    mismoRolQueAntes ? editing?.ajustes?.agregados : [],
    mismoRolQueAntes ? editing?.ajustes?.quitados : [],
  );
  const puedeAjustar =
    Boolean(editing) &&
    !ownAccess &&
    !accessLocked &&
    Boolean(rolElegido) &&
    rolElegido?.code !== "OWNER" &&
    // El contador se maneja en Finanzas → Contador.
    !["CONTADOR", "CONTADOR_LECTURA"].includes(rolElegido?.code ?? "");
  const ajustesActuales = ajustesDesde(codigosDelRol, permisosActuales);
  const nombreCompleto = [firstName.trim(), lastName.trim()]
    .filter(Boolean)
    .join(" ");
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const faltan = faltantesDelUsuario(
      { documentNumber, firstName, lastName, username, email },
      Boolean(editing),
    );
    if (faltan) return onError(faltan);
    if (!editing && password.length < minPasswordLength)
      return onError(
        `La contraseña necesita al menos ${minPasswordLength} caracteres.`,
      );
    if (roleIds.length === 0) return onError("Elegí al menos un rol.");
    if (branchIds.length === 0) return onError("Elegí al menos una sucursal.");
    setBusy(true);
    try {
      if (editing) {
        await updateUser(token, organizationId, editing.user.id, {
          active,
          roleIds,
          branchIds,
          displayName: nombreCompleto,
          username: username.trim(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          documentNumber: documentNumber.trim(),
        });
        setNotice(
          `Guardaste los cambios de ${nombreCompleto || editing.user.email}.`,
        );
      } else {
        await createUser(token, organizationId, {
          email,
          password,
          displayName: nombreCompleto || undefined,
          username: username.trim(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          documentNumber: documentNumber.trim(),
          roleIds,
          branchIds,
        });
        setNotice(
          `Creaste el usuario ${nombreCompleto}. Entra con ${username.trim().toLowerCase()} o ${email}.`,
        );
        startNew();
      }
      onDone();
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : "No se pudo guardar el usuario.",
      );
    } finally {
      setBusy(false);
    }
  };
  const pagina = usePage(users, USUARIOS_POR_PAGINA, "usuarios.pagina");
  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,0.85fr)]">
      {notice ? (
        <StatusToast
          key={notice}
          message={notice}
          onClose={() => setNotice("")}
        />
      ) : null}
      {sesionesDe && (
        <SesionesAbiertasDialog
          key={`${organizationId}:${sesionesDe.user.id}`}
          titulo="Sesiones abiertas"
          subtitulo={`Dónde tiene la sesión iniciada ${sesionesDe.displayName || sesionesDe.user.email}. Cerrarlas le corta el acceso en esas PC.`}
          textoCerrarTodas="Cerrar todas"
          cargar={cargarSesiones}
          cerrarUna={(id) =>
            cerrarSesionDeUsuario(token, organizationId, sesionesDe.user.id, id)
          }
          cerrarTodas={() =>
            cerrarSesionDeUsuario(token, organizationId, sesionesDe.user.id)
          }
          onClose={() => setSesionesDe(undefined)}
        />
      )}
      {passwordUser && (
        <UserPasswordDialog
          key={`${organizationId}:${passwordUser.user.id}`}
          token={token}
          organizationId={organizationId}
          user={passwordUser}
          onDone={(value) => {
            setNotice(value);
            onDone();
          }}
          onClose={() => setPasswordUser(undefined)}
        />
      )}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Usuarios de la empresa
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Elegí un usuario para cambiar su nombre, roles, sucursales o
              estado.
            </p>
          </div>
          {editing && (
            <button type="button" onClick={startNew} className={primary}>
              <Plus size={16} aria-hidden="true" />
              Nuevo usuario
            </button>
          )}
        </div>
        <div className="mt-5 space-y-3">
          {pagina.visible.map((item) => (
            <UserCard
              key={item.user.id}
              item={item}
              selected={item.user.id === editingId}
              onSelect={() => select(item)}
              {...(sePuedenAjustarPermisos(item, users, rolesConPermisos)
                ? {
                    onAjustar: () => {
                      select(item);
                      setAjustandoPermisos(true);
                    },
                  }
                : {})}
            />
          ))}
          {users.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
              Todavía no hay usuarios cargados.
            </p>
          )}
        </div>
        {users.length > USUARIOS_POR_PAGINA && (
          <div className="mt-4">
            <Pagination
              compact
              total={users.length}
              currentPage={pagina.current}
              totalPages={pagina.totalPages}
              noun="usuarios"
              label="Páginas de usuarios"
              pageSize={USUARIOS_POR_PAGINA}
              onChange={pagina.setPage}
            />
          </div>
        )}
      </section>
      <form
        ref={panelRef}
        style={panelHeight ? { height: panelHeight } : undefined}
        onSubmit={(event) => void save(event)}
        aria-label="Datos del usuario"
        className="side-config-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            {editing ? "Editar usuario" : "Nuevo usuario"}
          </h2>
          {editing && (
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium break-all text-teal-800">
              <Pencil size={13} aria-hidden="true" />
              Editando: {editing.displayName || editing.user.email}
            </span>
          )}
        </div>
        {/* Se desplaza todo el formulario y no sólo los roles (SISTEMA-191): con
            los datos fijos arriba, a los roles les quedaba un renglón a la vista. */}
        <div
          data-posicion="usuario"
          className="side-config-scroll mt-3 lg:-ml-1 lg:pl-1"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">
                Documento <span className="text-red-600">*</span>
              </p>
              <input
                aria-label="Documento del usuario"
                className={field}
                value={documentNumber}
                inputMode="numeric"
                maxLength={20}
                placeholder="Sin puntos"
                onChange={(event) => setDocumentNumber(event.target.value)}
              />
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">
                Usuario <span className="text-red-600">*</span>
              </p>
              <input
                aria-label="Usuario para entrar"
                className={field}
                value={username}
                maxLength={40}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Ej. jperez"
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">
                Nombre <span className="text-red-600">*</span>
              </p>
              <input
                aria-label="Nombre"
                className={field}
                value={firstName}
                maxLength={80}
                onChange={(event) => setFirstName(event.target.value)}
              />
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">
                Apellido <span className="text-red-600">*</span>
              </p>
              <input
                aria-label="Apellido"
                className={field}
                value={lastName}
                maxLength={80}
                onChange={(event) => setLastName(event.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <p className="mb-1 text-sm font-medium text-slate-700">
                Correo <span className="text-red-600">*</span>
              </p>
              <input
                aria-label="Email del usuario"
                type="email"
                required
                className={field}
                value={email}
                disabled={Boolean(editing)}
                title={editing ? "El correo no se cambia." : undefined}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          </div>
          {!editing && (
            <div className="mt-3">
              <p className="mb-1 text-sm font-medium text-slate-700">
                Contraseña <span className="text-red-600">*</span>
              </p>
              <input
                aria-label="Contraseña del usuario"
                type="password"
                autoComplete="new-password"
                className={field}
                value={password}
                placeholder={`Al menos ${minPasswordLength} caracteres`}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          )}
          {editing && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-slate-200 px-3 py-2">
              <label
                className={`flex items-center gap-2.5 text-sm font-medium text-slate-700 ${accessLocked ? "" : "cursor-pointer"}`}
              >
                <input
                  type="checkbox"
                  role="switch"
                  className="size-4 accent-teal-700"
                  checked={active}
                  disabled={accessLocked}
                  onChange={(event) => setActive(event.target.checked)}
                />
                {active ? "Usuario activo" : "Usuario desactivado"}
              </label>
              {!accessLocked && (
                <button
                  type="button"
                  onClick={() => setPasswordUser(editing)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-900"
                >
                  <KeyRound size={15} aria-hidden="true" />
                  <span className="text-sm">Restablecer contraseña</span>
                </button>
              )}
              {!ownAccess && (
                <button
                  type="button"
                  onClick={() => setSesionesDe(editing)}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-900"
                >
                  <MonitorSmartphone size={15} aria-hidden="true" />
                  <span className="text-sm">Sesiones abiertas</span>
                </button>
              )}
            </div>
          )}
          {ownAccess && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Es tu usuario: podés cambiar tu nombre, pero tus roles y
              sucursales los cambia otro administrador.
            </p>
          )}
          {!ownAccess && accesoBloqueado && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Es un dueño de la empresa: podés cambiarle el nombre, pero sus
              roles, sucursales, estado y contraseña los cambia otro dueño.
            </p>
          )}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">Roles</h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
                <Check size={13} aria-hidden="true" />
                {roleIds.length} de {roles.length}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {roles.map((role) => (
                <CheckOption
                  key={role.id}
                  title={role.name}
                  detail={role.code}
                  checked={roleIds.includes(role.id)}
                  disabled={
                    accessLocked || (rolDuenoBloqueado && role.code === "OWNER")
                  }
                  onChange={(enabled) => {
                    setRoleIds((current) => toggle(current, role.id, enabled));
                  }}
                />
              ))}
            </div>
            {puedeAjustar && rolElegido && editing && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-marca-908 bg-marca-971 px-4 py-3">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">
                    Permisos de esta persona
                  </span>
                  <span className="block text-xs text-slate-600">
                    {mismoRolQueAntes
                      ? `Sigue siendo ${rolElegido.name}: ${textoDeAjustes(ajustesActuales).toLowerCase()}.`
                      : "Guardá primero el cambio de rol y después ajustá sus permisos."}
                  </span>
                </span>
                <button
                  type="button"
                  className={secondary}
                  disabled={!mismoRolQueAntes}
                  onClick={() => setAjustandoPermisos(true)}
                >
                  <SlidersHorizontal size={15} aria-hidden="true" />
                  Ajustar permisos
                </button>
              </div>
            )}
            {ajustandoPermisos && editing && rolElegido && (
              <PermisosPersonaDialog
                nombre={nombreCompleto || editing.user.email}
                rol={rolElegido.name}
                codigosDelRol={codigosDelRol}
                inicial={permisosActuales}
                modulos={modulos}
                onClose={() => setAjustandoPermisos(false)}
                onGuardar={async (codigos) => {
                  await ajustarPermisosDeUsuario(
                    token,
                    organizationId,
                    editing.user.id,
                    codigos,
                  );
                  setAjustandoPermisos(false);
                  setNotice(
                    codigos
                      ? `Guardaste los permisos de ${nombreCompleto || editing.user.email}.`
                      : `${nombreCompleto || editing.user.email} volvió a los permisos de ${rolElegido.name}.`,
                  );
                  onDone();
                }}
              />
            )}
            <div className="mt-4 mb-2 flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Sucursales
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
                <Check size={13} aria-hidden="true" />
                {branchIds.length} de {branches.length}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {branches.map((branch) => (
                <CheckOption
                  key={branch.id}
                  title={branch.name}
                  detail={branch.code}
                  checked={branchIds.includes(branch.id)}
                  disabled={accessLocked}
                  onChange={(enabled) =>
                    setBranchIds((current) =>
                      toggle(current, branch.id, enabled),
                    )
                  }
                />
              ))}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 justify-end gap-3 border-t border-slate-100 pt-3">
          <button type="button" onClick={startNew} className={secondary}>
            Cancelar
          </button>
          <button type="submit" disabled={busy} className={primary}>
            <Save size={16} aria-hidden="true" />
            {busy
              ? "Guardando…"
              : editing
                ? "Guardar usuario"
                : "Crear usuario"}
          </button>
        </div>
      </form>
    </div>
  );
}
