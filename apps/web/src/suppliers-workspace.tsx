import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Truck,
  Search,
  Plus,
  Phone,
  Mail,
  Check,
  Minus,
  Pencil,
  Download,
  Trash2,
  RotateCcw,
  Archive,
} from "lucide-react";
import {
  createParty,
  getParties,
  updateSupplierTerms,
  setSupplierActive,
  type DondeQuedo,
  type Party,
  type SupplierProfileInput,
} from "./lib/api";
import { Pagination } from "./pagination";
import { StatusToast } from "./status-toast";
import { alGuardarParte, avisarParteGuardada } from "./lib/asistente-gestion";
import { CompraMinimaCampos } from "./compra-minima";
import { FichaProveedorVista } from "./ficha-proveedor";
import { compraMinimaTexto } from "./lib/ficha-proveedor";
import { aCentavos, aTextoDeImporte } from "./lib/finanzas";
import { normalizePhone } from "./lib/phone-number";
import { OperationConfirmDialog } from "./operation-confirm-dialog";
import { PhoneInput } from "./phone-input";
import { SupplierTermsFields } from "./supplier-terms";
import {
  PayableDialog,
  field,
  primary,
  secondary,
} from "./supplier-payables/dialog";
import { SinRespuesta } from "./sin-respuesta";
import { useEnPantalla } from "./lib/en-pantalla";

const pageSize = 10;
const action =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-teal-500";
function AccountBadge({ enabled }: { enabled?: boolean }) {
  const Icon = enabled ? Check : Minus;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium ${enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
    >
      <Icon size={15} />
      {enabled ? "Con cuenta corriente" : "Sin cuenta corriente"}
    </span>
  );
}
/** Aviso de lo que quedó en la PC sin conexión (SISTEMA-73). */
const EN_LA_PC =
  "Guardado sin conexión: se envía solo cuando vuelva internet, con la hora en que lo hiciste.";

export function SuppliersWorkspace({
  token,
  organizationId,
  branchId,
  visible = true,
  altaDelAsistente,
  onAltaDelAsistenteUsada,
  puedeEditar = true,
  onCompra,
  onDeuda,
}: {
  /** Desde la ficha (SISTEMA-163): abre la compra en Compras. */
  onCompra?: (purchaseId: string) => void;
  /** Desde la ficha: abre la deuda en Cuentas por pagar. */
  onDeuda?: (invoiceId: string) => void;
  /** Crear y editar proveedores (SISTEMA-152); sin el permiso, sólo se ven. */
  puedeEditar?: boolean;
  token: string;
  organizationId: string;
  /** Sucursal desde la que se opera: sin conexión, lo hecho queda en la PC. */
  branchId?: string;
  visible?: boolean;
  /** Proveedor que armó el asistente (DRO-46): abre el alta con esos datos. */
  altaDelAsistente?: {
    perfil: Partial<SupplierProfileInput>;
    documento?: string;
    /** Un cambio de datos: abre la ficha de ese proveedor con los cambios. */
    supplierId?: string;
  };
  onAltaDelAsistenteUsada?: () => void;
}) {
  const memoria = useMemoriaDePantallas();
  const [items, setItems] = useState<Party[]>(memoria?.proveedores ?? []),
    [loading, setLoading] = useState(!memoria?.proveedores),
    [error, setError] = useState(""),
    [notice, setNotice] = useState<{ message: string; id: number }>();
  const noticeSequence = useRef(0);
  const loaded = useRef(!!memoria?.proveedores);
  const requestSequence = useRef(0);
  const [showArchived, setShowArchived] = useEnPantalla(
    "proveedores.archivados",
    false,
  );
  const [lifecycle, setLifecycle] = useState<Party>();
  const [selectedId, setSelectedId] = useState<string>();
  const [query, setQuery] = useEnPantalla("proveedores.buscar", ""),
    [filter, setFilter] = useEnPantalla("proveedores.filtro", "all"),
    [page, setPage] = useEnPantalla("proveedores.pagina", 1);
  const [editor, setEditor] = useState<{
    supplier?: Party;
    readOnly: boolean;
    inicial?: { perfil: Partial<SupplierProfileInput>; documento?: string };
  }>();
  // Desde el asistente (DRO-46): el alta abre con los datos que dio.
  useEffect(() => {
    if (!altaDelAsistente) return;
    if (altaDelAsistente.supplierId) {
      const supplier = items.find((s) => s.id === altaDelAsistente.supplierId);
      if (!supplier) return;
      setEditor({ supplier, readOnly: false, inicial: altaDelAsistente });
    } else setEditor({ readOnly: false, inicial: altaDelAsistente });
    onAltaDelAsistenteUsada?.();
  }, [altaDelAsistente, onAltaDelAsistenteUsada, items]);
  const load = async () => {
    const request = ++requestSequence.current;
    if (!loaded.current) setLoading(true);
    setError("");
    try {
      const result = await getParties(token, organizationId, "suppliers");
      if (request !== requestSequence.current) return;
      if (memoria) memoria.proveedores = result;
      setItems(result);
      loaded.current = true;
    } catch (e) {
      if (request !== requestSequence.current) return;
      setError(
        e instanceof Error
          ? e.message
          : "No se pudieron cargar los proveedores.",
      );
    } finally {
      if (request === requestSequence.current) setLoading(false);
    }
  };
  // El asistente creó o cambió un proveedor (DRO-46): la lista se pone al día.
  useEffect(
    () =>
      alGuardarParte(({ que, desde }) => {
        if (que === "proveedores" && desde === "asistente") void load();
      }),
    [token, organizationId], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    const sequence = requestSequence;
    if (visible) void load();
    return () => {
      sequence.current++;
    };
  }, [token, organizationId, visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const active = items.filter((s) => (showArchived ? !s.active : s.active));
  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const filtered = active.filter(
    (s) =>
      (filter === "all" ||
        Boolean(s.accountEnabled) === (filter === "account")) &&
      normalize(
        [s.name, s.phone, s.email, s.contactName, s.taxId].join(" "),
      ).includes(normalize(query.trim())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    current = Math.min(page, pages);
  // La ficha del proveedor (SISTEMA-163) es una pantalla propia.
  const selected = items.find((s) => s.id === selectedId && s.active);
  const volverAlListado = useCallback(() => setSelectedId(undefined), []);
  const exportCsv = () => {
    const cell = (value: string) =>
      `"${(/^[=+@\-\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;
    const rows = [
      [
        "Proveedor",
        "Teléfono",
        "Correo",
        "Contacto",
        "Dirección",
        "Cuenta corriente",
        "Plazo (días)",
        "Compra mínima",
        "Observaciones",
      ],
      ...filtered.map((s) => [
        s.name,
        s.phone ?? "",
        s.email ?? "",
        s.contactName ?? "",
        s.address ?? "",
        s.accountEnabled ? "Sí" : "No",
        s.accountEnabled ? String(s.accountTermDays ?? "") : "",
        s.minimumPurchaseMinor ? aTextoDeImporte(s.minimumPurchaseMinor) : "",
        s.notes ?? "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "proveedores.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (!visible) return null;
  return (
    <div className="flex min-h-[calc(100dvh-130px)] flex-col gap-5">
      {lifecycle && (
        <OperationConfirmDialog
          title={
            lifecycle.active ? "Eliminar proveedor" : "Restaurar proveedor"
          }
          description={
            lifecycle.active
              ? `¿Eliminar a ${lifecycle.name} del listado activo? Se conservan compras, recepciones, deudas y pagos. Las obligaciones pendientes no se cancelan. Podés restaurarlo desde Eliminados.`
              : `¿Volver a habilitar a ${lifecycle.name}?`
          }
          onClose={() => setLifecycle(undefined)}
          onConfirm={async () => {
            const donde = await setSupplierActive(
              token,
              organizationId,
              lifecycle.id,
              !lifecycle.active,
              branchId,
            );
            setSelectedId(undefined);
            setNotice({
              id: ++noticeSequence.current,
              message:
                donde === "PC"
                  ? EN_LA_PC
                  : lifecycle.active
                    ? "Proveedor eliminado del listado activo."
                    : "Proveedor restaurado.",
            });
            await load();
          }}
        />
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
          <button className="ml-3 underline" onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      )}
      {notice && (
        <StatusToast
          key={notice.id}
          message={notice.message}
          onClose={() => setNotice(undefined)}
        />
      )}
      {selected ? (
        <FichaProveedorVista
          key={selected.id}
          token={token}
          organizationId={organizationId}
          proveedor={selected}
          puedeEditar={puedeEditar}
          onVolver={volverAlListado}
          onEditar={() => setEditor({ supplier: selected, readOnly: false })}
          onPlazosGuardados={() => {
            setNotice({
              message: "Plazos guardados. Valen para las próximas recepciones.",
              id: ++noticeSequence.current,
            });
            void load();
          }}
          {...(onCompra ? { onCompra } : {})}
          {...(onDeuda ? { onDeuda } : {})}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <label className="relative min-w-[220px] flex-1">
              <Search
                size={16}
                className="absolute left-3 top-3 text-slate-400"
              />
              <input
                aria-label="Buscar proveedor"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-base outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
                placeholder="Buscar por nombre, contacto o correo…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                  setSelectedId(undefined);
                }}
              />
            </label>
            <div
              className="flex flex-wrap gap-1 rounded-lg bg-slate-50 p-1"
              aria-label="Filtrar por cuenta corriente"
            >
              {[
                [
                  "all",
                  loading || (!loaded.current && !items.length)
                    ? "Todos"
                    : `Todos (${active.length})`,
                ],
                ["account", "Con cuenta corriente"],
                ["cash", "Sin cuenta corriente"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  className={`h-8 rounded-md px-3 text-xs font-medium transition ${filter === value ? "bg-teal-700 text-white shadow-sm" : "text-slate-500 hover:bg-white"}`}
                  onClick={() => {
                    setFilter(value!);
                    setPage(1);
                    setSelectedId(undefined);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              className={secondary}
              disabled={!filtered.length}
              onClick={exportCsv}
            >
              <Download size={15} />
              Exportar
            </button>
            {puedeEditar && (
              <button
                className={primary}
                onClick={() => setEditor({ readOnly: false })}
              >
                <Plus size={17} />
                Nuevo proveedor
              </button>
            )}
          </div>
          <div className="grid flex-1 grid-cols-1 items-stretch gap-4">
            <section className="flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex min-h-11 items-center justify-between gap-3 border-b border-slate-100 px-4">
                <span className="text-sm font-medium text-slate-500">
                  {showArchived
                    ? "Proveedores eliminados"
                    : "Proveedores activos"}
                </span>
                <button
                  type="button"
                  aria-pressed={showArchived}
                  className={`inline-flex h-8 items-center gap-2 rounded-md px-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-teal-500 ${showArchived ? "bg-slate-100 font-medium text-slate-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"}`}
                  onClick={() => {
                    setShowArchived(!showArchived);
                    setPage(1);
                    setSelectedId(undefined);
                  }}
                >
                  <Archive size={16} /> Eliminados
                  <span className="tabular-nums text-slate-400">
                    {loading ? "—" : items.filter((s) => !s.active).length}
                  </span>
                </button>
              </div>
              <div className="flex-1 overflow-x-auto">
                <table className="w-full min-w-[1020px] text-left text-base">
                  <thead className="bg-slate-50/80 text-sm text-slate-500">
                    <tr>
                      {[
                        "Proveedor",
                        "Contacto",
                        "Cuenta corriente",
                        "Plazo habitual",
                        "Compra mínima",
                        "Observaciones",
                        "Acciones",
                      ].map((h) => (
                        <th
                          key={h}
                          className={`px-5 py-3 font-medium ${h === "Acciones" ? "text-center" : ""}`}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered
                      .slice((current - 1) * pageSize, current * pageSize)
                      .map((s) => (
                        <tr
                          key={s.id}
                          onClick={() =>
                            s.active
                              ? setSelectedId(s.id)
                              : setEditor({ supplier: s, readOnly: true })
                          }
                          className="cursor-pointer transition-colors hover:bg-slate-50/60"
                        >
                          <td className="max-w-64 px-5 py-2.5">
                            <button
                              type="button"
                              className="text-left font-semibold text-slate-800 hover:text-teal-700"
                              aria-label={
                                s.active
                                  ? `Abrir la ficha de ${s.name}`
                                  : `Ver los datos de ${s.name}`
                              }
                            >
                              {s.name}
                            </button>
                            {s.porEnviar && (
                              <span className="ml-2 inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
                                Por enviar
                              </span>
                            )}
                            {s.taxId && (
                              <p className="mt-0.5 text-sm text-slate-400">
                                {s.taxId}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-2.5 text-sm text-slate-500">
                            {s.phone && (
                              <p className="flex items-center gap-2">
                                <Phone size={15} />
                                {s.phone}
                              </p>
                            )}
                            {s.email && (
                              <p className="mt-1 flex items-center gap-2">
                                <Mail size={15} />
                                {s.email}
                              </p>
                            )}
                            {!s.phone && !s.email && (s.contactName || "—")}
                          </td>
                          <td className="px-5 py-2.5">
                            <AccountBadge enabled={s.accountEnabled} />
                          </td>
                          <td className="px-5 py-2.5 text-sm text-slate-500">
                            {s.accountEnabled
                              ? s.accountTermDays == null
                                ? "Sin plazo definido"
                                : `${s.accountTermDays} días`
                              : "—"}
                          </td>
                          <td className="whitespace-nowrap px-5 py-2.5 text-sm tabular-nums text-slate-500">
                            {compraMinimaTexto(s)}
                          </td>
                          <td className="max-w-64 px-5 py-2.5 text-sm text-slate-500">
                            <p
                              className="line-clamp-2"
                              title={s.notes ?? undefined}
                            >
                              {s.notes || "—"}
                            </p>
                          </td>
                          <td
                            className="px-5 py-2.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-center gap-1">
                              <button
                                aria-label={`Editar ${s.name}`}
                                disabled={!s.active}
                                title="Editar proveedor"
                                className={action}
                                onClick={() =>
                                  setEditor({ supplier: s, readOnly: false })
                                }
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                className={`${action} hover:text-rose-700`}
                                title={
                                  s.active
                                    ? "Eliminar proveedor"
                                    : "Restaurar proveedor"
                                }
                                aria-label={`${s.active ? "Eliminar" : "Restaurar"} ${s.name}`}
                                onClick={() => setLifecycle(s)}
                              >
                                {s.active ? (
                                  <Trash2 size={16} />
                                ) : (
                                  <RotateCcw size={16} />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {loading ? (
                  <div
                    role="status"
                    aria-label="Cargando proveedores"
                    className="space-y-5 p-4"
                  >
                    {[0, 1, 2].map((row) => (
                      <div
                        key={row}
                        className="flex h-10 items-center gap-12"
                        aria-hidden="true"
                      >
                        <div className="h-3 w-1/4 rounded bg-slate-100" />
                        <div className="h-3 w-1/3 rounded bg-slate-50" />
                      </div>
                    ))}
                  </div>
                ) : !loaded.current && !items.length ? (
                  <div className="p-12 text-center">
                    <SinRespuesta onReintentar={() => void load()} />
                  </div>
                ) : (
                  !filtered.length && (
                    <div className="p-12 text-center">
                      <Truck className="mx-auto mb-3 text-teal-300" size={30} />
                      <p className="text-sm text-slate-600">
                        {active.length
                          ? "No hay proveedores que coincidan con la búsqueda."
                          : "Todavía no hay proveedores cargados."}
                      </p>
                      <p className="mt-1 text-sm text-slate-400">
                        {active.length
                          ? "Probá otro nombre o cambiá el filtro."
                          : "Creá el primero desde Nuevo proveedor."}
                      </p>
                    </div>
                  )
                )}
              </div>
              {!loading && (
                <Pagination
                  integrated
                  sinDatos={!loaded.current && !items.length}
                  total={filtered.length}
                  currentPage={current}
                  totalPages={pages}
                  noun="proveedores"
                  label="Páginas de proveedores"
                  onChange={(value) => {
                    setPage(value);
                    setSelectedId(undefined);
                  }}
                />
              )}
            </section>
          </div>
        </>
      )}
      {editor && (
        <SupplierEditor
          key={editor.supplier?.id ?? "new"}
          {...editor}
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          onClose={() => setEditor(undefined)}
          onSaved={(donde) => {
            // Lo abrió el asistente: la charla lo da por hecho.
            if (editor.inicial)
              avisarParteGuardada({ que: "proveedores", desde: "pantalla" });
            setEditor(undefined);
            setNotice({
              message: donde === "PC" ? EN_LA_PC : "Proveedor guardado.",
              id: ++noticeSequence.current,
            });
            void load();
          }}
        />
      )}
    </div>
  );
}

function SupplierEditor({
  supplier,
  inicial,
  readOnly,
  token,
  organizationId,
  branchId,
  onClose,
  onSaved,
}: {
  supplier?: Party;
  /** Datos que dio en el asistente (DRO-46): el alta abre con ellos. */
  inicial?: { perfil: Partial<SupplierProfileInput>; documento?: string };
  readOnly: boolean;
  token: string;
  organizationId: string;
  branchId?: string;
  onClose: () => void;
  onSaved: (donde: DondeQuedo) => void;
}) {
  const [viewing, setViewing] = useState(readOnly),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const gate = useRef(false);
  const [value, setValue] = useState<SupplierProfileInput>({
    // Lo que trae el asistente (DRO-46) pisa lo actual: alta o cambio.
    name: inicial?.perfil.name ?? supplier?.name ?? "",
    phone: inicial?.perfil.phone ?? supplier?.phone ?? "",
    email: inicial?.perfil.email ?? supplier?.email ?? "",
    contactName: inicial?.perfil.contactName ?? supplier?.contactName ?? "",
    address: inicial?.perfil.address ?? supplier?.address ?? "",
    notes: supplier?.notes ?? "",
    accountEnabled: supplier?.accountEnabled ?? false,
    accountTermDays: supplier?.accountTermDays ?? null,
  });
  // Lo escrito en el campo; null si no tiene compra mínima (SISTEMA-164).
  const [minimo, setMinimo] = useState<string | null>(
    supplier?.minimumPurchaseMinor
      ? aTextoDeImporte(supplier.minimumPurchaseMinor)
      : null,
  );
  const save = async () => {
    if (gate.current) return;
    const minimumPurchaseMinor = minimo === null ? null : aCentavos(minimo);
    if (minimumPurchaseMinor !== null && !Number(minimumPurchaseMinor)) {
      setError("Ingresá el importe de la compra mínima, mayor a cero.");
      return;
    }
    gate.current = true;
    setBusy(true);
    setError("");
    const profile = {
      ...value,
      phone: normalizePhone(value.phone),
      minimumPurchaseMinor,
    };
    try {
      let donde: DondeQuedo = "SERVIDOR";
      if (supplier)
        donde = await updateSupplierTerms(
          token,
          organizationId,
          supplier,
          profile,
          branchId,
        );
      else {
        const alta = await createParty(
          token,
          organizationId,
          "suppliers",
          value.name!,
          // El CUIT que dio en el asistente (este formulario no lo pide).
          inicial?.documento ?? "",
          undefined,
          undefined,
          profile,
          branchId,
        );
        donde = alta.donde ?? "SERVIDOR";
      }
      onSaved(donde);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      gate.current = false;
      setBusy(false);
    }
  };
  const fields = [
    ["name", "Nombre / razón social", 160],
    ["contactName", "Persona de contacto", 160],
    ["phone", "Teléfono", 60],
    ["email", "Correo electrónico", 160],
    ["address", "Dirección", 250],
  ] as const;
  return (
    <PayableDialog
      title={
        viewing
          ? "Ficha del proveedor"
          : supplier
            ? "Editar proveedor"
            : "Nuevo proveedor"
      }
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {viewing ? (
        <>
          <h3 className="mb-4 text-xl font-semibold text-slate-800">
            {supplier?.name}
          </h3>
          <dl className="grid gap-4 sm:grid-cols-2">
            {fields
              .filter(([key]) => key !== "name")
              .map(([key, label]) => (
                <div key={key}>
                  <dt className="text-sm text-slate-400">{label}</dt>
                  <dd className="mt-0.5 break-words text-base">
                    {value[key] || "Sin informar"}
                  </dd>
                </div>
              ))}
            <div>
              <dt className="text-sm text-slate-400">Compra mínima</dt>
              <dd className="mt-0.5 text-base">
                {compraMinimaTexto(supplier ?? {})}
              </dd>
            </div>
          </dl>
          <div className="my-5 flex items-center gap-3">
            <AccountBadge enabled={value.accountEnabled} />
            <span className="text-sm text-slate-500">
              {value.accountEnabled &&
                (value.accountTermDays == null
                  ? "Sin plazo definido"
                  : `${value.accountTermDays} días`)}
            </span>
          </div>
          <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            {value.notes || "Sin observaciones"}
          </p>
          <footer className="mt-5 flex justify-end gap-2">
            <button className={secondary} onClick={onClose}>
              Cerrar
            </button>
            <button className={primary} onClick={() => setViewing(false)}>
              <Pencil size={16} />
              Editar proveedor
            </button>
          </footer>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={busy}>
            {!supplier && inicial?.documento ? (
              <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                CUIT: <strong>{inicial.documento}</strong> (lo diste en el
                asistente; se guarda con el proveedor).
              </p>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(([key, label, max]) =>
                key === "phone" ? (
                  <PhoneInput
                    key={key}
                    label={label}
                    maxLength={max}
                    value={value.phone}
                    onChange={(phone) => setValue({ ...value, phone })}
                  />
                ) : (
                  <label
                    key={key}
                    className={`text-sm text-slate-500 ${key === "address" ? "sm:col-span-2" : ""}`}
                  >
                    {label}
                    <input
                      className={`${field} mt-1`}
                      type={key === "email" ? "email" : "text"}
                      required={key === "name"}
                      minLength={key === "name" ? 2 : undefined}
                      maxLength={max}
                      placeholder={
                        key === "email" ? "nombre@ejemplo.com" : undefined
                      }
                      value={value[key] ?? ""}
                      onChange={(e) =>
                        setValue({ ...value, [key]: e.target.value })
                      }
                    />
                  </label>
                ),
              )}
            </div>
            <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <SupplierTermsFields
                enColumna
                value={value}
                onChange={(terms) => setValue({ ...value, ...terms })}
              />
              <CompraMinimaCampos importe={minimo} onChange={setMinimo} />
            </div>
            <label className="mt-4 block text-sm text-slate-500">
              Observaciones
              <textarea
                className="mt-1 min-h-20 w-full resize-y rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-teal-500"
                maxLength={1000}
                placeholder="Días de entrega, condiciones o indicaciones…"
                value={value.notes}
                onChange={(e) => setValue({ ...value, notes: e.target.value })}
              />
            </label>
          </fieldset>
          {error && (
            <p role="alert" className="mt-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          <footer className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={busy}
              className={secondary}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button disabled={busy} className={primary}>
              {busy ? "Guardando…" : "Guardar proveedor"}
            </button>
          </footer>
        </form>
      )}
    </PayableDialog>
  );
}
