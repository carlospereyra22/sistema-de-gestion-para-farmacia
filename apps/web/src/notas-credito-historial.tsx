import { useEffect, useState } from "react";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { FileText, Search, UserRound } from "lucide-react";
import { Pagination } from "./pagination";
import { ProductFilterSelect } from "./product-filter-select";
import { SelectorFecha } from "./selector-fecha";
import { SinRespuesta } from "./sin-respuesta";
import {
  listarNotasCredito,
  type FiltroNotasCredito,
  type NotaCreditoListada,
} from "./lib/api";
import {
  comprobanteNota,
  estadoNota,
  mercaderiaNota,
  resumenDevolucion,
} from "./lib/nota-credito";
import { EstadoDeFila } from "./estado-de-fila";
import { DetalleDeNota } from "./nota-credito-detalle";

const POR_PAGINA = 10;
const TONO_DE_FILA = {
  bien: "verde",
  atencion: "ambar",
  error: "rojo",
  neutro: "gris",
} as const;
const pesos = (minor: string) =>
  (Number(minor) / 100).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
  });
const fechaYHora = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { hourCycle: "h23" });

/**
 * Ventas → Historial → Notas de crédito (SISTEMA-110): las notas de la
 * sucursal, con los mismos filtros, tabla y paginación que el historial de
 * ventas. Tocando una fila se ve el detalle, se imprime o se reenvía a ARCA.
 */
export function NotasCreditoHistorial({
  token,
  organizationId,
  branchId,
  clientes,
}: {
  token: string;
  organizationId: string;
  branchId: string;
  /** Opciones del filtro de cliente (ver `opcionesClientes`). */
  clientes: { value: string; label: string }[];
}) {
  const [filtro, setFiltro] = useEnPantalla<FiltroNotasCredito>(
    "notas-credito.filtro",
    {},
  );
  const [page, setPage] = useEnPantalla("notas-credito.pagina", 1);
  const [datos, setDatos] = useRecordado<{
    items: NotaCreditoListada[];
    total: number;
    /** Se pidió con algún filtro: lo dice el cartel hasta que llega lo nuevo. */
    conFiltros?: boolean;
  }>("notas-de-credito", branchId, filtro, page);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState<string>();
  const [recarga, setRecarga] = useState(0);
  const hayFiltros = Object.values(filtro).some(Boolean);
  const cambiar = (cambio: Partial<FiltroNotasCredito>) => {
    setFiltro((actual) => ({ ...actual, ...cambio }));
    setPage(1);
  };

  useEffect(() => {
    let activo = true;
    setCargando(true);
    void listarNotasCredito(token, organizationId, branchId, filtro, page)
      .then((valor) => {
        if (!activo) return;
        setDatos({
          ...valor,
          conFiltros: Object.values(filtro).some(Boolean),
        });
        setError("");
      })
      .catch((cause: unknown) => {
        if (activo)
          setError(
            cause instanceof Error
              ? cause.message
              : "No se pudieron cargar las notas de crédito.",
          );
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [token, organizationId, branchId, filtro, page, recarga, setDatos]);

  const notas = datos?.items ?? [];
  const total = datos?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / POR_PAGINA));
  const seleccionada = notas.find((nota) => nota.id === abierta);

  return (
    <>
      <section className="border bg-white p-4">
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <SelectorFecha
            label="Desde"
            value={filtro.from ?? ""}
            max={filtro.to || undefined}
            vacio="Cualquier fecha"
            onChange={(valor) => cambiar({ from: valor || undefined })}
          />
          <SelectorFecha
            label="Hasta"
            value={filtro.to ?? ""}
            min={filtro.from || undefined}
            vacio="Cualquier fecha"
            onChange={(valor) => cambiar({ to: valor || undefined })}
          />
          <ProductFilterSelect
            label="Cliente"
            icon={<UserRound size={18} />}
            value={filtro.customerId ?? ""}
            options={clientes}
            onChange={(valor) => cambiar({ customerId: valor || undefined })}
          />
          <ProductFilterSelect
            label="Tipo"
            icon={<FileText size={18} />}
            value={filtro.creditKind ?? ""}
            options={[
              { value: "", label: "Todas" },
              { value: "INTERNA", label: "Nota interna" },
              { value: "FACTURA", label: "Nota de crédito C" },
            ]}
            onChange={(valor) =>
              cambiar({
                creditKind: (valor ||
                  undefined) as FiltroNotasCredito["creditKind"],
              })
            }
          />
          <label className="text-xs font-medium text-slate-600">
            <span className="sr-only">Código de la nota o de la venta</span>
            <span className="flex h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-100">
              <Search size={16} aria-hidden className="text-teal-700" />
              <input
                type="search"
                aria-label="Buscar por código de la nota o de la venta"
                placeholder="Código de nota o venta"
                value={filtro.q ?? ""}
                maxLength={36}
                onChange={(event) =>
                  cambiar({ q: event.target.value.trim() || undefined })
                }
                className="min-w-0 flex-1 bg-transparent font-mono text-sm uppercase text-slate-800 outline-none placeholder:font-sans placeholder:normal-case placeholder:text-slate-400"
              />
            </span>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <p role="status">
            {datos
              ? `${total} nota${total === 1 ? "" : "s"} de crédito${datos.conFiltros ? " con estos filtros" : ""}`
              : " "}
          </p>
          {hayFiltros && (
            <button
              type="button"
              onClick={() => {
                setFiltro({});
                setPage(1);
              }}
              className="rounded-lg px-2 py-1 font-semibold text-teal-700 hover:bg-teal-50"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      )}

      <section className="overflow-hidden border bg-white">
        <div aria-busy={cargando} className="overflow-x-auto">
          <table className="w-full min-w-210 text-left text-sm">
            <thead className="bg-niebla-973 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Nota</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Venta</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Mercadería</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Devolución</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notas.map((nota) => {
                const comprobante = comprobanteNota(nota);
                const estado = estadoNota(nota);
                const mercaderia = mercaderiaNota(nota);
                return (
                  <tr
                    key={nota.id}
                    onClick={() => setAbierta(nota.id)}
                    className={`cursor-pointer hover:bg-slate-50 ${abierta === nota.id ? "bg-marca-970" : ""}`}
                  >
                    <td className="px-4 py-3 text-xs">
                      <button
                        type="button"
                        aria-label={`Ver la nota ${comprobante.codigo}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setAbierta(nota.id);
                        }}
                        className="text-left"
                      >
                        {comprobante.texto === "Nota interna" ? (
                          <span className="font-semibold text-slate-700">
                            Nota interna{" "}
                            <span className="font-mono">
                              {comprobante.codigo}
                            </span>
                          </span>
                        ) : (
                          <>
                            <span className="font-semibold text-slate-700">
                              {comprobante.texto}
                            </span>
                            <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                              {comprobante.codigo}
                              {comprobante.prueba ? " · prueba" : ""}
                            </span>
                          </>
                        )}
                      </button>
                    </td>
                    <td className="px-4 py-3">{fechaYHora(nota.createdAt)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {nota.sale.id.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="px-4 py-3">
                      {nota.sale.customerName ?? "Público general"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="block">
                        {mercaderia.unidades} unidad
                        {mercaderia.unidades === 1 ? "" : "es"}
                      </span>
                      <span className="text-xs text-slate-500">
                        {mercaderia.texto}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {pesos(nota.totalMinor)}
                    </td>
                    <td className="px-4 py-3">{resumenDevolucion(nota)}</td>
                    <td className="px-4 py-3">
                      <EstadoDeFila
                        tono={TONO_DE_FILA[estado.tono]}
                        icono={
                          estado.tono === "neutro" ? (
                            <FileText size={16} />
                          ) : undefined
                        }
                      >
                        {estado.texto}
                      </EstadoDeFila>
                    </td>
                  </tr>
                );
              })}
              {!notas.length && (datos || !cargando) ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-slate-500"
                  >
                    {!datos ? (
                      <SinRespuesta
                        onReintentar={() => setRecarga((n) => n + 1)}
                      />
                    ) : datos.conFiltros ? (
                      "No hay notas de crédito para estos filtros."
                    ) : (
                      "Todavía no hay notas de crédito. Se hacen desde el detalle de una venta."
                    )}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      <Pagination
        sinDatos={!datos}
        total={total}
        currentPage={Math.min(page, totalPages)}
        totalPages={totalPages}
        noun={total === 1 ? "nota" : "notas"}
        label="Páginas de las notas de crédito"
        onChange={setPage}
      />
      {seleccionada && (
        <DetalleDeNota
          token={token}
          organizationId={organizationId}
          branchId={branchId}
          nota={seleccionada}
          onClose={() => setAbierta(undefined)}
          onCambio={() => setRecarga((n) => n + 1)}
        />
      )}
    </>
  );
}
