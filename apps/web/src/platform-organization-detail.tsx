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
  Layers,
  CircleAlert,
  Crown,
} from "lucide-react";
import { EmpresasDelDueno } from "./platform-empresas-del-dueno";
import { StatusLabel } from "./data-table";
import { formatAmountTyping } from "./lib/amount-typing";
import { lotCostInput, typedCostMinor } from "./lib/lot-cost";
import {
  addPlatformBranch,
  addPlatformUser,
  getPlatformCuenta,
  getPlatformOrganization,
  getPlatformPlans,
  resetPlatformUserPassword,
  changePlatformOrganizationStatus,
  type PlatformStatusAction,
  updatePlatformSubscription,
  type PlatformOrganizationDetail as Detail,
  type PlatformCuenta,
  type PlatformTemporaryAccess,
  type PlatformPlan,
} from "./lib/platform-api";
import { filaDeRenglon, renglonesDelAbono } from "./lib/platform-cotizacion";
import { hoyEnArgentina } from "./lib/platform-farmacias";
import { equipoDeLaFarmacia } from "./lib/platform-equipo";
import { ProductFilterSelect } from "./product-filter-select";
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
import { CuentaConocida } from "./platform-cuenta-conocida";
import { faltaConLaCuenta } from "./lib/platform-alta";
import { PlatformGestion } from "./platform-gestion";

import { CampoNumero } from "./platform-campo-numero";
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

type DetalleConPlanes = Detail & { planes: PlatformPlan[] };

/** Alta en los últimos 30 días (SISTEMA-152): el panel la marca como nueva. */
function esReciente(createdAt: string | undefined, hoy = hoyEnArgentina()) {
  if (!createdAt) return false;
  const dias =
    (Date.parse(hoy) - Date.parse(createdAt.slice(0, 10))) / 86_400_000;
  return dias <= 30;
}

function MarcaNuevo({ texto = "Nuevo" }: { texto?: string }) {
  return (
    <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
      {texto}
    </span>
  );
}

/** Aviso dentro del alta de un usuario o una sucursal que ya no entra en el cupo. */
function AvisoDeCupo({ texto }: { texto: string }) {
  return (
    <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
      <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      {texto}
    </p>
  );
}

function AddUserDialog({
  token,
  organization,
  ampliar,
  onAdded,
  onClose,
}: {
  token: string;
  organization: Detail;
  /** Cupo lleno (SISTEMA-152): el usuario se suma como adicional, con su precio. */
  ampliar?: string;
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
  // Cada usuario ve sólo sus sucursales (SISTEMA-152): con una sola, va esa.
  const activas = organization.branches.filter(({ active }) => active);
  const [sucursales, setSucursales] = useState<string[]>(
    activas.length === 1 ? [activas[0]!.id] : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Puede tener ya una cuenta en otra empresa (SISTEMA-178).
  const [cuenta, setCuenta] = useState<PlatformCuenta>();
  const [usarCuentaExistente, setUsarCuentaExistente] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (pending.current) return;
    if (!sucursales.length) {
      setError("Elegí al menos una sucursal.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const conocida = cuenta ?? (await getPlatformCuenta(token, email.trim()));
      setCuenta(conocida);
      const [falta] = faltaConLaCuenta(conocida, usarCuentaExistente);
      if (falta) {
        setError(falta);
        return;
      }
      onAdded(
        await addPlatformUser(token, organization.id, {
          ...(usarCuentaExistente ? { usarCuentaExistente } : {}),
          branchIds: sucursales,
          email,
          displayName,
          roleCode,
          expandQuota: ampliar !== undefined,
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
              onChange={(event) => {
                setEmail(event.target.value);
                setCuenta(undefined);
                setUsarCuentaExistente(false);
              }}
              className={`${field} mt-1`}
            />
          </label>
          {cuenta?.existe && (
            <div className="sm:col-span-2">
              <CuentaConocida
                cuenta={cuenta}
                usar={usarCuentaExistente}
                onUsar={(usar) => {
                  setError("");
                  setUsarCuentaExistente(usar);
                }}
              />
            </div>
          )}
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
        <div className="mt-4 text-sm">
          <p id="sucursales-del-usuario" className="mb-1">
            Sucursales
          </p>
          <div
            role="group"
            aria-labelledby="sucursales-del-usuario"
            className="flex flex-wrap gap-2"
          >
            {activas.map(({ id, name }) => {
              const elegida = sucursales.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={elegida}
                  disabled={busy}
                  onClick={() =>
                    setSucursales((actuales) =>
                      elegida
                        ? actuales.filter((actual) => actual !== id)
                        : [...actuales, id],
                    )
                  }
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:opacity-60 ${elegida ? "border-marca-839 bg-marca-970 text-marca-535" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-800"}`}
                >
                  {elegida && <Check size={14} aria-hidden="true" />}
                  {name}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Sólo ve y opera en las que elijas. Quien pasa mercadería entre
            sucursales lleva varias.
          </p>
        </div>
        {ampliar !== undefined && (
          <AvisoDeCupo
            texto={`La empresa usa todo su cupo de usuarios. Este se suma como usuario adicional: ${ampliar} más por mes, desde el próximo cobro.`}
          />
        )}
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
            {busy
              ? "Creando…"
              : ampliar !== undefined
                ? "Crear y sumar al abono"
                : "Crear usuario"}
          </button>
        </div>
      </form>
    </PayableDialog>
  );
}

function AddBranchDialog({
  token,
  organization,
  ampliar,
  onAdded,
  onClose,
}: {
  token: string;
  organization: Detail;
  /** Cupo lleno (SISTEMA-152): la sucursal se contrata, con su precio. */
  ampliar?: string;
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
      await addPlatformBranch(token, organization.id, {
        name,
        expandQuota: ampliar !== undefined,
      });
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
          Se asigna a los dueños de la empresa. Los demás usuarios se suman
          desde Administración.
        </p>
        {ampliar !== undefined && (
          <AvisoDeCupo
            texto={`La empresa usa todas sus sucursales. Esta se contrata aparte: ${ampliar} más por mes desde el próximo cobro, y trae sus usuarios.`}
          />
        )}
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
            {busy
              ? "Creando…"
              : ampliar !== undefined
                ? "Crear y sumar al abono"
                : "Crear sucursal"}
          </button>
        </div>
      </form>
    </PayableDialog>
  );
}

function SubscriptionForm({
  token,
  organization,
  planes,
  onSaved,
}: {
  token: string;
  organization: Detail;
  planes: readonly PlatformPlan[];
  onSaved: () => void;
}) {
  const subscription = organization.subscription!;
  const planActual = subscription.plan?.id ?? "";
  const [planId, setPlanId] = useState(planActual);
  // Los planes que se venden, más el actual aunque ya no se ofrezca.
  const opcionesDePlan = planes
    .filter((plan) => plan.offered !== false || plan.id === planActual)
    .map((plan) => ({
      value: plan.id,
      label:
        plan.offered === false ? `${plan.name} (ya no se ofrece)` : plan.name,
    }));
  const plan = planes.find(({ id }) => id === planId);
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
        ...(planId && planId !== planActual ? { planId } : {}),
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
  // Vista previa del abono de lista con el plan y los extras elegidos.
  const extras = {
    extraUsers: Math.max(0, Math.trunc(Number(extraUsers) || 0)),
    extraBranches: Math.max(0, Math.trunc(Number(extraBranches) || 0)),
  };
  const filas = plan
    ? renglonesDelAbono(plan, extras).map((renglon) =>
        filaDeRenglon(renglon, plan),
      )
    : [];
  const totalDeLista = filas
    .reduce((suma, fila) => suma + BigInt(fila.importeMinor), 0n)
    .toString();
  const cambiaDePlan = !!plan && planId !== planActual;
  return (
    <form onSubmit={review}>
      <PlatformPanel
        icon={<ClipboardList size={16} />}
        title="Plan contratado"
        description="Plan, cupos extra, precio acordado y contacto de cobro."
        bodyClassName="p-5"
      >
        {opcionesDePlan.length > 0 && (
          <div className="text-sm">
            <p>Plan</p>
            <div className="mt-1">
              <ProductFilterSelect
                compact
                label="Plan"
                value={planId}
                options={opcionesDePlan}
                icon={<Layers size={15} />}
                onChange={setPlanId}
              />
            </div>
            {cambiaDePlan && !subscription.exempt && (
              <p className="mt-2 text-xs text-amber-700">
                Al guardar, la tienda online queda{" "}
                {plan.catalogIncluded ? "prendida" : "apagada"} y la IA{" "}
                {plan.iaIncluded ? "prendida" : "apagada"}. El abono nuevo rige
                desde el próximo cobro.
              </p>
            )}
          </div>
        )}
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Usuarios adicionales
            <span className="mt-1 block">
              <CampoNumero
                value={Number(extraUsers) || 0}
                max={1000}
                ariaLabel={"Usuarios adicionales"}
                onChange={(valor) => setExtraUsers(String(valor))}
              />
            </span>
          </label>
          <label className="block text-sm">
            Sucursales adicionales
            <span className="mt-1 block">
              <CampoNumero
                value={Number(extraBranches) || 0}
                max={1000}
                ariaLabel={"Sucursales adicionales"}
                onChange={(valor) => setExtraBranches(String(valor))}
              />
            </span>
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
        {plan && !subscription.exempt && (
          <dl className="mt-4 space-y-1.5 rounded-xl border border-marca-927 bg-marca-971 p-4 text-sm">
            {filas.map((fila) => (
              <div
                key={fila.concepto}
                className="flex items-baseline justify-between gap-3"
              >
                <dt className="text-slate-600">
                  {fila.concepto}
                  <span className="ml-1.5 text-xs text-slate-400">
                    {fila.detalle}
                  </span>
                </dt>
                <dd className="font-medium tabular-nums text-slate-800">
                  {ars(fila.importeMinor)}
                </dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 border-t border-marca-927 pt-2">
              <dt className="font-semibold text-slate-700">
                {agreed.trim() ? "Precio de lista (no se usa)" : "Por mes"}
              </dt>
              <dd className="text-lg font-bold tabular-nums text-marca-535">
                {ars(totalDeLista)}
              </dd>
            </div>
          </dl>
        )}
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
                ["Empresa", organization.name],
                ...(cambiaDePlan
                  ? ([
                      [
                        "Plan",
                        `${subscription.plan?.name ?? "—"} → ${plan.name}`,
                      ],
                    ] as [string, string][])
                  : []),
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

/** Un usuario dentro de la vista por sucursal: quién es, rol, estado y acciones. */
function FilaDeUsuario({
  usuario,
  detalle,
  tambienEn = [],
  onResetear,
}: {
  usuario: Detail["users"][number];
  detalle: Detail;
  tambienEn?: string[];
  onResetear: (usuario: Detail["users"][number]) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
      <span className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${usuario.active ? "bg-marca-958 text-marca-535" : "bg-slate-100 text-slate-500"}`}
        >
          {iniciales(usuario.displayName || usuario.email)}
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium text-slate-900">
              {usuario.displayName || usuario.email}
            </span>
            {esReciente(usuario.createdAt) && <MarcaNuevo />}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {usuario.displayName ? `${usuario.email} · ` : ""}
            {usuario.roles.map(({ name }) => name).join(", ") || "Sin rol"}
            {tambienEn.length > 0 && ` · También en ${tambienEn.join(", ")}`}
          </span>
        </span>
      </span>
      <span className="flex items-center gap-2">
        <StatusLabel tone={usuario.active ? "ok" : "muted"}>
          {!usuario.active
            ? "Inactivo"
            : usuario.mustChangePassword
              ? "Debe cambiar la clave"
              : "Activo"}
        </StatusLabel>
        <BotonEntrarComo
          organizationId={detalle.id}
          organizationName={detalle.name}
          usuario={usuario}
        />
        <button
          type="button"
          aria-label={`Resetear la clave de ${usuario.email}`}
          title="Resetear clave"
          className="rounded-lg p-2 text-slate-500 hover:bg-teal-50 hover:text-teal-800"
          onClick={() => onResetear(usuario)}
        >
          <KeyRound size={16} />
        </button>
      </span>
    </li>
  );
}

/**
 * La farmacia como la piensa el dueño (SISTEMA-152, pedido de Carlos): el dueño
 * arriba y cada sucursal con sus usuarios. Cada uno ve sólo sus sucursales.
 */
function EquipoDeLaFarmacia({
  token,
  detalle,
  usersFull,
  branchesFull,
  onNuevoUsuario,
  onNuevaSucursal,
  onResetear,
  onOtraEmpresa,
  onAbrirEmpresa,
}: {
  token: string;
  detalle: Detail;
  usersFull: boolean;
  branchesFull: boolean;
  onNuevoUsuario: () => void;
  onNuevaSucursal: () => void;
  /** Otra empresa para el mismo dueño, con su cuenta (SISTEMA-178). */
  onOtraEmpresa?: (correo: string) => void;
  /** Abre la ficha de otra empresa del mismo dueño. */
  onAbrirEmpresa?: (organizationId: string) => void;
  onResetear: (usuario: Detail["users"][number]) => void;
}) {
  const equipo = equipoDeLaFarmacia(detalle);
  return (
    <PlatformPanel
      icon={<Users size={16} />}
      title="Dueño, sucursales y usuarios"
      description={
        usersFull || branchesFull
          ? "Cupo completo: lo próximo que sumes se cobra aparte."
          : "Cada usuario ve sólo sus sucursales. Podés entrar como cualquiera de los activos."
      }
      bodyClassName="space-y-4 p-4"
      actions={
        <span className="flex flex-wrap gap-2">
          <button type="button" className={secondary} onClick={onNuevaSucursal}>
            <Plus size={16} />
            Nueva sucursal
          </button>
          <button type="button" className={secondary} onClick={onNuevoUsuario}>
            <UserPlus size={16} />
            Nuevo usuario
          </button>
        </span>
      }
    >
      <section className="rounded-xl border border-marca-908 bg-marca-971">
        <h3 className="flex items-center gap-2 border-b border-marca-927 px-3 py-2 text-sm font-semibold text-marca-535">
          <Crown size={15} aria-hidden="true" />
          {equipo.duenos.length === 1 ? "Dueño" : "Dueños"}
          <span className="font-normal text-slate-500">
            · ve todas las sucursales
          </span>
        </h3>
        <ul className="divide-y divide-marca-927">
          {equipo.duenos.map((usuario) => (
            <FilaDeUsuario
              key={usuario.id}
              usuario={usuario}
              detalle={detalle}
              onResetear={onResetear}
            />
          ))}
        </ul>
        {onOtraEmpresa
          ? equipo.duenos.map((usuario) => (
              <EmpresasDelDueno
                key={usuario.id}
                token={token}
                correo={usuario.email}
                titulo={
                  equipo.duenos.length === 1
                    ? "Empresas de este dueño"
                    : `Empresas de ${usuario.email}`
                }
                actual={{
                  id: detalle.id,
                  name: detalle.name,
                  ...(detalle.rubro ? { rubro: detalle.rubro } : {}),
                }}
                {...(onAbrirEmpresa ? { onAbrir: onAbrirEmpresa } : {})}
                onSumar={onOtraEmpresa}
              />
            ))
          : null}
      </section>
      {equipo.sucursales.map(({ sucursal, usuarios }) => (
        <section
          key={sucursal.id}
          className="rounded-xl border border-slate-200 bg-white"
        >
          <h3 className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Store size={15} aria-hidden="true" className="text-teal-600" />
              {sucursal.name}
              {esReciente(sucursal.createdAt) && <MarcaNuevo texto="Nueva" />}
            </span>
            <span className="flex items-center gap-3 text-xs text-slate-500">
              {usuarios.length} {usuarios.length === 1 ? "usuario" : "usuarios"}
              <StatusLabel tone={sucursal.active ? "ok" : "muted"}>
                {sucursal.active ? "Activa" : "Inactiva"}
              </StatusLabel>
            </span>
          </h3>
          {usuarios.length ? (
            <ul className="divide-y divide-slate-100">
              {usuarios.map(({ usuario, tambienEn }) => (
                <FilaDeUsuario
                  key={usuario.id}
                  usuario={usuario}
                  detalle={detalle}
                  tambienEn={tambienEn}
                  onResetear={onResetear}
                />
              ))}
            </ul>
          ) : (
            <p className="px-3 py-3 text-sm text-slate-500">
              Todavía no tiene usuarios: sólo entra el dueño.
            </p>
          )}
        </section>
      ))}
      {equipo.contadores.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-slate-50/60">
          <h3 className="border-b border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">
            Contador · acceso externo por link, no es un usuario de la empresa
          </h3>
          <ul className="divide-y divide-slate-100">
            {equipo.contadores.map((usuario) => (
              <FilaDeUsuario
                key={usuario.id}
                usuario={usuario}
                detalle={detalle}
                onResetear={onResetear}
              />
            ))}
          </ul>
        </section>
      )}
      {equipo.sinSucursal.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/50">
          <h3 className="border-b border-amber-200 px-3 py-2 text-sm font-semibold text-amber-800">
            Sin sucursal asignada · no pueden operar
          </h3>
          <ul className="divide-y divide-amber-100">
            {equipo.sinSucursal.map((usuario) => (
              <FilaDeUsuario
                key={usuario.id}
                usuario={usuario}
                detalle={detalle}
                onResetear={onResetear}
              />
            ))}
          </ul>
        </section>
      )}
    </PlatformPanel>
  );
}

const textoDeEstado: Record<
  PlatformStatusAction,
  { titulo: string; descripcion: string; ejemplo: string; aviso: string }
> = {
  SUSPEND: {
    titulo: "Suspender",
    descripcion:
      "La empresa queda bloqueada al instante: nadie puede usar el sistema hasta que la reactives. No se borra nada.",
    ejemplo: "Por ejemplo: lo pidió el dueño por vacaciones",
    aviso: "Empresa suspendida.",
  },
  CANCEL: {
    titulo: "Dar de baja",
    descripcion:
      "La empresa queda bloqueada. Sus datos se conservan y se puede reactivar más adelante.",
    ejemplo: "Por ejemplo: dejó de usar el sistema",
    aviso: "Empresa dada de baja.",
  },
  REACTIVATE: {
    titulo: "Reactivar",
    descripcion:
      "La empresa vuelve a usar el sistema según lo que tenga pago. Pueden generarse los meses que pasó cortada: condonalos desde la cuenta si corresponde.",
    ejemplo: "Por ejemplo: volvió a pagar",
    aviso: "Empresa reactivada.",
  },
};

export function PlatformOrganizationDetail({
  token,
  organizationId,
  backLabel = "Volver a Empresas",
  onVerificationExpired,
  onBack,
  onOtraEmpresa,
  onAbrirEmpresa,
}: {
  token: string;
  organizationId: string;
  backLabel?: string;
  onVerificationExpired: () => void;
  onBack: () => void;
  onOtraEmpresa?: (correo: string) => void;
  onAbrirEmpresa?: (organizationId: string) => void;
}) {
  const load = useCallback(
    (): Promise<DetalleConPlanes> =>
      Promise.all([
        getPlatformOrganization(token, organizationId),
        getPlatformPlans(token),
      ]).then(([detalle, planes]) => ({ ...detalle, planes })),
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
          <PlatformLoading>Cargando empresa…</PlatformLoading>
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
  const planDeLista = data.planes.find(
    ({ id }) => id === subscription?.plan?.id,
  );
  // Precio de lo que se suma con el cupo lleno (SISTEMA-152).
  const precioUsuarioExtra =
    usersFull && planDeLista ? ars(planDeLista.extraUserMinor) : undefined;
  const precioSucursalExtra =
    branchesFull && planDeLista && subscription
      ? ars(
          subscription.extraBranches === 0 &&
            planDeLista.secondBranchMinor != null
            ? planDeLista.secondBranchMinor
            : planDeLista.extraBranchMinor,
        )
      : undefined;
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
          ...(subscription?.plan
            ? [
                {
                  icon: <Layers size={14} />,
                  text: `Plan ${subscription.plan.name}`,
                },
              ]
            : []),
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

            label="Usuarios"
            value={usageLabel(
              activeUsers,
              subscription.quota.users,
              subscription.exempt,
              " de ",
            )}
            hint={usersFull ? "Usa todo su cupo" : undefined}
          />
          <PlatformKpi
            icon={<Store size={18} />}

            label="Sucursales"
            value={usageLabel(
              activeBranches,
              subscription.quota.branches,
              subscription.exempt,
              " de ",
            )}
            hint={branchesFull ? "Usa todo su cupo" : undefined}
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
      <PlatformGestion
        token={token}
        organizationId={organizationId}
        rubro={data.rubro ?? "FARMACIA"}
        apagados={data.modulosApagados ?? []}
        onChanged={(message) => {
          setNotice(message);
          reload();
        }}
        onError={setNotice}
      />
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
        modoEnabled={Boolean(data.modoEnabled)}
        paywayEnabled={Boolean(data.paywayEnabled)}
        plan={
          subscription && !subscription.exempt ? subscription.plan : undefined
        }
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
          <EquipoDeLaFarmacia
            token={token}
            detalle={data}
            usersFull={usersFull}
            branchesFull={branchesFull}
            onNuevoUsuario={() => setAdding(true)}
            onNuevaSucursal={() => setAddingBranch(true)}
            onResetear={setResetting}
            {...(onOtraEmpresa ? { onOtraEmpresa } : {})}
            {...(onAbrirEmpresa ? { onAbrirEmpresa } : {})}
          />
        </div>
        {subscription && (
          <SubscriptionForm
            key={`${subscription.feeMinor}:${subscription.contactName}:${subscription.plan?.id}`}
            token={token}
            organization={data}
            planes={data.planes}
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
          ampliar={precioSucursalExtra}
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
          ampliar={precioUsuarioExtra}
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
          title={access.temporaryPassword ? "Clave temporal" : "Usuario sumado"}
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
