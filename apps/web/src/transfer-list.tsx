import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronDown,
  PackageCheck,
  Plus,
  Truck,
} from "lucide-react";
import { Fragment, useMemo, useRef } from "react";

import { Boton } from "./boton";
import { StatusLabel, type StatusTone } from "./data-table";
import { Espera } from "./espera";
import type { BranchListItem, CatalogProduct, Transfer } from "./lib/api";
import { botonTexto } from "./lib/botones";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaYHora } from "./lib/finanzas";
import {
  accionesDe,
  conQuien,
  enOrden,
  enUnidades,
  sinTerminar,
  loQueFalta,
  productosDistintos,
  productoYLote,
  sinTerminarPrimero,
  unidadesEnviadas,
} from "./lib/transferencias-entre-empresas";
import { usePage } from "./lib/use-page";
import { Pagination } from "./pagination";
import { SinRespuesta } from "./sin-respuesta";

/** Transferencias por página: cada una es una fila compacta. */
export const TRANSFERENCIAS_POR_PAGINA = 8;

const ESTADOS: Record<
  Transfer["status"],
  { nombre: string; tono: StatusTone }
> = {
  DRAFT: { nombre: "Borrador", tono: "muted" },
  PREPARED: { nombre: "Preparada", tono: "warning" },
  IN_TRANSIT: { nombre: "En tránsito", tono: "info" },
  RECEIVED: { nombre: "Recibida", tono: "ok" },
  CANCELLED: { nombre: "Cancelada", tono: "muted" },
};

/** Con lugar, columnas; si no, cada transferencia es una tarjeta. */
const COLUMNAS =
  "@4xl:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.4fr)_10.5rem_13rem_2rem] @4xl:gap-x-5";

export function TransferList({
  transfers,
  estado = "leidas",
  onReintentar,
  branchId,
  branches,
  products,
  busyId,
  onAdvance,
  onCancel,
  onNueva,
  enArmado = 0,
}: {
  transfers: Transfer[];
  /** Sin respuesta todavía (o con un error) no se dice que no hay. */
  estado?: "esperando" | "falla" | "leidas";
  onReintentar?: () => void;
  branchId: string;
  branches: BranchListItem[];
  /** Sólo para lo hecho sin conexión: el servidor ya manda el nombre. */
  products: CatalogProduct[];
  busyId: string | null;
  onAdvance: (transfer: Transfer) => void;
  /** Quien envía la cancela mientras no se recibió (SISTEMA-203). */
  onCancel?: (transfer: Transfer) => void;
  /** Sin él no se arman nuevas (el módulo está apagado). */
  onNueva?: () => void;
  /** Productos de la que quedó a medio armar. */
  enArmado?: number;
}) {
  const branchNames = new Map(
    branches.map((branch) => [branch.id, branch.name]),
  );
  // Casi siempre no hace falta ninguno: no se recorre el catálogo en cada dibujo.
  const productNames = useMemo(() => {
    const faltan = new Set(
      transfers.flatMap(({ items }) =>
        items.flatMap(({ productId, productName }) =>
          productName ? [] : [productId],
        ),
      ),
    );
    return new Map(
      faltan.size
        ? products.flatMap(({ id, name }) =>
            faltan.has(id) ? [[id, name] as const] : [],
          )
        : [],
    );
  }, [transfers, products]);
  const ordenadas = useMemo(() => sinTerminarPrimero(transfers), [transfers]);
  const { current, totalPages, setPage, visible } = usePage(
    ordenadas,
    TRANSFERENCIAS_POR_PAGINA,
    "transferencias.pagina",
  );
  const lista = useRef<HTMLElement>(null);
  // Productos desplegados (por transferencia): plegados para que la lista
  // sea corta y el paginador quede a la vista.
  const [abiertas, setAbiertas] = useEnPantalla<string[]>(
    "transferencias.abiertas",
    [],
  );
  const alternar = (id: string) =>
    setAbiertas((actuales) =>
      actuales.includes(id)
        ? actuales.filter((actual) => actual !== id)
        : [...actuales, id],
    );
  const cambiarPagina = (pagina: number) => {
    setPage(pagina);
    // Al pasar de página se vuelve al comienzo de la lista.
    lista.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const nombreDelProducto = (item: Transfer["items"][number]) =>
    item.productName ??
    productNames.get(item.productId) ??
    "Producto del catálogo";
  // Los títulos sólo separan: sin nada pendiente, la lista va sola.
  const conTitulos = ordenadas.some(sinTerminar);

  return (
    <section
      ref={lista}
      className="@container flex min-h-[260px] flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-center gap-3 px-5 py-4 max-sm:px-4">
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="text-base font-semibold text-slate-800">
            Envíos y recepciones
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Tocá una para ver todo lo que lleva.
          </p>
        </div>
        {onNueva ? (
          <Boton
            variante="primario"
            icono={<Plus size={15} />}
            onClick={onNueva}
            className="max-sm:w-full"
          >
            {enArmado
              ? `Seguir armando · ${enArmado} ${enArmado === 1 ? "producto" : "productos"}`
              : "Nueva transferencia"}
          </Boton>
        ) : null}
      </header>
      {transfers.length ? (
        <>
          <div
            aria-hidden
            className={`hidden border-y border-slate-200 bg-niebla-973 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 @4xl:grid ${COLUMNAS}`}
          >
            <span>Fecha</span>
            <span>Con quién</span>
            <span>Qué lleva</span>
            <span>Estado</span>
          </div>
          <div className="divide-y divide-slate-100 border-t border-slate-100 @4xl:border-t-0">
            {visible.map((transfer, indice) => {
              const { nombre, tono } = ESTADOS[transfer.status];
              const acciones = accionesDe(transfer, branchId);
              const action = acciones.avanzar;
              const cancelar = acciones.cancelar && onCancel;
              const { sale, ...otra } = conQuien(transfer, branchId, (id) =>
                branchNames.get(id),
              );
              const falta = loQueFalta(transfer, sale);
              const abierta = abiertas.includes(transfer.id);
              const pendiente = sinTerminar(transfer);
              const primera = visible[indice - 1];
              const [primero] = enOrden(transfer, nombreDelProducto);
              const otros = productosDistintos(transfer) - 1;
              return (
                <Fragment key={transfer.id}>
                  {conTitulos &&
                  (!primera || sinTerminar(primera) !== pendiente) ? (
                    <h3 className="bg-slate-50 px-5 py-2 text-sm font-semibold text-slate-600 max-sm:px-4">
                      {pendiente ? "Sin terminar" : "Terminadas"}
                    </h3>
                  ) : null}
                  <article className="px-5 py-3 transition-colors hover:bg-slate-50/70 max-sm:px-4">
                    {/* Clic en cualquier parte de la fila despliega los
                        productos; con teclado, la flecha hace lo mismo. */}
                    <div
                      onClick={() => alternar(transfer.id)}
                      className={`grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 text-sm ${COLUMNAS}`}
                    >
                      <time
                        dateTime={transfer.createdAt}
                        className="order-5 text-right tabular-nums text-slate-500 @4xl:order-none @4xl:text-left"
                      >
                        {new Date(transfer.createdAt).toLocaleDateString(
                          "es-AR",
                          { day: "2-digit", month: "2-digit", year: "numeric" },
                        )}
                      </time>
                      <div className="order-1 flex min-w-0 items-center gap-3 @4xl:order-none">
                        <span
                          className={`grid size-9 shrink-0 place-items-center rounded-lg ${sale ? "bg-slate-100 text-slate-600" : "bg-marca-970 text-marca-535"}`}
                        >
                          {sale ? (
                            <ArrowUpRight size={18} aria-hidden />
                          ) : (
                            <ArrowDownLeft size={18} aria-hidden />
                          )}
                        </span>
                        <p className="min-w-0 break-words">
                          <span className="text-slate-500">
                            {sale ? "Para " : "De "}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {otra.nombre}
                          </span>
                          {otra.sucursal ? (
                            <span className="block text-slate-500">
                              {otra.sucursal}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <p className="order-3 col-span-2 min-w-0 @4xl:order-none @4xl:col-span-1">
                        <span className="block truncate text-slate-700">
                          {primero
                            ? nombreDelProducto(primero)
                            : "Sin productos"}
                        </span>
                        <span className="block text-slate-500">
                          {otros > 0 ? `y ${otros} más · ` : ""}
                          {enUnidades(unidadesEnviadas(transfer))}
                        </span>
                      </p>
                      <div className="order-4 min-w-0 @4xl:order-none">
                        <StatusLabel tone={tono} large>
                          {nombre}
                        </StatusLabel>
                        {transfer.porEnviar ? (
                          <span className="block text-amber-700">
                            Por enviar
                          </span>
                        ) : falta ? (
                          <span className="block text-slate-500">{falta}</span>
                        ) : null}
                      </div>
                      <div
                        className={`order-6 col-span-2 flex items-center gap-2 @4xl:order-none @4xl:col-span-1 @4xl:justify-end ${action || cancelar ? "" : "@max-4xl:hidden"}`}
                      >
                        {cancelar ? (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            aria-label={`Cancelar la transferencia a ${otra.nombre}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              cancelar(transfer);
                            }}
                            className={`${botonTexto} h-10 hover:bg-rose-50 hover:text-rose-700`}
                          >
                            <span className="text-sm">Cancelar</span>
                          </button>
                        ) : null}
                        {action ? (
                          <Boton
                            variante="suave"
                            icono={
                              action === "Recibir" ? (
                                <PackageCheck size={15} />
                              ) : (
                                <Truck size={15} />
                              )
                            }
                            disabled={busyId !== null}
                            onClick={(event) => {
                              event.stopPropagation();
                              onAdvance(transfer);
                            }}
                            className="@max-4xl:order-first @max-4xl:flex-1"
                          >
                            {busyId === transfer.id ? "Procesando…" : action}
                          </Boton>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        aria-expanded={abierta}
                        aria-controls={`productos-${transfer.id}`}
                        aria-label={`${abierta ? "Ocultar" : "Ver"} los productos de la transferencia ${sale ? "para" : "de"} ${otra.nombre}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          alternar(transfer.id);
                        }}
                        className="order-2 grid size-8 place-items-center justify-self-end rounded-lg text-slate-400 hover:bg-slate-100 hover:text-teal-700 @4xl:order-none"
                      >
                        <ChevronDown
                          size={17}
                          aria-hidden
                          className={`transition-transform ${abierta ? "rotate-180" : ""}`}
                        />
                      </button>
                    </div>
                    {abierta && (
                      <DetalleDeTransferencia
                        transfer={transfer}
                        nombreDelProducto={nombreDelProducto}
                      />
                    )}
                  </article>
                </Fragment>
              );
            })}
          </div>
        </>
      ) : estado !== "leidas" ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center text-sm text-slate-500">
          {estado === "falla" ? (
            <SinRespuesta onReintentar={onReintentar} />
          ) : (
            <Espera>Consultando transferencias…</Espera>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <ArrowLeftRight size={22} aria-hidden />
          </span>
          <p className="mt-4 text-sm font-semibold text-slate-800">
            Aún no hay transferencias
          </p>
          <p className="mt-1 max-w-xs text-sm leading-5 text-slate-500">
            Prepará una transferencia para enviar productos a otra sucursal o a
            otra de tus empresas.
          </p>
        </div>
      )}
      {transfers.length > TRANSFERENCIAS_POR_PAGINA && (
        <div className="mt-auto">
          <Pagination
            integrated
            total={transfers.length}
            currentPage={current}
            totalPages={totalPages}
            noun="transferencias"
            label="Páginas de transferencias"
            pageSize={TRANSFERENCIAS_POR_PAGINA}
            onChange={cambiarPagina}
          />
        </div>
      )}
    </section>
  );
}

/** Todo lo que lleva, de qué lote y qué le fue pasando. */
function DetalleDeTransferencia({
  transfer,
  nombreDelProducto,
}: {
  transfer: Transfer;
  nombreDelProducto: (item: Transfer["items"][number]) => string;
}) {
  const pasos = [
    { texto: "Se preparó", cuando: transfer.createdAt },
    { texto: "Salió", cuando: transfer.dispatchedAt },
    { texto: "Se recibió", cuando: transfer.receivedAt },
    { texto: "Se canceló", cuando: transfer.cancelledAt },
  ].flatMap(({ texto, cuando }) =>
    cuando ? [`${texto} el ${fechaYHora(cuando)}`] : [],
  );
  const notas = [
    transfer.comprobante ? `Remito o factura: ${transfer.comprobante}` : "",
    transfer.cancelReason ? `Motivo: ${transfer.cancelReason}` : "",
  ].filter(Boolean);
  return (
    <div id={`productos-${transfer.id}`} className="mt-3 @4xl:pl-30">
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
        {enOrden(transfer, nombreDelProducto).map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm"
          >
            <span className="min-w-0 break-words text-slate-700">
              {productoYLote({
                ...item,
                productName: nombreDelProducto(item),
              })}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-800">
              {item.quantity} un.
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        {[...pasos, ...notas].join(" · ")}
      </p>
    </div>
  );
}
