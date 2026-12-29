import { useMemoriaDePantallas } from "../lib/memoria-de-pantallas";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConectividad } from "../lib/conectividad";
import {
  CalendarDays,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Truck,
  WalletCards,
} from "lucide-react";
import { Pagination } from "../pagination";
import { ProductFilterSelect } from "../product-filter-select";
import { StatusToast } from "../status-toast";
import {
  ars,
  dateLabel,
  documentLabels,
  dueLabels,
  paymentLabels,
  getPayableDetail,
  opcionesDeInicio,
  primeraPaginaPagar,
  invalidarInicioPagar,
  type InicioPagar,
  getPayablePage,
  type CreditNote,
  type Invoice,
  type InvoicePage,
  type PayableOptions,
  type PayableScope,
} from "./api";
import { InvoiceEditor } from "./invoice-editor";
import { useCuentasParaPagar } from "./cuentas-para-pagar";
import { PaymentEditor } from "./payment-editor";
import { VoidPayment } from "./void-payment";
import { CreditNoteEditor } from "./credit-note-editor";
import { PayableDetail } from "./payable-detail";
import { VoidCreditNote } from "./void-credit-note";
import { Boton } from "../boton";
import { secondary, PayableDialog } from "./dialog";
import { suscribirBandeja } from "../lib/bandeja-ventas";
import type { DondeQuedo } from "../lib/api";
import {
  recordarRespuesta,
  ultimaRespuesta,
  useEnPantalla,
} from "../lib/en-pantalla";

/** Aviso de lo que quedó en la PC sin conexión (SISTEMA-73). */
const EN_LA_PC =
  "Guardado sin conexión: se envía solo cuando vuelva internet, con la hora en que lo hiciste.";

function PorEnviar() {
  return (
    <span className="ml-2 inline-flex whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
      Por enviar
    </span>
  );
}
const SIN_EMISION = "@max-[62rem]:hidden";
const dueFilters = [
  ["ALL", "Todos"],
  ["OVERDUE", "Vencidas"],
  ["TODAY", "Vencen hoy"],
  ["NEXT7", "Próximos 7 días"],
  ["NEXT30", "Próximos 30 días"],
  ["UNDATED", "Sin vencimiento"],
] as const;
function DueBadge({ status }: { status: string }) {
  return (
    <span
      data-signo="bien"
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-sm font-medium ${status === "OVERDUE" ? "bg-rose-50 text-rose-700" : status === "TODAY" ? "bg-amber-50 text-amber-700" : status === "SOON" ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-500"}`}
    >
      {dueLabels[status] ?? status}
    </span>
  );
}
// Lo último visto, por organización y sucursal (SISTEMA-127): la pantalla se
// desmonta al salir y, al volver, arrancaba vacía ("Consultando facturas…")
// y titilaba. Ahora muestra esto al instante y lo actualiza por detrás.
export function SupplierPayablesWorkspace({
  token,
  organizationId,
  branchId,
  branchName,
  userKey,
  initialPurchaseId,
  onInitialConsumed,
  initialInvoice,
  onInitialInvoiceConsumed,
  onPurchase,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  userKey: string;
  initialPurchaseId?: string;
  onInitialConsumed: () => void;
  /**
   * Deuda que se abre al llegar (SISTEMA-163): desde Compras, con su nota de
   * crédito; desde la ficha del proveedor, sólo el detalle.
   */
  initialInvoice?: { id: string; conNota: boolean };
  onInitialInvoiceConsumed?: () => void;
  onPurchase: (id: string) => void;
}) {
  const scope: PayableScope = { token, organizationId, branchId };
  const storageKey = `payable-invoice-draft:${userKey}:${organizationId}:${branchId}`;
  const memoria = useMemoriaDePantallas();
  const { enLinea } = useConectividad();
  const inicio = useMemo<InicioPagar>(
    () => memoria?.pagar ?? { pagina: {}, opciones: {} },
    [memoria],
  );
  const [options, setOptions] = useState<PayableOptions | undefined>(
      inicio.opciones.datos,
    ),
    [detail, setDetail] = useState<Invoice>();
  const [paying, setPaying] = useState<Invoice>(),
    [voiding, setVoiding] = useState<string>();
  // Notas de crédito (SISTEMA-163).
  const [notaEditor, setNotaEditor] = useState<{
    esperando?: boolean;
    llego?: CreditNote;
  }>();
  const [anulandoNota, setAnulandoNota] = useState<CreditNote>();
  const [paymentFilter, setPaymentFilter] = useEnPantalla("pagar.pago", "ALL");
  const paymentKey = (id: string) =>
    `supplier-payment:${userKey}:${organizationId}:${branchId}:${id}`;
  const [search, setSearch] = useEnPantalla("pagar.buscar", ""),
    [supplier, setSupplier] = useEnPantalla("pagar.proveedor", ""),
    [due, setDue] = useEnPantalla("pagar.vence", "ALL"),
    [page, setPage] = useEnPantalla("pagar.pagina", 1);
  const sinFiltros =
    !search &&
    !supplier &&
    due === "ALL" &&
    paymentFilter === "ALL" &&
    page === 1;
  // Con filtros o en otra página, al volver se ve lo último de eso mismo.
  const consulta = JSON.stringify([search, supplier, due, paymentFilter, page]);
  const [data, setData] = useState<InvoicePage | undefined>(() =>
    sinFiltros
      ? inicio.pagina.datos
      : ultimaRespuesta<InvoicePage>(memoria, "pagar", consulta),
  );
  const busquedaAnterior = useRef(search);
  const [revision, setRevision] = useState(0),
    [cargandoOpciones, setCargandoOpciones] = useState(true),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [errorOpciones, setErrorOpciones] = useState(""),
    [errorPagina, setErrorPagina] = useState(""),
    [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false),
    [related, setRelated] = useState<string>();
  const [hasDraft, setHasDraft] = useState(() =>
    Boolean(sessionStorage.getItem(storageKey)),
  );
  const refrescar = useCallback(() => {
    invalidarInicioPagar(inicio);
    setRevision((r) => r + 1);
  }, [inicio]);
  // Lo hecho sin conexión cambia la vista al guardarse o al enviarse.
  useEffect(() => suscribirBandeja(refrescar), [refrescar]);
  useEffect(() => {
    let vigente = true;
    setCargandoOpciones(true);
    void opcionesDeInicio({ token, organizationId, branchId }, inicio)
      .then((opciones) => {
        if (!vigente) return;
        setOptions(opciones);
        setErrorOpciones("");
      })
      .catch((e: unknown) => {
        if (vigente)
          setErrorOpciones(
            e instanceof Error
              ? e.message
              : "No se pudieron cargar los proveedores.",
          );
      })
      .finally(() => {
        if (vigente) setCargandoOpciones(false);
      });
    return () => {
      vigente = false;
    };
  }, [token, organizationId, branchId, revision, inicio, enLinea]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");
    setErrorPagina("");
    if (sinFiltros && inicio.pagina.datos) setData(inicio.pagina.datos);
    const cargar = async () => {
      const alcance = { token, organizationId, branchId };
      try {
        const result = await (sinFiltros
          ? primeraPaginaPagar(alcance, inicio)
          : getPayablePage(
              alcance,
              {
                search,
                supplierId: supplier,
                due,
                payment: paymentFilter,
                page,
              },
              signal,
            ));
        if (signal.aborted) return;
        if (!sinFiltros) recordarRespuesta(memoria, "pagar", consulta, result);
        setData(result);
      } catch (e) {
        if (!signal.aborted)
          setErrorPagina(
            e instanceof Error
              ? e.message
              : "No se pudieron consultar las facturas.",
          );
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    const escribiendo = search !== "" && busquedaAnterior.current !== search;
    busquedaAnterior.current = search;
    const timer = escribiendo
      ? window.setTimeout(() => void cargar(), 150)
      : undefined;
    if (!escribiendo) void cargar();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    token,
    organizationId,
    branchId,
    search,
    supplier,
    due,
    paymentFilter,
    page,
    revision,
    inicio,
    sinFiltros,
    memoria,
    consulta,
    enLinea,
  ]);
  useEffect(() => {
    if (initialPurchaseId && options) {
      if (options.canCreate) {
        setRelated(initialPurchaseId);
        setEditing(true);
      } else setError("No tenés permiso para registrar facturas.");
      onInitialConsumed();
    }
  }, [initialPurchaseId, options, onInitialConsumed]);
  useEffect(() => {
    if (!initialInvoice || !options) return;
    onInitialInvoiceConsumed?.();
    void getPayableDetail(scope, initialInvoice.id)
      .then((leida) => {
        setDetail(leida);
        if (initialInvoice.conNota && options.canCreate) setNotaEditor({});
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "No se pudo abrir la deuda."),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al llegar
  }, [initialInvoice, options]);
  const openDetail = async (id: string) => {
    setError("");
    try {
      setDetail(await getPayableDetail(scope, id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo abrir la factura.");
    }
  };
  const closeEditor = () => {
    setEditing(false);
    setRelated(undefined);
    setHasDraft(Boolean(sessionStorage.getItem(storageKey)));
  };
  const openPayment = async (id: string) => {
    try {
      const invoice = await getPayableDetail(scope, id);
      setDetail(undefined);
      setPaying(invoice);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo consultar el saldo.",
      );
    }
  };
  const avisoError = error || errorPagina || errorOpciones;
  const verificando = loading || cargandoOpciones;
  // No espera la actualización del listado: al abrir el pago se consulta el
  // saldo de esa factura, y apagado un instante titilaba (SISTEMA-194).
  const puedePagar =
    !errorPagina && !errorOpciones && Boolean(options?.canPay && data?.canPay);
  // De antemano, para que la ventana de pago se abra completa.
  useCuentasParaPagar(scope, Boolean(options?.canPay));
  const toast = notice ? (
    <StatusToast message={notice} onClose={() => setNotice("")} />
  ) : null;
  return (
    <>
      {!detail && toast}
      <section className="purchases-table-panel @container flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* El título "Cuentas por pagar" ya está en la barra de arriba: acá
            sólo el saldo del listado. */}
        {/* Siempre ocupa su lugar: al llegar el saldo no baja la tabla. */}
        <header className="flex min-h-[57px] shrink-0 flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <p className="text-sm text-slate-500">
            Saldo del listado{" "}
            <strong
              data-signo="dato"
              className="ml-1 text-lg tabular-nums text-teal-800"
            >
              {data ? ars(data.totalMinor) : "—"}
            </strong>
            {data && BigInt(data.overdueMinor) > 0n && (
              <span className="inline-block whitespace-nowrap tabular-nums text-rose-600 sm:ml-3">
                Vencido {ars(data.overdueMinor)}
              </span>
            )}
          </p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Boton
              aria-label="Actualizar facturas"
              icono={<RefreshCw size={15} />}
              onClick={refrescar}
            >
              Actualizar
            </Boton>
            {/* Mientras se consultan los permisos el botón guarda su lugar
                (invisible): al aparecer no corre el resto. */}
            {(!options || options.canCreate) && (
              <Boton
                variante="primario"
                icono={<Plus size={15} />}
                disabled={!options}
                aria-hidden={!options}
                className={options ? "" : "invisible"}
                onClick={() => {
                  setRelated(undefined);
                  setEditing(true);
                }}
              >
                {hasDraft ? "Continuar borrador" : "Registrar deuda"}
              </Boton>
            )}
          </div>
        </header>
        {/* Los cuatro filtros en una fila, el buscador más ancho; en la tablet
            de a dos y en el celular uno abajo del otro (SISTEMA-191). */}
        <div className="grid shrink-0 items-center gap-2 border-b border-slate-100 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))]">
          <label className="relative block min-w-0">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-4 text-slate-400"
            />
            <input
              aria-label="Buscar facturas"
              className="h-12 w-full min-w-0 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-base shadow-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
              placeholder="Proveedor, número o referencia"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <ProductFilterSelect
            label="Proveedor"
            icon={<Truck size={18} />}
            value={supplier}
            options={[
              { value: "", label: "Todos" },
              ...(options?.suppliers.map((s) => ({
                value: s.id,
                label: s.name,
              })) ?? []),
            ]}
            onChange={(value) => {
              setSupplier(value);
              setPage(1);
            }}
          />
          <ProductFilterSelect
            label="Vencimiento"
            icon={<CalendarDays size={18} />}
            value={due}
            options={dueFilters.map(([value, label]) => ({ value, label }))}
            onChange={(value) => {
              setDue(value);
              setPage(1);
            }}
          />
          <ProductFilterSelect
            label="Estado"
            icon={<Tag size={18} />}
            value={paymentFilter}
            options={[
              { value: "ALL", label: "Todos" },
              { value: "OPEN", label: "Con saldo pendiente" },
              ...Object.entries(paymentLabels).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
            onChange={(value) => {
              setPaymentFilter(value);
              setPage(1);
            }}
          />
        </div>
        {avisoError && (
          <p
            role="alert"
            className="m-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
          >
            {avisoError}
          </p>
        )}
        <div
          data-posicion="cuentas-por-pagar"
          className="min-h-0 flex-1 overflow-auto"
          aria-busy={verificando}
        >
          {/* Sin desplazarse de costado (SISTEMA-191): con menos lugar la emisión
              pasa abajo del comprobante y, en el celular, cada deuda es una
              ficha. */}
          <table className="w-full text-left text-base @max-[46rem]:block">
            <thead className="sticky top-0 z-10 bg-slate-50 text-sm text-slate-500 @max-[46rem]:hidden">
              <tr>
                {[
                  "Proveedor / Comprobante",
                  "Emisión",
                  "Vencimiento",
                  "Importe / Saldo",
                  "Estado",
                  "Acciones",
                ].map((title) => (
                  <th
                    key={title}
                    className={`whitespace-nowrap px-5 py-3 font-medium @max-[62rem]:px-3 ${title === "Acciones" ? "w-px text-center" : title === "Emisión" ? SIN_EMISION : ""}`}
                  >
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="@max-[46rem]:block">
              {loading &&
                !data &&
                [0, 1].map((fila) => (
                  <tr
                    key={fila}
                    aria-hidden
                    className="h-[73px] border-t border-slate-100"
                  >
                    {Array.from({ length: 6 }, (_, columna) => (
                      <td key={columna} className="px-5">
                        <div className="h-3 rounded bg-slate-100" />
                      </td>
                    ))}
                  </tr>
                ))}
              {data?.items.map((invoice) => (
                <tr
                  key={invoice.id}
                  className="border-t border-slate-100 @max-[46rem]:grid @max-[46rem]:grid-cols-2 @max-[46rem]:py-2"
                >
                  <td className="px-5 py-2.5 @max-[62rem]:px-3 @max-[46rem]:col-span-2 @max-[46rem]:py-1.5">
                    <p className="font-semibold text-slate-800">
                      {invoice.supplierName}
                      {invoice.porEnviar && <PorEnviar />}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {invoice.documentNumber
                        ? documentLabels[invoice.documentType]
                        : invoice.reference || "Deuda sin comprobante"}{" "}
                      {invoice.pointOfSale ? `${invoice.pointOfSale}-` : ""}
                      {invoice.documentNumber}
                    </p>
                    <p className="mt-0.5 hidden text-sm text-slate-500 @max-[62rem]:block">
                      Emitida el {dateLabel(invoice.issuedOn)}
                    </p>
                  </td>
                  <td
                    className={`whitespace-nowrap px-5 py-2.5 text-sm text-slate-500 ${SIN_EMISION}`}
                  >
                    {dateLabel(invoice.issuedOn)}
                  </td>
                  <td className="px-5 py-2.5 @max-[62rem]:px-3 @max-[46rem]:py-1.5">
                    <p className="whitespace-nowrap text-sm">
                      <span className="hidden text-slate-500 @max-[46rem]:inline">
                        Vence:{" "}
                      </span>
                      {invoice.paymentStatus === "PAID"
                        ? "—"
                        : dateLabel(invoice.nextDueOn)}
                    </p>
                    {invoice.dues.length > 1 && (
                      <p className="mt-1 whitespace-nowrap text-sm text-slate-400">
                        {invoice.dues.length} vencimientos
                      </p>
                    )}
                  </td>
                  <td
                    data-signo="dato"
                    className="whitespace-nowrap px-5 py-2.5 font-medium text-teal-800 @max-[62rem]:px-3 @max-[46rem]:py-1.5 @max-[46rem]:text-right"
                  >
                    {ars(invoice.balanceMinor)}
                    {invoice.paidMinor !== "0" && (
                      <p className="mt-1 whitespace-normal text-sm font-normal text-slate-400">
                        Pagado {ars(invoice.paidMinor)} de{" "}
                        {ars(invoice.amountMinor)}
                      </p>
                    )}
                    {invoice.overdueMinor !== "0" &&
                      invoice.overdueMinor !== invoice.balanceMinor && (
                        <p className="mt-1 text-sm font-normal text-rose-600">
                          Vencido: {ars(invoice.overdueMinor)}
                        </p>
                      )}
                  </td>
                  <td className="px-5 py-2.5 @max-[62rem]:px-3 @max-[46rem]:col-span-2 @max-[46rem]:flex @max-[46rem]:items-center @max-[46rem]:gap-2 @max-[46rem]:py-1.5">
                    <p className="mb-1 whitespace-nowrap text-sm text-slate-500">
                      {paymentLabels[invoice.paymentStatus]}
                    </p>
                    <DueBadge status={invoice.dueStatus} />
                  </td>
                  <td className="px-5 py-2.5 text-right @max-[62rem]:px-3 @max-[46rem]:col-span-2 @max-[46rem]:py-1.5">
                    <div className="flex items-center justify-end gap-1 whitespace-nowrap @max-[46rem]:justify-start">
                      {options?.canPay &&
                        (invoice.balanceMinor !== "0" ||
                          sessionStorage.getItem(paymentKey(invoice.id))) && (
                          <button
                            type="button"
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-slate-100 px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-teal-500"
                            disabled={!puedePagar}
                            onClick={() => void openPayment(invoice.id)}
                          >
                            <WalletCards size={16} aria-hidden="true" />
                            {sessionStorage.getItem(paymentKey(invoice.id))
                              ? "Verificar pago"
                              : "Registrar pago"}
                          </button>
                        )}
                      <button
                        type="button"
                        className="inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-teal-500"
                        onClick={() => void openDetail(invoice.id)}
                      >
                        <Eye size={16} aria-hidden="true" />
                        Ver detalle
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && !data && (
            <p className="aparece-si-tarda sr-only">Consultando facturas…</p>
          )}
          {/* Sin facturas: el aviso queda mientras se vuelve a consultar,
              no desaparece y vuelve (SISTEMA-133). */}
          {data && !data.items.length && !avisoError && (
            <div className="flex flex-col items-center px-4 py-12 text-center">
              <FileText size={28} className="mb-3 text-teal-300" />
              <p className="text-base font-medium text-slate-700">
                No hay deudas para mostrar
              </p>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-400">
                {search || supplier || due !== "ALL"
                  ? "Probá cambiar los filtros."
                  : "Dejá pendiente de pago al recibir mercadería o registrá una deuda independiente desde aquí."}
              </p>
            </div>
          )}
        </div>
        <div className="shrink-0 border-t border-slate-100 px-3 py-2 text-center text-sm text-slate-400">
          Registro administrativo · Los pagos no envían dinero ni mueven Caja.
        </div>
        {data && (
          <Pagination
            integrated
            total={data.total}
            currentPage={data.page}
            totalPages={data.pages}
            noun="facturas"
            label="Páginas de facturas de proveedores"
            onChange={setPage}
          />
        )}
      </section>
      {editing && options && (
        <InvoiceEditor
          scope={scope}
          options={options}
          storageKey={storageKey}
          initialPurchaseId={related}
          onClose={closeEditor}
          onSaved={(id, donde: DondeQuedo) => {
            closeEditor();
            setNotice(
              donde === "PC"
                ? EN_LA_PC
                : "Factura registrada. No se modificó stock ni Caja.",
            );
            refrescar();
            void openDetail(id);
          }}
        />
      )}
      {paying && options && (
        <PaymentEditor
          key={paying.id}
          invoice={paying}
          scope={scope}
          today={options.today}
          storageKey={paymentKey(paying.id)}
          onClose={() => setPaying(undefined)}
          onSaved={(donde: DondeQuedo) => {
            setPaying(undefined);
            refrescar();
            setNotice(
              donde === "PC"
                ? EN_LA_PC
                : "Pago registrado. No se modificó Caja ni stock.",
            );
          }}
        />
      )}
      {detail && voiding && (
        <VoidPayment
          invoice={detail}
          paymentId={voiding}
          scope={scope}
          onClose={() => setVoiding(undefined)}
          onSaved={(donde: DondeQuedo) => {
            setVoiding(undefined);
            refrescar();
            if (donde === "PC") setNotice(EN_LA_PC);
            void openDetail(detail.id);
          }}
        />
      )}
      {detail && notaEditor && options ? (
        <CreditNoteEditor
          invoice={detail}
          scope={scope}
          today={options.today}
          esperando={notaEditor.esperando ?? false}
          {...(notaEditor.llego ? { llego: notaEditor.llego } : {})}
          onClose={() => setNotaEditor(undefined)}
          onSaved={(mensaje) => {
            setNotaEditor(undefined);
            setNotice(mensaje);
            refrescar();
            void openDetail(detail.id);
          }}
        />
      ) : null}
      {detail && anulandoNota ? (
        <VoidCreditNote
          invoice={detail}
          nota={anulandoNota}
          scope={scope}
          onClose={() => setAnulandoNota(undefined)}
          onSaved={() => {
            setAnulandoNota(undefined);
            setNotice("Nota de crédito anulada.");
            refrescar();
            void openDetail(detail.id);
          }}
        />
      ) : null}
      {detail && !voiding && !notaEditor && !anulandoNota && (
        <PayableDialog
          amplio
          title={
            detail.documentNumber
              ? `${documentLabels[detail.documentType]} ${detail.pointOfSale ? detail.pointOfSale + "-" : ""}${detail.documentNumber}`
              : "Detalle de deuda"
          }
          onClose={() => setDetail(undefined)}
        >
          {toast}
          <PayableDetail
            detail={detail}
            scope={scope}
            branchName={branchName}
            canPay={puedePagar}
            canManage={Boolean(options?.canCreate) && !detail.porEnviar}
            pagoGuardado={Boolean(
              sessionStorage.getItem(paymentKey(detail.id)),
            )}
            porEnviar={detail.porEnviar ? <PorEnviar /> : null}
            onPay={() => void openPayment(detail.id)}
            onVoidPayment={setVoiding}
            onCreditNote={(esperando) => setNotaEditor({ esperando })}
            onCreditNoteArrived={(llego) => setNotaEditor({ llego })}
            onVoidCreditNote={setAnulandoNota}
            onPurchase={() => {
              const id = detail.purchaseId!;
              setDetail(undefined);
              onPurchase(id);
            }}
          />
          <footer className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="text-sm text-slate-500">No modifica stock ni Caja.</p>
            <button
              type="button"
              className={secondary}
              onClick={() => setDetail(undefined)}
            >
              Cerrar
            </button>
          </footer>
        </PayableDialog>
      )}
    </>
  );
}
