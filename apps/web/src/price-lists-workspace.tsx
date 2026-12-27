import { productoPorId } from "./lib/indice-productos";
import { useDeferredValue, useMemo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Box,
  Download,
  CalendarDays,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  TrendingUp,
  Tags,
  X,
} from "lucide-react";
import { AjusteMasivoAlcance } from "./ajuste-masivo-alcance";
import { IconoLaboratorio } from "./icono-laboratorio";
import {
  createPriceList,
  getPriceLists,
  getCatalogOptions,
  getTicketHeader,
  type CatalogOptions,
  type CatalogProduct,
  type PriceList,
} from "./lib/api";
import {
  aplicarAjuste,
  parsePrice,
  vistaPreviaDelAjuste,
  saveListChanges,
  renamePriceList,
  type PriceChange,
} from "./lib/price-lists-api";
import { downloadPriceListPdf } from "./lib/price-list-pdf";
import { defaultPriceListTitle } from "./lib/default-price-list-title";
import { Espera } from "./espera";
import { Pagination } from "./pagination";
import { PriceAdjustmentControls } from "./price-adjustment-controls";
import { ProductFilterSelect } from "./product-filter-select";
import { StatusToast } from "./status-toast";
import { ListPriceInput } from "./list-price-input";
import { preservePriceListSelection } from "./lib/price-list-selection";
import { SinConexionError } from "./lib/api-fetch";
import {
  listasResumidas,
  productosDeLista,
  renglonesDelPdf,
} from "./lib/productos-api";
import { enFondo } from "./lib/pedidos-de-pantalla";
import { SIN_COPIA_EN_LA_PC, useOrigenDeDatos } from "./lib/copia-de-trabajo";
import { useProductosDeLista } from "./lib/use-productos-paginados";
import { PreciosRevisarPanel } from "./precios-revisar-panel";
import { SinRespuesta } from "./sin-respuesta";
import {
  alcanceDelAjuste,
  filtrosDeLaLista,
  filtrosParaContar,
  sonSueltos,
  TOPE_ELEGIDOS,
  type AlcanceDelAjuste,
  type VistaPreviaDelAjuste,
} from "./lib/ajuste-masivo";
import { textoQuedanAMano, textoSiguenAlPvp } from "./lib/aumento-pvp";
import {
  EVENTO_ABRIR_PARA_REVISAR,
  getCantidadParaRevisar,
} from "./lib/precios-revisar-api";
import { useModulo, useTextosDelRubro } from "./lib/empresas";
import { useEnPantalla } from "./lib/en-pantalla";

const money = (value: string | null | undefined) =>
  value == null
    ? "Sin precio"
    : new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
      }).format(Number(value) / 100);
const field =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm text-teal-800 disabled:opacity-40";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40";
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      data-product-editor-body
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(760px,calc(100%-2rem))] overflow-y-auto rounded-2xl border bg-white p-6 shadow-xl backdrop:bg-velo/40"
    >
      <header className="mb-5 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button aria-label="Cerrar" onClick={onClose}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
/** Texto de búsqueda de cada producto, armado una sola vez (SISTEMA-175). */
const textos = new WeakMap<CatalogProduct, string>();
function textoDeBusqueda(product: CatalogProduct): string {
  let texto = textos.get(product);
  if (texto === undefined) {
    texto =
      `${product.name} ${product.activeIngredient ?? ""} ${product.barcodes.map((b) => b.code).join(" ")}`.toLocaleLowerCase();
    textos.set(product, texto);
  }
  return texto;
}

/** Renglones que se dibujan en las ventanas de la lista (SISTEMA-175). */
const RENGLONES_A_LA_VISTA = 200;

function indiceDePrecios(precios: PriceList["prices"]) {
  const indice = new Map<string, string>();
  for (const precio of precios)
    indice.set(precio.productId, precio.amountMinor);
  return indice;
}

export function PriceListsWorkspace({
  revisionDeDatos,
  active,
  precargar = false,
  token,
  organizationId,
  products,
  onError,
  onEditProduct,
  branchId,
  puedeRevisarPrecios = false,
  onPreciosCambiados,
}: {
  /** Cambia cuando la copia de la PC trae otro catálogo o stock (SISTEMA-180). */
  revisionDeDatos?: string;
  active: boolean;
  precargar?: boolean;
  token: string;
  organizationId: string;
  /** Sin conexión, los cambios quedan en la PC (SISTEMA-80). */
  branchId?: string;
  products: CatalogProduct[];
  onError: (message: string) => void;
  onEditProduct: (product: CatalogProduct) => void;
  /** Cambia precios (CATALOG_PRICE): ve la pestaña Para revisar (SISTEMA-161). */
  puedeRevisarPrecios?: boolean;
  /** Después de revisar precios, el catálogo de la pantalla se recarga. */
  onPreciosCambiados?: () => void;
}) {
  const t = useTextosDelRubro();
  const conBase = useModulo("BASE_PVP");
  const [lists, setLists] = useState<PriceList[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useEnPantalla("listas.buscar", "");
  const [category, setCategory] = useEnPantalla("listas.categoria", "");
  const [laboratory, setLaboratory] = useEnPantalla("listas.laboratorio", "");
  // Con PVP: medicamentos vinculados al padrón; sin PVP: precio con margen.
  const [tipoPrecio, setTipoPrecio] = useEnPantalla<"" | "CON_PVP" | "SIN_PVP">(
    "listas.tipo",
    "",
  );
  const [page, setPage] = useEnPantalla("listas.pagina", 1);
  const [selection, setSelection] = useState<string[]>([]);
  const [draft, setDraft] = useState<Record<string, PriceChange>>({});
  const [ocupado, setBusy] = useState(false);
  // Lo guardado sigue en el borrador hasta que llega la página nueva: si se
  // soltaba antes, volvía a verse un momento el precio viejo (SISTEMA-194).
  const [porSoltar, setPorSoltar] = useState<{ pagina: unknown }>();
  const busy = ocupado || porSoltar !== undefined;
  // Guardado en lotes (SISTEMA-175): cuántos productos van guardados.
  const [avance, setAvance] = useState<{ hechos: number; total: number }>();
  const pending = useRef(false);
  const requestId = useRef(crypto.randomUUID());
  const [message, setMessage] = useState("");
  const [guardado, setGuardado] = useState("");
  const [modal, setModal] = useState<
    "create" | "edit" | "add" | "increase" | "export" | null
  >(null);
  const [name, setName] = useState("");
  const [fallbackListId, setFallbackListId] = useState("");
  const [includeAll, setIncludeAll] = useState(false);
  const [addQuery, setAddQuery] = useState("");
  const [addIds, setAddIds] = useState<string[]>([]);
  // Ajuste masivo hecho por la base (SISTEMA-175): el alcance (filtros y
  // elegidos) en lugar de un renglón por producto.
  const [alcance, setAlcance] = useState<AlcanceDelAjuste | null>(null);
  // Sin definir si no se pudo contar: la vista previa la trae igual.
  const [cantidadElegida, setCantidadElegida] = useState<number>();
  const [mode, setMode] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [increase, setIncrease] = useState("");
  const [direction, setDirection] = useState<"UP" | "DOWN">("UP");
  const [preview, setPreview] = useState<VistaPreviaDelAjuste | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const ajusteId = useRef(crypto.randomUUID());
  const magnitud = parsePrice(increase || "0");
  const valorDelAjuste =
    magnitud === null
      ? null
      : Number(magnitud) * (direction === "DOWN" ? -1 : 1);
  useEffect(() => {
    if (!active || modal !== "increase" || !alcance) return;
    let current = true;
    setPreviewError("");
    if (valorDelAjuste === null || valorDelAjuste === 0) {
      setPreview(null);
      setPreviewLoading(false);
      if (valorDelAjuste === null)
        setPreviewError("Ingresá un ajuste válido con hasta dos decimales.");
      return;
    }
    // La cuenta anterior queda a la vista hasta que llega la nueva: vaciarla
    // con cada tecla hacía titilar la tabla (SISTEMA-194). Mientras tanto no se
    // puede guardar.
    setPreviewLoading(true);
    const timer = window.setTimeout(() => {
      void vistaPreviaDelAjuste(
        token,
        organizationId,
        selectedId,
        alcance,
        mode,
        valorDelAjuste,
      )
        .then((vista) => {
          if (!current) return;
          setPreview(vista);
          if (vista.problema) setPreviewError(vista.problema);
          ajusteId.current = crypto.randomUUID();
        })
        .catch((error: unknown) => {
          if (!current) return;
          setPreview(null);
          setPreviewError(
            error instanceof Error
              ? error.message
              : "No se pudo calcular la vista previa.",
          );
        })
        .finally(() => {
          if (current) setPreviewLoading(false);
        });
    }, 300);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [
    active,
    modal,
    token,
    organizationId,
    selectedId,
    alcance,
    mode,
    valorDelAjuste,
  ]);
  const contando = useRef<AbortController>(undefined);
  // Cuántos productos son, antes de escribir cuánto ajustar (SISTEMA-209). La
  // cantidad anterior queda a la vista hasta que llega la nueva.
  const elegirAlcance = (siguiente: AlcanceDelAjuste) => {
    setAlcance(siguiente);
    contando.current?.abort();
    const controlador = new AbortController();
    contando.current = controlador;
    void productosDeLista(
      token,
      organizationId,
      selectedId,
      filtrosParaContar(siguiente),
      1,
      1,
      false,
      controlador.signal,
    )
      .then(({ total }) => {
        if (!controlador.signal.aborted) setCantidadElegida(total);
      })
      .catch(() => {
        if (!controlador.signal.aborted) setCantidadElegida(undefined);
      });
  };
  const [subtitle, setSubtitle] = useState("");
  const [menu, setMenu] = useState<string>();
  const [menuPosition, setMenuPosition] = useState({ left: 0, top: 0 });
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(undefined);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(undefined);
    };
    const scroll = () => setMenu(undefined);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", scroll);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", scroll);
    };
  }, [menu]);
  useEffect(() => {
    if (!active) {
      setMenu(undefined);
      setModal(null);
    }
  }, [active]);
  const selected = lists.find((list) => list.id === selectedId);
  const origen = useOrigenDeDatos(token);
  // Con 500.000 productos (SISTEMA-177) la página de la lista sale del
  // servidor; sin conexión se calcula con lo que tiene la PC, como antes.
  const [recargaLista, setRecargaLista] = useState(0);
  const recarga = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recargaLista, products, revisionDeDatos],
  );
  const servidor = useProductosDeLista({
    token,
    organizationId,
    priceListId: selectedId,
    filtros: {
      texto: query,
      categoryId: category,
      laboratoryId: laboratory,
      referencia:
        tipoPrecio === "CON_PVP"
          ? "linked"
          : tipoPrecio === "SIN_PVP"
            ? "unlinked"
            : undefined,
    },
    pagina: page,
    porPagina: 10,
    recarga,
    activo: active && origen.pedir,
    precargar: precargar && origen.pedir,
    onPagina: setPage,
  });
  // Durante un corte sigue la última página hasta tener la copia de la PC,
  // también los precios de las listas, que llegan después que los productos.
  const usarCopia = !origen.delServidor || (origen.conCopia && !servidor.alDia);
  const [listasConPrecios, setListasConPrecios] = useState(false);
  useEffect(() => {
    if (!origen.conCopia) setListasConPrecios(false);
  }, [origen.conCopia]);
  const listasRef = useRef(lists);
  listasRef.current = lists;
  const enServidor = !usarCopia || (!listasConPrecios && !!servidor.pagina);
  if (
    porSoltar &&
    (!enServidor || servidor.pagina !== porSoltar.pagina || servidor.error)
  ) {
    setPorSoltar(undefined);
    setDraft({});
  }
  const paginaRef = useRef(servidor.pagina);
  paginaRef.current = servidor.pagina;
  // Productos y precios ya vistos (páginas, Agregar): para el guardado, los
  // avisos y los agregados que todavía no se guardaron.
  const [vistos, setVistos] = useState(() => new Map<string, CatalogProduct>());
  const [preciosVistos, setPreciosVistos] = useState(() => ({
    lista: "",
    precios: new Map<string, string>(),
  }));
  const anotarVistos = (productos: readonly CatalogProduct[]) =>
    setVistos((actual) => {
      const siguiente = new Map(actual);
      for (const producto of productos) siguiente.set(producto.id, producto);
      return siguiente;
    });
  useEffect(() => {
    const pagina = servidor.pagina;
    if (!pagina) return;
    anotarVistos(pagina.items);
    setPreciosVistos((actual) => {
      const precios = new Map(
        actual.lista === selectedId ? actual.precios : undefined,
      );
      for (const precio of pagina.precios)
        precios.set(precio.productId, precio.amountMinor);
      return { lista: selectedId, precios };
    });
  }, [servidor.pagina]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active || modal !== "add" || !enServidor || !selectedId) return;
    const controlador = new AbortController();
    const temporizador = window.setTimeout(
      () => {
        void productosDeLista(
          token,
          organizationId,
          selectedId,
          { texto: addQuery },
          1,
          50,
          true,
          controlador.signal,
        )
          .then((resultado) => {
            if (controlador.signal.aborted) return;
            setParaAgregar(resultado.items);
            setBuscado(addQuery);
            setErrorAlBuscar("");
            anotarVistos(resultado.items);
          })
          .catch(() => {
            if (!controlador.signal.aborted)
              setErrorAlBuscar("No se pudo buscar. Probá de nuevo.");
          });
        // Al abrir se busca enseguida; la pausa es sólo mientras se escribe.
      },
      addQuery ? 250 : 0,
    );
    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [active, modal, enServidor, selectedId, addQuery, token, organizationId]);
  const productoConocido = (id: string) =>
    enServidor ? vistos.get(id) : productoPorId(products, id);
  // Precios de la lista por producto (SISTEMA-175): buscarlos recorriendo la
  // lista por cada producto era lento con miles de productos.
  const elegidosParaAgregar = useMemo(() => new Set(addIds), [addIds]);
  // Sin definir hasta que contesta: «no hay» es una respuesta.
  const [paraAgregar, setParaAgregar] = useState<CatalogProduct[]>();
  /** Lo que se buscó para traer `paraAgregar`: de ahí sale el cartel de vacío. */
  const [buscado, setBuscado] = useState("");
  const [errorAlBuscar, setErrorAlBuscar] = useState("");
  // La selección como conjunto (SISTEMA-175): con 60.000 productos,
  // "seleccionar todos" preguntaba por cada uno recorriendo la lista entera.
  const seleccionados = useMemo(() => new Set(selection), [selection]);
  const paginaDeLaLista = servidor.pagina;
  const preciosDeLaLista = useMemo(() => {
    if (!enServidor) return indiceDePrecios(selected?.prices ?? []);
    const precios = new Map(
      preciosVistos.lista === selectedId ? preciosVistos.precios : undefined,
    );
    // Los de la página que se dibuja, en el mismo dibujo: sin esto la fila
    // salía un instante con «Sin precio» (SISTEMA-194).
    for (const precio of paginaDeLaLista?.precios ?? [])
      precios.set(precio.productId, precio.amountMinor);
    return precios;
  }, [enServidor, preciosVistos, selectedId, selected, paginaDeLaLista]);
  // El Precio general también se ajusta acá (SISTEMA-161); lo que no se
  // hace en él es agregar o quitar productos, porque todos lo usan.
  const esGeneral = selected?.name === "Precio general";
  const readOnly = !selected;
  const changes = Object.values(draft);
  useEffect(() => {
    if (!changes.length) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes.length]);
  const cargarListas = async () => {
    try {
      const resumidas = await listasResumidas(token, organizationId);
      // Recién volvió internet y todavía se ve la copia: siguen sus precios
      // hasta que llega la página del servidor.
      return resumidas.map((lista) => ({
        ...lista,
        prices: lista.prices?.length
          ? lista.prices
          : (listasRef.current.find((l) => l.id === lista.id)?.prices ?? []),
      }));
    } catch (causa) {
      if (!(causa instanceof SinConexionError)) throw causa;
      const completas = await getPriceLists(token, organizationId);
      setListasConPrecios(true);
      return completas;
    }
  };
  // Sin las listas no hay página que pedir: se dice y se ofrece reintentar.
  const [listasFallaron, setListasFallaron] = useState(false);
  const load = async () => {
    const next = await cargarListas();
    setListasFallaron(false);
    setPreciosVistos({ lista: "", precios: new Map() });
    setRecargaLista((n) => n + 1);
    setLists(next);
    setSelectedId((id) => preservePriceListSelection(next, id));
  };
  // Sólo la selección inicial. Al abrir se revalidan resumen y página en paralelo.
  useEffect(() => {
    if (active || !precargar || selectedId) return;
    let vigente = true;
    void enFondo(
      async () => {
        if (!vigente) return;
        const listas = await listasResumidas(token, organizationId);
        if (!vigente) return;
        setLists(listas);
        setSelectedId((id) => preservePriceListSelection(listas, id));
      },
      "inicial",
      "Listas de precios",
    ).catch(() => {});
    return () => {
      vigente = false;
    };
  }, [active, precargar, selectedId, token, organizationId]);
  useEffect(() => {
    if (!active) return;
    let current = true;
    void cargarListas()
      .then((next) => {
        if (current) {
          setListasFallaron(false);
          setLists(next);
          setSelectedId((id) => preservePriceListSelection(next, id));
        }
      })
      .catch((error) => {
        if (!current) return;
        setListasFallaron(true);
        onError(String(error.message));
      });
    return () => {
      current = false;
    };
  }, [active, token, organizationId, products, usarCopia, revisionDeDatos]); // eslint-disable-line react-hooks/exhaustive-deps
  // Pestaña "Para revisar" (SISTEMA-161): compras más caras de productos que
  // no toman el PVP. Sin conexión no se cuenta; queda el último número.
  const [pestana, setPestana] = useEnPantalla<"listas" | "revisar">(
    "listas.pestana",
    "listas",
  );
  const [paraRevisar, setParaRevisar] = useState(0);
  const contarParaRevisar = () =>
    getCantidadParaRevisar(token, organizationId)
      .then((r) => setParaRevisar(r.cantidad + (r.sinActualizar ?? 0)))
      .catch(() => {});
  useEffect(() => {
    if (active && puedeRevisarPrecios) void contarParaRevisar();
  }, [active, puedeRevisarPrecios, token, organizationId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const abrir = () => setPestana("revisar");
    window.addEventListener(EVENTO_ABRIR_PARA_REVISAR, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR_PARA_REVISAR, abrir);
  }, [setPestana]);
  const execute = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo completar la operación.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const amount = (id: string) =>
    Object.hasOwn(draft, id)
      ? draft[id]!.amountMinor
      : (preciosDeLaLista.get(id) ?? null);
  // Con decenas de miles de productos (SISTEMA-175): se calcula una vez por
  // cambio y la búsqueda se filtra diferida, así escribir no se traba.
  const included = useMemo(
    () =>
      enServidor
        ? []
        : products.filter((product) =>
            Object.hasOwn(draft, product.id)
              ? draft[product.id]!.amountMinor !== null
              : preciosDeLaLista.has(product.id),
          ),
    [products, draft, preciosDeLaLista, enServidor],
  );
  // Con conexión, de las opciones del catálogo (no recorriendo los productos).
  const [opciones, setOpciones] = useState<CatalogOptions>();
  useEffect(() => {
    if (!active || !enServidor) return;
    let current = true;
    void getCatalogOptions(token, organizationId)
      .then((next) => {
        if (current) setOpciones(next);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [active, enServidor, token, organizationId]);
  const { categories, laboratories } = useMemo(() => {
    if (enServidor)
      return {
        categories: (opciones?.categories ?? []).map(
          (c) => [c.id, c.path ?? c.name] as [string, string],
        ),
        laboratories: (opciones?.laboratories ?? []).map(
          (l) => [l.id, l.name] as [string, string],
        ),
      };
    const categorias = new Map<string, string>(),
      laboratorios = new Map<string, string>();
    for (const { category, laboratory } of products) {
      if (category) categorias.set(category.id, category.path ?? category.name);
      if (laboratory) laboratorios.set(laboratory.id, laboratory.name);
    }
    return { categories: [...categorias], laboratories: [...laboratorios] };
  }, [products, enServidor, opciones]);
  const matches = (product: CatalogProduct, text: string) =>
    !text || textoDeBusqueda(product).includes(text.toLocaleLowerCase());
  // Lo que se puede sumar a la lista: sólo se arma con la ventana abierta.
  const candidatos =
    modal === "add"
      ? (enServidor ? paraAgregar : products)?.filter(
          (p) => amount(p.id) === null && (enServidor || matches(p, addQuery)),
        )
      : undefined;
  const busqueda = useDeferredValue(query);
  const visible = useMemo(
    () =>
      enServidor
        ? []
        : !busqueda && !category && !laboratory && !tipoPrecio
          ? included
          : included.filter(
              (p) =>
                matches(p, busqueda) &&
                (!category || p.category?.id === category) &&
                (!laboratory || p.laboratory?.id === laboratory) &&
                (!tipoPrecio || (tipoPrecio === "CON_PVP") === conPvp(p)),
            ),
    [included, busqueda, category, laboratory, tipoPrecio, enServidor],
  );
  // Con PVP lo siguen con su % nuevo; fraccionados y los de una fuente que no
  // se actualiza quedan a mano (SISTEMA-205, igual que la API).
  const conPvpAlGuardar = changes.flatMap((c) => {
    const producto = productoConocido(c.productId);
    return producto &&
      conPvp(producto) &&
      !producto.priceManual &&
      c.amountMinor
      ? [producto]
      : [];
  });
  const siguenAlGuardar = conPvpAlGuardar.filter(
    (p) =>
      p.priceDivisor == null &&
      p.externalReferenceSource !== "preciosderemedios" &&
      (p.saleUnit === "BOX" || p.aumentoPvpMinor != null),
  ).length;
  const aManoAlGuardar = conPvpAlGuardar.length - siguenAlGuardar;
  // Con conexión: la página del servidor, sin lo que se quita en el borrador
  // y, arriba de la primera, lo que se agrega y todavía no se guardó.
  const agregados = enServidor
    ? changes.flatMap((c) => {
        const producto =
          c.expectedMinor === null && c.amountMinor !== null
            ? vistos.get(c.productId)
            : undefined;
        return producto ? [producto] : [];
      })
    : [];
  const totalVisible = enServidor
    ? (servidor.pagina?.total ?? 0) + agregados.length
    : visible.length;
  // Todavía no llegó la página: no se dice que la lista está vacía.
  const sinLista = enServidor
    ? !servidor.pagina
    : origen.armando || origen.sinDatos || !listasConPrecios;
  const pages = Math.max(1, Math.ceil(totalVisible / 10));
  const currentPage =
    enServidor && servidor.cargando ? page : Math.min(page, pages);
  const rows = enServidor
    ? [
        ...(currentPage === 1 ? agregados : []),
        ...(servidor.pagina?.items ?? []).filter(
          (p) => draft[p.id]?.amountMinor !== null,
        ),
      ]
    : visible.slice((currentPage - 1) * 10, currentPage * 10);
  const cantidadPublicada = useMemo(() => {
    if (!selected) return 0;
    if (selected.cantidad !== undefined) return selected.cantidad;
    if (!enServidor && !changes.length) return included.length;
    let cantidad = 0;
    for (const precio of selected.prices)
      if (productoPorId(products, precio.productId)) cantidad++;
    return cantidad;
  }, [selected, enServidor, products, included, changes.length]);
  const cantidadDeLaLista = enServidor
    ? (selected?.cantidad ?? 0)
    : included.length;
  const changePrice = (id: string, value: string | null) => {
    const before = preciosDeLaLista.get(id) ?? null;
    setDraft((current) => {
      const next = { ...current };
      if (before === value) delete next[id];
      else
        next[id] = { productId: id, expectedMinor: before, amountMinor: value };
      return next;
    });
    requestId.current = crypto.randomUUID();
  };
  const switchList = (id: string) => {
    if (busy || id === selectedId) return;
    if (
      changes.length &&
      !window.confirm(
        "Hay cambios sin guardar. ¿Descartarlos para cambiar de lista?",
      )
    )
      return;
    setSelectedId(id);
    setDraft({});
    setSelection([]);
    setPage(1);
    setMessage("");
    setMenu(undefined);
  };
  /** Ajuste de los filtrados o elegidos; desde el menú de una fila, sólo ese producto. */
  const openIncrease = (soloEste?: string) => {
    if (changes.length) {
      setMessage(
        "Guardá o descartá los cambios pendientes antes de preparar un ajuste.",
      );
      return;
    }
    const filtrados = enServidor ? [] : visible.map((p) => p.id);
    const filtros = filtrosDeLaLista({
      q: busqueda,
      categoryId: category,
      laboratoryId: laboratory,
      tipoPrecio,
    });
    const elegido = soloEste
      ? { ...filtros, soloIds: [soloEste] }
      : enServidor
        ? seleccionados.size
          ? seleccionados.size <= TOPE_ELEGIDOS
            ? { ...filtros, soloIds: [...seleccionados] }
            : null
          : filtros
        : alcanceDelAjuste(filtros, filtrados, seleccionados);
    if (!elegido) {
      setMessage(
        "Elegiste demasiados productos sueltos. Filtrá la lista o elegí todos los filtrados.",
      );
      return;
    }
    const sueltos = soloEste
      ? 1
      : enServidor
        ? seleccionados.size
        : filtrados.filter((id) => seleccionados.has(id)).length;
    contando.current?.abort();
    setAlcance(elegido);
    setCantidadElegida(
      sueltos || (enServidor ? totalVisible : filtrados.length),
    );
    setIncrease("");
    setDirection("UP");
    setMessage("");
    setPreview(null);
    setPreviewError("");
    setModal("increase");
    setMenu(undefined);
  };
  const guardarAjuste = async () => {
    if (!preview || !alcance || valorDelAjuste === null || pending.current)
      return;
    pending.current = true;
    setBusy(true);
    setPreviewError("");
    try {
      const resultado = await aplicarAjuste(token, organizationId, selectedId, {
        ...alcance,
        mode,
        value: valorDelAjuste,
        requestId: ajusteId.current,
        esperados: preview.cantidad,
        listaActualizada: preview.listaActualizada,
      });
      setModal(null);
      setSelection([]);
      // Un vinculado pudo quedar a mano: el catálogo de la pantalla se recarga.
      onPreciosCambiados?.();
      await load();
      setGuardado(
        resultado.cambiados === 1
          ? "Ajuste guardado: 1 precio."
          : `Ajuste guardado: ${resultado.cambiados.toLocaleString("es-AR")} precios.`,
      );
    } catch (error) {
      setPreviewError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el ajuste.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const save = () =>
    execute(async () => {
      await saveListChanges(
        token,
        organizationId,
        selectedId,
        requestId.current,
        changes,
        // El Precio general se cambia sólo con conexión (sin respaldo en la PC).
        esGeneral ? undefined : branchId,
        changes.length > 1000
          ? (hechos, total) => setAvance({ hechos, total })
          : undefined,
      ).finally(() => setAvance(undefined));
      // Un vinculado pudo quedar a mano: el catálogo de la pantalla se recarga.
      onPreciosCambiados?.();
      setPorSoltar({ pagina: paginaRef.current });
      requestId.current = crypto.randomUUID();
      setSelection([]);
      await load().catch((causa: unknown) => {
        setPorSoltar(undefined);
        setDraft({});
        throw causa;
      });
      setGuardado("Cambios guardados.");
    });
  if (!active) return null;
  const pestanas = puedeRevisarPrecios && (
    <div
      role="tablist"
      aria-label="Listas de precios"
      className="inline-flex gap-1 rounded-xl bg-slate-100 p-1 text-sm"
    >
      {(
        [
          { id: "listas", label: "Listas" },
          {
            id: "revisar",
            label: `Para revisar${paraRevisar ? ` (${paraRevisar})` : ""}`,
          },
        ] as const
      ).map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={pestana === item.id}
          onClick={() => setPestana(item.id)}
          className={`rounded-lg px-4 py-2 ${pestana === item.id ? "bg-white font-semibold text-teal-800 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
  if (pestanas && pestana === "revisar")
    return (
      <div className="space-y-5">
        {pestanas}
        <PreciosRevisarPanel
          token={token}
          organizationId={organizationId}
          onCambio={() => {
            void load().catch(() => {});
            void contarParaRevisar();
            onPreciosCambiados?.();
          }}
        />
      </div>
    );
  return (
    <div className="space-y-5">
      {pestanas}
      <section
        aria-label="Lista de precios seleccionada"
        className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-xl border border-slate-200 bg-white px-5 py-3"
      >
        <div className="contents">
          <div className="sr-only">
            <h2 className="font-semibold text-slate-800">
              Tus listas de precios
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Elegí una lista para consultar o administrar sus precios.
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-3">
            <div className="w-full sm:w-64">
              <ProductFilterSelect
                label="Lista de precios"
                icon={<Tags size={18} />}
                value={selectedId}
                disabled={busy || !lists.length}
                options={[
                  ...(selectedId
                    ? []
                    : [{ value: "", label: "Seleccionar lista" }]),
                  ...lists.map((list) => ({
                    value: list.id,
                    label: list.name,
                  })),
                ]}
                onChange={switchList}
              />
            </div>
            <button
              className={`${primary} h-12`}
              disabled={busy || changes.length > 0}
              title={
                changes.length
                  ? "Guardá o descartá los cambios antes de crear otra lista"
                  : undefined
              }
              onClick={() => {
                setName("");
                setIncludeAll(false);
                setMessage("");
                setModal("create");
              }}
            >
              <Plus size={16} />
              Crear nueva lista
            </button>
          </div>
        </div>
        <div className="order-first min-w-0 flex-[1_1_480px]">
          {lists
            .filter((list) => list.id === selectedId)
            .map((list) => (
              <article
                key={list.id}
                className="flex flex-wrap items-center gap-3 text-left"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-100 text-teal-700">
                  <Tags size={20} />
                </span>
                <div className="min-w-0 flex-1 basis-40">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold break-words">
                      {list.name}
                    </h3>
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 text-sm font-medium text-teal-700">
                      Activa
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-slate-500">
                    <span>
                      <strong className="font-semibold tabular-nums text-slate-800">
                        {cantidadPublicada.toLocaleString("es-AR")}
                      </strong>{" "}
                      productos
                    </span>
                    <span className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                      <CalendarDays size={15} className="shrink-0" />
                      Última actualización{" "}
                      {list.updatedAt
                        ? new Date(list.updatedAt).toLocaleString("es-AR", {
                            hourCycle: "h23",
                            dateStyle: "short",
                            timeStyle: "short",
                          })
                        : "Sin cambios"}
                    </span>
                  </div>
                </div>
                {list.name === "Precio general" ? null : (
                  <button
                    className={secondary}
                    disabled={busy || changes.length > 0}
                    title={
                      changes.length
                        ? "Guardá o descartá los precios pendientes antes de editar la lista"
                        : undefined
                    }
                    onClick={() => {
                      setName(list.name);
                      setFallbackListId(list.fallbackPriceListId ?? "");
                      setMessage("");
                      setModal("edit");
                    }}
                  >
                    <Pencil size={16} />
                    Editar lista
                  </button>
                )}
              </article>
            ))}
        </div>
      </section>
      <div className="flex flex-wrap gap-2 rounded-xl border bg-white p-4">
        <label className="relative min-w-64 flex-1">
          <Search size={16} className="absolute left-3 top-4 text-slate-400" />
          <input
            aria-label="Buscar producto"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Nombre, principio activo o código"
            className="h-12 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-base shadow-sm"
          />
        </label>
        <div className="w-full sm:w-44">
          <ProductFilterSelect
            label="Categoría"
            icon={<Box size={18} />}
            value={category}
            options={[
              { value: "", label: "Todas" },
              ...categories.map(([value, label]) => ({ value, label })),
            ]}
            onChange={(value) => {
              setCategory(value);
              setPage(1);
            }}
          />
        </div>
        <div className="w-full sm:w-44">
          <ProductFilterSelect
            label={t("Laboratorio")}
            icon={<IconoLaboratorio size={18} />}
            value={laboratory}
            options={[
              { value: "", label: "Todos" },
              ...laboratories.map(([value, label]) => ({ value, label })),
            ]}
            onChange={(value) => {
              setLaboratory(value);
              setPage(1);
            }}
          />
        </div>
        {conBase && (
          <div className="w-full sm:w-44">
            <ProductFilterSelect
              label="Precio"
              icon={<Tags size={18} />}
              value={tipoPrecio}
              options={[
                { value: "", label: "Todos" },
                { value: "SIN_PVP", label: "Sin PVP (con margen)" },
                { value: "CON_PVP", label: "Con PVP" },
              ]}
              onChange={(value) => {
                setTipoPrecio(value as "" | "CON_PVP" | "SIN_PVP");
                setPage(1);
              }}
            />
          </div>
        )}
        <button
          disabled={readOnly || esGeneral || busy}
          className={`${secondary} h-12`}
          onClick={() => {
            setAddIds([]);
            setAddQuery("");
            setParaAgregar(undefined);
            setModal("add");
          }}
        >
          <Plus size={16} />
          Productos
        </button>
        <button
          disabled={readOnly || busy || !totalVisible}
          className={`${secondary} h-12`}
          onClick={() => openIncrease()}
        >
          <TrendingUp size={16} />
          Ajuste masivo
        </button>
        <button
          disabled={!cantidadDeLaLista || busy || !!changes.length}
          className={`${secondary} h-12`}
          onClick={() => {
            setName(defaultPriceListTitle());
            setSubtitle("");
            setModal("export");
          }}
        >
          <Download size={16} />
          Exportar PDF
        </button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_220px] 2xl:grid-cols-[minmax(0,1fr)_260px]">
        <section className="overflow-x-auto rounded-xl border bg-white">
          <table className="w-full min-w-[820px] text-left text-base">
            <thead className="bg-slate-50 text-sm text-slate-500">
              <tr>
                <th className="p-3">
                  <input
                    type="checkbox"
                    aria-label={
                      enServidor
                        ? "Seleccionar los productos de la página"
                        : "Seleccionar productos filtrados"
                    }
                    disabled={readOnly}
                    checked={
                      enServidor
                        ? !!rows.length &&
                          rows.every((p) => seleccionados.has(p.id))
                        : !!visible.length &&
                          visible.length <= seleccionados.size &&
                          visible.every((p) => seleccionados.has(p.id))
                    }
                    onChange={(e) =>
                      enServidor
                        ? setSelection((ids) => {
                            const pagina = rows.map((p) => p.id);
                            const resto = ids.filter(
                              (id) => !pagina.includes(id),
                            );
                            return e.target.checked
                              ? [...resto, ...pagina]
                              : resto;
                          })
                        : setSelection(
                            e.target.checked ? visible.map((p) => p.id) : [],
                          )
                    }
                  />
                </th>
                <th>Producto</th>
                <th className="whitespace-nowrap p-3">Categoría / lab.</th>
                <th className="whitespace-nowrap p-3 text-right">
                  Precio actual
                </th>
                <th className="whitespace-nowrap p-3 text-center">
                  Nuevo precio
                </th>
                <th className="p-3">Estado</th>
                <th className="p-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((product) => (
                <tr key={product.id} className="border-t border-slate-100">
                  <td className="p-3">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${product.name}`}
                      disabled={readOnly}
                      checked={seleccionados.has(product.id)}
                      onChange={(e) =>
                        setSelection((ids) =>
                          e.target.checked
                            ? [...ids, product.id]
                            : ids.filter((id) => id !== product.id),
                        )
                      }
                    />
                  </td>
                  <td className="min-w-44 py-3">
                    <strong className="font-semibold">{product.name}</strong>
                    <p className="mt-0.5 text-sm text-slate-500">
                      {product.presentation}
                    </p>
                  </td>
                  <td className="p-3 text-sm text-slate-500">
                    {product.category?.path ??
                      product.category?.name ??
                      "Sin categoría"}
                    <br />
                    {product.laboratory?.name ?? t("Sin laboratorio")}
                  </td>
                  <td className="whitespace-nowrap p-3 text-right font-medium tabular-nums">
                    {money(preciosDeLaLista.get(product.id))}
                  </td>
                  <td className="whitespace-nowrap p-3 text-center font-medium text-teal-800">
                    {readOnly ? (
                      "—"
                    ) : (
                      <ListPriceInput
                        key={`${selectedId}:${product.id}`}
                        name={product.name}
                        amount={draft[product.id]?.amountMinor}
                        disabled={busy}
                        onChange={(value) =>
                          changePrice(
                            product.id,
                            value ??
                              preciosDeLaLista.get(product.id) ??
                              product.prices[0]?.amountMinor ??
                              null,
                          )
                        }
                      />
                    )}
                  </td>
                  <td className="whitespace-nowrap p-3 text-sm">
                    {draft[product.id] ? (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800">
                        Pendiente
                      </span>
                    ) : (
                      "Sin cambios"
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <button
                        aria-label={`Editar producto ${product.name}`}
                        title="Editar datos del producto"
                        disabled={busy}
                        className="disabled:opacity-30"
                        onClick={() => {
                          setMenu(undefined);
                          onEditProduct(product);
                        }}
                      >
                        <Pencil size={18} />
                      </button>
                      <button
                        aria-label={`Acciones de ${product.name}`}
                        aria-expanded={menu === product.id}
                        disabled={readOnly || esGeneral || busy}
                        className="disabled:opacity-30"
                        onClick={(event) => {
                          const rect =
                            event.currentTarget.getBoundingClientRect();
                          setMenuPosition({
                            left: Math.max(
                              8,
                              Math.min(
                                rect.right - 220,
                                window.innerWidth - 228,
                              ),
                            ),
                            top: Math.max(
                              8,
                              Math.min(
                                rect.bottom + 6,
                                window.innerHeight - 112,
                              ),
                            ),
                          });
                          setMenu(menu === product.id ? undefined : product.id);
                        }}
                      >
                        <MoreHorizontal size={20} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && sinLista ? (
            <p className="p-8 text-center text-base text-slate-500">
              {origen.sinDatos ? (
                SIN_COPIA_EN_LA_PC
              ) : listasFallaron || servidor.error ? (
                <SinRespuesta
                  onReintentar={() =>
                    void load().catch((causa: unknown) =>
                      onError(
                        causa instanceof Error
                          ? causa.message
                          : "No se pudieron cargar las listas.",
                      ),
                    )
                  }
                />
              ) : (
                "\u00a0"
              )}
            </p>
          ) : null}
          {!rows.length && !sinLista && (
            <p className="p-8 text-center text-base text-slate-500">
              No hay productos en esta selección.
              {!readOnly && " Agregá productos a la lista."}
            </p>
          )}
          <Pagination
            integrated
            sinDatos={!rows.length && sinLista}
            total={totalVisible}
            currentPage={currentPage}
            totalPages={pages}
            noun="productos"
            label="Páginas de precios"
            onChange={setPage}
          />
        </section>
        <aside className="space-y-4 rounded-xl border bg-white p-5">
          <h2 className="text-lg font-semibold">Resumen de la selección</h2>
          <p className="text-sm text-slate-500">
            Productos visibles{" "}
            <strong className="block text-2xl text-slate-800">
              {!rows.length && sinLista
                ? "—"
                : totalVisible.toLocaleString("es-AR")}
            </strong>
          </p>
          <p className="text-sm text-slate-500">
            Seleccionados{" "}
            <strong className="block text-2xl text-slate-800">
              {enServidor
                ? seleccionados.size
                : visible.filter((p) => seleccionados.has(p.id)).length}
            </strong>
          </p>
          <p className="text-sm text-slate-500">
            Cambios pendientes{" "}
            <strong className="block text-2xl text-amber-700">
              {changes.length}
            </strong>
          </p>
          <button
            disabled={readOnly || !changes.length || busy}
            className={`${primary} w-full`}
            onClick={() => void save()}
          >
            {avance
              ? `Guardando ${avance.hechos.toLocaleString("es-AR")} de ${avance.total.toLocaleString("es-AR")}…`
              : busy
                ? "Guardando…"
                : "Guardar cambios"}
          </button>
          <button
            disabled={!changes.length || busy}
            className={`${secondary} w-full`}
            onClick={() => {
              setDraft({});
              requestId.current = crypto.randomUUID();
            }}
          >
            Descartar cambios
          </button>
          <p className="text-sm text-slate-500">
            {esGeneral && aManoAlGuardar > 0 && (
              <span className="mb-2 block font-medium text-amber-700">
                {textoQuedanAMano(aManoAlGuardar)}
              </span>
            )}
            {esGeneral && siguenAlGuardar > 0 && (
              <span className="mb-2 block">
                {textoSiguenAlPvp(siguenAlGuardar)}
              </span>
            )}
            Los cambios se aplican solo a {selected?.name}. Los productos no
            incluidos usan{" "}
            {lists.find((list) => list.id === selected?.fallbackPriceListId)
              ?.name
              ? `primero ${lists.find((list) => list.id === selected?.fallbackPriceListId)?.name} y luego Precio general`
              : "Precio general"}{" "}
            al vender.
          </p>
        </aside>
      </div>
      {message && (
        <p role="status" className="rounded-lg border bg-white p-3 text-sm">
          {message}
        </p>
      )}
      {/* Lo guardado se avisa como en el resto del sistema (SISTEMA-125). */}
      {guardado && (
        <StatusToast
          key={guardado}
          message={guardado}
          onClose={() => setGuardado("")}
        />
      )}
      {modal && (
        <Modal
          title={
            {
              create: "Crear lista de precios",
              edit: "Editar lista",
              add: "Agregar productos",
              increase: "Ajuste de precios",
              export: "Exportar lista en PDF",
            }[modal]
          }
          onClose={() => {
            if (!busy) setModal(null);
          }}
        >
          {modal === "edit" && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void execute(async () => {
                  await renamePriceList(
                    token,
                    organizationId,
                    selectedId,
                    name.trim(),
                    fallbackListId || null,
                    branchId,
                  );
                  await load();
                  setModal(null);
                  setGuardado("Lista actualizada.");
                });
              }}
            >
              <label className="block text-sm">
                Nombre de la lista
                <input
                  autoFocus
                  required
                  minLength={2}
                  maxLength={120}
                  className={`${field} mt-2`}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <div className="mt-4 text-sm">
                <p className="mb-2">Si el producto no está en esta lista</p>
                <ProductFilterSelect
                  compact
                  label="Si el producto no está en esta lista"
                  icon={null}
                  value={fallbackListId}
                  options={[
                    { value: "", label: "Usar Precio general" },
                    ...lists
                      .filter(
                        (list) =>
                          list.id !== selectedId &&
                          list.name !== "Precio general",
                      )
                      .map((list) => ({
                        value: list.id,
                        label: `Usar ${list.name}`,
                      })),
                  ]}
                  onChange={setFallbackListId}
                />
              </div>
              <p className="mt-2 rounded-lg bg-teal-50 p-3 text-sm text-teal-800">
                Orden al vender: {name.trim() || "Esta lista"} →{" "}
                {fallbackListId
                  ? `${lists.find((list) => list.id === fallbackListId)?.name ?? "Lista de respaldo"} → `
                  : ""}
                Precio general.
                {fallbackListId &&
                  " Se consulta sólo esa lista de respaldo, no sus propias asociaciones."}
              </p>
              <p className="mt-3 text-sm text-slate-500">
                Cambiar el nombre no modifica los productos, sus precios ni los
                clientes asignados.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  className={secondary}
                  onClick={() => setModal(null)}
                >
                  Cancelar
                </button>
                <button
                  disabled={busy || name.trim().length < 2}
                  className={primary}
                >
                  Guardar lista
                </button>
              </div>
            </form>
          )}
          {modal === "create" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void execute(async () => {
                  const created = await createPriceList(
                    token,
                    organizationId,
                    name,
                    includeAll,
                    branchId,
                  );
                  const next = await cargarListas();
                  setLists(next);
                  setSelectedId(created.id);
                  setDraft({});
                  setSelection([]);
                  setPage(1);
                  setModal(null);
                  if (!includeAll) {
                    setAddIds([]);
                    setAddQuery("");
                    setModal("add");
                  }
                });
              }}
            >
              <label className="text-sm">
                Nombre
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  className={`${field} mt-2`}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <fieldset
                className="my-5 grid gap-3 sm:grid-cols-2"
                disabled={busy}
              >
                <legend className="mb-3 text-sm font-medium">
                  ¿Qué productos querés incluir?
                </legend>
                {[false, true].map((all) => (
                  <label
                    key={String(all)}
                    className={`cursor-pointer rounded-xl border p-4 ${includeAll === all ? "border-teal-500 bg-teal-50" : "border-slate-200"}`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <input
                        type="radio"
                        name="list-type"
                        checked={includeAll === all}
                        onChange={() => setIncludeAll(all)}
                      />
                      {all ? "Todos los productos" : "Personalizada"}
                    </span>
                    <p className="mt-2 text-sm leading-relaxed text-slate-500">
                      {all
                        ? `Copia los precios generales de ${enServidor ? "todos los" : `los ${products.length}`} productos activos. Después podés ajustarlos.`
                        : "Elegís los productos que querés incluir. Los demás mantienen su precio general al vender."}
                    </p>
                  </label>
                ))}
              </fieldset>
              <button
                disabled={
                  busy || name.trim().toLocaleLowerCase() === "precio general"
                }
                className={primary}
              >
                Crear lista
              </button>
            </form>
          )}
          {modal === "add" && (
            <>
              <input
                className={field}
                placeholder="Buscar productos para agregar"
                value={addQuery}
                onChange={(e) => setAddQuery(e.target.value)}
              />
              <button
                className={`${secondary} my-3`}
                onClick={() =>
                  setAddIds(
                    (candidatos ?? [])
                      .filter((p) => p.prices[0])
                      .map((p) => p.id),
                  )
                }
              >
                {enServidor
                  ? "Seleccionar los que se ven"
                  : "Seleccionar filtrados"}
              </button>
              {/* Alto fijo: la ventana no salta al llegar o al buscar. */}
              <div className="h-80 max-h-[45dvh] overflow-auto">
                {/* Hasta 200 a la vista (SISTEMA-175): dibujar miles de renglones
                    trababa la ventana. Buscar acota el resto. */}
                {errorAlBuscar ? (
                  <p
                    role="alert"
                    className="py-6 text-center text-sm text-red-700"
                  >
                    {errorAlBuscar}
                  </p>
                ) : null}
                {!candidatos && !errorAlBuscar ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    <Espera>Buscando productos…</Espera>
                  </p>
                ) : null}
                {candidatos && !candidatos.length && !errorAlBuscar ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    {(enServidor ? buscado : addQuery).trim()
                      ? "No hay productos para agregar con esa búsqueda."
                      : "Todos los productos ya están en esta lista."}
                  </p>
                ) : null}
                {candidatos?.slice(0, RENGLONES_A_LA_VISTA).map((product) => (
                  <label
                    key={product.id}
                    className="flex items-center gap-3 border-t py-3 text-base"
                  >
                    <input
                      type="checkbox"
                      disabled={!product.prices[0]}
                      checked={elegidosParaAgregar.has(product.id)}
                      onChange={(e) =>
                        setAddIds((ids) =>
                          e.target.checked
                            ? [...ids, product.id]
                            : ids.filter((id) => id !== product.id),
                        )
                      }
                    />
                    <span className="flex-1">{product.name}</span>
                    {money(product.prices[0]?.amountMinor)}
                  </label>
                ))}
              </div>
              <button
                disabled={!addIds.length}
                className={`${primary} mt-4`}
                onClick={() => {
                  for (const id of addIds) {
                    const price = productoConocido(id)?.prices[0]?.amountMinor;
                    if (price !== undefined) changePrice(id, price);
                  }
                  setModal(null);
                }}
              >
                Agregar {addIds.length} a los cambios
              </button>
            </>
          )}
          {modal === "increase" && (
            <>
              <p className="mb-4 text-sm text-slate-500">
                {cantidadElegida === 0 ? (
                  "Ningún producto con esa elección en "
                ) : (
                  <>
                    Ajustá{" "}
                    {cantidadElegida === undefined
                      ? "los productos elegidos"
                      : cantidadElegida === 1
                        ? "1 producto"
                        : `${cantidadElegida.toLocaleString("es-AR")} productos`}{" "}
                    de{" "}
                  </>
                )}
                <strong className="font-medium text-slate-700">
                  {selected?.name}
                </strong>
                {cantidadElegida === 0
                  ? "."
                  : ". Revisá la vista previa: al guardar se cambian todos juntos."}
                {alcance &&
                sonSueltos(alcance) &&
                // Desde el menú de una fila es ese producto, no los tildados.
                !alcance.soloIds?.some((id) => !seleccionados.has(id))
                  ? t(
                      " Son los que tildaste: para elegir por categoría o laboratorio, destildalos primero.",
                    )
                  : null}
              </p>
              {alcance && !sonSueltos(alcance) && (
                <AjusteMasivoAlcance
                  alcance={alcance}
                  categorias={categories}
                  laboratorios={laboratories}
                  disabled={busy}
                  onCambiar={elegirAlcance}
                />
              )}
              <PriceAdjustmentControls
                direction={direction}
                mode={mode}
                value={increase}
                onDirectionChange={setDirection}
                onModeChange={setMode}
                onValueChange={setIncrease}
              />
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <p
                  role="status"
                  className="text-sm font-semibold text-slate-800"
                >
                  Vista previa
                  {previewLoading ? (
                    <span className="aparece-si-tarda ml-2 font-normal text-slate-500">
                      Calculando…
                    </span>
                  ) : null}
                </p>
                <span
                  className={`${preview ? "" : "invisible"} rounded-full px-3 py-1 text-sm font-medium ${direction === "DOWN" ? "bg-orange-50 text-orange-800" : "bg-teal-50 text-teal-800"}`}
                >
                  {(preview?.cambian ?? 0).toLocaleString("es-AR")} precios a{" "}
                  {direction === "DOWN" ? "bajar" : "aumentar"}
                </span>
              </div>
              {previewError && (
                <p role="alert" className="mt-2 text-sm text-red-700">
                  {previewError}
                </p>
              )}
              {esGeneral && preview && preview.pasanAMano > 0 && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  {textoQuedanAMano(preview.pasanAMano)}
                </p>
              )}
              {esGeneral && (preview?.siguenAlPvp ?? 0) > 0 && (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                  {textoSiguenAlPvp(preview!.siguenAlPvp!)}
                </p>
              )}
              <div
                aria-busy={previewLoading}
                className={`my-4 max-h-72 overflow-auto rounded-xl border border-slate-200 transition-opacity ${previewLoading && preview ? "opacity-60 delay-500" : ""}`}
              >
                <table className="w-full text-base tabular-nums">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-sm text-slate-600">
                    <tr className="text-left">
                      <th className="px-4 py-3 font-medium">Producto</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                        Precio actual
                      </th>
                      <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                        Nuevo precio
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Unos ejemplos (SISTEMA-175): el ajuste vale para todos. */}
                    {(preview?.ejemplos ?? []).map((change) => (
                      <tr
                        key={change.productId}
                        className="border-t border-slate-100 even:bg-slate-50/60"
                      >
                        <td className="min-w-48 px-4 py-3 text-slate-700">
                          {change.name}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-slate-500">
                          {money(change.expectedMinor)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${change.amountMinor === change.expectedMinor ? "text-slate-600" : direction === "DOWN" ? "text-orange-700" : "text-teal-700"}`}
                        >
                          {money(change.amountMinor)}
                        </td>
                      </tr>
                    ))}
                    {preview?.cantidad === 0 && (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-4 py-6 text-center text-sm text-slate-500"
                        >
                          No hay productos con esa elección.
                        </td>
                      </tr>
                    )}
                    {!preview && (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-4 py-6 text-center text-sm text-slate-500"
                        >
                          {previewLoading ? (
                            <Espera>Calculando la vista previa…</Espera>
                          ) : (
                            "Ingresá cuánto ajustar para ver cómo quedan los precios."
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {preview && preview.cantidad > preview.ejemplos.length ? (
                  <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
                    Y{" "}
                    {(
                      preview.cantidad - preview.ejemplos.length
                    ).toLocaleString("es-AR")}{" "}
                    productos más con el mismo ajuste.
                  </p>
                ) : null}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="max-w-sm text-sm leading-relaxed text-slate-500">
                  Se guarda enseguida, en todos los productos a la vez. Necesita
                  conexión.
                </p>
                <button
                  disabled={
                    !preview?.cambian ||
                    busy ||
                    previewLoading ||
                    !!previewError
                  }
                  className={
                    direction === "DOWN"
                      ? "inline-flex items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
                      : primary
                  }
                  onClick={() => void guardarAjuste()}
                >
                  {busy
                    ? "Guardando…"
                    : preview
                      ? `Guardar ajuste (${preview.cambian.toLocaleString("es-AR")} precios)`
                      : "Guardar ajuste"}
                </button>
              </div>
            </>
          )}
          {modal === "export" && (
            <>
              <label className="block text-sm">
                Título
                <input
                  className={`${field} mt-1`}
                  value={name}
                  maxLength={120}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="mt-4 block text-sm">
                Subtítulo / vigencia (opcional)
                <input
                  className={`${field} mt-1`}
                  value={subtitle}
                  maxLength={140}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Ej. Vigencia septiembre 2026"
                />
              </label>
              <p className="my-4 text-sm text-slate-500">
                Incluye los {cantidadDeLaLista.toLocaleString("es-AR")}{" "}
                productos guardados de esta lista, agrupados por categoría. Los
                precios inferiores al general se destacan como oferta. La
                vigencia es informativa; no programa cambios.
              </p>
              <button
                disabled={busy || !name.trim()}
                className={primary}
                onClick={() =>
                  void execute(async () => {
                    const header = await getTicketHeader(token, organizationId);
                    // Con conexión los renglones los arma el servidor.
                    const renglones = enServidor
                      ? await renglonesDelPdf(
                          token,
                          organizationId,
                          selectedId,
                        ).then((filas) =>
                          filas.map((fila) => ({
                            name: fila.name,
                            category: fila.category,
                            amountMinor: fila.amountMinor,
                            offer:
                              Number(fila.amountMinor) <
                              Number(fila.generalMinor ?? 0),
                          })),
                        )
                      : null;
                    downloadPriceListPdf({
                      title: name,
                      subtitle,
                      organization: header.name,
                      rows:
                        renglones ??
                        included.map((p) => ({
                          name: p.name,
                          category:
                            p.category?.path ??
                            p.category?.name ??
                            "Sin categoría",
                          amountMinor: amount(p.id)!,
                          offer:
                            Number(amount(p.id)) <
                            Number(p.prices[0]?.amountMinor ?? 0),
                        })),
                    });
                    setModal(null);
                  })
                }
              >
                <Download size={16} />
                Descargar PDF
              </button>
            </>
          )}
          {message && (
            <p role="status" className="mt-4 text-sm text-red-700">
              {message}
            </p>
          )}
        </Modal>
      )}
      {menu &&
        createPortal(
          <div
            ref={menuRef}
            style={menuPosition}
            className="fixed z-50 grid w-[220px] gap-1 rounded-xl border border-slate-200 bg-white p-1.5 text-sm shadow-xl"
            aria-label="Acciones del producto"
          >
            <button
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-teal-50"
              onClick={() => openIncrease(menu)}
            >
              <TrendingUp size={16} />
              Ajustar precio
            </button>
            <button
              className="rounded-lg px-3 py-2.5 text-left text-red-700 hover:bg-red-50"
              onClick={() => {
                changePrice(menu, null);
                setMenu(undefined);
              }}
            >
              Quitar de esta lista
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Vinculado al padrón (el precio puede seguir al PVP). */
function conPvp(p: {
  externalReferenceSource?: string | null;
  externalReferenceName?: string | null;
}) {
  return Boolean(p.externalReferenceSource && p.externalReferenceName);
}
