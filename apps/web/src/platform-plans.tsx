import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Building2,
  Calculator,
  Check,
  Gift,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Store,
  Users,
} from "lucide-react";
import { Boton } from "./boton";
import { formatAmountTyping } from "./lib/amount-typing";
import { lotCostInput, typedCostMinor } from "./lib/lot-cost";
import {
  getPlatformOrganizations,
  getPlatformPlans,
  getPlatformPromocion,
  updatePlatformPlan,
  updatePlatformPromocion,
  type PlatformOrganization,
  type PlatformPlan,
  type PlatformPromocion,
} from "./lib/platform-api";
import {
  conDescuento,
  cotizar,
  textoDePromocion,
} from "./lib/platform-cotizacion";
import { usePlatformData } from "./lib/use-platform-data";
import { MoneyInput } from "./money-input";
import { CampoNumero } from "./platform-campo-numero";
import { PlatformMoneyConfirm } from "./platform-money-confirm";
import {
  PlatformError,
  PlatformLoading,
  PlatformPageHeader,
  PlatformPanel,
} from "./platform-ui";
import { reportCardClass } from "./report-states";
import { StatusToast } from "./status-toast";
import { ars } from "./supplier-payables/api";
import { PayableDialog } from "./supplier-payables/dialog";
import { useEnPantalla } from "./lib/en-pantalla";
import { useBorrador } from "./lib/use-borrador";

const typed = (minor: string) => formatAmountTyping(lotCostInput(minor));
const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/** Cuántas farmacias usan cada plan, y cuántas con precio acordado. */
function usoDelPlan(
  farmacias: readonly PlatformOrganization[],
  planId: string,
) {
  const pagan = farmacias.filter(
    ({ subscription }) =>
      subscription?.plan?.id === planId &&
      !subscription.exempt &&
      subscription.stage !== "CANCELLED",
  );
  const acordado = pagan.filter(
    ({ subscription }) => subscription!.agreedPriceMinor !== null,
  ).length;
  return { lista: pagan.length - acordado, acordado };
}

/** Selector de planes: los vigentes primero, los viejos marcados. */
function SelectorDePlanes({
  planes,
  elegido,
  onElegir,
}: {
  planes: readonly PlatformPlan[];
  elegido: string;
  onElegir: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Planes"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {planes.map((plan) => {
        const activo = plan.id === elegido;
        return (
          <button
            key={plan.id}
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={() => onElegir(plan.id)}
            className={`rounded-xl border px-4 py-3 text-left transition-colors ${
              activo
                ? "border-teal-600 bg-marca-970 ring-2 ring-teal-600/15"
                : "border-slate-200 bg-white hover:border-marca-908"
            }`}
          >
            <span className="flex items-center justify-between gap-2">
              <span
                className={`font-semibold ${activo ? "text-marca-535" : "text-slate-900"}`}
              >
                {plan.name}
              </span>
              {plan.offered === false && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  No se ofrece
                </span>
              )}
            </span>
            <span className="mt-0.5 block text-lg font-bold tabular-nums text-slate-800">
              {ars(plan.baseMinor)}
              <span className="text-xs font-normal text-slate-500"> / mes</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Tarjeta del plan con los precios vigentes (los guardados). */
function TarjetaDelPlan({
  plan,
  uso,
}: {
  plan: PlatformPlan;
  uso: { lista: number; acordado: number };
}) {
  const incluye = [
    plural(plan.includedBranches, "sucursal incluida", "sucursales incluidas"),
    plural(plan.includedUsers, "usuario incluido", "usuarios incluidos"),
    ...(plan.usersPerExtraBranch
      ? [
          `Cada sucursal más trae ${plural(plan.usersPerExtraBranch, "usuario", "usuarios")}`,
        ]
      : []),
    plan.catalogIncluded ? "Tienda online y pedidos" : "Sin tienda online",
    plan.iaIncluded ? "Asistente e IA" : "Sin IA",
  ];
  const adicionales: [string, string][] = [
    ...(plan.secondBranchMinor != null
      ? ([["2ª sucursal", plan.secondBranchMinor]] as [string, string][])
      : []),
    [
      plan.secondBranchMinor != null ? "3ª en adelante" : "Sucursal extra",
      plan.extraBranchMinor,
    ],
    ["Usuario extra", plan.extraUserMinor],
  ];
  return (
    <aside className="tema-claro relative overflow-hidden rounded-2xl bg-gradient-to-br from-marca-571 via-marca-489 to-teal-900 dark:from-marca-489 dark:via-marca-422 dark:to-teal-950 p-6 text-white shadow-[0_18px_40px_-24px_rgb(8_80_70_/_70%)]">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-blanco/10 blur-3xl"
      />
      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blanco/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide ring-1 ring-inset ring-blanco/20">
          <Layers size={13} aria-hidden="true" />
          Farmatec {plan.name}
        </span>
        {plan.description && (
          <p className="mt-3 text-sm text-white/80">{plan.description}</p>
        )}
        <p className="mt-4 flex items-baseline gap-1.5">
          <span className="text-4xl font-bold tabular-nums tracking-tight">
            {ars(plan.baseMinor)}
          </span>
          <span className="text-sm text-white/70">/ mes</span>
        </p>
        <ul className="mt-5 space-y-2.5 text-sm">
          {incluye.map((item) => (
            <li key={item} className="flex items-center gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-blanco/20">
                <Check size={12} strokeWidth={3} aria-hidden="true" />
              </span>
              {item}
            </li>
          ))}
        </ul>
        <dl className="mt-6 grid grid-cols-2 gap-3">
          {adicionales.map(([etiqueta, importe]) => (
            <div
              key={etiqueta}
              className="rounded-xl bg-blanco/10 px-3 py-2.5 ring-1 ring-inset ring-blanco/15"
            >
              <dt className="text-xs text-white/70">{etiqueta}</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                + {ars(importe)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 border-t border-blanco/15 pt-4 text-xs leading-5 text-white/75">
          {plural(uso.lista, "empresa paga", "empresas pagan")} este plan a
          precio de lista
          {uso.acordado > 0 &&
            ` y ${plural(uso.acordado, "tiene", "tienen")} un precio acordado, que no cambia`}
          .
        </p>
      </div>
    </aside>
  );
}

/** Una fila de precio: qué es, para qué sirve y el importe. */
function FilaDePrecio({
  icon,
  titulo,
  ayuda,
  value,
  onChange,
  cambiado,
}: {
  icon: ReactNode;
  titulo: string;
  ayuda: string;
  value: string;
  onChange: (value: string) => void;
  cambiado: boolean;
}) {
  return (
    <div className="grid items-center gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_220px]">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            {titulo}
            {cambiado && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                Cambiado
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{ayuda}</p>
        </div>
      </div>
      <MoneyInput
        label=""
        ariaLabel={titulo}
        labelClassName="block [&>span]:mt-0"
        value={value}
        onChange={onChange}
      />
    </div>
  );
}

function Contador({
  etiqueta,
  valor,
  minimo,
  maximo = 99,
  onChange,
}: {
  etiqueta: string;
  valor: number;
  minimo: number;
  maximo?: number;
  onChange: (valor: number) => void;
}) {
  const botonClase =
    "grid size-8 place-items-center rounded-lg text-slate-600 transition-colors hover:bg-white hover:text-marca-535 disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-niebla-935 bg-white px-3 py-2">
      <span className="text-sm font-medium text-slate-700">{etiqueta}</span>
      <span className="flex items-center gap-1 rounded-lg bg-slate-50 p-0.5">
        <button
          type="button"
          aria-label={`Menos ${etiqueta.toLowerCase()}`}
          disabled={valor <= minimo}
          onClick={() => onChange(valor - 1)}
          className={botonClase}
        >
          <Minus size={15} aria-hidden="true" />
        </button>
        <output className="w-8 text-center text-sm font-bold tabular-nums text-slate-900">
          {valor}
        </output>
        <button
          type="button"
          aria-label={`Más ${etiqueta.toLowerCase()}`}
          disabled={valor >= maximo}
          onClick={() => onChange(valor + 1)}
          className={botonClase}
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}

type PreciosEscritos = {
  base: string;
  segunda: string;
  extraBranch: string;
  extraUser: string;
  includedUsers: number;
  usersPerExtraBranch: number;
};

const preciosDe = (plan: PlatformPlan): PreciosEscritos => ({
  base: typed(plan.baseMinor),
  segunda: typed(plan.secondBranchMinor ?? "0"),
  extraBranch: typed(plan.extraBranchMinor),
  extraUser: typed(plan.extraUserMinor),
  includedUsers: plan.includedUsers,
  usersPerExtraBranch: plan.usersPerExtraBranch ?? 0,
});
const promocionDe = (promocion: PlatformPromocion) => promocion;

function PlanForm({
  token,
  plan,
  uso,
  onSaved,
}: {
  token: string;
  plan: PlatformPlan;
  uso: { lista: number; acordado: number };
  onSaved: () => void;
}) {
  const conSegunda = plan.secondBranchMinor != null;
  // Lo escrito sin guardar sigue al ir a otra sección y volver (SISTEMA-194).
  // Al guardar queda enseguida lo guardado, sin esperar el plan nuevo: si no, se
  // veía un instante "Hay cambios sin guardar".
  const { leido, borrador, recibir, guardado, cambiar } = useBorrador<
    PlatformPlan,
    PreciosEscritos
  >(`plan.${plan.id}`, preciosDe);
  useEffect(() => recibir(plan), [plan, recibir]);
  const inicial = preciosDe(leido ?? plan);
  const precios = borrador ?? inicial;
  const [sucursales, setSucursales] = useEnPantalla("planes.sucursales", 3);
  const [usuarios, setUsuarios] = useEnPantalla("planes.usuarios", 10);
  const [confirmar, setConfirmar] = useState<
    Parameters<typeof updatePlatformPlan>[2] | undefined
  >();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cambio = (clave: keyof PreciosEscritos) =>
    precios[clave] !== inicial[clave];
  const hayCambios = (Object.keys(inicial) as (keyof PreciosEscritos)[]).some(
    cambio,
  );
  const poner = (cambios: Partial<PreciosEscritos>) =>
    cambiar((actual) => ({ ...actual, ...cambios }));
  const leer = () => ({
    baseMinor: typedCostMinor(precios.base),
    extraUserMinor: typedCostMinor(precios.extraUser),
    extraBranchMinor: typedCostMinor(precios.extraBranch),
    secondBranchMinor: conSegunda ? typedCostMinor(precios.segunda) : null,
    includedUsers: precios.includedUsers,
    usersPerExtraBranch: precios.usersPerExtraBranch,
  });
  const review = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      setConfirmar(leer());
    } catch {
      setError("Revisá los importes.");
    }
  };
  const save = async () => {
    if (!confirmar) return;
    setBusy(true);
    try {
      await updatePlatformPlan(token, plan.id, confirmar);
      guardado({ ...plan, ...confirmar });
      setConfirmar(undefined);
      onSaved();
    } catch (cause) {
      setConfirmar(undefined);
      setError(
        cause instanceof Error ? cause.message : "No se pudo guardar el plan.",
      );
    } finally {
      setBusy(false);
    }
  };
  let cotizacion: ReturnType<typeof cotizar> | undefined;
  try {
    const leido = leer();
    cotizacion = cotizar({ ...plan, ...leido }, { sucursales, usuarios });
  } catch {
    cotizacion = undefined;
  }
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
      <TarjetaDelPlan plan={plan} uso={uso} />
      <form onSubmit={review} className="min-w-0 space-y-5">
        <PlatformPanel
          icon={<Layers size={16} />}
          title="Precios de lista"
          description="Lo que paga una empresa sin precio acordado. Rigen desde el próximo cobro de cada empresa."
          bodyClassName="divide-y divide-niebla-958 px-5"
        >
          <FilaDePrecio
            icon={<Building2 size={18} />}
            titulo="Precio del plan"
            ayuda={`Por mes. Incluye ${plural(plan.includedBranches, "sucursal", "sucursales")} y ${plural(precios.includedUsers, "usuario", "usuarios")}.`}
            value={precios.base}
            onChange={(base) => poner({ base })}
            cambiado={cambio("base")}
          />
          {conSegunda && (
            <FilaDePrecio
              icon={<Store size={18} />}
              titulo="2ª sucursal"
              ayuda="Por mes, la primera sucursal por encima de la incluida."
              value={precios.segunda}
              onChange={(segunda) => poner({ segunda })}
              cambiado={cambio("segunda")}
            />
          )}
          <FilaDePrecio
            icon={<Store size={18} />}
            titulo={
              conSegunda ? "3ª sucursal en adelante" : "Sucursal adicional"
            }
            ayuda="Por mes, cada una."
            value={precios.extraBranch}
            onChange={(extraBranch) => poner({ extraBranch })}
            cambiado={cambio("extraBranch")}
          />
          <FilaDePrecio
            icon={<Users size={18} />}
            titulo="Usuario adicional"
            ayuda="Por mes, cada usuario por encima de los incluidos."
            value={precios.extraUser}
            onChange={(extraUser) => poner({ extraUser })}
            cambiado={cambio("extraUser")}
          />
          <div className="grid gap-3 py-4 sm:grid-cols-2">
            <Contador
              etiqueta="Usuarios incluidos"
              valor={precios.includedUsers}
              minimo={1}
              onChange={(includedUsers) => poner({ includedUsers })}
            />
            <Contador
              etiqueta="Usuarios por sucursal extra"
              valor={precios.usersPerExtraBranch}
              minimo={0}
              onChange={(usersPerExtraBranch) => poner({ usersPerExtraBranch })}
            />
          </div>
        </PlatformPanel>
        <PlatformPanel
          icon={<Calculator size={16} />}
          title="Calculadora de abono"
          description="Elegí sucursales y usuarios y mirá cuánto pagaría con los precios de arriba."
          bodyClassName="grid gap-5 p-5 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]"
        >
          <div className="space-y-2.5">
            <Contador
              etiqueta="Sucursales"
              valor={sucursales}
              minimo={1}
              onChange={setSucursales}
            />
            <Contador
              etiqueta="Usuarios"
              valor={usuarios}
              minimo={1}
              onChange={setUsuarios}
            />
            {cotizacion && (
              <p className="px-1 text-xs text-slate-500">
                Con {plural(cotizacion.sucursales, "sucursal", "sucursales")}{" "}
                entran{" "}
                {plural(cotizacion.usuariosIncluidos, "usuario", "usuarios")}{" "}
                sin costo extra.
              </p>
            )}
          </div>
          <div className="rounded-xl border border-marca-927 bg-marca-971 p-4">
            {cotizacion ? (
              <>
                <dl className="space-y-1.5 text-sm">
                  {cotizacion.filas.map((fila) => (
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
                </dl>
                <p className="mt-3 flex items-end justify-between gap-3 border-t border-marca-927 pt-3">
                  <span className="text-sm font-semibold text-slate-700">
                    Total por mes
                  </span>
                  <span className="text-2xl font-bold tabular-nums tracking-tight text-marca-535">
                    {ars(cotizacion.totalMinor)}
                  </span>
                </p>
              </>
            ) : (
              <p className="text-sm text-amber-700">
                Completá los importes para calcular el abono.
              </p>
            )}
          </div>
        </PlatformPanel>
        {error && <PlatformError>{error}</PlatformError>}
        <div
          className={`${reportCardClass} flex flex-wrap items-center justify-between gap-3 px-4 py-3`}
        >
          <p className="text-sm text-slate-600">
            {hayCambios ? (
              <span className="font-medium text-amber-700">
                Hay cambios sin guardar
              </span>
            ) : (
              "Los precios nuevos se aplican desde el próximo cobro de cada empresa."
            )}
          </p>
          <div className="flex gap-2">
            <Boton
              icono={<RotateCcw size={15} />}
              disabled={!hayCambios}
              onClick={() => {
                cambiar(inicial);
                setError("");
              }}
            >
              Descartar
            </Boton>
            <Boton
              type="submit"
              variante="primario"
              icono={<Save size={15} />}
              disabled={!hayCambios}
            >
              Guardar plan
            </Boton>
          </div>
        </div>
      </form>
      {confirmar && (
        <PayableDialog
          title="Guardar plan"
          confirmationLabel="Confirmar precios"
          onClose={() => {
            if (!busy) setConfirmar(undefined);
          }}
          confirmation={
            <PlatformMoneyConfirm
              question={`¿Guardás los precios de ${plan.name}?`}
              rows={[
                ["Precio del plan", ars(confirmar.baseMinor)],
                ...(confirmar.secondBranchMinor != null
                  ? ([["2ª sucursal", ars(confirmar.secondBranchMinor)]] as [
                      string,
                      string,
                    ][])
                  : []),
                [
                  conSegunda ? "3ª en adelante" : "Sucursal adicional",
                  ars(confirmar.extraBranchMinor),
                ],
                ["Usuario adicional", ars(confirmar.extraUserMinor)],
                [
                  "Usuarios incluidos",
                  `${confirmar.includedUsers} + ${confirmar.usersPerExtraBranch} por sucursal extra`,
                ],
              ]}
              busy={busy}
              onBack={() => setConfirmar(undefined)}
              onConfirm={() => void save()}
            />
          }
        >
          {null}
        </PayableDialog>
      )}
    </div>
  );
}

/** Promoción de alta: la copia cada farmacia nueva; las ya creadas no cambian. */
function PromocionForm({
  token,
  promocion,
  ejemploMinor,
  onSaved,
}: {
  token: string;
  promocion: PlatformPromocion;
  ejemploMinor?: string;
  onSaved: () => void;
}) {
  const {
    leido: guardada = promocion,
    borrador: valores = promocion,
    recibir,
    guardado,
    cambiar,
  } = useBorrador<PlatformPromocion, PlatformPromocion>(
    "promocion-de-alta",
    promocionDe,
  );
  useEffect(() => recibir(promocion), [promocion, recibir]);
  const [confirmar, setConfirmar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hayCambios =
    valores.trialDays !== guardada.trialDays ||
    valores.discountPercent !== guardada.discountPercent ||
    valores.discountedCharges !== guardada.discountedCharges;
  const save = async () => {
    setBusy(true);
    try {
      await updatePlatformPromocion(token, valores);
      guardado(valores);
      setConfirmar(false);
      onSaved();
    } catch (cause) {
      setConfirmar(false);
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo guardar la promoción.",
      );
    } finally {
      setBusy(false);
    }
  };
  const campos: [keyof PlatformPromocion, string, number, string][] = [
    ["trialDays", "Días de prueba gratis", 90, "Desde el día del alta"],
    ["discountPercent", "Descuento (%)", 100, "Sobre el abono"],
    [
      "discountedCharges",
      "Cobros con descuento",
      12,
      "1 = sólo el primer mes que paga",
    ],
  ];
  return (
    <PlatformPanel
      icon={<Gift size={16} />}
      title="Promoción de alta"
      description="Cada empresa nueva copia esta promoción al darse de alta. Si la cambiás, vale para las altas que vengan; las empresas ya creadas conservan la suya."
      bodyClassName="space-y-4 p-5"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {campos.map(([clave, etiqueta, max, ayuda]) => (
          <label key={clave} className="block text-sm">
            <span className="font-medium text-slate-700">{etiqueta}</span>
            <span className="mt-1 block">
              <CampoNumero
                value={valores[clave]}
                max={max}
                ariaLabel={etiqueta}
                onChange={(valor) =>
                  cambiar((actual) => ({ ...actual, [clave]: valor }))
                }
              />
            </span>
            <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-marca-927 bg-marca-971 px-4 py-3 text-sm">
        <span className="font-semibold text-marca-535">
          {textoDePromocion(valores)}
        </span>
        {ejemploMinor && valores.discountedCharges > 0 && (
          <span className="text-slate-600">
            Un abono de {ars(ejemploMinor)} se cobra{" "}
            <strong className="tabular-nums">
              {ars(conDescuento(ejemploMinor, valores.discountPercent))}
            </strong>{" "}
            con descuento
          </span>
        )}
      </div>
      {error && <PlatformError>{error}</PlatformError>}
      <div className="flex justify-end gap-2">
        <Boton
          icono={<RotateCcw size={15} />}
          disabled={!hayCambios}
          onClick={() => cambiar(guardada)}
        >
          Descartar
        </Boton>
        <Boton
          variante="primario"
          icono={<Save size={15} />}
          disabled={!hayCambios}
          onClick={() => setConfirmar(true)}
        >
          Guardar promoción
        </Boton>
      </div>
      {confirmar && (
        <PayableDialog
          title="Guardar promoción"
          confirmationLabel="Confirmar promoción"
          onClose={() => {
            if (!busy) setConfirmar(false);
          }}
          confirmation={
            <PlatformMoneyConfirm
              question="¿Guardás la promoción de alta?"
              rows={[
                ["Prueba gratis", plural(valores.trialDays, "día", "días")],
                ["Descuento", `${valores.discountPercent}%`],
                ["Cobros con descuento", String(valores.discountedCharges)],
                ["Vale para", "Las empresas que se den de alta desde hoy"],
              ]}
              busy={busy}
              onBack={() => setConfirmar(false)}
              onConfirm={() => void save()}
            />
          }
        >
          {null}
        </PayableDialog>
      )}
    </PlatformPanel>
  );
}

export function PlatformPlans({
  token,
  onVerificationExpired,
}: {
  token: string;
  onVerificationExpired: () => void;
}) {
  const load = useCallback(
    () =>
      Promise.all([
        getPlatformPlans(token),
        getPlatformOrganizations(token),
        getPlatformPromocion(token),
      ]),
    [token],
  );
  const { data, error, reload } = usePlatformData(
    load,
    onVerificationExpired,
    "planes",
  );
  const [notice, setNotice] = useState("");
  const [elegido, setElegido] = useEnPantalla("planes.elegido", "");
  const planes = data
    ? [...data[0]].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    : undefined;
  const plan = planes?.find(({ id }) => id === elegido) ?? planes?.[0];
  return (
    <div className="space-y-5">
      <PlatformPageHeader
        icon={<Layers size={22} />}
        title="Planes"
        description="Planes Farmatec y promoción de alta. Los precios se aplican desde el próximo cobro de cada empresa."
      />
      {error ? (
        <PlatformError>{error}</PlatformError>
      ) : data && planes && plan ? (
        <>
          <SelectorDePlanes
            planes={planes}
            elegido={plan.id}
            onElegir={setElegido}
          />
          <PlanForm
            key={plan.id}
            token={token}
            plan={plan}
            uso={usoDelPlan(data[1], plan.id)}
            onSaved={() => {
              setNotice(`Precios de ${plan.name} actualizados.`);
              reload();
            }}
          />
          <PromocionForm
            token={token}
            promocion={data[2]}
            ejemploMinor={
              BigInt(plan.baseMinor) > 0n ? plan.baseMinor : undefined
            }
            onSaved={() => {
              setNotice("Promoción de alta actualizada.");
              reload();
            }}
          />
        </>
      ) : (
        <PlatformLoading>Cargando planes…</PlatformLoading>
      )}
      {notice && <StatusToast message={notice} onClose={() => setNotice("")} />}
    </div>
  );
}
