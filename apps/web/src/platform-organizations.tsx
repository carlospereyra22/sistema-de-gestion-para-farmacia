import { useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  ChevronRight,
  FlaskConical,
  Plus,
  Search,
  Wallet,
} from "lucide-react";
import { Boton } from "./boton";
import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableRow,
  StatusLabel,
} from "./data-table";
import {
  getPlatformOrganizations,
  type PlatformOrganization,
  type PlatformOrganizationCreated,
} from "./lib/platform-api";
import {
  contarPorPestana,
  enPestana,
  esNueva,
  hoyEnArgentina,
  ordenarFarmacias,
  pestanas,
  situacion,
  type Pestana,
} from "./lib/platform-farmacias";
import { summarizeOrganizations } from "./lib/platform-subscription";
import { fichaGuardada, guardarFicha } from "./lib/platform-navegacion";
import { usePage } from "./lib/use-page";
import { usePlatformData } from "./lib/use-platform-data";
import { Pagination } from "./pagination";
import { PlatformAltaEmpresa } from "./platform-alta-empresa";
import { PlatformCredentialsDialog } from "./platform-credentials-dialog";
import { PlatformOrganizationDetail } from "./platform-organization-detail";
import { nombreDelRubro } from "./lib/platform-rubro";
import {
  PlatformError,
  PlatformKpi,
  PlatformKpis,
  PlatformLoading,
  PlatformPageHeader,
  PlatformUsage,
} from "./platform-ui";
import { ars, dateLabel } from "./supplier-payables/api";
import { useEnPantalla } from "./lib/en-pantalla";

const PAGE_SIZE = 10;

const plural = (n: number, uno: string, varios: string) =>
  `${n} ${n === 1 ? uno : varios}`;

export function PlatformOrganizationsTable({
  rows,
  onOpen,
  hoy = hoyEnArgentina(),
}: {
  rows: readonly PlatformOrganization[];
  onOpen: (id: string) => void;
  hoy?: string;
}) {
  const { current, totalPages, setPage, visible } = usePage(rows, PAGE_SIZE);
  return (
    <DataTable
      label="Empresas"
      minWidthClass="min-w-260"
      columns={[
        { label: "Empresa" },
        { label: "Situación" },
        { label: "Sucursales", align: "right" },
        { label: "Usuarios", align: "right" },
        { label: "Abono", align: "right" },
        { label: "Debe", align: "right" },
        { label: "" },
      ]}
      footer={
        rows.length > PAGE_SIZE ? (
          <Pagination
            integrated
            total={rows.length}
            currentPage={current}
            totalPages={totalPages}
            noun="empresas"
            label="Páginas de empresas"
            onChange={setPage}
          />
        ) : undefined
      }
    >
      {visible.length === 0 ? (
        <DataTableEmpty colSpan={7}>
          No hay empresas en esta pestaña.
        </DataTableEmpty>
      ) : (
        visible.map((row) => {
          const estado = situacion(row, hoy);
          const deuda = BigInt(row.balanceMinor);
          const nueva = esNueva(row, hoy);
          return (
            <DataTableRow key={row.id} onToggle={() => onOpen(row.id)}>
              <DataTableCell>
                <span className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
                  >
                    <Building2 size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold text-slate-900">
                        {row.name}
                      </span>
                      {nueva && (
                        <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
                          Nueva
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {nombreDelRubro(row.rubro)} ·{" "}
                      {row.subscription?.plan
                        ? `Plan ${row.subscription.plan.name} · `
                        : ""}
                      Desde el {dateLabel(row.createdAt.slice(0, 10))}
                    </span>
                  </span>
                </span>
              </DataTableCell>
              <DataTableCell>
                <StatusLabel tone={estado.tono}>{estado.titulo}</StatusLabel>
                <span className="mt-0.5 block text-xs text-slate-500">
                  {estado.detalle}
                </span>
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {row.subscription ? (
                  <PlatformUsage
                    used={row.activeBranches}
                    quota={row.subscription.quota.branches}
                    exempt={row.subscription.exempt}
                  />
                ) : (
                  row.activeBranches
                )}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {row.subscription ? (
                  <PlatformUsage
                    used={row.activeUsers}
                    quota={row.subscription.quota.users}
                    exempt={row.subscription.exempt}
                  />
                ) : (
                  row.activeUsers
                )}
                {(row.newUsers ?? 0) > 0 && (
                  <span className="mt-0.5 block text-xs font-medium text-sky-700">
                    {plural(row.newUsers ?? 0, "nuevo", "nuevos")}
                  </span>
                )}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {!row.subscription
                  ? "—"
                  : row.subscription.exempt
                    ? "No paga"
                    : ars(row.subscription.feeMinor)}
              </DataTableCell>
              <DataTableCell align="right" numeric>
                {deuda > 0n ? (
                  <span className="font-semibold text-rose-700">
                    {ars(row.balanceMinor)}
                  </span>
                ) : (
                  <span className="text-slate-400">Nada</span>
                )}
              </DataTableCell>
              <DataTableCell align="right">
                <ChevronRight
                  size={16}
                  aria-label={`Abrir ${row.name}`}
                  className="text-slate-400"
                />
              </DataTableCell>
            </DataTableRow>
          );
        })
      )}
    </DataTable>
  );
}

/** Pestañas con su cantidad; Deben en rojo cuando hay alguna. */
function PestanasDeFarmacias({
  activa,
  cantidades,
  onChange,
}: {
  activa: Pestana;
  /** Sin definir hasta que se leen: un cero sería un dato. */
  cantidades: Record<Pestana, number> | undefined;
  onChange: (pestana: Pestana) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Empresas por situación"
      className="flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-200"
    >
      {pestanas.map(({ clave, etiqueta, ayuda }) => {
        const cantidad = cantidades?.[clave];
        const alerta = clave === "deben" && Boolean(cantidad);
        return (
          <button
            key={clave}
            type="button"
            role="tab"
            title={ayuda}
            aria-selected={activa === clave}
            onClick={() => onChange(clave)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-1 pb-3 text-sm transition-colors ${
              activa === clave
                ? "border-teal-600 font-semibold text-teal-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>{etiqueta}</span>
            <span
              className={`inline-flex min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold leading-5 tabular-nums ${
                alerta
                  ? "bg-rose-600 text-white"
                  : activa === clave
                    ? "bg-marca-970 text-marca-535"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {cantidad ?? "\u00a0"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function PlatformOrganizations({
  token,
  onVerificationExpired,
}: {
  token: string;
  onVerificationExpired: () => void;
}) {
  const load = useCallback(() => getPlatformOrganizations(token), [token]);
  const { data, error, reload } = usePlatformData(
    load,
    onVerificationExpired,
    "empresas",
  );
  const [search, setSearch] = useEnPantalla("empresas.buscar", "");
  const [pestana, setPestana] = useEnPantalla<Pestana>(
    "empresas.pestana",
    "todas",
  );
  const [opened, setOpenedState] = useState(fichaGuardada);
  const setOpened = (id: string | undefined) => {
    setOpenedState(id);
    guardarFicha(id);
  };
  // false, o el alta (con el correo del dueño si es otra empresa suya).
  const [creating, setCreating] = useState<false | { dueno?: string }>(false);
  const [created, setCreated] = useState<PlatformOrganizationCreated>();
  const hoy = hoyEnArgentina();
  const farmacias = useMemo(() => data ?? [], [data]);
  const cantidades = useMemo(
    () => contarPorPestana(farmacias, hoy),
    [farmacias, hoy],
  );
  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es-AR");
    return ordenarFarmacias(
      farmacias.filter(
        (farmacia) =>
          enPestana(farmacia, pestana, hoy) &&
          farmacia.name.toLocaleLowerCase("es-AR").includes(query),
      ),
      pestana,
      hoy,
    );
  }, [farmacias, pestana, search, hoy]);
  const summary = summarizeOrganizations(farmacias);
  const deudaTotal = farmacias
    .reduce(
      (suma, { balanceMinor }) =>
        BigInt(balanceMinor) > 0n ? suma + BigInt(balanceMinor) : suma,
      0n,
    )
    .toString();

  if (opened)
    return (
      <PlatformOrganizationDetail
        key={opened}
        token={token}
        organizationId={opened}
        onVerificationExpired={onVerificationExpired}
        onBack={() => {
          setOpened(undefined);
          reload();
        }}
        onOtraEmpresa={(dueno) => {
          setOpened(undefined);
          setCreating({ dueno });
        }}
        onAbrirEmpresa={setOpened}
      />
    );
  if (creating)
    return (
      <PlatformAltaEmpresa
        token={token}
        {...(creating.dueno ? { duenoConocido: creating.dueno } : {})}
        onVerificationExpired={onVerificationExpired}
        onCancel={() => setCreating(false)}
        onCreated={(result) => {
          setCreating(false);
          setCreated(result);
          setPestana("nuevas");
          reload();
        }}
      />
    );
  return (
    <div className="space-y-5">
      <PlatformPageHeader
        icon={<Building2 size={22} />}
        title="Empresas"
        description="Cada empresa con su plan, sus sucursales y usuarios, lo que paga y lo que debe. Tocá una para ver su ficha."
        actions={
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            onClick={() => setCreating({})}
          >
            Nueva empresa
          </Boton>
        }
      />
      <PlatformKpis>
        <PlatformKpi
          espera={!data}
          icon={<Building2 size={18} />}
          label="Empresas"
          value={String(summary.total)}
          hint={`${plural(cantidades.nuevas, "nueva", "nuevas")} en los últimos 30 días`}
        />
        <PlatformKpi
          espera={!data}
          icon={<FlaskConical size={18} />}
          tone="sky"
          label="En prueba"
          value={String(summary.trial)}
          hint="Todavía no pagan"
        />
        <PlatformKpi
          espera={!data}
          icon={<AlertTriangle size={18} />}
          tone={BigInt(deudaTotal) > 0n ? "rose" : "slate"}
          label="Deuda total"
          value={ars(deudaTotal)}
          hint={`${plural(cantidades.deben, "empresa debe", "empresas deben")}`}
        />
        <PlatformKpi
          espera={!data}
          icon={<Wallet size={18} />}
          label="Abono mensual"
          value={ars(summary.monthlyMinor)}
          hint="Lo que se cobra por mes"
        />
      </PlatformKpis>
      <div className="space-y-4">
        <PestanasDeFarmacias
          activa={pestana}
          cantidades={data && cantidades}
          onChange={setPestana}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">
            {pestanas.find(({ clave }) => clave === pestana)?.ayuda}
          </p>
          <label className="relative block w-full sm:w-80">
            <Search
              size={16}
              aria-hidden="true"
              className="absolute inset-y-0 left-3 my-auto text-slate-400"
            />
            <input
              type="search"
              aria-label="Buscar empresa"
              placeholder="Buscar empresa"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-11 w-full rounded-xl border border-niebla-913 bg-white pl-9 pr-3 text-sm shadow-[0_3px_12px_rgb(25_56_74_/_3%)] outline-none placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
            />
          </label>
        </div>
        {error ? (
          <PlatformError>{error}</PlatformError>
        ) : data ? (
          <PlatformOrganizationsTable
            key={`${pestana}:${search}`}
            rows={rows}
            onOpen={setOpened}
            hoy={hoy}
          />
        ) : (
          <PlatformLoading>Cargando empresas…</PlatformLoading>
        )}
      </div>
      {created && (
        <PlatformCredentialsDialog
          title={`${created.name} creada`}
          email={created.email}
          password={created.temporaryPassword}
          users={created.users}
          onClose={() => setCreated(undefined)}
        />
      )}
    </div>
  );
}
