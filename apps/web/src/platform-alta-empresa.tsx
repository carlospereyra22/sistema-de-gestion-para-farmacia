import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Building2,
  Check,
  CircleAlert,
  Gift,
  Layers,
  Minus,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Boton } from "./boton";
import {
  borradorInicial,
  faltaConLaCuenta,
  faltantes,
  pasosDelAlta,
  pedidoDeAlta,
  planesOfrecidos,
  sumarDias,
  type BorradorDeAlta,
  type PasoDelAlta,
} from "./lib/platform-alta";
import {
  createPlatformOrganization,
  getPlatformCuenta,
  getPlatformPlans,
  getPlatformPromocion,
  type PlatformCuenta,
  type PlatformOrganizationCreated,
  type PlatformPlan,
} from "./lib/platform-api";
import {
  conDescuento,
  cotizar,
  textoDePromocion,
  type Cotizacion,
} from "./lib/platform-cotizacion";
import { hoyEnArgentina } from "./lib/platform-farmacias";
import { usePlatformData } from "./lib/use-platform-data";
import { CuentaConocida } from "./platform-cuenta-conocida";
import { CampoNumero } from "./platform-campo-numero";
import { PlatformMoneyConfirm } from "./platform-money-confirm";
import { nombreDelRubro } from "./lib/platform-rubro";
import { ElegirRubro } from "./platform-rubro";
import {
  PlatformError,
  PlatformLoading,
  PlatformPageHeader,
  PlatformPanel,
} from "./platform-ui";
import { reportCardClass } from "./report-states";
import { ars, dateLabel } from "./supplier-payables/api";
import { PayableDialog, field } from "./supplier-payables/dialog";

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

/** Qué trae cada plan, en palabras del folleto. */
function incluyeDelPlan(plan: PlatformPlan): string[] {
  return [
    "Ventas, caja, stock, compras y reportes",
    plural(plan.includedUsers, "usuario incluido", "usuarios incluidos"),
    ...(plan.catalogIncluded ? ["Tienda online y pedidos"] : []),
    ...(plan.iaIncluded ? ["Asistente e IA"] : []),
  ];
}

function Campo({
  etiqueta,
  children,
  ayuda,
}: {
  etiqueta: string;
  children: ReactNode;
  ayuda?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-700">{etiqueta}</span>
      <span className="mt-1 block">{children}</span>
      {ayuda && (
        <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>
      )}
    </label>
  );
}

function Pasos({
  actual,
  borrador,
  onIr,
}: {
  actual: PasoDelAlta;
  borrador: BorradorDeAlta;
  onIr: (paso: PasoDelAlta) => void;
}) {
  const indice = pasosDelAlta.findIndex(({ clave }) => clave === actual);
  return (
    <ol className="grid gap-2 sm:grid-cols-5" aria-label="Pasos del alta">
      {pasosDelAlta.map(({ clave, titulo, ayuda }, posicion) => {
        const hecho =
          posicion < indice && faltantes(borrador, clave).length === 0;
        const activo = clave === actual;
        // Se puede volver a cualquier paso anterior; adelante, sólo con "Continuar".
        const alcanzable = posicion <= indice;
        return (
          <li key={clave}>
            <button
              type="button"
              disabled={!alcanzable}
              aria-current={activo ? "step" : undefined}
              onClick={() => onIr(clave)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                activo
                  ? "border-marca-908 bg-marca-970"
                  : "border-slate-200 bg-white hover:border-marca-908 disabled:hover:border-slate-200"
              }`}
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  hecho
                    ? "bg-teal-700 text-white"
                    : activo
                      ? "bg-white text-marca-535 ring-1 ring-marca-908"
                      : "bg-slate-100 text-slate-500"
                }`}
              >
                {hecho ? <Check size={14} aria-hidden="true" /> : posicion + 1}
              </span>
              <span className="min-w-0">
                <span
                  className={`block truncate text-sm font-semibold ${activo ? "text-marca-535" : "text-slate-800"}`}
                >
                  {titulo}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {ayuda}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function TarjetaDePlan({
  plan,
  elegido,
  onElegir,
}: {
  plan: PlatformPlan;
  elegido: boolean;
  onElegir: () => void;
}) {
  const sinPrecio = BigInt(plan.baseMinor) === 0n;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegido}
      onClick={onElegir}
      className={`flex h-full flex-col rounded-2xl border p-5 text-left transition-colors ${
        elegido
          ? "border-teal-600 bg-marca-970 ring-2 ring-teal-600/20"
          : "border-slate-200 bg-white hover:border-marca-908"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-marca-535">
          Farmatec
        </span>
        {elegido && (
          <span className="grid size-6 place-items-center rounded-full bg-teal-700 text-white">
            <Check size={14} aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="mt-1 text-xl font-bold text-slate-900">{plan.name}</span>
      {plan.description && (
        <span className="mt-0.5 text-sm text-slate-500">
          {plan.description}
        </span>
      )}
      <span className="mt-4 flex items-baseline gap-1">
        <span className="text-2xl font-bold tabular-nums tracking-tight text-slate-900">
          {ars(plan.baseMinor)}
        </span>
        <span className="text-sm text-slate-500">/ mes</span>
      </span>
      {sinPrecio && (
        <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
          <CircleAlert size={13} aria-hidden="true" />
          Sin precio cargado: cargalo en Planes
        </span>
      )}
      <ul className="mt-4 space-y-2 text-sm text-slate-700">
        {incluyeDelPlan(plan).map((item) => (
          <li key={item} className="flex items-start gap-2">
            <Check
              size={15}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-teal-600"
            />
            {item}
          </li>
        ))}
      </ul>
    </button>
  );
}

/** Precio de cada sucursal según su lugar: la primera va en el plan. */
function precioDeSucursal(plan: PlatformPlan, posicion: number): string {
  if (posicion === 0) return "Incluida en el plan";
  const usuarios = plan.usersPerExtraBranch
    ? ` · trae ${plural(plan.usersPerExtraBranch, "usuario", "usuarios")}`
    : "";
  if (posicion === 1 && plan.secondBranchMinor != null)
    return `+ ${ars(plan.secondBranchMinor)} / mes${usuarios}`;
  return `+ ${ars(plan.extraBranchMinor)} / mes${usuarios}`;
}

function Resumen({
  plan,
  cotizacion,
  borrador,
  hoy,
}: {
  plan: PlatformPlan | undefined;
  cotizacion: Cotizacion | undefined;
  borrador: BorradorDeAlta;
  hoy: string;
}) {
  const { trialDays, discountPercent, discountedCharges } = borrador.promocion;
  const primerCobro = sumarDias(hoy, trialDays + 1);
  return (
    <aside
      className={`${reportCardClass} space-y-4 p-5 xl:sticky xl:top-4`}
      aria-label="Resumen del abono"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Resumen
        </p>
        <p className="mt-1 truncate text-lg font-semibold text-slate-900">
          {borrador.organizationName.trim() || "Empresa nueva"}
        </p>
        <p className="text-sm text-slate-500">
          {nombreDelRubro(borrador.rubro)} ·{" "}
          {plan ? `Plan ${plan.name}` : "Sin plan"} ·{" "}
          {plural(borrador.sucursales.length, "sucursal", "sucursales")} · hasta{" "}
          {plural(cotizacion?.usuarios ?? 1, "usuario", "usuarios")}
        </p>
      </div>
      {cotizacion && (
        <>
          <dl className="space-y-2 border-t border-slate-100 pt-4 text-sm">
            {cotizacion.filas.map((fila) => (
              <div
                key={fila.concepto}
                className="flex items-baseline justify-between gap-3"
              >
                <dt className="min-w-0">
                  <span className="block text-slate-700">{fila.concepto}</span>
                  <span className="block text-xs text-slate-500">
                    {fila.detalle}
                  </span>
                </dt>
                <dd className="font-medium tabular-nums text-slate-800">
                  {ars(fila.importeMinor)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="flex items-end justify-between gap-3 border-t border-slate-200 pt-3">
            <span className="text-sm font-semibold text-slate-700">
              Total por mes
            </span>
            <span className="text-2xl font-bold tabular-nums tracking-tight text-marca-535">
              {ars(cotizacion.totalMinor)}
            </span>
          </p>
          <p className="text-xs text-slate-500">
            {plural(
              cotizacion.usuariosIncluidos,
              "usuario incluido",
              "usuarios incluidos",
            )}{" "}
            con {plural(cotizacion.sucursales, "sucursal", "sucursales")}
            {cotizacion.usuariosExtra > 0 &&
              `; ${plural(cotizacion.usuariosExtra, "usuario adicional", "usuarios adicionales")}`}
            .
          </p>
          <div className="rounded-xl border border-marca-927 bg-marca-971 p-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-marca-535">
              <Gift size={15} aria-hidden="true" />
              {textoDePromocion(borrador.promocion)}
            </p>
            <p className="mt-1 text-slate-600">
              Primer cobro el {dateLabel(primerCobro)}:{" "}
              <strong className="tabular-nums">
                {ars(
                  discountedCharges > 0
                    ? conDescuento(cotizacion.totalMinor, discountPercent)
                    : cotizacion.totalMinor,
                )}
              </strong>
            </p>
          </div>
        </>
      )}
    </aside>
  );
}

export function PlatformAltaEmpresa({
  token,
  duenoConocido,
  onVerificationExpired,
  onCancel,
  onCreated,
}: {
  token: string;
  /**
   * Otra empresa para el dueño de una que ya existe (SISTEMA-178): su correo
   * viene cargado y se le suma con la misma cuenta.
   */
  duenoConocido?: string;
  onVerificationExpired: () => void;
  onCancel: () => void;
  onCreated: (created: PlatformOrganizationCreated) => void;
}) {
  const load = useCallback(
    () => Promise.all([getPlatformPlans(token), getPlatformPromocion(token)]),
    [token],
  );
  const { data, error } = usePlatformData(load, onVerificationExpired);
  return (
    <div className="space-y-5">
      <PlatformPageHeader
        icon={<Building2 size={22} />}
        title="Nueva empresa"
        description={
          duenoConocido
            ? `Otra empresa para ${duenoConocido}: entra con la misma cuenta y la elige desde su menú. Cargá el rubro, el plan, las sucursales y los usuarios.`
            : "Cargá la empresa y su rubro, elegí el plan, sus sucursales y usuarios. Al final ves el total por mes y se crea todo junto."
        }
        actions={
          <Boton icono={<ArrowLeft size={15} />} onClick={onCancel}>
            Volver a Empresas
          </Boton>
        }
      />
      {error ? (
        <PlatformError>{error}</PlatformError>
      ) : data ? (
        <Asistente
          token={token}
          planes={data[0]}
          borradorBase={{
            ...borradorInicial(data[0], data[1]),
            ...(duenoConocido
              ? { ownerEmail: duenoConocido, usarCuentaExistente: true }
              : {}),
          }}
          onCancel={onCancel}
          onCreated={onCreated}
        />
      ) : (
        <PlatformLoading>Cargando planes…</PlatformLoading>
      )}
    </div>
  );
}

function Asistente({
  token,
  planes,
  borradorBase,
  onCancel,
  onCreated,
}: {
  token: string;
  planes: PlatformPlan[];
  borradorBase: BorradorDeAlta;
  onCancel: () => void;
  onCreated: (created: PlatformOrganizationCreated) => void;
}) {
  const [borrador, setBorrador] = useState(borradorBase);
  const [paso, setPaso] = useState<PasoDelAlta>("empresa");
  const [avisos, setAvisos] = useState<string[]>([]);
  const [confirmando, setConfirmando] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pendiente = useRef(false);
  // De quién es el correo del dueño (SISTEMA-178): si ya tiene cuenta se le
  // suma esta empresa, siempre con la confirmación del superadmin.
  const [cuenta, setCuenta] = useState<{
    correo: string;
    datos: PlatformCuenta;
  }>();
  const hoy = hoyEnArgentina();
  const ofrecidos = planesOfrecidos(planes);
  const plan = planes.find(({ id }) => id === borrador.planId);
  // Cupo de usuarios = los que trae el plan con esas sucursales + los extra.
  const cotizacion = useMemo(() => {
    if (!plan) return undefined;
    const sucursales = borrador.sucursales.length;
    const { usuariosIncluidos } = cotizar(plan, { sucursales, usuarios: 1 });
    return cotizar(plan, {
      sucursales,
      usuarios: usuariosIncluidos + borrador.usuariosExtra,
    });
  }, [plan, borrador.sucursales.length, borrador.usuariosExtra]);
  const indice = pasosDelAlta.findIndex(({ clave }) => clave === paso);
  const cambiar = (cambios: Partial<BorradorDeAlta>) =>
    setBorrador((actual) => ({ ...actual, ...cambios }));
  const ir = (destino: PasoDelAlta) => {
    setAvisos([]);
    setPaso(destino);
  };
  const correoDelDueno = borrador.ownerEmail.trim().toLowerCase();
  const cuentaDelDueno =
    cuenta?.correo === correoDelDueno ? cuenta.datos : undefined;
  const buscarCuenta = async () => {
    if (cuentaDelDueno) return cuentaDelDueno;
    const datos = await getPlatformCuenta(token, correoDelDueno);
    setCuenta({ correo: correoDelDueno, datos });
    return datos;
  };
  // Con el dueño ya elegido, su cuenta se muestra desde el principio.
  const duenoInicial = borradorBase.usarCuentaExistente
    ? borradorBase.ownerEmail.trim().toLowerCase()
    : "";
  useEffect(() => {
    if (!duenoInicial) return;
    let vigente = true;
    getPlatformCuenta(token, duenoInicial)
      .then((datos) => {
        if (vigente) setCuenta({ correo: duenoInicial, datos });
      })
      .catch(() => {
        /* Se vuelve a revisar al pasar el paso de usuarios. */
      });
    return () => {
      vigente = false;
    };
  }, [token, duenoInicial]);
  const continuar = async () => {
    const faltan = faltantes(borrador, paso);
    if (!faltan.length && paso === "usuarios") {
      if (pendiente.current) return;
      pendiente.current = true;
      setBusy(true);
      try {
        faltan.push(
          ...faltaConLaCuenta(
            await buscarCuenta(),
            borrador.usarCuentaExistente,
          ),
        );
      } catch (cause) {
        faltan.push(
          cause instanceof Error
            ? cause.message
            : "No se pudo revisar el correo del dueño.",
        );
      } finally {
        pendiente.current = false;
        setBusy(false);
      }
    }
    if (faltan.length) {
      setAvisos(faltan);
      return;
    }
    const siguiente = pasosDelAlta[indice + 1];
    if (siguiente) ir(siguiente.clave);
    else setConfirmando(true);
  };
  const crear = async () => {
    if (pendiente.current) return;
    pendiente.current = true;
    setBusy(true);
    setError("");
    try {
      onCreated(
        await createPlatformOrganization(token, pedidoDeAlta(borrador)),
      );
    } catch (cause) {
      setConfirmando(false);
      setError(
        cause instanceof Error ? cause.message : "No se pudo crear la empresa.",
      );
    } finally {
      pendiente.current = false;
      setBusy(false);
    }
  };
  const promocion = borrador.promocion;

  return (
    <div className="space-y-5">
      <Pasos actual={paso} borrador={borrador} onIr={ir} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4">
          {paso === "empresa" && (
            <PlatformPanel
              icon={<Building2 size={16} />}
              title="Datos de la empresa"
              description="El nombre es el que ven sus usuarios y sus clientes."
              bodyClassName="grid gap-4 p-5 sm:grid-cols-2"
            >
              <div className="text-sm sm:col-span-2">
                <p className="mb-2 font-medium text-slate-700">Rubro</p>
                <ElegirRubro
                  valor={borrador.rubro}
                  onElegir={(rubro) => cambiar({ rubro })}
                />
              </div>
              <div className="sm:col-span-2">
                <Campo etiqueta="Nombre de la empresa">
                  <input
                    autoFocus
                    maxLength={200}
                    value={borrador.organizationName}
                    onChange={(event) =>
                      cambiar({ organizationName: event.target.value })
                    }
                    className={field}
                    aria-label="Nombre de la empresa"
                  />
                </Campo>
              </div>
              <Campo etiqueta="Persona de contacto" ayuda="Opcional">
                <input
                  maxLength={120}
                  value={borrador.contactName}
                  onChange={(event) =>
                    cambiar({ contactName: event.target.value })
                  }
                  className={field}
                  aria-label="Persona de contacto"
                />
              </Campo>
              <Campo etiqueta="Teléfono" ayuda="Opcional">
                <input
                  maxLength={60}
                  value={borrador.contactPhone}
                  onChange={(event) =>
                    cambiar({ contactPhone: event.target.value })
                  }
                  className={field}
                  aria-label="Teléfono"
                />
              </Campo>
            </PlatformPanel>
          )}
          {paso === "plan" && (
            <PlatformPanel
              icon={<Layers size={16} />}
              title="Plan"
              description="Cada plan suma al anterior. El catálogo online y la IA se prenden según el plan."
              bodyClassName="p-5"
            >
              <div
                role="radiogroup"
                aria-label="Plan"
                className="grid gap-4 lg:grid-cols-3"
              >
                {ofrecidos.map((opcion) => (
                  <TarjetaDePlan
                    key={opcion.id}
                    plan={opcion}
                    elegido={opcion.id === borrador.planId}
                    onElegir={() => cambiar({ planId: opcion.id })}
                  />
                ))}
              </div>
            </PlatformPanel>
          )}
          {paso === "sucursales" && plan && (
            <PlatformPanel
              icon={<Store size={16} />}
              title="Sucursales"
              description="La primera es la principal y va incluida en el plan."
              bodyClassName="space-y-3 p-5"
            >
              {borrador.sucursales.map((nombre, posicion) => (
                <div
                  key={posicion}
                  className="grid items-center gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
                >
                  <input
                    maxLength={120}
                    value={nombre}
                    aria-label={`Nombre de la sucursal ${posicion + 1}`}
                    placeholder={posicion === 0 ? "Casa Central" : "Sucursal"}
                    onChange={(event) =>
                      cambiar({
                        sucursales: borrador.sucursales.map((actual, i) =>
                          i === posicion ? event.target.value : actual,
                        ),
                      })
                    }
                    className={field}
                  />
                  <span className="text-sm tabular-nums text-slate-600">
                    {precioDeSucursal(plan, posicion)}
                  </span>
                  {posicion === 0 ? (
                    <span className="w-10" aria-hidden="true" />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Quitar ${nombre || "sucursal"}`}
                      onClick={() =>
                        cambiar({
                          sucursales: borrador.sucursales.filter(
                            (_, i) => i !== posicion,
                          ),
                        })
                      }
                      className="grid size-10 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
              <Boton
                variante="suave"
                icono={<Plus size={15} />}
                disabled={borrador.sucursales.length >= 21}
                onClick={() =>
                  cambiar({ sucursales: [...borrador.sucursales, ""] })
                }
              >
                Agregar sucursal
              </Boton>
            </PlatformPanel>
          )}
          {paso === "usuarios" && cotizacion && plan && (
            <PlatformPanel
              icon={<Users size={16} />}
              title="Usuarios"
              description="Se crea sólo el dueño. Él da de alta a sus usuarios desde Administración, hasta el cupo que contrates acá."
              bodyClassName="space-y-4 p-5"
            >
              <div className="rounded-xl border border-marca-908 bg-marca-971 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-marca-535">
                  <ShieldCheck size={15} aria-hidden="true" />
                  Dueño
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Campo etiqueta="Correo del dueño">
                    <input
                      type="email"
                      maxLength={200}
                      value={borrador.ownerEmail}
                      onChange={(event) =>
                        cambiar({
                          ownerEmail: event.target.value,
                          usarCuentaExistente: false,
                        })
                      }
                      onBlur={() => {
                        // Sin respuesta se vuelve a revisar al continuar.
                        if (!faltantes(borrador, "usuarios").length)
                          void buscarCuenta().catch(() => undefined);
                      }}
                      className={field}
                      aria-label="Correo del dueño"
                    />
                  </Campo>
                  <Campo etiqueta="Nombre" ayuda="Opcional">
                    <input
                      maxLength={120}
                      value={borrador.ownerName}
                      onChange={(event) =>
                        cambiar({ ownerName: event.target.value })
                      }
                      className={field}
                      aria-label="Nombre del dueño"
                    />
                  </Campo>
                </div>
                {cuentaDelDueno && (
                  <CuentaConocida
                    cuenta={cuentaDelDueno}
                    usar={borrador.usarCuentaExistente}
                    onUsar={(usarCuentaExistente) => {
                      setAvisos([]);
                      cambiar({ usarCuentaExistente });
                    }}
                  />
                )}
              </div>
              <div className="grid items-center gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">
                    Puede tener hasta{" "}
                    {plural(cotizacion.usuarios, "usuario", "usuarios")}, él
                    incluido
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-slate-500">
                    {plural(cotizacion.usuariosIncluidos, "viene", "vienen")}{" "}
                    con{" "}
                    {plural(cotizacion.sucursales, "sucursal", "sucursales")}.
                    Si necesita más, sumalos acá: cada uno agrega{" "}
                    {ars(plan.extraUserMinor)} por mes.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-slate-600">
                    Usuarios adicionales
                  </span>
                  <span className="flex items-center gap-1 rounded-lg bg-slate-50 p-0.5 ring-1 ring-inset ring-slate-200">
                    <button
                      type="button"
                      aria-label="Menos usuarios adicionales"
                      disabled={borrador.usuariosExtra <= 0}
                      onClick={() =>
                        cambiar({ usuariosExtra: borrador.usuariosExtra - 1 })
                      }
                      className="grid size-8 place-items-center rounded-lg text-slate-600 hover:bg-white hover:text-marca-535 disabled:opacity-40"
                    >
                      <Minus size={15} aria-hidden="true" />
                    </button>
                    <output className="w-8 text-center text-sm font-bold tabular-nums text-slate-900">
                      {borrador.usuariosExtra}
                    </output>
                    <button
                      type="button"
                      aria-label="Más usuarios adicionales"
                      disabled={borrador.usuariosExtra >= 100}
                      onClick={() =>
                        cambiar({ usuariosExtra: borrador.usuariosExtra + 1 })
                      }
                      className="grid size-8 place-items-center rounded-lg text-slate-600 hover:bg-white hover:text-marca-535 disabled:opacity-40"
                    >
                      <Plus size={15} aria-hidden="true" />
                    </button>
                  </span>
                </div>
              </div>
            </PlatformPanel>
          )}
          {paso === "resumen" && plan && (
            <PlatformPanel
              icon={<Gift size={16} />}
              title="Promoción de alta"
              description="Viene de la promoción vigente (se cambia en Planes). Acá la podés ajustar sólo para esta empresa."
              bodyClassName="space-y-4 p-5"
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <Campo etiqueta="Días de prueba gratis">
                  <CampoNumero
                    value={promocion.trialDays}
                    max={90}
                    ariaLabel="Días de prueba gratis"
                    onChange={(valor) =>
                      cambiar({ promocion: { ...promocion, trialDays: valor } })
                    }
                  />
                </Campo>
                <Campo etiqueta="Descuento (%)">
                  <CampoNumero
                    value={promocion.discountPercent}
                    max={100}
                    ariaLabel="Descuento en porcentaje"
                    onChange={(valor) =>
                      cambiar({
                        promocion: { ...promocion, discountPercent: valor },
                      })
                    }
                  />
                </Campo>
                <Campo
                  etiqueta="Cobros con descuento"
                  ayuda="1 = sólo el primer mes que paga"
                >
                  <CampoNumero
                    value={promocion.discountedCharges}
                    max={12}
                    ariaLabel="Cobros con descuento"
                    onChange={(valor) =>
                      cambiar({
                        promocion: { ...promocion, discountedCharges: valor },
                      })
                    }
                  />
                </Campo>
              </div>
              <ul className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                <li className="flex items-center gap-2">
                  <Store
                    size={15}
                    aria-hidden="true"
                    className="text-teal-600"
                  />
                  Sucursales:{" "}
                  {borrador.sucursales.map((s) => s.trim()).join(", ")}
                </li>
                <li className="flex items-center gap-2">
                  <Users
                    size={15}
                    aria-hidden="true"
                    className="text-teal-600"
                  />
                  Dueño: {borrador.ownerEmail.trim()}
                  {borrador.usarCuentaExistente &&
                    " (con su cuenta de siempre)"}
                  {cotizacion &&
                    ` · crea hasta ${plural(cotizacion.usuarios - 1, "usuario más", "usuarios más")}`}
                </li>
                <li className="flex items-center gap-2">
                  <Bot size={15} aria-hidden="true" className="text-teal-600" />
                  {plan.catalogIncluded
                    ? "Con catálogo online"
                    : "Sin catálogo online"}
                  {" · "}
                  {plan.iaIncluded ? "con IA" : "sin IA"}
                </li>
              </ul>
            </PlatformPanel>
          )}
          {avisos.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              {avisos.map((aviso) => (
                <p key={aviso}>{aviso}</p>
              ))}
            </div>
          )}
          {error && <PlatformError>{error}</PlatformError>}
          <div
            className={`${reportCardClass} flex flex-wrap items-center justify-between gap-3 px-4 py-3`}
          >
            <Boton
              icono={indice === 0 ? <X size={15} /> : <ArrowLeft size={15} />}
              onClick={() =>
                indice === 0 ? onCancel() : ir(pasosDelAlta[indice - 1]!.clave)
              }
            >
              {indice === 0 ? "Cancelar" : "Atrás"}
            </Boton>
            <Boton
              variante="primario"
              icono={
                indice === pasosDelAlta.length - 1 ? (
                  <Check size={15} />
                ) : (
                  <ArrowRight size={15} />
                )
              }
              onClick={() => void continuar()}
              disabled={busy}
            >
              {indice === pasosDelAlta.length - 1
                ? "Crear empresa"
                : "Continuar"}
            </Boton>
          </div>
        </div>
        <Resumen
          plan={plan}
          cotizacion={cotizacion}
          borrador={borrador}
          hoy={hoy}
        />
      </div>
      {confirmando && plan && cotizacion && (
        <PayableDialog
          title="Crear empresa"
          confirmationLabel="Confirmar alta"
          onClose={() => {
            if (!busy) setConfirmando(false);
          }}
          confirmation={
            <PlatformMoneyConfirm
              question={`¿Creás ${borrador.organizationName.trim()}?`}
              rows={[
                ["Rubro", nombreDelRubro(borrador.rubro)],
                ["Plan", plan.name],
                [
                  "Sucursales y usuarios",
                  `${borrador.sucursales.length} y hasta ${cotizacion.usuarios}`,
                ],
                ["Total por mes", ars(cotizacion.totalMinor)],
                ["Promoción", textoDePromocion(promocion)],
              ]}
              busy={busy}
              onBack={() => setConfirmando(false)}
              onConfirm={() => void crear()}
            />
          }
        >
          {null}
        </PayableDialog>
      )}
    </div>
  );
}
