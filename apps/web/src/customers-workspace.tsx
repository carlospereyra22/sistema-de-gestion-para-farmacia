import { useMemoriaDePantallas } from "./lib/memoria-de-pantallas";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, Plus, Pencil, Trash2, RotateCcw, Users } from "lucide-react";
import {
  getParties,
  getNombresDeListas,
  setCustomerActive,
  type CatalogProduct,
  type CustomerBilling,
  type Party,
  type PriceList,
} from "./lib/api";
import { Pagination } from "./pagination";
import { StatusToast } from "./status-toast";
import { alGuardarParte, avisarParteGuardada } from "./lib/asistente-gestion";
import { CatalogItemDialog } from "./catalog-item-dialog";
import { CustomerEditor } from "./customer-editor";
import type { OpticaEnLaFicha } from "./optica-del-cliente";
import { FichaClienteVista } from "./ficha-cliente";
import { useModulo } from "./lib/empresas";
import { SeguimientosWorkspace } from "./seguimientos-workspace";
import { ProductFilterSelect } from "./product-filter-select";
import { primary } from "./supplier-payables/dialog";

import { filterCustomers } from "./lib/customer-directory";
import { SinRespuesta } from "./sin-respuesta";
import { useEnPantalla } from "./lib/en-pantalla";
const rowAction =
  "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm text-slate-500 hover:bg-slate-100 hover:text-teal-700";
function State({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {active ? "Activo" : "Eliminado"}
    </span>
  );
}
function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-base font-semibold text-teal-700"
    >
      {name.trim().slice(0, 1).toLocaleUpperCase("es") || "C"}
    </span>
  );
}

export function CustomersWorkspace({
  token,
  organizationId,
  branchId,
  puntos,
  products,
  altaDelAsistente,
  onAltaDelAsistenteUsada,
  onVerMascota,
  optica,
}: {
  token: string;
  organizationId: string;
  /** Sin conexión, las altas quedan en la PC a nombre de esta sucursal. */
  branchId?: string;
  /** Con el módulo Puntos de clientes (SISTEMA-129): la ficha los muestra. */
  puntos?: { puedeAjustar: boolean };
  /** Catálogo, para elegir el producto de un seguimiento (SISTEMA-163). */
  products?: CatalogProduct[];
  /** Cliente que armó el asistente (SISTEMA-135): abre el alta con esos datos. */
  altaDelAsistente?: {
    nombre: string;
    facturacion: Partial<CustomerBilling>;
    /** Un cambio de datos: abre la ficha de ese cliente con los cambios. */
    customerId?: string;
  };
  onAltaDelAsistenteUsada?: () => void;
  /** Abre la ficha de una mascota (SISTEMA-202); sólo en una veterinaria. */
  onVerMascota?: (id: string) => void;
  /** Con recetas y trabajos (una óptica, SISTEMA-206). */
  optica?: OpticaEnLaFicha;
}) {
  const memoria = useMemoriaDePantallas();
  const pedido = useRef(0);
  const [items, setItems] = useState<Party[]>(memoria?.clientes ?? []),
    [lists, setLists] = useState<PriceList[]>(memoria?.listasClientes ?? []),
    [loading, setLoading] = useState(!memoria?.clientes),
    [error, setError] = useState("");
  const [query, setQuery] = useEnPantalla("clientes.buscar", ""),
    [listFilter, setListFilter] = useEnPantalla("clientes.lista", "all"),
    [archived, setArchived] = useEnPantalla("clientes.archivados", false),
    [page, setPage] = useEnPantalla("clientes.pagina", 1),
    [selectedId, setSelectedId] = useState<string>();
  // Pestaña Seguimientos (SISTEMA-163); desde la ficha, filtrada por el cliente.
  const conSeguimientos = useModulo("SEGUIMIENTOS");
  const [pestana, setPestana] = useEnPantalla<"clientes" | "seguimientos">(
      "clientes.pestana",
      "clientes",
    ),
    [seguimientosDe, setSeguimientosDe] = useState<{
      id: string;
      name: string;
    }>();
  const limpiarSeguimientosDe = useCallback(
    () => setSeguimientosDe(undefined),
    [],
  );
  const [editor, setEditor] = useState<{
      customer?: Party;
      inicial?: { nombre: string; facturacion: Partial<CustomerBilling> };
    }>(),
    [deleting, setDeleting] = useState<Party>(),
    [restoring, setRestoring] = useState(false);
  const [notice, setNotice] = useState<{ message: string; id: number }>();
  const sequence = useRef(0),
    restoreGate = useRef(false);
  const notify = (message: string) =>
    setNotice({ message, id: ++sequence.current });
  // Recargar sin vaciar ni mostrar «cargando» (nada titila).
  const load = async (silencioso = false) => {
    const turno = ++pedido.current;
    if (!silencioso && !memoria?.clientes) setLoading(true);
    setError("");
    try {
      const [customers, priceLists] = await Promise.all([
        getParties(token, organizationId, "customers"),
        getNombresDeListas(token, organizationId).catch(() => []),
      ]);
      if (pedido.current !== turno) return;
      if (memoria) {
        memoria.clientes = customers;
        memoria.listasClientes = priceLists;
      }
      setItems(customers);
      setLists(priceLists);
    } catch (e) {
      if (pedido.current !== turno) return;
      setError(e instanceof Error ? e.message : "No se pudo cargar Clientes.");
    } finally {
      if (pedido.current === turno) setLoading(false);
    }
  };
  useEffect(() => {
    const secuencia = pedido;
    void load();
    return () => {
      secuencia.current++;
    };
  }, [token, organizationId, memoria]); // eslint-disable-line react-hooks/exhaustive-deps
  // El asistente creó o cambió un cliente (SISTEMA-135): la lista se pone al día.
  useEffect(
    () =>
      alGuardarParte(({ que, desde }) => {
        if (que === "clientes" && desde === "asistente") void load(true);
      }),
    [token, organizationId], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Desde el asistente: el alta (o la ficha) abre con los datos que dio.
  useEffect(() => {
    if (!altaDelAsistente) return;
    if (altaDelAsistente.customerId) {
      // Espera a tener la lista para abrir la ficha del cliente.
      const customer = items.find((c) => c.id === altaDelAsistente.customerId);
      if (!customer) return;
      setEditor({ customer, inicial: altaDelAsistente });
    } else setEditor({ inicial: altaDelAsistente });
    onAltaDelAsistenteUsada?.();
  }, [altaDelAsistente, onAltaDelAsistenteUsada, items]);
  const general = lists.find((p) => p.name === "Precio general");
  const generalId = general?.id;
  const filtered = useMemo(
    () => filterCustomers(items, query, listFilter, archived, generalId),
    [items, query, listFilter, archived, generalId],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, pages);
  // La ficha del cliente es una pantalla propia (SISTEMA-163).
  const selected = items.find((c) => c.id === selectedId);
  const sideColumn = "";
  const listName = (c: Party) =>
    !c.priceListId
      ? "Precio general"
      : (lists.find((p) => p.id === c.priceListId)?.name ?? "Lista asignada");
  const volverAlListado = useCallback(() => setSelectedId(undefined), []);
  const restore = async (c: Party) => {
    if (restoreGate.current) return;
    restoreGate.current = true;
    setRestoring(true);
    try {
      await setCustomerActive(token, organizationId, c.id, true);
      notify("Cliente restaurado.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo restaurar.");
    } finally {
      restoreGate.current = false;
      setRestoring(false);
    }
  };
  const dialogos = (
    <>
      {editor && (
        <CustomerEditor
          key={`editor:${editor.customer?.id ?? "nuevo"}`}
          customer={editor.customer}
          initialName={editor.inicial?.nombre}
          initialBilling={editor.inicial?.facturacion}
          customers={items}
          priceLists={lists}
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          onClose={() => setEditor(undefined)}
          onSaved={() => {
            // Lo abrió el asistente: la charla lo da por hecho.
            if (editor.inicial)
              avisarParteGuardada({ que: "clientes", desde: "pantalla" });
            setEditor(undefined);
            notify("Cliente guardado.");
            void load();
          }}
        />
      )}
      {notice && (
        <StatusToast
          key={notice.id}
          message={notice.message}
          onClose={() => setNotice(undefined)}
        />
      )}
    </>
  );
  if (selected)
    return (
      <div className="flex min-h-[calc(100dvh-120px)] flex-col gap-4">
        <FichaClienteVista
          key={selected.id}
          token={token}
          organizationId={organizationId}
          cliente={selected}
          listaDePrecios={listName(selected)}
          {...(puntos ? { puntos } : {})}
          onVolver={volverAlListado}
          onEditar={() => setEditor({ customer: selected })}
          onAviso={notify}
          {...(products ? { productos: products } : {})}
          {...(onVerMascota ? { onVerMascota } : {})}
          {...(optica ? { optica } : {})}
          {...(conSeguimientos
            ? {
                onVerSeguimientos: () => {
                  setSeguimientosDe({ id: selected.id, name: selected.name });
                  setPestana("seguimientos");
                  setSelectedId(undefined);
                },
              }
            : {})}
        />
        {dialogos}
      </div>
    );
  // Seguimientos es un módulo: apagado, Clientes no lleva pestañas (SISTEMA-178).
  const pestanas = conSeguimientos && (
    <div
      role="tablist"
      aria-label="Clientes y seguimientos"
      className="flex flex-wrap gap-4 border-b border-slate-200"
    >
      {(
        [
          ["clientes", "Clientes"],
          ["seguimientos", "Seguimientos"],
        ] as const
      ).map(([clave, texto]) => (
        <button
          key={clave}
          type="button"
          role="tab"
          aria-selected={pestana === clave}
          onClick={() => setPestana(clave)}
          className={`border-b-2 px-1 pb-3 text-sm ${pestana === clave ? "border-teal-600 font-semibold text-teal-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}
        >
          {texto}
        </button>
      ))}
    </div>
  );
  if (conSeguimientos && pestana === "seguimientos")
    return (
      <div className="flex min-h-[calc(100dvh-120px)] flex-col gap-4">
        {pestanas}
        <SeguimientosWorkspace
          token={token}
          organizationId={organizationId}
          productos={products ?? []}
          clientes={items}
          clienteInicial={seguimientosDe}
          onClienteUsado={limpiarSeguimientosDe}
        />
        {dialogos}
      </div>
    );
  return (
    <div className="flex min-h-[calc(100dvh-120px)] flex-col gap-4">
      {pestanas}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <label className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input
            aria-label="Buscar clientes"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-base outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
            placeholder="Buscar por nombre, documento o ficha…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
              setSelectedId(undefined);
            }}
          />
        </label>
        <div className="min-w-[210px]">
          <ProductFilterSelect
            compact
            label="Filtrar por lista de precios"
            icon={null}
            value={listFilter}
            onChange={(value) => {
              setListFilter(value);
              setPage(1);
              setSelectedId(undefined);
            }}
            options={[
              { value: "all", label: "Todas las listas de precios" },
              { value: "general", label: "Precio general" },
              ...lists
                .filter((p) => p.name !== "Precio general")
                .map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
        </div>
        <label className="flex items-center gap-2 whitespace-nowrap text-sm text-slate-500">
          <input
            type="checkbox"
            className="accent-teal-700"
            checked={archived}
            onChange={(e) => {
              setArchived(e.target.checked);
              setPage(1);
              setSelectedId(undefined);
            }}
          />
          Mostrar eliminados
        </label>
        <button className={`${primary} ml-auto`} onClick={() => setEditor({})}>
          <Plus size={17} />
          Nuevo cliente
        </button>
      </div>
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
      <div
        className={`grid flex-1 items-stretch gap-4 ${selected ? "xl:grid-cols-[minmax(0,1fr)_340px]" : "grid-cols-1"}`}
      >
        <section className="flex min-h-[calc(100dvh-200px)] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex-1 overflow-x-auto">
            <table
              className={`w-full text-left text-base ${selected ? "2xl:min-w-[860px]" : "min-w-[860px]"}`}
              aria-label="Clientes"
            >
              <thead className="bg-slate-50/80 text-sm text-slate-500">
                <tr>
                  {[
                    "Cliente",
                    "Documento / Ficha",
                    "Contacto",
                    "Lista de precios",
                    "Estado",
                    "Acciones",
                  ].map((label) => (
                    <th
                      key={label}
                      className={`px-5 py-3 font-medium ${label === "Contacto" || label === "Estado" ? sideColumn : ""}`}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice((current - 1) * 10, current * 10).map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className={`cursor-pointer transition-colors ${selectedId === c.id ? "bg-teal-50/60 shadow-[inset_3px_0_0_var(--color-marca-600)]" : "hover:bg-slate-50/70"}`}
                  >
                    <td className="min-w-56 px-5 py-2.5">
                      <button
                        aria-label={`Abrir la ficha de ${c.name}`}
                        className="flex items-center gap-3 text-left font-semibold text-slate-800 hover:text-teal-700"
                        onClick={(evento) => {
                          evento.stopPropagation();
                          setSelectedId(c.id);
                        }}
                      >
                        <Avatar name={c.name} />
                        {c.name}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-sm text-slate-500">
                      <p>{c.billingTaxId || c.document || "Sin documento"}</p>
                      <p className="mt-0.5 text-sm text-slate-400">
                        Ficha {c.id.slice(0, 8)}
                      </p>
                    </td>
                    <td
                      className={`max-w-56 px-5 py-2.5 text-sm text-slate-500 ${sideColumn}`}
                    >
                      <p className="truncate">
                        {c.billingPhone || c.billingEmail || "—"}
                      </p>
                    </td>
                    <td className="px-5 py-2.5">
                      <span className="whitespace-nowrap rounded-md bg-slate-100 px-2.5 py-1 text-sm text-slate-600">
                        {listName(c)}
                      </span>
                    </td>
                    <td className={`px-5 py-2.5 ${sideColumn}`}>
                      <State active={c.active} />
                    </td>
                    <td
                      className="px-4 py-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex gap-1">
                        <button
                          className={rowAction}
                          aria-label={`Editar ${c.name}`}
                          onClick={() => setEditor({ customer: c })}
                        >
                          <Pencil size={16} />
                          Editar
                        </button>
                        {c.active ? (
                          <button
                            className={`${rowAction} hover:text-rose-600`}
                            aria-label={`Eliminar ${c.name}`}
                            onClick={() => setDeleting(c)}
                          >
                            <Trash2 size={16} />
                          </button>
                        ) : (
                          <button
                            disabled={restoring}
                            className={rowAction}
                            aria-label={`Restaurar ${c.name}`}
                            onClick={() => void restore(c)}
                          >
                            <RotateCcw size={16} />
                            Restaurar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Al recargar con la lista ya en pantalla (sesión renovada) se
                actualiza en silencio: sin "Cargando" que la haga titilar. */}
            {loading && !items.length ? (
              <p className="aparece-si-tarda p-12 text-center text-sm text-slate-400">
                Cargando clientes…
              </p>
            ) : (
              !filtered.length &&
              (error && !items.length ? (
                <div className="p-12 text-center">
                  <SinRespuesta onReintentar={() => void load()} />
                </div>
              ) : (
                <div className="p-12 text-center">
                  <Users size={28} className="mx-auto mb-3 text-teal-300" />
                  <p className="text-sm text-slate-500">
                    {items.length
                      ? "No hay clientes que coincidan con estos filtros."
                      : "Todavía no hay clientes cargados."}
                  </p>
                </div>
              ))
            )}
          </div>
          {(!loading || items.length > 0) && (
            <Pagination
              integrated
              sinDatos={Boolean(error) && !items.length}
              total={filtered.length}
              currentPage={current}
              totalPages={pages}
              noun="clientes"
              label="Páginas de clientes"
              onChange={(p) => {
                setPage(p);
                setSelectedId(undefined);
              }}
            />
          )}
        </section>
      </div>
      {dialogos}
      {deleting && (
        <CatalogItemDialog
          mode="delete"
          name={deleting.name}
          deleteDescription={`¿Eliminar a “${deleting.name}”? Sus ventas y movimientos históricos se conservan. Podés restaurarlo desde Mostrar eliminados.`}
          onClose={() => setDeleting(undefined)}
          onSave={async () => {
            await setCustomerActive(token, organizationId, deleting.id, false);
            setDeleting(undefined);
            setSelectedId(undefined);
            notify("Cliente eliminado del listado activo.");
            await load();
          }}
        />
      )}
    </div>
  );
}
