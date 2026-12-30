import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { useEffect, useState, type FormEvent, type ReactElement } from "react";
import {
  Check,
  Crown,
  Lock,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  UserRound,
  UsersRound,
  Sparkles,
  Store,
  Layers,
} from "lucide-react";
import {
  createRole,
  crearRolesSugeridos,
  updateRole,
  type RoleListItem,
} from "./lib/api";
import {
  getSubscriptionStatus,
  type SubscriptionStatus,
} from "./lib/subscription-status";
import {
  codigosDisponibles,
  countRolePermissions,
  type ModulosDeLaFarmacia,
  suggestedRoleCode,
  roleModuleTitles,
  toggleRolePermission,
} from "./lib/role-permissions";
import { RolePermissionPicker } from "./role-permission-picker";
import { StatusToast } from "./status-toast";
import { useFitToViewport } from "./use-fit-to-viewport";
import { field, primary, secondary } from "./supplier-payables/dialog";
import { usePage } from "./lib/use-page";
import { Pagination } from "./pagination";
import { useEnPantalla } from "./lib/en-pantalla";

/** Tarjetas por página en el listado (el bloque no crece sin fin). */
export const ROLES_POR_PAGINA = 5;

/** Cantidad de módulos que se muestran como chip antes del "+N más". */
const visibleModules = 3;

const codePattern = /^[A-Z][A-Z0-9_]{1,31}$/;

function roleCodes(role: RoleListItem): string[] {
  return role.permissions.map(({ permission }) => permission.code);
}

function RoleIcon({ code }: { code: string }): ReactElement {
  const Icon =
    code === "OWNER" ? Crown : code === "ADMIN" ? ShieldCheck : UserRound;
  return <Icon size={22} aria-hidden="true" />;
}

function usersLabel(count: number): string {
  return count === 1 ? "1 usuario" : `${count} usuarios`;
}

/** Nombres de los módulos para la tarjeta de la farmacia. */
const NOMBRES_DE_MODULOS: [
  keyof NonNullable<SubscriptionStatus["modulos"]>,
  string,
][] = [
  ["catalog", "Tienda online"],
  ["preventa", "Preventa"],
  ["points", "Puntos de clientes"],
  ["juegos", "Juegos"],
  ["mercadoPago", "Mercado Pago"],
  ["modo", "MODO"],
  ["payway", "Payway"],
  ["iaGestion", "Asistente con IA"],
];

const CODIGOS_SUGERIDOS = ["CAJERO", "ENCARGADO"];

/**
 * Lo que tiene la farmacia (SISTEMA-152): plan, módulos, cupo y cuántos
 * permisos se pueden asignar. Arriba de los roles, para armarlos sabiendo eso.
 */
export function TarjetaDeLaFarmacia({
  estado,
  permisosDisponibles,
  faltanSugeridos,
  agregando,
  onAgregarSugeridos,
}: {
  estado: SubscriptionStatus | undefined;
  permisosDisponibles: number;
  faltanSugeridos: boolean;
  agregando: boolean;
  onAgregarSugeridos: () => void;
}): ReactElement {
  const cupo = (
    usado: number,
    total: number | undefined,
    uno: string,
    varios: string,
  ) =>
    total === undefined
      ? `${usado} ${usado === 1 ? uno : varios}`
      : `${usado} de ${total} ${total === 1 ? uno : varios}`;
  return (
    <section
      aria-label="Lo que tiene tu empresa"
      className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">
            Lo que tiene tu empresa
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Los roles sólo pueden usar lo que la empresa tiene. Hay{" "}
            {permisosDisponibles} permisos para repartir entre los roles.
          </p>
        </div>
        {faltanSugeridos && (
          <button
            type="button"
            disabled={agregando}
            onClick={onAgregarSugeridos}
            className={primary}
          >
            <Sparkles size={16} aria-hidden="true" />
            {agregando ? "Agregando…" : "Agregar roles Cajero y Encargado"}
          </button>
        )}
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div
          data-matiz="violeta"
          className="recuadro-matiz flex items-center gap-3 rounded-xl bg-marca-971 px-3 py-2.5"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-marca-535">
            <Layers size={16} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <dt className="text-[11px] text-slate-500">Plan</dt>
            <dd className="truncate text-sm font-semibold text-slate-800">
              {estado?.plan?.name ?? "—"}
            </dd>
          </span>
        </div>
        <div
          data-matiz="cielo"
          className="recuadro-matiz flex items-center gap-3 rounded-xl bg-marca-971 px-3 py-2.5"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-marca-535">
            <UsersRound size={16} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <dt className="text-[11px] text-slate-500">Usuarios</dt>
            <dd className="truncate text-sm font-semibold text-slate-800">
              {estado?.used
                ? cupo(
                    estado.used.users,
                    estado.quota?.users,
                    "usuario",
                    "usuarios",
                  )
                : "—"}
            </dd>
          </span>
        </div>
        <div
          data-matiz="ambar"
          className="recuadro-matiz flex items-center gap-3 rounded-xl bg-marca-971 px-3 py-2.5"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-marca-535">
            <Store size={16} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <dt className="text-[11px] text-slate-500">Sucursales</dt>
            <dd className="truncate text-sm font-semibold text-slate-800">
              {estado?.used
                ? cupo(
                    estado.used.branches,
                    estado.quota?.branches,
                    "sucursal",
                    "sucursales",
                  )
                : "—"}
            </dd>
          </span>
        </div>
        <div
          data-matiz="esmeralda"
          className="recuadro-matiz flex items-center gap-3 rounded-xl bg-marca-971 px-3 py-2.5"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-marca-535">
            <ShieldCheck size={16} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <dt className="text-[11px] text-slate-500">Permisos</dt>
            <dd className="truncate text-sm font-semibold text-slate-800">
              {permisosDisponibles} para asignar
            </dd>
          </span>
        </div>
      </dl>
      {estado?.modulos && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Módulos">
          {NOMBRES_DE_MODULOS.map(([clave, nombre]) => {
            const activo = estado.modulos?.[clave] === true;
            return (
              <li
                key={clave}
                data-signo="bien"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  activo
                    ? "border-marca-908 bg-marca-970 text-marca-535"
                    : "border-slate-200 bg-slate-50 text-slate-400 line-through"
                }`}
              >
                {activo && <Check size={13} aria-hidden="true" />}
                {nombre}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function RoleCard({
  role,
  selected,
  onSelect,
  modulos,
}: {
  role: RoleListItem;
  selected: boolean;
  onSelect: () => void;
  modulos?: ModulosDeLaFarmacia;
}): ReactElement {
  const modules = roleModuleTitles(roleCodes(role), modulos);
  const hidden = modules.length - visibleModules;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${role.code === "OWNER" ? "Ver" : "Editar"} rol ${role.name}`}
      className={`group flex w-full cursor-pointer gap-4 rounded-xl border p-4 text-left transition-colors ${selected ? "border-teal-600 bg-teal-50/40 ring-1 ring-teal-600" : "border-slate-200 bg-white hover:border-teal-400 hover:shadow-sm"}`}
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
        <RoleIcon code={role.code} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-base font-semibold text-slate-900">
            {role.name}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
            {role.code}
          </span>
          <span className="ml-auto flex items-center gap-1.5 text-sm text-slate-600">
            <UsersRound size={15} aria-hidden="true" />
            {usersLabel(role.userCount ?? 0)}
          </span>
        </span>
        <span className="mt-1 block text-sm leading-5 text-slate-600">
          {role.description ||
            (role.code === "OWNER"
              ? "Dueño de la empresa: conserva siempre todos los permisos."
              : "Sin descripción.")}
        </span>
        <span className="mt-3 flex flex-wrap gap-1.5">
          {modules.length === 0 ? (
            <span className="text-sm text-slate-500">
              Sin permisos asignados.
            </span>
          ) : (
            modules.slice(0, visibleModules).map((title) => (
              <span
                key={title}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
              >
                <Check size={13} className="text-teal-700" aria-hidden />
                {title}
              </span>
            ))
          )}
          {hidden > 0 && (
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-teal-700">
              + {hidden} más
            </span>
          )}
          <span
            className={`ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium ${selected ? "bg-teal-700 text-white" : "text-teal-700 group-hover:bg-teal-50"}`}
          >
            {role.code === "OWNER" ? (
              <Lock size={14} aria-hidden="true" />
            ) : (
              <Pencil size={14} aria-hidden="true" />
            )}
            {selected
              ? role.code === "OWNER"
                ? "Viendo"
                : "Editando"
              : role.code === "OWNER"
                ? "Ver rol"
                : "Editar rol"}
          </span>
        </span>
      </span>
    </button>
  );
}

export function RolesPanel({
  token,
  organizationId,
  roles,
  onDone,
  onError,
}: {
  token: string;
  organizationId: string;
  roles: RoleListItem[];
  onDone: () => void;
  onError: (value: string) => void;
}): ReactElement {
  const [editingId, setEditingId] = useEnPantalla<string | undefined>(
    "rol.cual",
    undefined,
  );
  const [name, setName] = useEnPantalla("rol.nombre", "");
  const [code, setCode] = useEnPantalla("rol.codigo", "");
  const [codeTouched, setCodeTouched] = useEnPantalla(
    "rol.codigo-tocado",
    false,
  );
  const [description, setDescription] = useEnPantalla("rol.descripcion", "");
  const [permissionCodes, setPermissionCodes] = useEnPantalla<string[]>(
    "rol.permisos",
    [],
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const editing = roles.find(({ id }) => id === editingId);
  const memoria = useMemoriaDePantallas();
  const [estado, setEstado] = useState<SubscriptionStatus | undefined>(
    memoria?.suscripcion,
  );
  const [agregando, setAgregando] = useState(false);
  useEffect(() => {
    let vigente = true;
    void getSubscriptionStatus(token, organizationId)
      .then((resultado) => {
        if (vigente) {
          if (memoria) memoria.suscripcion = resultado;
          setEstado(resultado);
        }
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, memoria]);
  const modulos = estado?.modulos;
  const disponibles = codigosDisponibles(modulos);
  const faltanSugeridos = CODIGOS_SUGERIDOS.some(
    (codigo) => !roles.some((role) => role.code === codigo),
  );
  const agregarSugeridos = async () => {
    setAgregando(true);
    try {
      const { creados } = await crearRolesSugeridos(token, organizationId);
      setNotice(
        creados.length
          ? "Agregaste los roles Cajero y Encargado. Revisalos y ajustalos si hace falta."
          : "La empresa ya tenía esos roles.",
      );
      onDone();
    } catch (cause) {
      onError(
        cause instanceof Error
          ? cause.message
          : "No se pudieron agregar los roles.",
      );
    } finally {
      setAgregando(false);
    }
  };
  const { panelRef, panelHeight } = useFitToViewport<HTMLFormElement>();
  const locked = editing?.code === "OWNER";
  const startNew = () => {
    setEditingId(undefined);
    setName("");
    setCode("");
    setCodeTouched(false);
    setDescription("");
    setPermissionCodes([]);
  };
  const select = (role: RoleListItem) => {
    setEditingId(role.id);
    setName(role.name);
    setCode(role.code);
    setDescription(role.description ?? "");
    setPermissionCodes(roleCodes(role));
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || locked) return;
    const trimmed = name.trim();
    if (trimmed.length < 2)
      return onError("El nombre del rol necesita al menos 2 letras.");
    if (!editing && !codePattern.test(code))
      return onError(
        "El código va en mayúsculas, empieza con una letra y puede llevar números y guiones bajos.",
      );
    if (!editing && permissionCodes.length === 0)
      return onError("Elegí al menos un permiso para el rol.");
    setBusy(true);
    try {
      if (editing) {
        await updateRole(token, organizationId, editing.id, {
          name: trimmed,
          description: description.trim(),
          permissionCodes,
        });
        setNotice(`Guardaste los cambios del rol ${trimmed}.`);
      } else {
        await createRole(token, organizationId, {
          name: trimmed,
          code,
          description: description.trim() || undefined,
          permissionCodes,
        });
        setNotice(`Creaste el rol ${trimmed}.`);
        startNew();
      }
      onDone();
    } catch (cause) {
      onError(
        cause instanceof Error ? cause.message : "No se pudo guardar el rol.",
      );
    } finally {
      setBusy(false);
    }
  };
  const selected = countRolePermissions(
    permissionCodes.filter((codigo) => disponibles.includes(codigo)),
  );
  const pagina = usePage(roles, ROLES_POR_PAGINA, "roles.pagina");
  return (
    <>
      <TarjetaDeLaFarmacia
        estado={estado}
        permisosDisponibles={disponibles.length}
        faltanSugeridos={faltanSugeridos}
        agregando={agregando}
        onAgregarSugeridos={() => void agregarSugeridos()}
      />
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,0.85fr)] lg:items-stretch">
        {notice ? (
          <StatusToast
            key={notice}
            message={notice}
            onClose={() => setNotice("")}
          />
        ) : null}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Roles del sistema
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Gestioná los roles, sus permisos y usuarios asignados.
              </p>
            </div>
            {editing && (
              <button type="button" onClick={startNew} className={primary}>
                <Plus size={16} aria-hidden="true" />
                Nuevo rol
              </button>
            )}
          </div>
          <div className="mt-5 space-y-3">
            {pagina.visible.map((role) => (
              <RoleCard
                key={role.id}
                role={role}
                selected={role.id === editingId}
                onSelect={() => select(role)}
                modulos={modulos}
              />
            ))}
            {/* La última página trae menos: sin este lugar, los botones para
                cambiar de página se corrían al tocarlos (SISTEMA-194). */}
            {roles.length > ROLES_POR_PAGINA
              ? Array.from(
                  { length: ROLES_POR_PAGINA - pagina.visible.length },
                  (_, i) => (
                    <div
                      key={i}
                      aria-hidden
                      className="h-[122px] max-lg:hidden"
                    />
                  ),
                )
              : null}
            {roles.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                Todavía no hay roles cargados.
              </p>
            )}
          </div>
          {roles.length > ROLES_POR_PAGINA && (
            <div className="mt-4">
              <Pagination
                compact
                total={roles.length}
                currentPage={pagina.current}
                totalPages={pagina.totalPages}
                noun="roles"
                label="Páginas de roles"
                pageSize={ROLES_POR_PAGINA}
                onChange={pagina.setPage}
              />
            </div>
          )}
        </section>
        {/* El bloque del rol mide lo mismo que la lista de roles (SISTEMA-163):
            como mínimo, lo que queda de pantalla; si la lista es más alta, se
            estira con ella y los permisos usan ese lugar. */}
        <div
          className="relative min-w-0"
          style={panelHeight ? { minHeight: panelHeight } : undefined}
        >
          <form
            ref={panelRef}
            onSubmit={(event) => void save(event)}
            aria-label="Configuración del rol"
            className="side-config-panel rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:absolute lg:inset-0"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-900">
                  {editing ? "Configuración del rol" : "Nuevo rol"}
                </h2>
                {editing && (
                  <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
                    {locked ? (
                      <Lock size={13} aria-hidden="true" />
                    ) : (
                      <Pencil size={13} aria-hidden="true" />
                    )}
                    {locked ? "Solo lectura" : "Editando"}: {editing.name}
                  </span>
                )}
              </div>
            </div>
            {locked && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                El rol de dueño siempre conserva todos los permisos: se puede
                ver, pero no editar.
              </p>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
              <div>
                <p className="mb-1 text-sm font-medium text-slate-700">
                  Nombre <span className="text-red-600">*</span>
                </p>
                <input
                  aria-label="Nombre del rol"
                  className={field}
                  value={name}
                  disabled={locked}
                  maxLength={60}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (!editing && !codeTouched)
                      setCode(suggestedRoleCode(event.target.value));
                  }}
                />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-slate-700">
                  Código <span className="text-red-600">*</span>
                </p>
                <input
                  aria-label="Código del rol"
                  className={`${field} uppercase`}
                  value={code}
                  disabled={Boolean(editing)}
                  title={
                    editing
                      ? "El código no cambia una vez creado el rol."
                      : undefined
                  }
                  maxLength={32}
                  onChange={(event) => {
                    setCodeTouched(true);
                    setCode(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9_]/g, "_"),
                    );
                  }}
                />
              </div>
            </div>
            <div className="mt-3">
              <p className="mb-1 text-sm font-medium text-slate-700">
                Descripción
              </p>
              <input
                aria-label="Descripción del rol"
                maxLength={300}
                disabled={locked}
                value={description}
                placeholder="Para quién es este rol y qué hace."
                onChange={(event) => setDescription(event.target.value)}
                className={field}
              />
            </div>
            <div className="mt-4 mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Permisos del rol
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
                <Check size={13} aria-hidden="true" />
                {selected} de {disponibles.length} permisos
              </span>
            </div>
            {/* En escritorio la lista de módulos tiene scroll propio dentro del panel fijo. */}
            <div
              role="group"
              aria-label="Permisos del rol"
              data-posicion="rol"
              className="side-config-scroll"
            >
              <RolePermissionPicker
                value={permissionCodes}
                disabled={locked}
                modulos={modulos}
                onChange={(permission, enabled) =>
                  setPermissionCodes((current) =>
                    toggleRolePermission(current, permission, enabled),
                  )
                }
              />
            </div>
            {!locked && (
              <div className="mt-3 flex shrink-0 justify-end gap-3 border-t border-slate-100 pt-3">
                <button type="button" onClick={startNew} className={secondary}>
                  Cancelar
                </button>
                <button type="submit" disabled={busy} className={primary}>
                  <Save size={16} aria-hidden="true" />
                  {busy ? "Guardando…" : editing ? "Guardar rol" : "Crear rol"}
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </>
  );
}
