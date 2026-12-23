import { useMemo, useEffect, useRef, useState } from "react";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import { Check, RotateCcw, Search, TrendingUp, Undo2 } from "lucide-react";
import { Boton } from "./boton";
import { ListPriceInput } from "./list-price-input";
import { Pagination } from "./pagination";
import { SinActualizarPanel } from "./sin-actualizar-panel";
import { StatusToast } from "./status-toast";
import {
  EVENTO_PRECIOS_REVISADOS,
  getPreciosParaRevisar,
  resolverRevisiones,
  type PrecioParaRevisar,
  type Revision,
} from "./lib/precios-revisar-api";
import {
  margenesDe,
  precioNuevo,
  revisionesDe,
  sinPrecioNuevo,
  textoAumento,
} from "./lib/revision-precios";
import { Espera } from "./espera";
import { SinRespuesta } from "./sin-respuesta";

const money = (value: string | null | undefined) =>
  value == null
    ? "Sin precio"
    : new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
      }).format(Number(value) / 100);
const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", {
    hourCycle: "h23",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const POR_PAGINA = 10;

const SIN_PRECIOS: PrecioParaRevisar[] = [];

/**
 * Precios para revisar (SISTEMA-161, traído de DRO-8 de la droguería): una
 * compra más cara de un producto cuyo precio no sigue al PVP no cambia el
 * precio solo. Por producto se mantiene el margen (el precio sube lo mismo
 * que el costo), se deja el precio (baja el margen) o se carga a mano.
 */
export function PreciosRevisarPanel({
  token,
  organizationId,
  onCambio,
}: {
  token: string;
  organizationId: string;
  /** Después de revisar: recargar listas y la cantidad pendiente. */
  onCambio: () => void;
}) {
  const [leidas, setFilas] = useRecordado<PrecioParaRevisar[]>(
    "precios-para-revisar",
  );
  const filas = leidas ?? SIN_PRECIOS;
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{
    mensaje: string;
    variante: "success" | "error";
  }>();
  const [query, setQuery] = useEnPantalla("revisar.buscar", "");
  const [page, setPage] = useEnPantalla("revisar.pagina", 1);
  const [seleccion, setSeleccion] = useEnPantalla<string[]>(
    "revisar.elegidos",
    [],
  );
  // Como conjunto (SISTEMA-175): con miles de precios, elegir todos se trababa.
  const enSeleccion = useMemo(() => new Set(seleccion), [seleccion]);
  const [montos, setMontos] = useEnPantalla<Record<string, string | null>>(
    "revisar.montos",
    {},
  );
  const [otrasListas, setOtrasListas] = useState(true);
  const [busy, setBusy] = useState(false);
  const enCurso = useRef(false);
  const cargar = async () => {
    setCargando(true);
    try {
      setFilas(await getPreciosParaRevisar(token, organizationId));
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudieron consultar los precios para revisar.",
      );
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => {
    void cargar();
  }, [token, organizationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibles = filas.filter((f) =>
    `${f.nombre} ${f.presentacion ?? ""}`
      .toLocaleLowerCase()
      .includes(query.toLocaleLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(visibles.length / POR_PAGINA));
  const currentPage = Math.min(page, pages);
  const rows = visibles.slice(
    (currentPage - 1) * POR_PAGINA,
    currentPage * POR_PAGINA,
  );
  const elegidos = seleccion.filter((id) => filas.some((f) => f.id === id));

  const enviar = async (items: Revision[]) => {
    if (enCurso.current) return;
    enCurso.current = true;
    setBusy(true);
    try {
      const resultado = await resolverRevisiones(token, organizationId, {
        requestId: crypto.randomUUID(),
        items,
        otrasListas,
      });
      const aplicados = items.filter((i) => i.accion !== "DEJAR").length;
      const listas = resultado.listas.length
        ? ` También cambió en ${resultado.listas.map((l) => l.nombre).join(", ")}.`
        : "";
      setToast({
        variante: "success",
        mensaje: aplicados
          ? `${aplicados === 1 ? "Precio actualizado" : `${aplicados} precios actualizados`}.${listas}`
          : `${items.length === 1 ? "El precio quedó" : `Los ${items.length} precios quedaron`} como estaba${items.length === 1 ? "" : "n"}.`,
      });
      setSeleccion([]);
      setMontos((actual) => {
        const siguiente = { ...actual };
        for (const i of items) delete siguiente[i.id];
        return siguiente;
      });
      await cargar();
      window.dispatchEvent(new Event(EVENTO_PRECIOS_REVISADOS));
      onCambio();
    } catch (cause) {
      setToast({
        variante: "error",
        mensaje:
          cause instanceof Error
            ? cause.message
            : "No se pudieron revisar los precios.",
      });
      await cargar();
    } finally {
      enCurso.current = false;
      setBusy(false);
    }
  };

  const aplicar = (ids: string[]) => {
    const faltan = sinPrecioNuevo(filas, ids, montos);
    if (faltan.length) {
      setToast({
        variante: "error",
        mensaje: `${faltan.map((f) => f.nombre).join(", ")} no ${faltan.length === 1 ? "tiene" : "tienen"} precio de venta: cargá el precio nuevo a mano.`,
      });
      return;
    }
    void enviar(revisionesDe(filas, ids, "APLICAR", montos));
  };
  const dejar = (ids: string[]) =>
    void enviar(revisionesDe(filas, ids, "DEJAR", montos));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative block min-w-64 flex-1">
          <span className="sr-only">Buscar producto para revisar</span>
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            aria-label="Buscar producto para revisar"
            className="h-12 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 text-sm"
            placeholder="Buscar producto"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="flex h-12 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={otrasListas}
            disabled={busy}
            onChange={(e) => setOtrasListas(e.target.checked)}
          />
          Mover también las otras listas que tienen el producto
        </label>
        <Boton
          alto="h-12"
          icono={
            <RotateCcw
              size={15}
              className={cargando ? "gira-si-tarda" : undefined}
            />
          }
          disabled={busy}
          onClick={() => void cargar()}
        >
          Actualizar
        </Boton>
      </div>
      {visibles.length > 0 && (
        <div
          role="region"
          aria-label="Acciones con los elegidos"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700"
        >
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label="Elegir los precios filtrados"
              checked={visibles.every((f) => enSeleccion.has(f.id))}
              onChange={(e) =>
                setSeleccion(e.target.checked ? visibles.map((f) => f.id) : [])
              }
            />
            {elegidos.length
              ? `${elegidos.length} ${elegidos.length === 1 ? "elegido" : "elegidos"}`
              : "Elegir todos"}
          </label>
          {elegidos.length > 0 && (
            <>
              <Boton
                variante="primario"
                icono={<Check size={15} />}
                disabled={busy}
                onClick={() => aplicar(elegidos)}
              >
                Mantener margen de los elegidos
              </Boton>
              <Boton
                icono={<Undo2 size={15} />}
                disabled={busy}
                onClick={() => dejar(elegidos)}
              >
                Dejar sus precios
              </Boton>
            </>
          )}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800"
        >
          {error}
        </p>
      )}
      {!rows.length && (
        <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {cargando && !leidas ? (
            <Espera>Consultando precios para revisar…</Espera>
          ) : !leidas ? (
            <SinRespuesta onReintentar={() => void cargar()} />
          ) : filas.length ? (
            "No hay precios para revisar con esta búsqueda."
          ) : (
            "No hay precios para revisar. Cuando una compra traiga un costo más alto de un producto que no toma el PVP, aparece acá."
          )}
        </p>
      )}
      <ul className="space-y-3">
        {rows.map((f) => {
          const nuevo = precioNuevo(f, montos);
          const aMano =
            !f.fraccionado &&
            montos[f.id] != null &&
            montos[f.id] !== f.propuestoMinor;
          const margen = margenesDe(f, nuevo);
          return (
            <li
              key={f.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                <label className="flex min-w-0 flex-[1_1_320px] items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1.5"
                    aria-label={`Elegir ${f.nombre}`}
                    checked={enSeleccion.has(f.id)}
                    onChange={(e) =>
                      setSeleccion((actual) =>
                        e.target.checked
                          ? [...actual, f.id]
                          : actual.filter((id) => id !== f.id),
                      )
                    }
                  />
                  <span className="min-w-0">
                    <span className="block text-base font-semibold text-slate-800">
                      {f.nombre}
                      {f.presentacion && (
                        <span className="font-normal text-slate-500">
                          {" "}
                          · {f.presentacion}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-slate-600">
                      <TrendingUp
                        size={15}
                        className="shrink-0 text-amber-600"
                      />
                      <span>
                        Subió el costo{" "}
                        <strong className="font-semibold text-amber-700">
                          {textoAumento(f.aumentoBps)}
                        </strong>
                      </span>
                      {f.anteriorMinor !== null && f.nuevoMinor !== null && (
                        <span className="whitespace-nowrap tabular-nums">
                          {money(f.anteriorMinor)} → {money(f.nuevoMinor)}
                        </span>
                      )}
                      <span className="text-slate-400">
                        {fecha(f.updatedAt)}
                      </span>
                    </span>
                    {margen.hoy !== null && (
                      <span className="mt-0.5 block text-sm text-slate-600">
                        Margen hoy {margen.hoy} %
                        {margen.siDeja !== null &&
                          ` · con el costo nuevo ${margen.siDeja} %`}
                      </span>
                    )}
                  </span>
                </label>
                <div className="text-right">
                  <span className="block text-sm text-slate-500">
                    Precio de venta
                  </span>
                  <span className="whitespace-nowrap text-base font-semibold tabular-nums text-slate-800">
                    {money(f.precioGeneralMinor)}
                  </span>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
                <div className="text-sm text-slate-600">
                  <span className="block">
                    {f.fraccionado ? "Precio nuevo" : "Precio nuevo (o a mano)"}
                  </span>
                  <div className="mt-1">
                    {f.fraccionado ? (
                      <span className="inline-flex h-10 items-center whitespace-nowrap rounded-lg border border-teal-200 bg-teal-50 px-3 font-medium tabular-nums text-teal-800">
                        {money(nuevo)}
                      </span>
                    ) : (
                      <ListPriceInput
                        name={f.nombre}
                        amount={nuevo}
                        disabled={busy}
                        onChange={(monto) =>
                          setMontos((actual) => ({ ...actual, [f.id]: monto }))
                        }
                      />
                    )}
                  </div>
                </div>
                <p className="mb-2 min-w-0 flex-1 text-sm text-slate-500">
                  {f.fraccionado
                    ? "Fraccionado: se mueve el precio de la caja y se recalcula."
                    : aMano
                      ? margen.nuevo !== null
                        ? `A mano · margen ${margen.nuevo} %`
                        : "A mano"
                      : nuevo === null
                        ? "No tiene precio de venta: cargalo a mano."
                        : margen.nuevo !== null
                          ? `Mantiene el margen ${margen.nuevo} %`
                          : `Sube ${textoAumento(f.aumentoBps)}, igual que el costo`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Boton
                    variante="suave"
                    icono={<Check size={15} />}
                    disabled={busy || nuevo === null}
                    onClick={() => aplicar([f.id])}
                  >
                    {aMano
                      ? "Aplicar precio a mano"
                      : margen.hoy !== null
                        ? `Mantener margen ${margen.hoy} %`
                        : "Mantener margen"}
                  </Boton>
                  <Boton
                    icono={<Undo2 size={15} />}
                    disabled={busy}
                    onClick={() => dejar([f.id])}
                  >
                    {margen.siDeja !== null
                      ? `Dejar precio (margen ${margen.siDeja} %)`
                      : "Dejar precio"}
                  </Boton>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {visibles.length > POR_PAGINA && (
        <Pagination
          total={visibles.length}
          currentPage={currentPage}
          totalPages={pages}
          noun="precios"
          label="Páginas de precios para revisar"
          onChange={setPage}
        />
      )}
      <SinActualizarPanel
        token={token}
        organizationId={organizationId}
        onCambio={() => {
          window.dispatchEvent(new Event(EVENTO_PRECIOS_REVISADOS));
          onCambio();
        }}
      />
      {toast && (
        <StatusToast
          message={toast.mensaje}
          variant={toast.variante}
          onClose={() => setToast(undefined)}
        />
      )}
    </div>
  );
}
