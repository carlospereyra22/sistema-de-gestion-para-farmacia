import {
  ArrowLeftRight,
  ArrowRight,
  Ban,
  ChevronDown,
  CircleCheck,
  Clock3,
  Package,
  Plus,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useRef } from "react";

import { Boton } from "./boton";
import { Espera } from "./espera";
import type { BranchListItem, CatalogProduct, Transfer } from "./lib/api";
import { botonTexto } from "./lib/botones";
import { useEnPantalla } from "./lib/en-pantalla";
import { fechaYHora } from "./lib/finanzas";
import {
  accionesDe,
  enOrden,
  loQueFalta,
  productosDistintos,
  productoYLote,
  recorrido,
  sinTerminarPrimero,
  unidadesEnviadas,
} from "./lib/transferencias-entre-empresas";
import { usePage } from "./lib/use-page";
import { Pagination } from "./pagination";
import { SinRespuesta } from "./sin-respuesta";

/** Transferencias por página: cada una es una fila compacta. */
export const TRANSFERENCIAS_POR_PAGINA = 8;

const gris = "bg-slate-100 text-slate-600 ring-slate-200";
const ESTADOS: Record<
  Transfer["status"],
  { nombre: string; icono: LucideIcon; color: string }
> = {
  DRAFT: { nombre: "Borrador", icono: Clock3, color: gris },
  PREPARED: {
    nombre: "Preparada",
    icono: Package,
    color: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  IN_TRANSIT: {
    nombre: "En tránsito",
    icono: Truck,
    color: "bg-sky-50 text-sky-700 ring-sky-200",
  },
  RECEIVED: {
    nombre: "Recibida",
    icono: CircleCheck,
    color: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  CANCELLED: { nombre: "Cancelada", icono: Ban, color: gris },
};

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
  sinTerminar = 0,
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
  /** Abre la ventana para armar una (SISTEMA-209). */
  onNueva?: () => void;
  /** Productos de la que quedó a medio armar: se sigue con esa. */
  sinTerminar?: number;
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

  return (
    <section
      ref={lista}
      className="@container flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-4 max-sm:px-4">
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="text-base font-semibold text-slate-800">
            Transferencias
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Envíos y recepciones de esta sucursal
          </p>
        </div>
        {onNueva ? (
          <Boton
            variante="primario"
            icono={sinTerminar ? <ArrowRight size={15} /> : <Plus size={15} />}
            onClick={onNueva}
          >
            {sinTerminar
              ? `Seguir la que dejaste (${sinTerminar})`
              : "Nueva transferencia"}
          </Boton>
        ) : null}
      </header>
      {transfers.length ? (
        <div className="divide-y divide-slate-100">
          {visible.map((transfer) => {
            const { nombre, icono: Icono, color } = ESTADOS[transfer.status];
            const { avanzar, cancelar } = accionesDe(transfer, branchId);
            const { sale, origen, destino } = recorrido(
              transfer,
              branchId,
              (id) => branchNames.get(id),
            );
            const otra = sale ? `para ${destino}` : `de ${origen}`;
            // Con el botón al lado ya se sabe qué falta.
            const falta =
              transfer.porEnviar || avanzar ? "" : loQueFalta(transfer, sale);
            const abierta = abiertas.includes(transfer.id);
            const [primero] = enOrden(transfer, nombreDelProducto);
            const otros = productosDistintos(transfer) - 1;
            return (
              <article
                key={transfer.id}
                className="px-5 py-3 text-sm transition-colors hover:bg-slate-50/70 max-sm:px-4"
              >
                {/* Clic en cualquier parte de la fila despliega los productos;
                      con teclado, el resumen de la derecha hace lo mismo. */}
                <div
                  onClick={() => alternar(transfer.id)}
                  className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2"
                >
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-lg ${color}`}
                  >
                    <Icono size={17} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${color}`}
                      >
                        {nombre}
                      </span>
                      {transfer.porEnviar ? (
                        <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          Por enviar
                        </span>
                      ) : null}
                      <time
                        dateTime={transfer.createdAt}
                        className="text-slate-500"
                      >
                        {new Date(transfer.createdAt).toLocaleDateString(
                          "es-AR",
                        )}
                      </time>
                      {falta ? (
                        <span className="text-slate-500">· {falta}</span>
                      ) : null}
                    </div>
                    <p className="mt-1 break-words font-medium text-slate-800">
                      {origen}
                      <ArrowLeftRight
                        size={14}
                        aria-label="a"
                        className="mx-1.5 inline align-[-2px] text-teal-600"
                      />
                      {destino}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-expanded={abierta}
                    aria-controls={`productos-${transfer.id}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      alternar(transfer.id);
                    }}
                    className="flex min-w-0 items-center justify-end gap-1.5 rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-50 hover:text-teal-700 @max-2xl:order-1 @max-2xl:w-full @max-2xl:justify-between @max-2xl:bg-slate-50 @max-2xl:py-1.5 @2xl:max-w-[38%]"
                  >
                    <span className="min-w-0 truncate">
                      {primero ? nombreDelProducto(primero) : "Sin productos"}
                    </span>
                    <span className="shrink-0 @max-2xl:mr-auto">
                      {otros > 0 ? `y ${otros} más ` : ""}·{" "}
                      {unidadesEnviadas(transfer).toLocaleString("es-AR")} un.
                    </span>
                    <ChevronDown
                      size={15}
                      aria-hidden
                      className={`shrink-0 transition-transform ${abierta ? "rotate-180" : ""}`}
                    />
                  </button>
                  {avanzar || (cancelar && onCancel) ? (
                    <div className="flex shrink-0 items-center justify-end gap-1 @max-md:order-2 @max-md:w-full">
                      {cancelar && onCancel ? (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          aria-label={`Cancelar la transferencia ${otra}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onCancel(transfer);
                          }}
                          className={`${botonTexto} h-10 hover:bg-rose-50 hover:text-rose-700`}
                        >
                          <span className="text-sm">Cancelar</span>
                        </button>
                      ) : null}
                      {avanzar ? (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={(event) => {
                            event.stopPropagation();
                            onAdvance(transfer);
                          }}
                          className="h-9 shrink-0 rounded-lg border border-teal-200 bg-white px-3 text-sm font-semibold text-teal-700 shadow-sm transition hover:border-teal-300 hover:bg-teal-50 disabled:cursor-wait disabled:opacity-50 @max-md:order-first @max-md:h-10 @max-md:flex-1"
                        >
                          {busyId === transfer.id ? "Procesando…" : avanzar}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {abierta && (
                  <DetalleDeTransferencia
                    transfer={transfer}
                    nombreDelProducto={nombreDelProducto}
                  />
                )}
              </article>
            );
          })}
        </div>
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
            Tocá «Nueva transferencia» para enviar productos a otra sucursal o a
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
    <div id={`productos-${transfer.id}`} className="mt-3">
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
