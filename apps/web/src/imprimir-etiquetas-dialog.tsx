import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Barcode,
  ListChecks,
  Loader2,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { SaleStockSwitch } from "./sale-stock-switch";
import {
  etiquetasDeProductosHtml,
  MAXIMO_DE_ETIQUETAS,
  porHoja,
  TAMANOS_DE_ETIQUETA,
  type TamanoDeEtiqueta,
} from "./lib/barcode-labels";
import {
  filtrarEtiquetas,
  type CargaDeEtiquetas,
} from "./lib/etiquetas-internas";

const numero = (valor: number) => valor.toLocaleString("es-AR");
const copiasDe = (texto: string) =>
  Math.min(
    MAXIMO_DE_ETIQUETAS,
    Math.max(1, Number.parseInt(texto.replace(/\D/g, ""), 10) || 1),
  );

/**
 * Etiquetas de códigos internos de varios productos en la misma hoja A4
 * (SISTEMA-184): todos los que tienen código o los que se elijan, con la
 * cantidad de cada uno. Arranca en el tamaño que más entra por hoja. Con
 * «Con stock» (SISTEMA-205) se listan, eligen e imprimen sólo los que tienen
 * unidades en la sucursal.
 */
export function ImprimirEtiquetasDialog({
  cargar,
  onVolver,
  onClose,
}: {
  cargar: (soloConStock: boolean) => Promise<CargaDeEtiquetas>;
  onVolver: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [todos, setTodos] = useState<CargaDeEtiquetas>();
  const [losDeStock, setLosDeStock] = useState<CargaDeEtiquetas>();
  const [conStock, setConStock] = useState(false);
  const [error, setError] = useState("");
  const [vuelta, setVuelta] = useState(0);
  const [texto, setTexto] = useState("");
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [copias, setCopias] = useState<ReadonlyMap<string, number>>(new Map());
  const [paraTodos, setParaTodos] = useState(1);
  const [tamano, setTamano] = useState<TamanoDeEtiqueta>("chica");
  const [vistaPrevia, setVistaPrevia] = useState<string>();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const cargarActual = useRef(cargar);
  cargarActual.current = cargar;
  // Si no entraron todos, los que tienen stock se piden aparte: entre los
  // primeros por nombre podría faltar alguno.
  const pedirStock =
    conStock && todos !== undefined && todos.total > todos.productos.length;
  const carga = pedirStock ? losDeStock : todos;
  const falta = carga ? undefined : pedirStock ? "con stock" : "todos";
  useEffect(() => {
    setError("");
    if (!falta) return;
    let vigente = true;
    void cargarActual
      .current(falta === "con stock")
      .then((datos) => {
        if (vigente) (falta === "con stock" ? setLosDeStock : setTodos)(datos);
      })
      .catch((causa: unknown) => {
        if (vigente)
          setError(
            causa instanceof Error
              ? causa.message
              : "No se pudieron traer los códigos internos.",
          );
      });
    return () => {
      vigente = false;
    };
  }, [vuelta, falta]);

  const productos = useMemo(
    () => (carga?.productos ?? []).filter((p) => !conStock || p.conStock),
    [carga, conStock],
  );
  const visibles = useMemo(
    () => filtrarEtiquetas(productos, texto),
    [productos, texto],
  );
  const cantidadDe = (id: string) => copias.get(id) ?? paraTodos;
  const aImprimir = productos.filter((p) => elegidos.has(p.id));
  const total = aImprimir.reduce((suma, p) => suma + cantidadDe(p.id), 0);
  const hojas = Math.ceil(total / porHoja(tamano));
  const todosVisibles =
    visibles.length > 0 && visibles.every((p) => elegidos.has(p.id));
  const marcar = (ids: readonly string[], si: boolean) =>
    setElegidos((antes) => {
      const despues = new Set(antes);
      for (const id of ids)
        if (si) despues.add(id);
        else despues.delete(id);
      return despues;
    });

  const contenido = (
    <dialog
      ref={dialog}
      aria-labelledby="imprimir-etiquetas-titulo"
      onCancel={(evento) => {
        evento.preventDefault();
        if (!vistaPrevia) onClose();
      }}
      onKeyDown={(evento) => {
        if (evento.key === "Escape") evento.stopPropagation();
      }}
      className="m-auto h-[min(92dvh,820px)] w-[min(1040px,calc(100vw-32px))] max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-velo/40"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-100 px-5 py-3">
          <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <Barcode size={20} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="imprimir-etiquetas-titulo"
              className="text-lg font-semibold text-slate-800"
            >
              Imprimir códigos internos
            </h2>
            <p className="text-xs text-slate-500">
              Etiquetas de varios productos juntas, para recortar.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
          >
            <X size={19} />
          </button>
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[320px_minmax(0,1fr)] md:overflow-hidden">
          <aside className="space-y-5 border-slate-100 p-5 md:overflow-y-auto md:border-r">
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Tamaño de la etiqueta
              </h3>
              <div className="mt-2 space-y-1.5">
                {(Object.keys(TAMANOS_DE_ETIQUETA) as TamanoDeEtiqueta[]).map(
                  (clave) => {
                    const medida = TAMANOS_DE_ETIQUETA[clave];
                    const activa = clave === tamano;
                    return (
                      <button
                        key={clave}
                        type="button"
                        aria-pressed={activa}
                        onClick={() => setTamano(clave)}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${activa ? "border-marca-908 bg-marca-970" : "border-slate-200 bg-white hover:border-teal-200 hover:bg-slate-50"}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block text-sm font-semibold ${activa ? "text-marca-535" : "text-slate-800"}`}
                          >
                            {medida.nombre}
                          </span>
                          <span className="block text-xs text-slate-500">
                            {Math.floor(medida.ancho)} ×{" "}
                            {Math.floor(medida.alto)} mm
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-600">
                          {porHoja(clave)} por hoja
                        </span>
                      </button>
                    );
                  },
                )}
              </div>
            </section>
            <label className="block text-sm">
              <span className="text-slate-600">Etiquetas de cada producto</span>
              <input
                inputMode="numeric"
                value={paraTodos}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setParaTodos(copiasDe(e.target.value));
                  setCopias(new Map());
                }}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums"
              />
              <span className="mt-1 block text-xs text-slate-500">
                Vale para todos; en la lista podés cambiar la de uno.
              </span>
            </label>
            <p className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              Imprimí al 100 %, sin «ajustar a la página». Probá una hoja con tu
              lector antes de imprimir muchas.
            </p>
          </aside>
          <section className="flex min-h-0 flex-col">
            <div className="shrink-0 space-y-3 border-b border-slate-100 px-5 py-3">
              <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 focus-within:ring-2 focus-within:ring-teal-500">
                <Search size={16} className="shrink-0 text-teal-600" />
                <input
                  aria-label="Buscar entre los productos con código interno"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Buscar por nombre, marca o código interno"
                  className="h-full w-full min-w-0 border-0! bg-transparent p-0 text-sm! shadow-none! outline-none!"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <p className="flex-1 text-slate-600">
                  <strong className="font-semibold tabular-nums text-slate-800">
                    {numero(aImprimir.length)}
                  </strong>{" "}
                  de {numero(productos.length)}{" "}
                  {aImprimir.length === 1 ? "elegido" : "elegidos"}
                </p>
                <SaleStockSwitch checked={conStock} onChange={setConStock} />
                <Boton
                  variante="suave"
                  icono={<ListChecks size={15} />}
                  disabled={!visibles.length}
                  onClick={() =>
                    marcar(
                      visibles.map((p) => p.id),
                      !todosVisibles,
                    )
                  }
                >
                  {todosVisibles
                    ? "Sacar todos"
                    : `Elegir ${texto.trim() ? "los que se ven" : "todos"} (${numero(visibles.length)})`}
                </Boton>
              </div>
              {carga && carga.total > carga.productos.length && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Hay {numero(carga.total)} productos con código interno
                  {conStock && " y stock"}: se muestran los primeros{" "}
                  {numero(carga.productos.length)} por nombre.
                </p>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {error ? (
                <div className="m-5 flex flex-wrap items-center gap-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
                  <p role="alert" className="flex-1">
                    {error}
                  </p>
                  <Boton
                    icono={<RotateCcw size={15} />}
                    onClick={() => setVuelta((n) => n + 1)}
                  >
                    Reintentar
                  </Boton>
                </div>
              ) : !carga ? (
                <p className="aparece-si-tarda flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
                  <Loader2 size={16} className="animate-spin" /> Trayendo los
                  códigos internos…
                </p>
              ) : !visibles.length ? (
                <p className="p-10 text-center text-sm text-slate-500">
                  {productos.length
                    ? "Ningún producto con código interno coincide con la búsqueda."
                    : conStock && todos?.productos.length
                      ? "Ningún producto con código interno tiene stock en esta sucursal."
                      : "Todavía no hay productos con código interno. Se genera al editar un producto, en «Código interno»."}
                </p>
              ) : (
                <ul
                  aria-label="Productos con código interno"
                  className="divide-y divide-slate-100"
                >
                  {visibles.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center gap-3 px-5 py-2 [contain-intrinsic-size:auto_56px] [content-visibility:auto]"
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={elegidos.has(p.id)}
                          onChange={(e) => marcar([p.id], e.target.checked)}
                          className="size-4 shrink-0 accent-teal-700"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800">
                            {p.nombre}
                          </span>
                          <span className="block truncate text-xs text-slate-500">
                            {[p.codigo, p.detalle].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      </label>
                      <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                        Etiquetas
                        <input
                          inputMode="numeric"
                          aria-label={`Etiquetas de ${p.nombre}`}
                          value={cantidadDe(p.id)}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const valor = copiasDe(e.target.value);
                            setCopias((antes) =>
                              new Map(antes).set(p.id, valor),
                            );
                            marcar([p.id], true);
                          }}
                          className="h-9 w-20 rounded-lg border border-slate-300 px-2 text-right text-sm font-semibold tabular-nums"
                        />
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <p
            role="status"
            className={`mr-auto text-sm ${total > MAXIMO_DE_ETIQUETAS ? "font-medium text-rose-700" : "text-slate-600"}`}
          >
            {total > MAXIMO_DE_ETIQUETAS
              ? `Son ${numero(total)} etiquetas: se imprimen hasta ${numero(MAXIMO_DE_ETIQUETAS)} por vez.`
              : total
                ? `${numero(total)} ${total === 1 ? "etiqueta" : "etiquetas"} en ${numero(hojas)} ${hojas === 1 ? "hoja" : "hojas"} A4`
                : "Elegí los productos."}
          </p>
          <Boton icono={<ArrowLeft size={15} />} onClick={onVolver}>
            Volver
          </Boton>
          <Boton
            variante="primario"
            icono={<Printer size={15} />}
            disabled={!total || total > MAXIMO_DE_ETIQUETAS}
            onClick={() =>
              setVistaPrevia(
                etiquetasDeProductosHtml(
                  aImprimir.map((p) => ({
                    nombre: p.nombre,
                    codigo: p.codigo,
                    copias: cantidadDe(p.id),
                  })),
                  tamano,
                ),
              )
            }
          >
            Ver e imprimir
          </Boton>
        </footer>
      </div>
      {vistaPrevia && (
        <A4PreviewDialog
          title="Etiquetas de códigos internos"
          html={vistaPrevia}
          onClose={() => setVistaPrevia(undefined)}
        />
      )}
    </dialog>
  );
  return typeof document === "undefined"
    ? contenido
    : createPortal(contenido, document.body);
}
