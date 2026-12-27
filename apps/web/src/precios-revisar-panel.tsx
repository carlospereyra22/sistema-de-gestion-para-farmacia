import { useMemo, useEffect, useRef, useState } from "react";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";
import {
  Check,
  ClipboardCheck,
  Layers,
  RotateCcw,
  Search,
  SearchX,
  TrendingUp,
  Undo2,
} from "lucide-react";
import { Ayuda } from "./ayuda";
import { Boton } from "./boton";
import { FilaConLlave } from "./fila-con-llave";
import { Aviso } from "./finanzas/piezas";
import { ListPriceInput } from "./list-price-input";
import { Pagination } from "./pagination";
import { SinActualizarPanel } from "./sin-actualizar-panel";
import { StatusToast } from "./status-toast";
import {
  EVENTO_PRECIOS_REVISADOS,
  getPreciosParaRevisar,
  marcarPreciosVistos,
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
import { Vacio } from "./preventa-ui";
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
      // Recién ahora se vieron: el numerito del menú se apaga (SISTEMA-209).
      void marcarPreciosVistos(token, organizationId)
        .catch(() => {})
        .then(() => window.dispatchEvent(new Event(EVENTO_PRECIOS_REVISADOS)));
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
    <div className="space-y-4">
      <section
        aria-label="Buscar y opciones"
        className="flex flex-wrap items-stretch gap-3 rounded-2xl border border-slate-200/80 bg-gradient-to-r from-white to-teal-50/30 p-4 shadow-sm"
      >
        <label className="flex h-12 min-w-0 flex-[1_1_100%] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:ring-2 focus-within:ring-teal-500 md:flex-[2_1_280px]">
          <Search size={17} className="shrink-0 text-teal-600" />
          <input
            aria-label="Buscar producto para revisar"
            className="h-full min-h-0! w-full min-w-0 border-0! bg-transparent! p-0! text-sm! shadow-none! outline-none!"
            placeholder="Buscar producto…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <fieldset
          disabled={busy}
          className="flex min-h-12 min-w-0 grow items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm disabled:opacity-60 md:grow-0"
        >
          <FilaConLlave
            icono={<Layers size={17} />}
            texto="Ajustar otras listas"
            valor={otrasListas}
            onCambio={setOtrasListas}
          />
          <Ayuda titulo="Ajustar otras listas">
            Al cambiar un precio acá, también cambia en las otras listas que
            tienen ese producto (por ejemplo, Mayorista), en la misma
            proporción: si sube 10 %, en las otras sube 10 %. Apagado, cambia
            sólo el Precio general.
          </Ayuda>
        </fieldset>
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
      </section>
      {visibles.length > 0 && (
        <div
          role="region"
          aria-label="Acciones con los elegidos"
          className="flex min-h-14 flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 shadow-sm"
        >
          <label className="flex cursor-pointer items-center gap-3 font-semibold tabular-nums">
            <input
              type="checkbox"
              className="size-4 accent-teal-700"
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
      {error && <Aviso tono="atencion">{error}</Aviso>}
      {!rows.length &&
        (!leidas ? (
          <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {cargando ? (
              <Espera>Consultando precios para revisar…</Espera>
            ) : (
              <SinRespuesta onReintentar={() => void cargar()} />
            )}
          </p>
        ) : filas.length ? (
          <Vacio
            icono={<SearchX size={22} />}
            titulo="No hay precios para revisar con esta búsqueda."
          />
        ) : (
          <Vacio
            icono={<ClipboardCheck size={22} />}
            titulo="No hay precios para revisar."
            detalle="Cuando una compra traiga un costo más alto de un producto que no toma el PVP, aparece acá para que decidas su precio."
          />
        ))}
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
              {/* En la PC, un producto por renglón: qué subió, cuánto vale, cuánto
                  valdría y qué hacer. Con menos lugar baja de a partes. */}
              <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
                <label className="flex min-w-0 flex-[1_1_300px] cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-teal-700"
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
                    <span className="block text-sm font-semibold text-slate-800">
                      {f.nombre}
                      {f.presentacion && (
                        <span className="font-normal text-slate-500">
                          {" "}
                          · {f.presentacion}
                        </span>
                      )}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
                        <TrendingUp size={13} aria-hidden />
                        Subió el costo {textoAumento(f.aumentoBps)}
                      </span>
                      {f.anteriorMinor !== null && f.nuevoMinor !== null && (
                        <span className="whitespace-nowrap tabular-nums">
                          {money(f.anteriorMinor)} → {money(f.nuevoMinor)}
                        </span>
                      )}
                      <span className="text-xs text-slate-500">
                        {fecha(f.updatedAt)}
                      </span>
                    </span>
                    {margen.hoy !== null && (
                      <span className="mt-1 block text-xs text-slate-500">
                        Margen hoy {margen.hoy} %
                        {margen.siDeja !== null &&
                          ` · con el costo nuevo ${margen.siDeja} %`}
                      </span>
                    )}
                  </span>
                </label>
                <div className="flex items-start gap-6 max-sm:w-full max-sm:justify-between">
                  <div className="text-sm">
                    <span className="block text-xs text-slate-500">
                      Precio de venta
                    </span>
                    <span className="mt-1 flex h-10 items-center whitespace-nowrap font-semibold tabular-nums text-slate-800">
                      {money(f.precioGeneralMinor)}
                    </span>
                  </div>
                  <div className="w-52 text-sm">
                    <span className="block text-xs text-slate-500">
                      {f.fraccionado
                        ? "Precio nuevo"
                        : "Precio nuevo (o a mano)"}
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
                            setMontos((actual) => ({
                              ...actual,
                              [f.id]: monto,
                            }))
                          }
                        />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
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
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 max-xl:w-full max-xl:justify-end xl:w-72 xl:flex-col">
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
