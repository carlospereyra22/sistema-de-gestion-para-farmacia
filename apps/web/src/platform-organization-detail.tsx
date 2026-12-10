import { BotonEntrarComo } from "./platform-soporte";
import { iniciales } from "./lib/soporte-panel";
import { useCallback, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  KeyRound,
  Plus,
  Store,
  UserPlus,
  Users,
  Wallet,
  ClipboardList,
  Phone,
  Check,
  PauseCircle,
  PlayCircle,
  Ban,
} from "lucide-react";
import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableRow,
  StatusLabel,
} from "./data-table";
import { formatAmountTyping } from "./lib/amount-typing";
import { lotCostInput, typedCostMinor } from "./lib/lot-cost";
import {
  addPlatformBranch,
  addPlatformUser,
  getPlatformOrganization,
  resetPlatformUserPassword,
  changePlatformOrganizationStatus,
  type PlatformStatusAction,
  updatePlatformSubscription,
  type PlatformOrganizationDetail as Detail,
  type PlatformTemporaryAccess,
} from "./lib/platform-api";
import {
  coveredUntilLabel,
  quotaFull,
  stageLabel,
  stageTone,
  usageLabel,
} from "./lib/platform-subscription";
import { usePlatformData } from "./lib/use-platform-data";
import { MoneyInput } from "./money-input";
import { OperationConfirmDialog } from "./operation-confirm-dialog";
import { PlatformBillingSection } from "./platform-billing";
import { PlatformCredentialsDialog } from "./platform-credentials-dialog";
import { PlatformColores } from "./platform-colores";
import { PlatformModulos } from "./platform-modulos";
import { PlatformMoneyConfirm } from "./platform-money-confirm";
import {
  PlatformError,
  PlatformKpi,
  PlatformKpis,
  PlatformLoading,
  PlatformHero,
  PlatformPanel,
} from "./platform-ui";
import { StatusToast } from "./status-toast";
import { ars, dateLabel } from "./supplier-payables/api";
import {
  PayableDialog,
  field,
  primary,
  secondary,
} from "./supplier-payables/dialog";

function AddUserDialog({
  token,
  organization,
  onAdded,
  onClose,
}: {
  token: string;
  organization: Detail;
  onAdded: (access: PlatformTemporaryAccess) => void;
  onClose: () => void;
}) {
  const pending = useRef(false);
  const roles = organization.roles.filter(({ code }) => code !== "OWNER");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [roleCode, setRoleCode] = useState(
    roles.find(({ code }) => code === "EMPLEADO")?.code ?? roles[0]?.code ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      onAdded(
        await addPlatformUser(token, organization.id, {
          email,
          displayName,
          roleCode,
        }),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "No se pudo crear el usuario.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <PayableDialog
      title={`Nuevo usuario en ${organization.name}`}
      onClose={() => {
        if (!pending.current) onClose();
      }}
    >
      <form onSubmit={(event) => void save(event)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
            Correo
            <input
              required
              type="email"
              maxLength={200}
              value={email}
              disabled={busy}
              onChange={(event) => setEmail(event.target.value)}
              className={`${field} mt-1`}
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            Nombre
            <input
              maxLength={120}
              value={displayName}
              disabled={busy}
              onChange={(event) => setDisplayName(event.target.value)}
              className={`${field} mt-1`}
            />
          </label>
          <div className="text-sm sm:col-span-2">
            <p id="rol-del-usuario" className="mb-1">
              Rol
            </p>
            {/* Botones en vez de una lista desplegable: dentro del diálogo la
                lista se abría hacia arriba y tapaba el correo. */}
            <div
              role="radiogroup"
              aria-labelledby="rol-del-usuario"
              className="flex flex-wrap gap-2"
            >
              {roles.map(({ code, name }) => {
                const elegido = roleCode === code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={elegido}
                    disabled={busy}
                    onClick={() => setRoleCode(code)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:opacity-60 ${elegido ? "border-marca-839 bg-marca-970 text-marca-535" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-800"}`}
                  >
                    {elegido && <Check size={14} aria-hidden="true" />}
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            className={secondary}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button disabled={busy} className={primary}>
            {busy ? "Creando…" : "Crear usuario"}
          </button>
        </div>
      </form>
    </PayableDialog>
  );
}

function AddBranchDialog({
  token,
  organization,
  onAdded,
  onClose,
}: {
  token: string;
  organization: Detail;
  onAdded: () => void;
  onClose: () => void;
}) {
  const pending = useRef(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await addPlatformBranch(token, organization.id, { name });
      onAdded();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo crear la sucursal.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <PayableDialog
      title={`Nueva sucursal en ${organization.name}`}
      onClose={() => {
        if (!pending.current) onClose();
      }}
    >
      <form onSubmit={(event) => void save(event)}>
        <label className="block text-sm">
          Nombre
          <input
            required
            minLength={2}
            maxLength={120}
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
            className={`${field} mt-1`}
          />
        </label>
        <p className="mt-3 text-sm text-slate-500">
          Se asigna a los dueños de la farmacia. Los demás usuarios se suman
          desde Administración.
        </p>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            className={secondary}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button disabled={busy} className={primary}>
            {busy ? "Creando…" : "Crear sucursal"}
          </button>
        </div>
      </form>
    </PayableDialog>
  );
}

function SubscriptionForm({
  token,
  organization,
  onSaved,
}: {
  token: string;
  organization: Detail;
  onSaved: () => void;
}) {
  const subscription = organization.subscription!;
  const [extraUsers, setExtraUsers] = useState(String(subscription.extraUsers));
  const [extraBranches, setExtraBranches] = useState(
    String(subscription.extraBranches),
  );
  const [agreed, setAgreed] = useState(
    subscription.agreedPriceMinor === null
      ? ""
      : formatAmountTyping(lotCostInput(subscription.agreedPriceMinor)),
  );
  const [contactName, setContactName] = useState(
    subscription.contactName ?? "",
  );
  const [contactPhone, setContactPhone] = useState(
    subscription.contactPhone ?? "",
  );
  const [contactEmail, setContactEmail] = useState(
    subscription.contactEmail ?? "",
  );
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const agreedMinor = () => (agreed.trim() ? typedCostMinor(agreed) : null);
  const review = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      agreedMinor();
      setConfirming(true);
    } catch {
      setError("Revisá el precio acordado.");
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      await updatePlatformSubscription(token, organization.id, {
        extraUsers: Number(extraUsers),
        extraBranches: Number(extraBranches),
        agreedPriceMinor: agreedMinor(),
        contactName,
        contactPhone,
        contactEmail,
      });
      setConfirming(false);
      onSaved();
    } catch (cause) {
      setConfirming(false);
      setError(
        cause instanceof Error ? cause.message : "No se pudo guardar el plan.",
      );
    } finally {
      setBusy(false);
    }
  };
  const agreedValue = agreedMinor;
  return (
    <form onSubmit={review}>
      <PlatformPanel
        icon={<ClipboardList size={16} />}
        title="Plan contratado"
        description="Cupos extra, precio acordado y contacto de cobro."
        bodyClassName="p-5"
      >
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Usuarios adicionales
            <input
              required
              type="number"
              min={0}
              max={1000}
              value={extraUsers}
              onChange={(event) => setExtraUsers(event.target.value)}
              className={`${field} mt-1`}
            />
          </label>
          <label className="block text-sm">
            Sucursales adicionales
            <input
              required
              type="number"
              min={0}
              max={1000}
              value={extraBranches}
              onChange={(event) => setExtraBranches(event.target.value)}
              className={`${field} mt-1`}
            />
          </label>
        </div>
        <MoneyInput
          label="Precio acordado"
          value={agreed}
          required={false}
          onChange={setAgreed}
        />
        <p className="mt-1 text-xs text-slate-500">
          Si lo dejás vacío, se usa la fórmula del plan.
        </p>
        <h3 className="mt-6 border-t border-niebla-935 pt-4 text-sm font-semibold text-slate-800">
          Contacto
        </h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Nombre
            <input
              maxLength={120}
              value={contactName}
              onChange={(event) => setContactName(event.target.value)}
              className={`${field} mt-1`}
            />
          </label>
          <label className="block text-sm">
            Teléfono
            <input
              maxLength={60}
              value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)}
              className={`${field} mt-1`}
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            Correo
            <input
              type="email"
              maxLength={200}
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
              className={`${field} mt-1`}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end">
          <button className={primary}>Guardar cambios</button>
        </div>
      </PlatformPanel>
      {confirming && (
        <PayableDialog
          title="Guardar cambios"
          confirmationLabel="Confirmar cambios"
          onClose={() => {
            if (!busy) setConfirming(false);
          }}
          confirmation={
            <PlatformMoneyConfirm
              question="¿Guardás este plan?"
              rows={[
                ["Farmacia", organization.name],
                ["Usuarios adicionales", extraUsers],
                ["Sucursales adicionales", extraBranches],
                [
                  "Precio",
                  agreedValue() === null
                    ? "Según la fórmula del plan"
                    : `${ars(agreedValue()!)} acordado`,
                ],
              ]}
              busy={busy}
              onBack={() => setConfirming(false)}
              onConfirm={() => void save()}
            />
          }
        >
          {null}
        </PayableDialog>
      )}
    </form>
  );
}

const textoDeEstado: Record<
  PlatformStatusAction,
  { titulo: string; descripcion: string; ejemplo: string; aviso: string }
> = {
  SUSPEND: {
    titulo: "Suspender",
    descripcion:
      "La farmacia queda bloqueada al instante: nadie puede usar el sistema hasta que la reactives. No se borra nada.",
    ejemplo: "Por ejemplo: lo pidió el dueño por vacaciones",
    aviso: "Farmacia suspendida.",
  },
  CANCEL: {
    titulo: "Dar de baja",
    descripcion:
      "La farmacia queda bloqueada. Sus datos se conservan y se puede reactivar más adelante.",
    ejemplo: "Por ejemplo: dejó de usar el sistema",
    aviso: "Farmacia dada de baja.",
  },
  REACTIVATE: {
    titulo: "Reactivar",
    descripcion:
      "La farmacia vuelve a usar el sistema según lo que tenga pago. Pueden generarse los meses que pasó cortada: condonalos desde la cuenta si corresponde.",
    ejemplo: "Por ejemplo: volvió a pagar",
    aviso: "Farmacia reactivada.",
  },
};

export function PlatformOrganizationDetail({
  token,
  organizationId,
  backLabel = "Volver a Farmacias",
  onVerificationExpired,
  onBack,
}: {
  token: string;
  organizationId: string;
  backLabel?: string;
  onVerificationExpired: () => void;
  onBack: () => void;
}) {
  const load = useCallback(
    () => getPlatformOrganization(token, organizationId),
    [token, organizationId],
  );
  const { data, error, reload } = usePlatformData(load, onVerificationExpired);
  const [adding, setAdding] = useState(false);
  const [addingBranch, setAddingBranch] = useState(false);
  const [resetting, setResetting] = useState<Detail["users"][number]>();
  const [access, setAccess] = useState<PlatformTemporaryAccess>();
  const [cambioDeEstado, setCambioDeEstado] = useState<PlatformStatusAction>();
  const [notice, setNotice] = useState("");

  const back = (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-600 hover:bg-white hover:text-marca-535"
      onClick={onBack}
    >
      <ArrowLeft size={16} />
      {backLabel}
    </button>
  );
  if (error)
    return (
      <>
        {back}
        <div className="mt-4">
          <PlatformError>{error}</PlatformError>
        </div>
      </>
    );
  if (!data)
    return (
      <>
        {back}
        <div className="mt-4">
          <PlatformLoading>Cargando farmacia…</PlatformLoading>
        </div>
      </>
    );
  const subscription = data.subscription;
  const activeUsers = data.users.filter(({ active }) => active).length;
  const activeBranches = data.branches.filter(({ active }) => active).length;
  const usersFull =
    !!subscription &&
    quotaFull(activeUsers, subscription.quota.users, subscription.exempt);
  const branchesFull =
    !!subscription &&
    quotaFull(activeBranches, subscription.quota.branches, subscription.exempt);
  return (
    <div className="space-y-5">
      {back}
      <PlatformHero
        monogram={iniciales(data.name)}
        title={data.name}
        status={
          subscription && (
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 shadow-sm">
              <StatusLabel tone={stageTone(subscription.stage)}>
                {stageLabel(subscription.stage)}
                {subscription.daysOverdue > 0 &&
                  ` · ${subscription.daysOverdue} días de atraso`}
              </StatusLabel>
            </span>
          )
        }
        actions={
          subscription &&
          !subscription.exempt &&
          (subscription.stage === "SUSPENDED" ||
          subscription.stage === "CANCELLED" ? (
            <button
              type="button"
              className={primary}
              onClick={() => setCambioDeEstado("REACTIVATE")}
            >
              <PlayCircle size={16} aria-hidden="true" />
              Reactivar
            </button>
          ) : (
            <>
              <button
                type="button"
                className={secondary}
                onClick={() => setCambioDeEstado("SUSPEND")}
              >
                <PauseCircle size={16} aria-hidden="true" />
                Suspender
              </button>
              <button
                type="button"
                className={`${secondary} border-rose-200 text-rose-700 hover:bg-rose-50`}
                onClick={() => setCambioDeEstado("CANCEL")}
              >
                <Ban size={16} aria-hidden="true" />
                Dar de baja
              </button>
            </>
          ))
        }
        chips={[
          {
            icon: <CalendarCheck size={14} />,
            text: `Cliente desde el ${dateLabel(data.createdAt.slice(0, 10))}`,
          },
          {
            icon: <Store size={14} />,
            text: `${activeBranches} ${activeBranches === 1 ? "sucursal activa" : "sucursales activas"}`,
          },
          {
            icon: <Users size={14} />,
            text: `${activeUsers} ${activeUsers === 1 ? "usuario activo" : "usuarios activos"}`,
          },
          ...(subscription?.contactPhone || subscription?.contactName
            ? [
                {
                  icon: <Phone size={14} />,
                  text: [subscription.contactName, subscription.contactPhone]
                    .filter(Boolean)
                    .join(" · "),
                },
              ]
            : []),
        ]}
      />
      {subscription && (
        <PlatformKpis>
          <PlatformKpi
            icon={<Wallet size={18} />}
            label="Abono mensual"
            value={ars(subscription.feeMinor)}
          />
          <PlatformKpi
            icon={<CalendarCheck size={18} />}
            tone="sky"
            label="Cubierta hasta"
            value={coveredUntilLabel(subscription)}
          />
          <PlatformKpi
            icon={<Users size={18} />}
            tone={usersFull ? "amber" : "teal"}
            label="Usuarios"
            value={usageLabel(
              activeUsers,
              subscription.quota.users,
              subscription.exempt,
              " de ",
            )}
            hint={usersFull ? "Cupo completo" : undefined}
          />
          <PlatformKpi
            icon={<Store size={18} />}
            tone={branchesFull ? "amber" : "teal"}
            label="Sucursales"
            value={usageLabel(
              activeBranches,
              subscription.quota.branches,
              subscription.exempt,
              " de ",
            )}
            hint={branchesFull ? "Cupo completo" : undefined}
          />
        </PlatformKpis>
      )}
      {subscription && !subscription.exempt && (
        <PlatformBillingSection
          token={token}
          organization={{ ...data, subscription }}
          onChanged={(message) => {
            setNotice(message);
            reload();
          }}
        />
      )}
      <PlatformModulos
        token={token}
        organizationId={organizationId}
        catalogEnabled={Boolean(data.catalogEnabled)}
        preventaEnabled={Boolean(data.preventaEnabled)}
        pointsEnabled={Boolean(data.pointsEnabled)}
        juegosEnabled={Boolean(data.juegosEnabled)}
        iaCatalogoEnabled={Boolean(data.iaCatalogoEnabled)}
        iaGestionEnabled={Boolean(data.iaGestionEnabled)}
        mercadoPagoEnabled={Boolean(data.mercadoPagoEnabled)}
        onChanged={(message) => {
          setNotice(message);
          reload();
        }}
        onError={setNotice}
      />
      <PlatformColores
        key={JSON.stringify(data.paleta ?? null)}
        token={token}
        organizationId={organizationId}
        paleta={data.paleta}
        onChanged={(message) => {
          setNotice(message);
          reload();
        }}
        onError={setNotice}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-5">
          <PlatformPanel
            icon={<Users size={16} />}
            title="Usuarios"
            description={
              usersFull
                ? "Cupo completo: sumá usuarios adicionales en el plan contratado."
                : "Podés entrar como cualquiera de los activos."
            }
            bodyClassName="p-3"
            actions={
              <button
                type="button"
                disabled={usersFull}
                className={secondary}
                onClick={() => setAdding(true)}
              >
                <UserPlus size={16} />
                Nuevo usuario
              </button>
            }
          >
            <DataTable
              label="Usuarios de la farmacia"
              minWidthClass="min-w-160"
              columns={[
                { label: "Correo" },
                { label: "Rol" },
                { label: "Estado" },
                { label: "", align: "right" },
              ]}
            >
              {data.users.length === 0 ? (
                <DataTableEmpty colSpan={4}>
                  Esta farmacia no tiene usuarios.
                </DataTableEmpty>
              ) : (
                data.users.map((user) => (
                  <DataTableRow key={user.id}>
                    <DataTableCell>
                      <span className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${user.active ? "bg-marca-958 text-marca-535" : "bg-slate-100 text-slate-500"}`}
                        >
                          {iniciales(user.displayName || user.email)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-slate-900">
                            {user.email}
                          </span>
                          {user.displayName && (
                            <span className="block truncate text-xs text-slate-500">
                              {user.displayName}
                            </span>
                          )}
                        </span>
                      </span>
                    </DataTableCell>
                    <DataTableCell>
                      {user.roles.map(({ name }) => name).join(", ") ||
                        "Sin rol"}
                    </DataTableCell>
                    <DataTableCell>
                      <StatusLabel tone={user.active ? "ok" : "muted"}>
                        {!user.active
                          ? "Inactivo"
                          : user.mustChangePassword
                            ? "Debe cambiar la clave"
                            : "Activo"}
                      </StatusLabel>
                    </DataTableCell>
                    <DataTableCell align="right">
                      <BotonEntrarComo
                        organizationId={data.id}
                        organizationName={data.name}
                        usuario={user}
                      />
                      <button
                        type="button"
                        aria-label={`Resetear la clave de ${user.email}`}
                        title="Resetear clave"
                        className="rounded-lg p-2 text-slate-500 hover:bg-teal-50 hover:text-teal-800"
                        onClick={() => setResetting(user)}
                      >
                        <KeyRound size={16} />
                      </button>
                    </DataTableCell>
                  </DataTableRow>
                ))
              )}
            </DataTable>
          </PlatformPanel>
          <PlatformPanel
            icon={<Store size={16} />}
            title="Sucursales"
            description={
              branchesFull
                ? "Cupo completo: sumá sucursales adicionales en el plan contratado."
                : undefined
            }
            bodyClassName="p-3"
            actions={
              <button
                type="button"
                disabled={branchesFull}
                className={secondary}
                onClick={() => setAddingBranch(true)}
              >
                <Plus size={16} />
                Nueva sucursal
              </button>
            }
          >
            <DataTable
              label="Sucursales de la farmacia"
              columns={[{ label: "Nombre" }, { label: "Estado" }]}
            >
              {data.branches.map((branch) => (
                <DataTableRow key={branch.id}>
                  <DataTableCell>{branch.name}</DataTableCell>
                  <DataTableCell>
                    <StatusLabel tone={branch.active ? "ok" : "muted"}>
                      {branch.active ? "Activa" : "Inactiva"}
                    </StatusLabel>
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTable>
          </PlatformPanel>
        </div>
        {subscription && (
          <SubscriptionForm
            key={subscription.feeMinor + subscription.contactName}
            token={token}
            organization={data}
            onSaved={() => {
              setNotice("Plan actualizado.");
              reload();
            }}
          />
        )}
      </div>
      {addingBranch && (
        <AddBranchDialog
          token={token}
          organization={data}
          onClose={() => setAddingBranch(false)}
          onAdded={() => {
            setAddingBranch(false);
            setNotice("Sucursal creada.");
            reload();
          }}
        />
      )}
      {adding && (
        <AddUserDialog
          token={token}
          organization={data}
          onClose={() => setAdding(false)}
          onAdded={(result) => {
            setAdding(false);
            setAccess(result);
            reload();
          }}
        />
      )}
      {resetting && (
        <OperationConfirmDialog
          title="Resetear clave"
          description={`Se va a generar una clave temporal para ${resetting.email} y se cerrarán sus sesiones. Al entrar tendrá que cambiarla.`}
          onClose={() => setResetting(undefined)}
          onConfirm={async () => {
            const result = await resetPlatformUserPassword(
              token,
              data.id,
              resetting.id,
            );
            setResetting(undefined);
            setAccess(result);
            reload();
          }}
        />
      )}
      {access && (
        <PlatformCredentialsDialog
          title="Clave temporal"
          email={access.email}
          password={access.temporaryPassword}
          onClose={() => setAccess(undefined)}
        />
      )}
      {cambioDeEstado && (
        <OperationConfirmDialog
          requireReason
          title={textoDeEstado[cambioDeEstado].titulo}
          description={textoDeEstado[cambioDeEstado].descripcion}
          reasonPlaceholder={textoDeEstado[cambioDeEstado].ejemplo}
          onClose={() => setCambioDeEstado(undefined)}
          onConfirm={async (reason) => {
            await changePlatformOrganizationStatus(token, data.id, {
              action: cambioDeEstado,
              reason,
            });
            setNotice(textoDeEstado[cambioDeEstado].aviso);
            reload();
          }}
        />
      )}
      {notice && <StatusToast message={notice} onClose={() => setNotice("")} />}
    </div>
  );
}
