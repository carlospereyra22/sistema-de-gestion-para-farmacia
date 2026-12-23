import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  ChevronRight,
  FileText,
  History,
  ListFilter,
  ReceiptText,
  Search,
  Undo2,
  X,
} from "lucide-react";

import { BotonesDocumento, EnlaceDocumento, Vacio } from "./cuenta-piezas";
import { SelectorFiltro } from "./selector-filtro";
import { useRefresco } from "./use-refresco";
import {
  FILTRO_ACTIVIDAD,
  filtrarActividad,
  hayFiltrosDeActividad,
  opcionesDeActividad,
  totalesDeActividad,
  type FiltroActividad,
  type MovimientoDeActividad,
  type QueVer,
} from "./lib/actividad";
import { getMiActividad, type MiActividad } from "./lib/api";
import { numeroDePedido, pesos } from "./lib/carrito";
import { fechaDelMovimiento, rutaDelRecibo } from "./lib/cuenta";
import { PERIODOS, type Periodo } from "./lib/filtro-movimientos";
import { useQueda } from "./lib/al-volver";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";

/** Hoy en la Argentina, como AAAA-MM-DD. */
const hoyEnArgentina = () =>
  new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

/**
 * "Todos mis movimientos" de Mi cuenta (SISTEMA-139, de DRO-39 de la droguería;
 * pedido del usuario): todo lo que el cliente hizo con la farmacia, tenga o no
 * cuenta corriente. Cada compra dice cómo se pagó; los pagos de la cuenta y las
 * devoluciones, también.
 */
export function TodosMisMovimientos({
  slug,
  farmacia,
  email,
}: {
  slug: string;
  farmacia: string;
  email: string;
}) {
  // Al volver se ve enseguida lo de la última vez (SISTEMA-133).
  const clave = claveDeRecuerdo(slug, email, "actividad");
  const [actividad, setActividad] = useState<MiActividad | undefined>(() =>
    recordado(clave),
  );
  const [falla, setFalla] = useState("");
  const [filtro, setFiltro] = useQueda<FiltroActividad>(
    `${clave}|filtro`,
    FILTRO_ACTIVIDAD,
  );

  const cargar = useCallback(
    (silencioso = false) =>
      void getMiActividad(slug)
        .then((datos) => {
          recordar(clave, datos);
          setActividad(datos);
          setFalla("");
        })
        .catch((cause: unknown) => {
          if (!silencioso)
            setFalla(cause instanceof Error ? cause.message : String(cause));
        }),
    [slug, clave],
  );
  useEffect(() => cargar(), [cargar]);
  useRefresco(() => cargar(true), 60_000);

  const todos = useMemo(() => actividad?.movimientos ?? [], [actividad]);
  const opciones = useMemo(() => opcionesDeActividad(todos), [todos]);
  const movimientos = useMemo(
    () => filtrarActividad(todos, filtro, hoyEnArgentina()),
    [todos, filtro],
  );
  const totales = useMemo(() => totalesDeActividad(movimientos), [movimientos]);

  if (falla && !actividad)
    return (
      <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
        {falla}
      </p>
    );
  if (!actividad)
    return (
      <div className="flex min-h-dvh flex-col gap-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-slate-200/70"
            />
          ))}
        </div>
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
          />
        ))}
      </div>
    );
  if (!todos.length)
    return (
      <Vacio
        icono={<History size={26} aria-hidden />}
        titulo="Todavía no tenés movimientos"
        texto={`Acá vas a ver cada compra en ${farmacia}, cómo la pagaste, tus pagos y tus devoluciones.`}
      />
    );

  const filtrando = hayFiltrosDeActividad(filtro);
  const hayDevoluciones = totales.devolucionesMinor !== "0";
  // Sin cuenta corriente, lo de la cuenta sale siempre en $ 0: no se muestra.
  const usaCuenta = todos.some(
    (m) => m.tipo === "PAGO" || m.formas.some((f) => f.cuentaCorriente),
  );
  const columnas = 2 + (usaCuenta ? 2 : 0) + (hayDevoluciones ? 1 : 0);
  return (
    <div className="flex flex-col gap-4">
      {/* Lo que se ve, sumado: cambia con los filtros. */}
      <section
        aria-label="Totales"
        className={`grid grid-cols-2 gap-3 ${COLUMNAS_TOTALES[columnas]}`}
      >
        <Total
          titulo="Compraste"
          minor={totales.comprasMinor}
          borde="border-t-teal-600"
        />
        <Total
          titulo="Pagado en el momento"
          minor={totales.enElMomentoMinor}
          tono="text-emerald-700"
          borde="border-t-emerald-500"
        />
        {usaCuenta ? (
          <>
            <Total
              titulo="A cuenta corriente"
              minor={totales.aLaCuentaMinor}
              borde="border-t-amber-400"
            />
            <Total
              titulo="Pagos de la cuenta"
              minor={totales.pagosMinor}
              tono="text-emerald-700"
              borde="border-t-emerald-500"
            />
          </>
        ) : null}
        {hayDevoluciones ? (
          <Total
            titulo="Devoluciones"
            minor={totales.devolucionesMinor}
            tono="text-amber-700"
            borde="border-t-amber-400"
          />
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <span className="sr-only">Buscar</span>
          <Search
            size={17}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-700"
            aria-hidden
          />
          <input
            value={filtro.buscar}
            onChange={(e) =>
              setFiltro((f) => ({ ...f, buscar: e.target.value }))
            }
            placeholder="Buscar por número, pedido o forma de pago"
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </label>
        <SelectorFiltro
          etiqueta="Ver"
          icono={<ListFilter size={17} aria-hidden />}
          value={filtro.que}
          className="min-w-0 flex-1 basis-44 sm:max-w-72"
          options={[{ value: "", label: "Todos" }, ...opciones]}
          onChange={(que) => setFiltro((f) => ({ ...f, que: que as QueVer }))}
        />
        <SelectorFiltro
          etiqueta="Período"
          icono={<CalendarDays size={17} aria-hidden />}
          value={filtro.periodo}
          className="min-w-0 flex-1 basis-44 sm:max-w-56"
          options={PERIODOS}
          onChange={(periodo) =>
            setFiltro((f) => ({ ...f, periodo: periodo as Periodo }))
          }
        />
      </div>

      {filtrando ? (
        <div className="flex items-center justify-between gap-3 px-1 text-sm text-slate-600">
          <span>
            {movimientos.length}{" "}
            {movimientos.length === 1 ? "movimiento" : "movimientos"} de{" "}
            {todos.length}
          </span>
          <button
            type="button"
            onClick={() => setFiltro(FILTRO_ACTIVIDAD)}
            className="inline-flex items-center gap-1 text-teal-700 hover:underline"
          >
            <X size={15} aria-hidden />
            <span className="text-sm font-medium">Limpiar filtros</span>
          </button>
        </div>
      ) : null}

      {!movimientos.length ? (
        <Vacio
          icono={<Search size={26} aria-hidden />}
          titulo="No hay movimientos con estos filtros"
          texto="Probá con otro tipo o con un período más largo."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {movimientos.map((m) => (
            <Fila key={m.id} m={m} slug={slug} />
          ))}
        </ul>
      )}

      {actividad.recortado ? (
        <p className="text-center text-xs text-slate-500">
          Se muestran tus últimas{" "}
          {todos.filter((m) => m.tipo === "COMPRA").length} compras de{" "}
          {actividad.comprasTotales}. Las más viejas, consultalas en {farmacia}.
        </p>
      ) : null}
    </div>
  );
}

/** Columnas de los totales en la computadora, según cuántos se muestran. */
const COLUMNAS_TOTALES: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
};

/** Indicador con el borde de color arriba, como los de la gestión. */
function Total({
  titulo,
  minor,
  tono = "",
  borde,
}: {
  titulo: string;
  minor: string;
  tono?: string;
  /** Clase del color del borde de arriba. */
  borde: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-t-4 border-slate-200 bg-white px-4 py-3 ${borde}`}
    >
      <p className="text-xs font-medium text-slate-500">{titulo}</p>
      <p className={`text-lg font-bold tabular-nums ${tono}`}>{pesos(minor)}</p>
    </div>
  );
}

const ICONOS: Record<
  MovimientoDeActividad["tipo"],
  { icono: ReactNode; clase: string; nombre: string }
> = {
  COMPRA: {
    icono: <FileText size={20} aria-hidden />,
    clase: "bg-slate-100 text-slate-600",
    nombre: "Compra",
  },
  PAGO: {
    icono: <ReceiptText size={20} aria-hidden />,
    clase: "bg-emerald-50 text-emerald-700",
    nombre: "Pago",
  },
  DEVOLUCION: {
    icono: <Undo2 size={20} aria-hidden />,
    clase: "bg-amber-50 text-amber-700",
    nombre: "Devolución",
  },
};

/** Cómo se pagó, en una palabra, debajo del importe. */
function comoSePago(m: MovimientoDeActividad) {
  if (m.tipo === "PAGO") return "Pagaste a tu cuenta";
  if (m.tipo === "DEVOLUCION") return "Te acreditamos";
  if (!m.formas.length) return "Sin pago registrado";
  if (m.contado) return "Pagado en el momento";
  if (m.formas.every((f) => f.cuentaCorriente)) return "A cuenta corriente";
  return "Parte en el momento, parte a cuenta";
}

function Fila({ m, slug }: { m: MovimientoDeActividad; slug: string }) {
  const tipo = ICONOS[m.tipo];
  const varias = m.formas.length > 1;
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tipo.clase}`}
        >
          {tipo.icono}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <EnlaceDocumento
              slug={slug}
              documentos={m.documentos}
              reciboId={m.reciboId}
              className="font-semibold"
            >
              {m.comprobante}
            </EnlaceDocumento>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {tipo.nombre}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {[fechaDelMovimiento(m.fecha), m.referencia]
              .filter(Boolean)
              .join(" · ")}
            {m.pedido && !m.pedido.id
              ? ` · Pedido ${numeroDePedido(m.pedido.numero)}`
              : null}
          </p>
          {m.pedido?.id ? (
            <Link
              to={`/${slug}/pedidos/${m.pedido.id}`}
              className="mt-1 inline-flex items-center gap-0.5 text-xs font-medium text-teal-700 hover:underline"
            >
              Ver pedido {numeroDePedido(m.pedido.numero)}
              <ChevronRight size={14} aria-hidden />
            </Link>
          ) : null}
          {m.formas.length ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {m.formas.map((f) => (
                <span
                  key={f.forma}
                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                    f.cuentaCorriente
                      ? "bg-amber-50 text-amber-800"
                      : "bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {f.forma}
                  {varias ? ` ${pesos(f.importeMinor)}` : ""}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-2 text-right">
          <div>
            <p
              className={`text-lg font-bold tabular-nums ${
                m.tipo === "PAGO"
                  ? "text-emerald-700"
                  : m.tipo === "DEVOLUCION"
                    ? "text-amber-700"
                    : ""
              }`}
            >
              {pesos(m.importeMinor)}
            </p>
            <p className="text-xs text-slate-500">{comoSePago(m)}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {m.reciboId ? (
              <Link
                to={rutaDelRecibo(slug, m.reciboId)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
              >
                <ReceiptText size={15} aria-hidden /> Ver pago
              </Link>
            ) : m.documentos ? (
              <BotonesDocumento slug={slug} documentos={m.documentos} />
            ) : null}
          </div>
        </div>
      </div>
    </li>
  );
}
