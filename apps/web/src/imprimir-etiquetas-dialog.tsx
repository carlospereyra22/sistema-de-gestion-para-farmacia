import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  BadgePercent,
  Barcode,
  ListChecks,
  Loader2,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { A4PreviewDialog } from "./a4-preview-dialog";
import { Boton } from "./boton";
import { ConfigurarEtiquetaDialog } from "./configurar-etiqueta-dialog";
import { FilaConLlave } from "./fila-con-llave";
import { SaleStockSwitch } from "./sale-stock-switch";
import { SearchableSaleSelect } from "./searchable-sale-select";
import {
  etiquetasDeProductosHtml,
  MAXIMO_DE_ETIQUETAS,
  medidasDeEtiqueta,
  porHoja,
  type NegocioDeEtiqueta,
  type TamanoDeEtiqueta,
} from "./lib/barcode-labels";
import {
  filtrarEtiquetas,
  type CargaDeEtiquetas,
  type FiltroDeEtiquetas,
  type ProductoConEtiqueta,
} from "./lib/etiquetas-internas";
import { PLANTILLA_INICIAL } from "./lib/plantilla-etiqueta";
import { useRecordado } from "./lib/recordado";
import type { SearchOption } from "./lib/search-options";
import {
  TAMANOS_DE_ETIQUETA_INTERNA,
  type PlantillaDeEtiqueta,
} from "@gestion/contracts";

const SIN_NEGOCIO: NegocioDeEtiqueta = {};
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
 * unidades en la sucursal. La categoría (SISTEMA-208) sólo cambia lo que se
 * ve: lo elegido en una queda al pasar a otra, y se imprime todo junto.
 */
export function ImprimirEtiquetasDialog({
  cargar,
  categorias = [],
  categoriaInicial = "",
  ramaDeCategoria,
  claveDelDiseno = "",
  traerDiseno,
  guardarDiseno,
  negocio = SIN_NEGOCIO,
  onVolver,
  onClose,
}: {
  cargar: (filtro: FiltroDeEtiquetas) => Promise<CargaDeEtiquetas>;
  /** Categorías para filtrar, con «Todas» primero. */
  categorias?: SearchOption[];
  /** La que ya está filtrada en la pantalla. */
  categoriaInicial?: string;
  /** Una categoría y las que tiene adentro. */
  ramaDeCategoria: (id: string) => ReadonlySet<string>;
  /** De qué empresa es el diseño, para recordarlo al volver a abrir. */
  claveDelDiseno?: string;
  /** El diseño de la etiqueta de la empresa (SISTEMA-208). */
  traerDiseno: () => Promise<PlantillaDeEtiqueta>;
  /** Sin permiso para cambiarlo no viene, y no se ofrece configurarla. */
  guardarDiseno?: (
    plantilla: PlantillaDeEtiqueta,
  ) => Promise<PlantillaDeEtiqueta>;
  negocio?: NegocioDeEtiqueta;
  onVolver: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Lo ya traído, por filtro; «» son todos.
  const [cargas, setCargas] = useState<ReadonlyMap<string, CargaDeEtiquetas>>(
    new Map(),
  );
  const [conStock, setConStock] = useState(false);
  const [categoria, setCategoria] = useState(categoriaInicial);
  const [error, setError] = useState("");
  const [vuelta, setVuelta] = useState(0);
  const [texto, setTexto] = useState("");
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [copias, setCopias] = useState<ReadonlyMap<string, number>>(new Map());
  const [paraTodos, setParaTodos] = useState(1);
  const [guardado, setGuardado] = useRecordado<PlantillaDeEtiqueta>(
    "diseno-de-etiqueta",
    claveDelDiseno,
  );
  const [falloElDiseno, setFalloElDiseno] = useState(false);
  const [configurando, setConfigurando] = useState(false);
  const plantilla = guardado ?? PLANTILLA_INICIAL;
  const [tamanoElegido, setTamano] = useState<TamanoDeEtiqueta>();
  const tamano = tamanoElegido ?? plantilla.tamano;
  // La franja de oferta: la que diga el diseño, la de esta impresión o la de uno.
  const [conFranja, setConFranja] = useState<boolean>();
  const [franjas, setFranjas] = useState<ReadonlyMap<string, boolean>>(
    new Map(),
  );
  const franjaParaTodos = conFranja ?? plantilla.oferta?.visible ?? false;
  const llevaFranja = (id: string) => franjas.get(id) ?? franjaParaTodos;
  const [vistaPrevia, setVistaPrevia] = useState<string>();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const cargarActual = useRef(cargar);
  cargarActual.current = cargar;
  const traerActual = useRef(traerDiseno);
  traerActual.current = traerDiseno;
  useEffect(() => {
    let vigente = true;
    setFalloElDiseno(false);
    void traerActual
      .current()
      .then((plantilla) => {
        if (vigente) setGuardado(plantilla);
      })
      .catch(() => {
        if (vigente) setFalloElDiseno(true);
      });
    return () => {
      vigente = false;
    };
  }, [vuelta, setGuardado]);
  const ramaActual = useRef(ramaDeCategoria);
  ramaActual.current = ramaDeCategoria;
  // Si no entraron todos, los de un filtro se piden aparte: entre los primeros
  // por nombre podría faltar alguno.
  const todos = cargas.get("");
  const clave =
    todos &&
    todos.total > todos.productos.length &&
    (conStock || categoria !== "")
      ? `${conStock ? "stock" : ""}|${categoria}`
      : "";
  const carga = cargas.get(clave);
  const falta = !carga;
  useEffect(() => {
    setError("");
    if (!falta) return;
    let vigente = true;
    void cargarActual
      .current(
        clave
          ? { conStock, categoryId: categoria }
          : { conStock: false, categoryId: "" },
      )
      .then((datos) => {
        if (vigente) setCargas((antes) => new Map(antes).set(clave, datos));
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
    // `clave` ya cambia con el filtro cuando hay que pedirlo aparte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelta, falta, clave]);

  // Mientras llega lo de un filtro nuevo queda lo anterior, con su filtro.
  const ultima = useRef<{
    carga: CargaDeEtiquetas;
    conStock: boolean;
    categoria: string;
  }>(undefined);
  if (carga) ultima.current = { carga, conStock, categoria };
  const vista = ultima.current;
  const cargaVista = vista?.carga;
  const stockVisto = vista?.conStock ?? false;
  const categoriaVista = vista?.categoria ?? "";
  const productos = useMemo(() => {
    const rama = categoriaVista ? ramaActual.current(categoriaVista) : null;
    return (cargaVista?.productos ?? []).filter(
      (p) =>
        (!stockVisto || p.conStock) && (!rama || rama.has(p.categoriaId ?? "")),
    );
  }, [cargaVista, stockVisto, categoriaVista]);
  const visibles = useMemo(
    () => filtrarEtiquetas(productos, texto),
    [productos, texto],
  );
  // Todo lo traído hasta ahora: lo elegido en otra categoría también se imprime.
  const conocidos = useMemo(() => {
    const porId = new Map<string, ProductoConEtiqueta>();
    for (const una of cargas.values())
      for (const p of una.productos) porId.set(p.id, p);
    const lista = [...porId.values()];
    return cargas.size > 1
      ? lista.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
      : lista;
  }, [cargas]);
  const cantidadDe = (id: string) => copias.get(id) ?? paraTodos;
  const aImprimir = conocidos.filter(
    (p) => elegidos.has(p.id) && (!stockVisto || p.conStock),
  );
  const elegidosAca = productos.filter((p) => elegidos.has(p.id)).length;
  const elegidosAfuera = aImprimir.length - elegidosAca;
  const total = aImprimir.reduce((suma, p) => suma + cantidadDe(p.id), 0);
  const hojas = Math.ceil(total / porHoja(tamano, plantilla));
  const sinPrecio = plantilla.bloques.some(
    (b) => b.tipo === "precio" && b.visible,
  )
    ? aImprimir.filter((p) => !Number(p.precioMinor)).length
    : 0;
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
        if (!vistaPrevia && !configurando) onClose();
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
            <p className="text-xs text-slate-500 max-sm:hidden">
              Etiquetas de varios productos juntas, para recortar.
            </p>
          </div>
          {guardarDiseno && (
            <Boton
              variante="suave"
              icono={<SlidersHorizontal size={15} />}
              disabled={!guardado}
              onClick={() => setConfigurando(true)}
              aria-label="Configurar etiqueta"
              soloIcono={{
                boton: "max-sm:pr-1.5",
                texto: "max-sm:sr-only",
              }}
            >
              Configurar etiqueta
            </Boton>
          )}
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
            {categorias.length > 1 && (
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Filtrar
                </h3>
                <div className="text-sm text-slate-600">
                  <p>Categoría</p>
                  <SearchableSaleSelect
                    label="Categoría"
                    floatingOptions
                    options={categorias}
                    value={categoria}
                    onChange={setCategoria}
                  />
                </div>
              </section>
            )}
            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Tamaño de la etiqueta
              </h3>
              <div className="mt-2 space-y-1.5">
                {TAMANOS_DE_ETIQUETA_INTERNA.map((clave) => {
                  const medida = medidasDeEtiqueta(clave, plantilla);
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
                          {Math.floor(medida.ancho)} × {Math.floor(medida.alto)}{" "}
                          mm
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-600">
                        {porHoja(clave, plantilla)} por hoja
                      </span>
                    </button>
                  );
                })}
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
            <div className="rounded-lg border border-slate-200 px-3">
              <FilaConLlave
                icono={<BadgePercent size={18} />}
                texto="Franja de oferta en todas"
                valor={franjaParaTodos}
                onCambio={(si) => {
                  setConFranja(si);
                  setFranjas(new Map());
                }}
              />
              <p className="pb-2 text-xs text-slate-500">
                O sólo en algunos, con el botón de cada producto.
              </p>
            </div>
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
                    {numero(elegidosAca)}
                  </strong>{" "}
                  de {numero(productos.length)}{" "}
                  {elegidosAca === 1 ? "elegido" : "elegidos"}
                  {elegidosAfuera > 0 &&
                    ` · ${numero(elegidosAfuera)} más ${categoriaVista ? "de otras categorías" : "fuera de esta lista"}`}
                </p>
                <SaleStockSwitch checked={conStock} onChange={setConStock} />
                <Boton
                  variante="suave"
                  icono={<ListChecks size={15} />}
                  disabled={!visibles.length || falta}
                  onClick={() =>
                    marcar(
                      visibles.map((p) => p.id),
                      !todosVisibles,
                    )
                  }
                >
                  {todosVisibles
                    ? "Sacar todos"
                    : `Elegir ${texto.trim() || categoriaVista ? "los que se ven" : "todos"} (${numero(visibles.length)})`}
                </Boton>
              </div>
              {falloElDiseno && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <p role="alert" className="min-w-0 flex-1 basis-40">
                    No se pudo traer el diseño de la etiqueta
                    {guardado
                      ? ": se usa el último visto."
                      : ": sale la de siempre."}
                  </p>
                  <Boton
                    icono={<RotateCcw size={15} />}
                    onClick={() => setVuelta((n) => n + 1)}
                  >
                    Reintentar
                  </Boton>
                </div>
              )}
              {sinPrecio > 0 && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  {sinPrecio === 1
                    ? "Uno de los elegidos no tiene precio: su etiqueta sale sin él."
                    : `${numero(sinPrecio)} de los elegidos no tienen precio: su etiqueta sale sin él.`}
                </p>
              )}
              {cargaVista && cargaVista.total > cargaVista.productos.length && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Hay {numero(cargaVista.total)} productos con código interno
                  {stockVisto && " y stock"}
                  {categoriaVista && " en esta categoría"}: se muestran los
                  primeros {numero(cargaVista.productos.length)} por nombre.
                  {!categoriaVista &&
                    categorias.length > 1 &&
                    " Elegí una categoría para achicar la lista."}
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
              ) : !cargaVista ? (
                <p className="aparece-si-tarda flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
                  <Loader2 size={16} className="animate-spin" /> Trayendo los
                  códigos internos…
                </p>
              ) : !visibles.length ? (
                <p className="p-10 text-center text-sm text-slate-500">
                  {productos.length
                    ? "Ningún producto con código interno coincide con la búsqueda."
                    : categoriaVista
                      ? `Ningún producto con código interno${stockVisto ? " y stock" : ""} en esta categoría.`
                      : stockVisto && todos?.productos.length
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
                      <button
                        type="button"
                        aria-pressed={llevaFranja(p.id)}
                        aria-label={`Franja de oferta: ${p.nombre}`}
                        title={
                          llevaFranja(p.id)
                            ? "Sacar la franja de oferta"
                            : "Poner la franja de oferta"
                        }
                        onClick={() => {
                          const si = !llevaFranja(p.id);
                          setFranjas((antes) => new Map(antes).set(p.id, si));
                          if (si) marcar([p.id], true);
                        }}
                        className={`grid size-9 shrink-0 place-items-center rounded-lg border transition-colors ${llevaFranja(p.id) ? "border-marca-908 bg-marca-970 text-marca-535" : "border-slate-200 bg-white text-slate-400 hover:border-marca-908 hover:text-marca-535"}`}
                      >
                        <BadgePercent size={17} aria-hidden />
                      </button>
                      <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600">
                        <span className="max-sm:sr-only">Etiquetas</span>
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
            disabled={
              !total ||
              total > MAXIMO_DE_ETIQUETAS ||
              (!guardado && !falloElDiseno)
            }
            onClick={() =>
              setVistaPrevia(
                etiquetasDeProductosHtml(
                  aImprimir.map((p) => ({
                    ...p,
                    copias: cantidadDe(p.id),
                    oferta: llevaFranja(p.id),
                  })),
                  tamano,
                  plantilla,
                  negocio,
                ),
              )
            }
          >
            Ver e imprimir
          </Boton>
        </footer>
      </div>
      {configurando && guardarDiseno && (
        <ConfigurarEtiquetaDialog
          inicial={{ ...plantilla, tamano }}
          producto={aImprimir[0] ?? visibles[0]}
          negocio={negocio}
          guardar={async (nueva) => {
            const quedo = await guardarDiseno(nueva);
            setGuardado(quedo);
            setTamano(quedo.tamano);
          }}
          onClose={() => setConfigurando(false)}
        />
      )}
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
