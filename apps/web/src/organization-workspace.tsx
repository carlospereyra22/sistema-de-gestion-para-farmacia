import { IconoImagen } from "./icono-imagen";
import { ICONOS_ORGANIZACION } from "./lib/iconos-organizacion";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  Coins,
  MoreHorizontal,
  PackageMinus,
  Pencil,
  ReceiptText,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import { OrganizationTicketSettings } from "./organization-ticket-settings";
import { OrganizationDocumentTemplate } from "./organization-document-template";
import { OrganizationPrintFormat } from "./organization-print-format";
import { AsistenteGestionConfig } from "./asistente-gestion-config";
import { FiscalSettingsPanel } from "./fiscal-settings";
import { UserTicketNameDialog } from "./user-ticket-names";
import { OrganizacionVistaPedidos } from "./organizacion-vista-pedidos";
import { SECCION_DE_PROVEEDOR } from "./lib/catalogo-formas-pago";
import type { ProveedorDeCobros } from "./lib/cobros-online-api";
import type { MedioDeCobro } from "./lib/cobros-online";
import { MediosDeCobro } from "./medios-de-cobro";
import { OrganizacionPuntos } from "./organizacion-puntos";
import { RedondeoConfig } from "./redondeo-config";
import { StatusToast } from "./status-toast";
import { StockMinimosConfig } from "./stock-minimos-config";
import {
  changeBranchStatus,
  createBranch,
  getBranches,
  getUsers,
  updateBranch,
  type BranchInput,
  type BranchListItem,
  type UserListItem,
} from "./lib/api";
import { usePestanaALaVista } from "./use-pestana-a-la-vista";
import type { OrganizationTab } from "./lib/workspace-location";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";

const card = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-teal-700 hover:bg-teal-50 disabled:opacity-50";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50";
const emptyBranch = {
  name: "",
  address: "",
  city: "",
  province: "",
  phone: "",
};
const fields = [
  ["name", "Nombre", 120],
  ["address", "Dirección", 160],
  ["city", "Ciudad", 100],
  ["province", "Provincia", 100],
  ["phone", "Teléfono", 40],
] as const;
/**
 * «Medios de cobro» es una sola pestaña y cada cuenta conserva su dirección: a
 * ellas llegan la tienda y la vuelta de Mercado Pago (SISTEMA-225).
 */
const MEDIO_DE_LA_SECCION: Partial<Record<OrganizationTab, MedioDeCobro>> = {
  mercadopago: "MERCADO_PAGO",
  modo: "MODO",
  payway: "PAYWAY",
};
const NINGUNO: readonly ProveedorDeCobros[] = [];
const errorText = (cause: unknown) =>
  cause instanceof Error ? cause.message : "No se pudo completar la operación.";

export function OrganizationWorkspace({
  token,
  organizationId,
  tab,
  onTabChange,
  onBranchesChange,
  onNameChange,
  onLogoSaved,
  onUsers,
  vistaPedidos,
  puntos,
  puedeFacturacion = true,
  puedeMercadoPago = true,
  cobrosHabilitados = NINGUNO,
  stockMinimo,
  redondeo,
}: {
  token: string;
  organizationId: string;
  tab: OrganizationTab;
  onTabChange: (tab: OrganizationTab) => void;
  onBranchesChange: (branches: BranchListItem[]) => void;
  onNameChange: (name: string) => void;
  onLogoSaved?: () => void;
  onUsers: () => void;
  /** Con Catálogo online y Preventa: verlos juntos o no (SISTEMA-119). */
  vistaPedidos?: {
    unificados: boolean;
    puedeCambiar: boolean;
    onCambio: (unificados: boolean) => void;
  };
  /** Con el módulo Puntos de clientes (SISTEMA-129). */
  puntos?: { puedeCambiar: boolean; conCatalogo: boolean };
  /** Permisos propios (SISTEMA-152): sin ellos, la pestaña no aparece. */
  puedeFacturacion?: boolean;
  puedeMercadoPago?: boolean;
  /** MODO y Payway aparecen sólo si la plataforma los habilitó. */
  cobrosHabilitados?: readonly ProveedorDeCobros[];
  /** Mínimo para volver a pedir de cada sucursal (SISTEMA-178). */
  stockMinimo?: {
    sucursales: readonly { id: string; name: string }[];
    sucursalActual?: string;
    puedeEditar: boolean;
  };
  /** Reglas de redondeo de precios (SISTEMA-184). */
  redondeo?: {
    sucursalActual?: string;
    puedeEditar: boolean;
  };
}) {
  const pestanas = usePestanaALaVista<HTMLElement>(tab);
  const medio = MEDIO_DE_LA_SECCION[tab];
  return (
    // El título va en la barra de arriba, como en los demás módulos
    // (SISTEMA-110): la página empieza por las pestañas.
    <div className="min-w-0">
      <nav
        ref={pestanas}
        aria-label="Secciones de organización"
        className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-200/50 p-1.5"
      >
        {(
          [
            ["general", "Datos generales"],
            ["fiscal", "Facturación"],
            ["mercadopago", "Medios de cobro"],
            ["branches", "Sucursales"],
            ["tickets", "Tickets y comprobantes"],
            ["stock", "Stock mínimo"],
            ["redondeo", "Redondeo"],
          ] as const
        )
          .filter(
            ([id]) =>
              (id !== "fiscal" || puedeFacturacion) &&
              (id !== "mercadopago" || puedeMercadoPago) &&
              (id !== "stock" || stockMinimo) &&
              (id !== "redondeo" || redondeo),
          )
          .map(([id, label]) => {
            const elegida = tab === id || (id === "mercadopago" && medio);
            return (
              <button
                key={id}
                type="button"
                aria-current={elegida ? "page" : undefined}
                onClick={() => {
                  if (!elegida) onTabChange(id);
                }}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 ${elegida ? "bg-white font-semibold text-teal-700 shadow-sm" : "text-slate-500 hover:bg-white/60 hover:text-teal-700"}`}
              >
                {/* Ícono propio (SISTEMA-110): 24 px con margen negativo,
                así la pestaña no crece. */}
                {id === "mercadopago" ? (
                  <WalletCards
                    size={20}
                    strokeWidth={1.5}
                    className="-my-0.5 shrink-0"
                  />
                ) : id === "stock" ? (
                  <PackageMinus
                    size={20}
                    strokeWidth={1.5}
                    className="-my-0.5 shrink-0"
                  />
                ) : id === "redondeo" ? (
                  <Coins
                    size={20}
                    strokeWidth={1.5}
                    className="-my-0.5 shrink-0"
                  />
                ) : (
                  <IconoImagen
                    url={ICONOS_ORGANIZACION[id]}
                    className="-my-0.5 size-6"
                  />
                )}
                {label}
              </button>
            );
          })}
      </nav>
      {/* Keep the shared editor mounted: switching tabs cannot discard a logo or unsaved data. */}
      <div
        hidden={
          tab === "branches" ||
          tab === "fiscal" ||
          Boolean(medio) ||
          tab === "stock" ||
          tab === "redondeo"
        }
      >
        {tab === "tickets" && (
          <OrganizationPrintFormat
            token={token}
            organizationId={organizationId}
            sucursales={stockMinimo?.sucursales.length}
          />
        )}
        <OrganizationTicketSettings
          token={token}
          organizationId={organizationId}
          variant={tab === "general" ? "general" : "tickets"}
          onSaved={(data) => {
            onNameChange(data.name);
            onLogoSaved?.();
          }}
        />
        {tab === "tickets" && (
          <OrganizationDocumentTemplate
            token={token}
            organizationId={organizationId}
          />
        )}
      </div>
      <div hidden={tab !== "fiscal"}>
        <FiscalSettingsPanel
          token={token}
          organizationId={organizationId}
          visible={tab === "fiscal"}
        />
      </div>
      {tab === "general" && vistaPedidos ? (
        <div className="mt-5">
          <OrganizacionVistaPedidos
            token={token}
            organizationId={organizationId}
            {...vistaPedidos}
          />
        </div>
      ) : null}
      {tab === "general" && puntos ? (
        <div className="mt-5">
          <OrganizacionPuntos
            token={token}
            organizationId={organizationId}
            {...puntos}
          />
        </div>
      ) : null}
      {tab === "stock" && stockMinimo && (
        <StockMinimosConfig
          token={token}
          organizationId={organizationId}
          sucursales={stockMinimo.sucursales}
          sucursalInicial={stockMinimo.sucursalActual}
          puedeEditar={stockMinimo.puedeEditar}
          recordar
        />
      )}
      {tab === "redondeo" && redondeo && (
        <RedondeoConfig
          token={token}
          organizationId={organizationId}
          branchId={redondeo.sucursalActual}
          puedeEditar={redondeo.puedeEditar}
        />
      )}
      {medio && (puedeMercadoPago || medio === "MERCADO_PAGO") ? (
        <MediosDeCobro
          token={token}
          organizationId={organizationId}
          medio={medio}
          habilitados={puedeMercadoPago ? cobrosHabilitados : NINGUNO}
          onMedio={(cual) => onTabChange(SECCION_DE_PROVEEDOR[cual])}
        />
      ) : null}
      {tab === "general" && (
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <section className={`${card} flex items-start gap-4 bg-teal-50/40`}>
            <Building2 className="size-11 shrink-0 rounded-xl bg-teal-100 p-2.5 text-teal-700" />
            <div>
              <h2 className="font-semibold">Sucursales</h2>
              <p className="mt-1 mb-4 text-sm text-slate-500">
                Direcciones, contacto y administración de tus locales.
              </p>
              <button
                className={secondary}
                onClick={() => onTabChange("branches")}
              >
                Ir a sucursales <ArrowRight size={15} />
              </button>
            </div>
          </section>
          <section className={`${card} flex items-start gap-4 bg-sky-50/40`}>
            <ReceiptText className="size-11 shrink-0 rounded-xl bg-sky-100 p-2.5 text-sky-700" />
            <div>
              <h2 className="font-semibold">Tickets y comprobantes</h2>
              <p className="mt-1 mb-4 text-sm text-slate-500">
                Encabezado, logo y nombre de quien atiende.
              </p>
              <button
                className={secondary}
                onClick={() => onTabChange("tickets")}
              >
                Configurar tickets <ArrowRight size={15} />
              </button>
            </div>
          </section>
          {/* Asistente con IA (SISTEMA-135): sólo si el superadmin lo habilitó. */}
          <AsistenteGestionConfig
            token={token}
            organizationId={organizationId}
          />
        </div>
      )}
      <div hidden={tab !== "branches"}>
        <OrganizationBranches
          token={token}
          organizationId={organizationId}
          onChange={onBranchesChange}
        />
      </div>
      {tab === "tickets" && (
        <TicketAttendants
          token={token}
          organizationId={organizationId}
          onUsers={onUsers}
        />
      )}
    </div>
  );
}

function OrganizationBranches({
  token,
  organizationId,
  onChange,
}: {
  token: string;
  organizationId: string;
  onChange: (branches: BranchListItem[]) => void;
}) {
  const [leidas, setBranches] = useRecordado<BranchListItem[]>(
    "sucursales-de-la-organizacion",
  );
  const branches = leidas ?? [];
  const [loading, setLoading] = useState(!leidas);
  // La sucursal a medio cargar queda al ir a otra pantalla (SISTEMA-194).
  const [data, setData] = useEnPantalla<BranchInput>(
    "sucursal.datos",
    emptyBranch,
  );
  const [editing, setEditing] = useEnPantalla<string | undefined>(
    "sucursal.cual",
    undefined,
  );
  const [message, setMessage] = useState("");
  const [guardado, setGuardado] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    branch: BranchListItem;
    action: "activate" | "deactivate" | "delete";
  }>();
  const pending = useRef(false);
  const callback = useRef(onChange);
  callback.current = onChange;
  const nameInput = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    const result = await getBranches(token, organizationId);
    setBranches(result);
    callback.current(result);
  }, [token, organizationId, setBranches]);
  useEffect(() => {
    let current = true;
    void getBranches(token, organizationId)
      .then((result) => {
        if (current) {
          setBranches(result);
          callback.current(result);
        }
      })
      .catch((cause: unknown) => {
        if (current) setMessage(errorText(cause));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [token, organizationId, setBranches]);
  const reset = () => {
    setEditing(undefined);
    setData(emptyBranch);
  };
  const save = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (editing) await updateBranch(token, organizationId, editing, data);
      else await createBranch(token, organizationId, data);
      reset();
      await load();
      setGuardado("Sucursal guardada.");
    } catch (cause) {
      setMessage(errorText(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const changeStatus = async () => {
    if (!confirmation || pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      await changeBranchStatus(
        token,
        organizationId,
        confirmation.branch.id,
        confirmation.action,
      );
      if (editing === confirmation.branch.id) reset();
      setConfirmation(undefined);
      await load();
      setGuardado("Sucursal actualizada.");
    } catch (cause) {
      setMessage(errorText(cause));
      setConfirmation(undefined);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      {message && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {message}
        </p>
      )}
      {/* Lo guardado se avisa como en el resto del sistema (SISTEMA-125). */}
      {guardado && (
        <StatusToast
          key={guardado}
          message={guardado}
          onClose={() => setGuardado("")}
        />
      )}
      <div className="workspace-split grid items-start gap-5">
        <section className={`${card} min-w-0`}>
          <h2 className="font-semibold">Sucursales</h2>
          <p className="mt-1 mb-5 text-sm text-slate-500">
            Locales de tu organización.
          </p>
          {loading ? (
            <p className="aparece-si-tarda py-6 text-sm text-slate-500">
              Cargando sucursales…
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    {[
                      "Nombre",
                      "Dirección",
                      "Ciudad / Provincia",
                      "Teléfono",
                      "Estado",
                      "Acciones",
                    ].map((label) => (
                      <th className="px-3 py-3 font-medium" key={label}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {branches.map((branch) => (
                    <tr
                      key={branch.id}
                      className={`border-t border-slate-100 ${editing === branch.id ? "bg-teal-50/60" : "hover:bg-slate-50/50"}`}
                    >
                      <td className="px-3 py-4 font-medium">{branch.name}</td>
                      <td className="px-3 py-4">{branch.address || "—"}</td>
                      <td className="px-3 py-4">
                        {branch.city || "—"}
                        <span className="block text-xs text-slate-500">
                          {branch.province}
                        </span>
                      </td>
                      <td className="px-3 py-4 whitespace-nowrap">
                        {branch.phone || "—"}
                      </td>
                      <td className="px-3 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${branch.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
                        >
                          <span className="size-1.5 rounded-full bg-current" />
                          {branch.active ? "Activa" : "Inactiva"}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            disabled={busy}
                            className={secondary}
                            aria-label={`Editar ${branch.name}`}
                            onClick={() => {
                              setEditing(branch.id);
                              setData({
                                name: branch.name,
                                address: branch.address ?? "",
                                city: branch.city ?? "",
                                province: branch.province ?? "",
                                phone: branch.phone ?? "",
                              });
                              setMessage("");
                              nameInput.current?.focus();
                            }}
                          >
                            <Pencil size={14} />
                            Editar
                          </button>
                          <BranchActions
                            branch={branch}
                            disabled={busy}
                            onAction={(action) =>
                              setConfirmation({ branch, action })
                            }
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!branches.length && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-6 text-center text-slate-500"
                      >
                        No hay sucursales para mostrar.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-4 text-xs text-slate-500">
            {branches.length}{" "}
            {branches.length === 1 ? "sucursal" : "sucursales"}
          </p>
        </section>
        <form
          className={card}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">
              {editing ? "Editar sucursal" : "Nueva sucursal"}
            </h2>
            {editing && (
              <button
                type="button"
                disabled={busy}
                className="text-slate-500"
                aria-label="Cancelar edición"
                onClick={reset}
              >
                <X size={18} />
              </button>
            )}
          </div>
          {fields.map(([key, label, max]) => (
            <label key={key} className="mt-4 block text-sm">
              {label}
              <input
                ref={key === "name" ? nameInput : undefined}
                required={key === "name"}
                minLength={key === "name" ? 2 : undefined}
                maxLength={max}
                disabled={busy}
                value={data[key] ?? ""}
                onChange={(event) =>
                  setData({ ...data, [key]: event.target.value })
                }
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-100"
              />
            </label>
          ))}
          <button
            disabled={busy || loading}
            className={`${primary} mt-5 w-full`}
          >
            {busy
              ? "Guardando…"
              : editing
                ? "Guardar cambios"
                : "Crear sucursal"}
          </button>
          {editing && (
            <button
              type="button"
              disabled={busy}
              onClick={reset}
              className={`${secondary} mt-2 w-full`}
            >
              Cancelar
            </button>
          )}
        </form>
      </div>
      {confirmation && (
        <BranchConfirmation
          name={confirmation.branch.name}
          action={confirmation.action}
          busy={busy}
          onConfirm={() => void changeStatus()}
          onClose={() => {
            if (!pending.current) setConfirmation(undefined);
          }}
        />
      )}
    </>
  );
}

function BranchActions({
  branch,
  disabled,
  onAction,
}: {
  branch: BranchListItem;
  disabled: boolean;
  onAction: (action: "activate" | "deactivate" | "delete") => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        ref.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  // Popover is fixed so a short/scrollable table cannot clip its actions.
  const [position, setPosition] = useState({ top: 0, left: 0 });
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  return (
    <div
      ref={ref}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={`Más acciones de ${branch.name}`}
        aria-expanded={open}
        className={secondary}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setPosition({
            top: Math.min(rect.bottom + 5, window.innerHeight - 110),
            left: Math.max(8, rect.right - 180),
          });
          setOpen(!open);
        }}
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div
          className="fixed z-30 w-[180px] rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
          style={position}
        >
          <button
            className="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50"
            onClick={() => {
              setOpen(false);
              onAction(branch.active ? "deactivate" : "activate");
            }}
          >
            {branch.active ? "Desactivar" : "Reactivar"}
          </button>
          <button
            className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
            onClick={() => {
              setOpen(false);
              onAction("delete");
            }}
          >
            Eliminar
          </button>
        </div>
      )}
    </div>
  );
}

function BranchConfirmation({
  name,
  action,
  busy,
  onConfirm,
  onClose,
}: {
  name: string;
  action: "activate" | "deactivate" | "delete";
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const label =
    action === "delete"
      ? "Eliminar"
      : action === "activate"
        ? "Reactivar"
        : "Desactivar";
  return (
    <dialog
      ref={ref}
      aria-labelledby="branch-confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 p-6 shadow-xl backdrop:bg-velo/30"
    >
      <h2 id="branch-confirm-title" className="text-lg font-semibold">
        {label} sucursal
      </h2>
      <p className="mt-3 text-sm text-slate-600">{name}</p>
      <p className="mt-2 text-sm text-slate-500">
        {action === "delete"
          ? "Se quitará del listado únicamente si no tiene registros vinculados. No se borra historial comercial."
          : action === "deactivate"
            ? "Dejará de estar disponible para operar. Podés reactivarla más adelante; su historial se conserva."
            : "Volverá a estar disponible para los usuarios que tienen acceso."}
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <button
          autoFocus
          disabled={busy}
          className={secondary}
          onClick={onClose}
        >
          Cancelar
        </button>
        <button disabled={busy} className={primary} onClick={onConfirm}>
          {busy ? "Guardando…" : label}
        </button>
      </div>
    </dialog>
  );
}

function TicketAttendants({
  token,
  organizationId,
  onUsers,
}: {
  token: string;
  organizationId: string;
  onUsers: () => void;
}) {
  const [leidos, setUsers] = useRecordado<UserListItem[]>(
    "nombres-para-el-ticket",
  );
  const users = leidos ?? [];
  const [editing, setEditing] = useState<UserListItem>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void getUsers(token, organizationId)
      .then((result) => {
        if (active) {
          setUsers(result);
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(errorText(cause));
      });
    return () => {
      active = false;
    };
  }, [token, organizationId, version, setUsers]);
  return (
    <section className={`${card} mt-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Nombre de quien atiende</h2>
          <p className="mt-1 text-sm text-slate-500">
            El ticket usa el nombre guardado para cada usuario, no su email.
          </p>
        </div>
        <button className={secondary} onClick={onUsers}>
          <Users size={16} />
          Administrar usuarios
        </button>
      </div>
      {error && (
        <p role="status" className="mt-3 text-sm text-slate-500">
          {error}
        </p>
      )}
      <div className="mt-4 divide-y divide-slate-100">
        {users
          .filter((item) => item.active && item.user.active)
          .map((item) => (
            <div
              key={item.user.id}
              className="flex items-center justify-between gap-4 py-3"
            >
              <div>
                <p className="text-sm font-medium">
                  {item.displayName || "Sin nombre"}
                </p>
                <p className="text-xs text-slate-500">{item.user.email}</p>
              </div>
              <button className={secondary} onClick={() => setEditing(item)}>
                <Pencil size={14} />
                Editar
              </button>
            </div>
          ))}
      </div>
      {editing && (
        <UserTicketNameDialog
          token={token}
          organizationId={organizationId}
          user={editing}
          onClose={() => setEditing(undefined)}
          onDone={() => setVersion((current) => current + 1)}
        />
      )}
    </section>
  );
}
