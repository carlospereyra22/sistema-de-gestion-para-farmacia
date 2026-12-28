import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import {
  Boxes,
  Loader2,
  PackageMinus,
  RotateCcw,
  Save,
  Search,
  Store,
  Tags,
  Trash2,
  X,
  type LucideProps,
} from "lucide-react";
import { IconoLaboratorio } from "./icono-laboratorio";

import { Boton } from "./boton";
import { DataTable, DataTableCell, DataTableRow, CellText } from "./data-table";
import { ConAyuda } from "./finanzas/piezas";
import { ProductFilterSelect } from "./product-filter-select";
import { SearchableSaleSelect } from "./searchable-sale-select";
import { StatusToast } from "./status-toast";
import { getCatalogOptions, type CatalogOptions } from "./lib/api";
import { useTextosDelRubro } from "./lib/empresas";
import { buscarProductos } from "./lib/productos-api";
import { conRegla, leerMinimo, MINIMO_MAXIMO } from "./lib/stock-minimos";
import {
  getStockMinimos,
  guardarStockMinimos,
  type ConfiguracionDeMinimos,
  type ReglaDeMinimo,
  type TipoDeMinimo,
} from "./lib/stock-minimos-api";
import { usePestanaALaVista } from "./use-pestana-a-la-vista";
import { avisarMinimosGuardados } from "./use-minimos-de-stock";
import { SinRespuesta } from "./sin-respuesta";
import { useBorrador } from "./lib/use-borrador";
import { useEnPantalla } from "./lib/en-pantalla";
import { useRecordado } from "./lib/recordado";

type ReglaEditable = Omit<ReglaDeMinimo, "minimo"> & { texto: string };

// Cada tipo en su pestaña (pedido del usuario: no mezclar un producto suelto
// con laboratorios o categorías enteras). De lo general a lo puntual.
const TIPOS: {
  tipo: TipoDeMinimo;
  singular: string;
  plural: string;
  icono: ComponentType<LucideProps>;
  ayuda: string;
  buscar: string;
  vacio: string;
}[] = [
  {
    tipo: "CATEGORIA",
    singular: "Categoría",
    plural: "Categorías",
    icono: Tags,
    ayuda:
      "Vale para todos los productos de la categoría y de sus subcategorías.",
    buscar: "Buscar una categoría para agregarle un mínimo",
    vacio: "Ninguna categoría tiene mínimo propio.",
  },
  {
    tipo: "LABORATORIO",
    singular: "Laboratorio",
    plural: "Laboratorios",
    icono: IconoLaboratorio,
    ayuda:
      "Vale para todos los productos del laboratorio y le gana al de la categoría.",
    buscar: "Buscar un laboratorio para agregarle un mínimo",
    vacio: "Ningún laboratorio tiene mínimo propio.",
  },
  {
    tipo: "PRODUCTO",
    singular: "Producto",
    plural: "Productos",
    icono: Boxes,
    ayuda: "Para un producto puntual: le gana al laboratorio y a la categoría.",
    buscar: "Buscar un producto",
    vacio: "Ningún producto tiene mínimo propio.",
  },
];

const errorDe = (causa: unknown) =>
  causa instanceof Error ? causa.message : "No se pudo completar la operación.";

type MinimosEditables = { general: string; reglas: ReglaEditable[] };

const SIN_REGLAS: ReglaEditable[] = [];

const firmaDeMinimos = ({ general, reglas }: MinimosEditables) =>
  `${general.trim()}/${reglas
    .map((r) => `${r.tipo}|${r.destinoId}|${r.texto.trim()}`)
    .sort()
    .join(";")}`;

function editables(config: ConfiguracionDeMinimos): MinimosEditables {
  return {
    general: config.general === null ? "" : String(config.general),
    reglas: config.reglas.map(({ minimo, ...regla }): ReglaEditable => ({
      ...regla,
      texto: String(minimo),
    })),
  };
}

/**
 * Mínimo para volver a pedir de cada sucursal (SISTEMA-178): un producto con
 * ese stock o menos se ve como «Stock bajo». Se usa en Organización y desde
 * Imprimir productos.
 */
export function StockMinimosConfig({
  token,
  organizationId,
  sucursales,
  sucursalInicial,
  puedeEditar,
  recordar = false,
  onGuardado,
}: {
  token: string;
  organizationId: string;
  sucursales: readonly { id: string; name: string }[];
  sucursalInicial?: string;
  puedeEditar: boolean;
  /** En Organización: la sucursal y la pestaña siguen al ir a otra pantalla. */
  recordar?: boolean;
  onGuardado?: (config: ConfiguracionDeMinimos) => void;
}) {
  const t = useTextosDelRubro();
  // Al entrar directo a la pestaña las sucursales llegan después: mientras no
  // se elija otra, vale la inicial de ese momento.
  const [elegida, setElegida] = useEnPantalla(
    recordar ? "minimos.sucursal" : undefined,
    "",
  );
  const branchId = elegida || sucursalInicial || sucursales[0]?.id || "";
  // Lo escrito sin guardar de cada sucursal sigue al ir a otra pantalla y
  // volver (SISTEMA-194).
  const {
    leido: cargada,
    borrador,
    recibir,
    guardado: usarGuardada,
    cambiar,
  } = useBorrador(`minimos.${branchId}`, editables, firmaDeMinimos);
  const general = borrador?.general ?? "";
  const reglas = borrador?.reglas ?? SIN_REGLAS;
  const setGeneral = (nuevo: string) =>
    cambiar((actual) => ({ ...actual, general: nuevo }));
  const setReglas = (cambio: (actuales: ReglaEditable[]) => ReglaEditable[]) =>
    cambiar((actual) => ({ ...actual, reglas: cambio(actual.reglas) }));
  const [tipo, setTipo] = useEnPantalla<TipoDeMinimo>(
    recordar ? "minimos.tipo" : undefined,
    "CATEGORIA",
  );
  const pestanas = usePestanaALaVista(tipo);
  const [opciones, setOpciones] = useRecordado<CatalogOptions>(
    "opciones-de-minimos",
  );
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState("");

  const [intento, setIntento] = useState(0);
  const reintentar = () => setIntento((n) => n + 1);
  useEffect(() => {
    if (!branchId) return;
    const control = new AbortController();
    setError("");
    getStockMinimos(token, organizationId, branchId, control.signal)
      .then((config) => {
        if (!control.signal.aborted) recibir(config);
      })
      .catch((causa: unknown) => {
        if (!control.signal.aborted) setError(errorDe(causa));
      });
    return () => control.abort();
  }, [token, organizationId, branchId, intento, recibir]);

  useEffect(() => {
    let vigente = true;
    getCatalogOptions(token, organizationId)
      .then((leidas) => vigente && setOpciones(leidas))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [token, organizationId, setOpciones]);

  const predeterminado = cargada?.predeterminado ?? 5;
  const minimoGeneral = general.trim() === "" ? null : leerMinimo(general);
  const invalidas = reglas.filter(
    (regla) => leerMinimo(regla.texto) === undefined,
  );
  const valido = minimoGeneral !== undefined && invalidas.length === 0;
  const cambios = useMemo(
    () =>
      Boolean(cargada && borrador) &&
      firmaDeMinimos(editables(cargada!)) !== firmaDeMinimos(borrador!),
    [cargada, borrador],
  );

  const actual = TIPOS.find((x) => x.tipo === tipo) ?? TIPOS[0]!;
  const delTipo = reglas.filter((r) => r.tipo === tipo);
  const yaElegidos = new Set(
    reglas.filter((r) => r.tipo === tipo).map((r) => r.destinoId),
  );
  const opcionesDelTipo =
    tipo === "LABORATORIO"
      ? (opciones?.laboratories ?? []).map((l) => ({
          value: l.id,
          label: l.name,
        }))
      : (opciones?.categories ?? []).map((c) => ({
          value: c.id,
          label: c.path || c.name,
        }));

  const sumar = (destinoId: string, nombre: string, detalle?: string | null) =>
    setReglas((actuales) =>
      conRegla(actuales, {
        tipo,
        destinoId,
        nombre,
        detalle: detalle ?? null,
        texto: String(minimoGeneral ?? predeterminado),
      }),
    );

  const guardar = async () => {
    if (!valido || minimoGeneral === undefined) return;
    setGuardando(true);
    setError("");
    try {
      const guardada = await guardarStockMinimos(
        token,
        organizationId,
        branchId,
        {
          general: minimoGeneral,
          reglas: reglas.map(({ texto, ...regla }) => ({
            ...regla,
            minimo: leerMinimo(texto) ?? 0,
          })),
        },
      );
      usarGuardada(guardada);
      avisarMinimosGuardados({ branchId, config: guardada });
      onGuardado?.(guardada);
      setAviso("Mínimos guardados.");
    } catch (causa) {
      setError(errorDe(causa));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="@container rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <header className="flex items-start gap-3">
        <PackageMinus className="size-10 shrink-0 rounded-xl bg-marca-970 p-2.5 text-marca-535" />
        <div className="min-w-0">
          <h2 className="font-semibold text-slate-900">
            <ConAyuda
              titulo="Mínimo para volver a pedir"
              ayuda="Sirve para que el sistema te avise antes de quedarte sin mercadería. Con un mínimo de 5, el producto pasa a «Stock bajo» cuando quedan 5 o menos."
            >
              Mínimo para volver a pedir
            </ConAyuda>
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Con ese stock o menos, el producto aparece como «Stock bajo» en Productos, Inventario, Ventas y los avisos. Manda el del producto; si no tiene, el de su laboratorio; después el de su categoría (las subcategorías lo heredan) y por último el general.",
            )}
          </p>
        </div>
      </header>

      {/* Según el ancho del panel, no el de la ventana: en el diálogo de
        Imprimir queda en una columna. */}
      <div className="mt-5 grid items-start gap-6 @5xl:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="flex flex-wrap items-end gap-4 @5xl:flex-col @5xl:items-stretch @5xl:rounded-xl @5xl:border @5xl:border-slate-200 @5xl:p-4">
          {sucursales.length > 1 && (
            <div className="w-64 text-sm @5xl:w-full">
              <p className="text-slate-600">Sucursal</p>
              <div className="mt-1">
                <ProductFilterSelect
                  compact
                  label="Sucursal"
                  icon={<Store size={16} />}
                  value={branchId}
                  onChange={setElegida}
                  options={sucursales.map((s) => ({
                    value: s.id,
                    label: s.name,
                  }))}
                />
              </div>
            </div>
          )}
          <div className="text-sm">
            <span className="text-slate-600">
              <ConAyuda
                titulo="Mínimo general"
                ayuda={t(
                  "Vale para todos los productos de la sucursal que no tengan un mínimo propio, de su laboratorio o de su categoría. Con 0 no avisa.",
                )}
              >
                Mínimo general
              </ConAyuda>
            </span>
            <span className="mt-1 flex items-center gap-2">
              <input
                aria-label="Mínimo general"
                inputMode="numeric"
                value={general}
                disabled={!puedeEditar || !cargada}
                onChange={(e) => setGeneral(e.target.value)}
                placeholder={String(predeterminado)}
                aria-invalid={minimoGeneral === undefined || undefined}
                className={`h-10 w-24 rounded-lg border px-3 text-right tabular-nums ${minimoGeneral === undefined ? "border-rose-300 bg-rose-50" : "border-slate-200"}`}
              />
              <span className="text-slate-500">
                unidades · vacío: {predeterminado}
              </span>
            </span>
          </div>
        </div>

        <div className="min-w-0">
          <div
            ref={pestanas}
            role="tablist"
            aria-label="Mínimos propios"
            className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-200/50 p-1.5"
          >
            {TIPOS.map(({ tipo: id, plural, icono: Icono }) => {
              const cuantas = reglas.filter((r) => r.tipo === id).length;
              const activa = tipo === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  onClick={() => setTipo(id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 transition-colors ${activa ? "bg-white text-marca-535 shadow-sm" : "text-slate-500 hover:bg-white/60 hover:text-marca-535"}`}
                >
                  <Icono size={16} />
                  <span className={`text-sm ${activa ? "font-semibold" : ""}`}>
                    {t(plural)}
                  </span>
                  <span
                    className={`min-w-6 rounded-md px-1.5 text-xs tabular-nums ${activa ? "bg-marca-970 text-marca-535" : "bg-white/70 text-slate-500"}`}
                  >
                    {cuantas}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate-500">{t(actual.ayuda)}</p>

          {puedeEditar && (
            <div className="mt-3">
              {tipo === "PRODUCTO" ? (
                <BuscarProducto
                  token={token}
                  organizationId={organizationId}
                  branchId={branchId}
                  recordar={recordar ? "minimos.producto" : undefined}
                  onElegir={(id, nombre, detalle) => sumar(id, nombre, detalle)}
                />
              ) : (
                <SearchableSaleSelect
                  compact
                  floatingOptions
                  label={t(`Agregar ${actual.singular.toLowerCase()}`)}
                  placeholder={t(actual.buscar)}
                  value=""
                  options={opcionesDelTipo.filter(
                    (o) => !yaElegidos.has(o.value),
                  )}
                  onChange={(id) => {
                    const opcion = opcionesDelTipo.find((o) => o.value === id);
                    if (opcion) sumar(id, opcion.label);
                  }}
                />
              )}
            </div>
          )}

          <div className="mt-4">
            {!cargada && !error ? (
              <p className="aparece-si-tarda flex items-center gap-2 text-sm text-slate-500">
                <Loader2 size={15} className="animate-spin" /> Cargando mínimos…
              </p>
            ) : !cargada ? (
              <p className="py-6 text-center">
                <SinRespuesta onReintentar={reintentar} />
              </p>
            ) : delTipo.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                {t(actual.vacio)} Usan el general (
                {minimoGeneral ?? predeterminado}
                ).
              </p>
            ) : (
              <DataTable
                label={t(`Mínimos por ${actual.singular.toLowerCase()}`)}
                maxHeightClass="max-h-[28rem]"
                columns={[
                  { label: t(actual.singular) },
                  { label: "Mínimo", align: "right" },
                  {
                    label: <span className="sr-only">Quitar</span>,
                    align: "right",
                  },
                ]}
              >
                {delTipo.map((regla) => {
                  const malo = leerMinimo(regla.texto) === undefined;
                  return (
                    <DataTableRow key={`${regla.tipo}:${regla.destinoId}`}>
                      <DataTableCell>
                        <CellText
                          primary={regla.nombre}
                          secondary={regla.detalle}
                        />
                      </DataTableCell>
                      <DataTableCell align="right" className="w-32">
                        <input
                          aria-label={`Mínimo de ${regla.nombre}`}
                          inputMode="numeric"
                          value={regla.texto}
                          disabled={!puedeEditar}
                          aria-invalid={malo || undefined}
                          onChange={(e) =>
                            setReglas((actuales) =>
                              actuales.map((r) =>
                                r === regla
                                  ? { ...r, texto: e.target.value }
                                  : r,
                              ),
                            )
                          }
                          className={`h-9 w-20 rounded-lg border px-2 text-right tabular-nums ${malo ? "border-rose-300 bg-rose-50" : "border-slate-200"}`}
                        />
                      </DataTableCell>
                      <DataTableCell align="right" className="w-14">
                        {puedeEditar && (
                          <button
                            type="button"
                            aria-label={`Quitar ${regla.nombre}`}
                            onClick={() =>
                              setReglas((actuales) =>
                                actuales.filter((r) => r !== regla),
                              )
                            }
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </DataTableCell>
                    </DataTableRow>
                  );
                })}
              </DataTable>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-rose-700">
          {error}
        </p>
      )}
      {!valido && (
        <p className="mt-4 text-sm text-rose-700">
          Cada mínimo es un número entero de 0 a{" "}
          {MINIMO_MAXIMO.toLocaleString("es-AR")}.
        </p>
      )}

      {puedeEditar ? (
        <footer className="mt-5 flex flex-wrap justify-end gap-2">
          <Boton
            icono={<RotateCcw size={15} />}
            disabled={!cambios || guardando}
            onClick={() => {
              if (cargada) usarGuardada(cargada);
            }}
          >
            Descartar
          </Boton>
          <Boton
            variante="primario"
            icono={
              guardando ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Save size={15} />
              )
            }
            disabled={!cambios || !valido || guardando}
            onClick={() => void guardar()}
          >
            Guardar mínimos
          </Boton>
        </footer>
      ) : (
        <p className="mt-5 text-sm text-slate-500">
          Sólo los cambia quien puede administrar el inventario.
        </p>
      )}
      {aviso && <StatusToast message={aviso} onClose={() => setAviso("")} />}
    </section>
  );
}

/** Buscar un producto en el servidor para darle una regla propia. */
export function BuscarProducto({
  token,
  organizationId,
  branchId,
  recordar,
  onElegir,
}: {
  token: string;
  organizationId: string;
  branchId?: string;
  /** Con qué nombre queda lo buscado al ir a otra pantalla y volver. */
  recordar?: string;
  onElegir: (id: string, nombre: string, detalle?: string | null) => void;
}) {
  const [texto, setTexto] = useEnPantalla(recordar && `${recordar}.texto`, "");
  const [resultados, setResultados] = useEnPantalla<
    { id: string; nombre: string; detalle: string }[]
  >(recordar && `${recordar}.resultados`, []);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    const limpio = texto.trim();
    if (limpio.length < 2) {
      setResultados([]);
      return;
    }
    const control = new AbortController();
    const espera = window.setTimeout(() => {
      setBuscando(true);
      buscarProductos(
        token,
        organizationId,
        branchId,
        { texto: limpio },
        1,
        8,
        control.signal,
      )
        .then((pagina) =>
          setResultados(
            pagina.items.map((p) => ({
              id: p.id,
              nombre: p.name,
              detalle: [p.presentation, p.laboratory?.name]
                .filter(Boolean)
                .join(" · "),
            })),
          ),
        )
        .catch(() => {
          if (!control.signal.aborted) setResultados([]);
        })
        .finally(() => {
          if (!control.signal.aborted) setBuscando(false);
        });
    }, 250);
    return () => {
      control.abort();
      window.clearTimeout(espera);
    };
  }, [token, organizationId, branchId, texto, setResultados]);
  return (
    <div className="relative">
      <label className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 focus-within:ring-2 focus-within:ring-teal-500">
        <Search size={16} className="shrink-0 text-teal-600" />
        <input
          aria-label="Buscar un producto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Nombre o código de barras"
          className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-sm! shadow-none outline-none"
        />
        {buscando && (
          <Loader2 size={15} className="shrink-0 animate-spin text-slate-400" />
        )}
      </label>
      {resultados.length > 0 && (
        <ul
          aria-label="Productos encontrados"
          className="absolute inset-x-0 top-11 z-10 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]"
        >
          {resultados.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  onElegir(r.id, r.nombre, r.detalle || null);
                  setTexto("");
                  setResultados([]);
                }}
                className="flex w-full flex-col px-3 py-2 text-left hover:bg-marca-970"
              >
                <span className="text-sm font-medium text-slate-800">
                  {r.nombre}
                </span>
                {r.detalle && (
                  <span className="text-xs text-slate-500">{r.detalle}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** El mismo panel en un diálogo, para abrirlo desde Imprimir productos. */
export function StockMinimosDialog({
  onClose,
  ...props
}: Parameters<typeof StockMinimosConfig>[0] & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const actual = dialog.current;
    if (actual && !actual.open) actual.showModal?.();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label="Mínimos para volver a pedir"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(56rem,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl bg-fondo p-0 backdrop:bg-velo/40"
    >
      <div className="relative p-4">
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="absolute top-6 right-6 z-10 rounded-lg p-2 text-slate-400 hover:bg-slate-50"
        >
          <X size={19} />
        </button>
        <StockMinimosConfig {...props} />
      </div>
    </dialog>
  );
}
