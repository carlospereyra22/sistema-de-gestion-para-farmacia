import { contadorParaRevisar } from "./lib/contador-para-revisar";
import { productoPorId } from "./lib/indice-productos";
import { useDeferredValue, useMemo, useEffect, useRef, useState } from "react";
import {
  Box,
  Boxes,
  CircleDollarSign,
  ClipboardCheck,
  Download,
  FilterX,
  ListChecks,
  PackagePlus,
  Pencil,
  Plus,
  Save,
  Search,
  Tags,
  TrendingDown,
  TrendingUp,
  Undo2,
  X,
} from "lucide-react";
import { AjusteMasivoAlcance } from "./ajuste-masivo-alcance";
import { Ayuda } from "./ayuda";
import { Boton } from "./boton";
import { Aviso, BarraDeSeccion, Dialogo, Pestanas } from "./finanzas/piezas";
import { IconoLaboratorio } from "./icono-laboratorio";
import { ListaDePreciosTabla } from "./lista-de-precios-tabla";
import { botonTexto } from "./lib/botones";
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
  sonSueltos,
  TOPE_ELEGIDOS,
  type AlcanceDelAjuste,
  type VistaPreviaDelAjuste,
} from "./lib/ajuste-masivo";
import { textoQuedanAMano, textoSiguenAlPvp } from "./lib/aumento-pvp";
import { EVENTO_ABRIR_PARA_REVISAR } from "./lib/precios-revisar-api";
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
  paraRevisar,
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
  /** Cuántos hay y cuántos falta ver (SISTEMA-209). */
  paraRevisar?: { total: number; sinVer: number };
  /** Después de revisar precios, el catálogo de la pantalla se recarga. */
  onPreciosCambiados?: () => void;
}) {
  const t = useTextosDelRubro();
  const conBase = useModulo("BASE_PVP");
  const conMedicamentos = useModulo("MEDICAMENTOS");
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
  // La que se ve al abrir; después manda la que trae la vista previa.
  const [cantidadAlAbrir, setCantidadAlAbrir] = useState(0);
  const [mode, setMode] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [increase, setIncrease] = useState("");
  const [direction, setDirection] = useState<"UP" | "DOWN">("UP");
  const [preview, setPreview] = useState<VistaPreviaDelAjuste | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const cantidadElegida = preview?.cantidad ?? cantidadAlAbrir;
  const ajusteId = useRef(crypto.randomUUID());
  const magnitud = parsePrice(increase || "0");
  const valorDelAjuste =
    magnitud === null
      ? null
      : Number(magnitud) * (direction === "DOWN" ? -1 : 1);
  useEffect(() => {
    if (!active || modal !== "increase" || !alcance) return;
    let current = true;
    setPreviewError(
      valorDelAjuste === null
        ? "Ingresá un ajuste válido con hasta dos decimales."
        : "",
    );
    // Sin cuánto ajustar, igual muestra los productos con su precio actual: así
    // se ven mientras se filtra (SISTEMA-209).
    const valor = valorDelAjuste ?? 0;
    // La cuenta anterior queda a la vista hasta que llega la nueva: vaciarla
    // con cada tecla hacía titilar la tabla (SISTEMA-194). Mientras tanto no se
    // puede guardar.
    setPreviewLoading(true);
    const timer = window.setTimeout(
      () => {
        void vistaPreviaDelAjuste(
          token,
          organizationId,
          selectedId,
          alcance,
          mode,
          valor,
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
        // La espera es por lo que se escribe; al filtrar va enseguida.
      },
      valor ? 300 : 0,
    );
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
  // Con el precio nuevo recién cuando hay algo que cambia.
  const conAjuste = Boolean(valorDelAjuste && preview?.cambian);
  const [subtitle, setSubtitle] = useState("");
  useEffect(() => {
    if (!active) setModal(null);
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
  // no toman el PVP. El número lo cuenta la campanita (`paraRevisar`).
  const [pestana, setPestana] = useEnPantalla<"listas" | "revisar">(
    "listas.pestana",
    "listas",
  );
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
  };
  /** Ajuste de los filtrados o elegidos; desde el botón de una fila, sólo ese producto. */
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
    const cantidad = sueltos || (enServidor ? totalVisible : filtrados.length);
    // Los que ya están en la página se muestran desde el principio, sin esperar
    // al servidor: la tabla no se abre vacía (SISTEMA-209).
    const enPantalla = (enServidor && servidor.cargando ? [] : rows).flatMap(
      (p) => {
        const precio = preciosDeLaLista.get(p.id);
        const va = soloEste
          ? p.id === soloEste
          : !seleccionados.size || seleccionados.has(p.id);
        return va && precio
          ? [
              {
                productId: p.id,
                name: p.name,
                expectedMinor: precio,
                amountMinor: precio,
              },
            ]
          : [];
      },
    );
    setAlcance(elegido);
    setCantidadAlAbrir(cantidad);
    setIncrease("");
    setDirection("UP");
    setMessage("");
    setPreview(
      enPantalla.length
        ? {
            cantidad,
            cambian: 0,
            pasanAMano: 0,
            fueraDeRango: 0,
            problema: null,
            listaActualizada: "",
            ejemplos: enPantalla,
          }
        : null,
    );
    setPreviewLoading(true);
    setPreviewError("");
    setModal("increase");
  };
  const abrirAgregar = () => {
    setAddIds([]);
    setAddQuery("");
    setParaAgregar(undefined);
    setMessage("");
    setModal("add");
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
  const pestanas = puedeRevisarPrecios ? (
    <Pestanas
      etiqueta="Listas de precios"
      valor={pestana}
      onChange={setPestana}
      opciones={[
        { id: "listas", label: "Listas", icono: <Tags size={16} /> },
        {
          id: "revisar",
          label: "Para revisar",
          contador: contadorParaRevisar(paraRevisar),
          icono: <ClipboardCheck size={16} />,
          ayuda:
            "Productos que subieron de costo y no cambiaron de precio solos: elegís mantener el margen, dejar el precio o cargar otro.",
        },
      ]}
    />
  ) : null;
  if (pestanas && pestana === "revisar")
    return (
      <div className="space-y-4">
        {pestanas}
        <PreciosRevisarPanel
          token={token}
          organizationId={organizationId}
          onCambio={() => {
            void load().catch(() => {});
            onPreciosCambiados?.();
          }}
        />
      </div>
    );
  const respaldo = lists.find(
    (list) => list.id === selected?.fallbackPriceListId,
  )?.name;
  const cantidadFiltros = [
    query.trim(),
    category,
    laboratory,
    tipoPrecio,
  ].filter(Boolean).length;
  const cerrarVentana = () => {
    if (!busy) setModal(null);
  };
  const avisoDeLaVentana = message ? (
    <div className="mt-4">
      <Aviso>{message}</Aviso>
    </div>
  ) : null;
  const cancelar = (
    <Boton
      icono={<X size={15} />}
      tecla="Esc"
      disabled={busy}
      onClick={cerrarVentana}
    >
      Cancelar
    </Boton>
  );
  return (
    <div className="space-y-4">
      <BarraDeSeccion pestanas={pestanas ?? <span />}>
        <Boton
          icono={<Download size={15} />}
          disabled={!cantidadDeLaLista || busy || !!changes.length}
          ayuda="Descarga la lista completa, ordenada por categoría."
          soloIcono={{
            boton:
              "@max-[27rem]:w-10 @max-[27rem]:justify-center @max-[27rem]:px-0",
            texto: "@max-[27rem]:sr-only",
          }}
          onClick={() => {
            setName(defaultPriceListTitle());
            setSubtitle("");
            setMessage("");
            setModal("export");
          }}
        >
          Exportar PDF
        </Boton>
        <Boton
          variante="suave"
          icono={<TrendingUp size={15} />}
          disabled={readOnly || busy || !totalVisible}
          ayuda={t(
            "Sube o baja muchos precios juntos: todos, una categoría o un laboratorio.",
          )}
          onClick={() => openIncrease()}
        >
          Ajuste masivo
        </Boton>
        <Boton
          variante="primario"
          icono={<Plus size={15} />}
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
          Nueva lista
        </Boton>
      </BarraDeSeccion>
      <section
        aria-label="Lista de precios seleccionada"
        className="rounded-2xl border border-slate-200/80 bg-gradient-to-r from-white to-teal-50/30 p-4 shadow-sm"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="w-full sm:w-72">
            <ProductFilterSelect
              label="Lista de precios"
              icon={<Tags size={18} />}
              value={selectedId}
              disabled={busy || !lists.length}
              options={[
                ...(selectedId
                  ? []
                  : [{ value: "", label: "Seleccionar lista" }]),
                ...lists.map((list) => ({ value: list.id, label: list.name })),
              ]}
              onChange={switchList}
            />
          </div>
          {selected && (
            <dl className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Productos</dt>
                <dd className="font-semibold tabular-nums text-slate-800">
                  {cantidadPublicada.toLocaleString("es-AR")}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Última actualización</dt>
                <dd className="font-semibold tabular-nums text-slate-800">
                  {selected.updatedAt
                    ? new Date(selected.updatedAt).toLocaleString("es-AR", {
                        hourCycle: "h23",
                        dateStyle: "short",
                        timeStyle: "short",
                      })
                    : "Sin cambios"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">
                  <span className="mr-1">Al vender</span>
                  <Ayuda titulo="Qué precio se usa al vender">
                    {esGeneral
                      ? "El Precio general vale para todos los productos y clientes. Otra lista manda sólo cuando la elegís en la venta o el cliente la tiene asignada."
                      : `Lo que cambies vale sólo en ${selected.name}. Un producto que no está en ella usa ${respaldo ? `primero ${respaldo} y después el Precio general` : "el Precio general"}.`}
                  </Ayuda>
                </dt>
                <dd className="font-semibold text-slate-800">
                  {esGeneral
                    ? "Precio de todos los productos"
                    : `Si falta, ${respaldo ?? "Precio general"}`}
                </dd>
              </div>
            </dl>
          )}
          {selected && !esGeneral && (
            <div className="flex flex-wrap gap-2">
              <Boton
                icono={<Pencil size={15} />}
                disabled={busy || changes.length > 0}
                title={
                  changes.length
                    ? "Guardá o descartá los precios pendientes antes de editar la lista"
                    : undefined
                }
                onClick={() => {
                  setName(selected.name);
                  setFallbackListId(selected.fallbackPriceListId ?? "");
                  setMessage("");
                  setModal("edit");
                }}
              >
                Editar lista
              </Boton>
              <Boton
                variante="suave"
                icono={<PackagePlus size={15} />}
                disabled={busy}
                onClick={abrirAgregar}
              >
                Agregar productos
              </Boton>
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
          <label className="flex h-12 min-w-0 flex-[1_1_100%] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:ring-2 focus-within:ring-teal-500 md:flex-[3_1_260px]">
            <Search size={17} className="shrink-0 text-teal-600" />
            <input
              aria-label="Buscar producto"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={
                conMedicamentos
                  ? "Buscar por nombre, droga o código de barras…"
                  : "Buscar por nombre o código de barras…"
              }
              className="h-full min-h-0! w-full min-w-0 border-0! bg-transparent! p-0! text-sm! shadow-none! outline-none!"
            />
          </label>
          <div className="min-w-0 flex-[1_1_calc(50%-0.75rem)] md:flex-[1_1_170px]">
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
          <div className="min-w-0 flex-[1_1_calc(50%-0.75rem)] md:flex-[1_1_170px]">
            <ProductFilterSelect
              label={t("Laboratorio")}
              icon={<IconoLaboratorio size={18} />}
              value={laboratory}
              options={[
                // "Marca: Todas" donde el laboratorio es la marca.
                { value: "", label: conMedicamentos ? "Todos" : "Todas" },
                ...laboratories.map(([value, label]) => ({ value, label })),
              ]}
              onChange={(value) => {
                setLaboratory(value);
                setPage(1);
              }}
            />
          </div>
          {conBase && (
            <div className="min-w-0 flex-[1_1_calc(50%-0.75rem)] md:flex-[1_1_170px]">
              <ProductFilterSelect
                label="Precio"
                icon={<CircleDollarSign size={18} />}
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
          <Boton
            alto="h-12"
            className="max-md:flex-1"
            icono={<FilterX size={15} />}
            disabled={!cantidadFiltros}
            onClick={() => {
              setQuery("");
              setCategory("");
              setLaboratory("");
              setTipoPrecio("");
              setPage(1);
            }}
          >
            Limpiar
          </Boton>
        </div>
      </section>
      {message && !modal && (
        <Aviso tono="atencion" onCerrar={() => setMessage("")}>
          {message}
        </Aviso>
      )}
      {/* Siempre está y, con algo para guardar, sigue a la vista al bajar: guardar no queda lejos del
          precio que se escribió ni mueve la tabla al aparecer (SISTEMA-209). */}
      <section
        aria-label="Cambios de la lista"
        className={`${changes.length || seleccionados.size ? "sticky top-[calc(var(--workspace-header-height)+8px)] z-20" : ""} flex min-h-[58px] flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-white px-4 py-2 text-sm shadow-sm ${changes.length ? "border-amber-200" : "border-slate-200"}`}
      >
        {!changes.length && !seleccionados.size && (
          <p className="text-slate-500">
            Escribí el nuevo precio en la tabla y guardá todos los cambios
            juntos.
          </p>
        )}
        {seleccionados.size > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold tabular-nums text-slate-800">
              {seleccionados.size.toLocaleString("es-AR")}{" "}
              {seleccionados.size === 1 ? "elegido" : "elegidos"}
            </span>
            <button
              type="button"
              className={botonTexto}
              onClick={() => setSelection([])}
            >
              Quitar selección
            </button>
            {!changes.length && (
              <Boton
                variante="suave"
                icono={<TrendingUp size={15} />}
                disabled={busy}
                onClick={() => openIncrease()}
              >
                Ajustar los elegidos
              </Boton>
            )}
          </div>
        )}
        {changes.length > 0 && (
          <>
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold tabular-nums text-amber-800">
                {changes.length === 1
                  ? "1 cambio sin guardar"
                  : `${changes.length.toLocaleString("es-AR")} cambios sin guardar`}
              </p>
              {esGeneral && aManoAlGuardar > 0 && (
                <p className="text-xs text-amber-700">
                  {textoQuedanAMano(aManoAlGuardar)}
                </p>
              )}
              {esGeneral && siguenAlGuardar > 0 && (
                <p className="text-xs text-slate-500">
                  {textoSiguenAlPvp(siguenAlGuardar)}
                </p>
              )}
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <Boton
                icono={<Undo2 size={15} />}
                disabled={busy}
                onClick={() => {
                  setDraft({});
                  requestId.current = crypto.randomUUID();
                }}
              >
                Descartar
              </Boton>
              <Boton
                variante="primario"
                icono={<Save size={15} />}
                disabled={readOnly || busy}
                onClick={() => void save()}
              >
                {avance
                  ? `Guardando ${avance.hechos.toLocaleString("es-AR")} de ${avance.total.toLocaleString("es-AR")}…`
                  : busy
                    ? "Guardando…"
                    : "Guardar cambios"}
              </Boton>
            </div>
          </>
        )}
      </section>
      <ListaDePreciosTabla
        token={token}
        organizationId={organizationId}
        filas={rows}
        precios={preciosDeLaLista}
        borrador={draft}
        elegidos={seleccionados}
        ocupado={busy || readOnly}
        cargando={enServidor && servidor.cargando}
        vacio={
          !sinLista ? (
            <>
              No hay productos para mostrar.
              {!esGeneral &&
                " Agregá productos a la lista o cambiá la búsqueda."}
            </>
          ) : origen.sinDatos ? (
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
          ) : undefined
        }
        onElegir={(id, elegido) =>
          setSelection((ids) =>
            elegido ? [...ids, id] : ids.filter((otro) => otro !== id),
          )
        }
        onElegirPagina={(elegir) =>
          setSelection((ids) => {
            const pagina = new Set(rows.map((p) => p.id));
            const resto = ids.filter((id) => !pagina.has(id));
            return elegir ? [...resto, ...pagina] : resto;
          })
        }
        onPrecio={(producto, monto) =>
          changePrice(
            producto.id,
            monto ??
              preciosDeLaLista.get(producto.id) ??
              producto.prices[0]?.amountMinor ??
              null,
          )
        }
        onEditar={onEditProduct}
        onAjustar={openIncrease}
        onQuitar={esGeneral ? undefined : (id) => changePrice(id, null)}
        pie={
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
        }
      />
      {/* Lo guardado se avisa como en el resto del sistema (SISTEMA-125). */}
      {guardado && (
        <StatusToast
          key={guardado}
          message={guardado}
          onClose={() => setGuardado("")}
        />
      )}
      {modal === "edit" && (
        <Dialogo
          titulo="Editar lista"
          icono={<Pencil size={18} />}
          onClose={cerrarVentana}
          pie={
            <>
              {cancelar}
              <Boton
                variante="primario"
                type="submit"
                form="editar-lista"
                icono={<Save size={15} />}
                tecla="Enter"
                disabled={busy || name.trim().length < 2}
              >
                Guardar lista
              </Boton>
            </>
          }
        >
          <form
            id="editar-lista"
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
                className={`${field} mt-1`}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <div className="mt-4 text-sm">
              <p className="mb-1">Si el producto no está en esta lista</p>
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
            <div className="mt-4">
              <Aviso
                tono="info"
                titulo={`Al vender: ${[
                  name.trim() || "Esta lista",
                  ...(fallbackListId
                    ? [
                        lists.find((list) => list.id === fallbackListId)
                          ?.name ?? "Lista de respaldo",
                      ]
                    : []),
                  "Precio general",
                ].join(" → ")}`}
              >
                {fallbackListId
                  ? "Se consulta sólo esa lista de respaldo, no sus propias asociaciones. "
                  : ""}
                Cambiar el nombre no modifica los productos, sus precios ni los
                clientes asignados.
              </Aviso>
            </div>
          </form>
          {avisoDeLaVentana}
        </Dialogo>
      )}
      {modal === "create" && (
        <Dialogo
          titulo="Nueva lista de precios"
          icono={<Tags size={18} />}
          onClose={cerrarVentana}
          pie={
            <>
              {cancelar}
              <Boton
                variante="primario"
                type="submit"
                form="crear-lista"
                icono={<Plus size={15} />}
                tecla="Enter"
                disabled={
                  busy ||
                  name.trim().length < 2 ||
                  name.trim().toLocaleLowerCase() === "precio general"
                }
              >
                Crear lista
              </Boton>
            </>
          }
        >
          <form
            id="crear-lista"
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
                if (!includeAll) abrirAgregar();
              });
            }}
          >
            <label className="block text-sm">
              Nombre
              <input
                autoFocus
                required
                minLength={2}
                maxLength={120}
                className={`${field} mt-1`}
                placeholder="Ej. Mayorista"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <fieldset
              className="mt-5 grid gap-3 sm:grid-cols-2"
              disabled={busy}
            >
              <legend className="mb-2 text-sm">
                ¿Qué productos querés incluir?
              </legend>
              {[false, true].map((all) => (
                <label
                  key={String(all)}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal-500 ${includeAll === all ? "border-teal-600 bg-marca-970" : "border-slate-200 hover:bg-slate-50"}`}
                >
                  <input
                    type="radio"
                    name="list-type"
                    className="sr-only"
                    checked={includeAll === all}
                    onChange={() => setIncludeAll(all)}
                  />
                  <span
                    aria-hidden
                    className={`grid size-8 shrink-0 place-items-center rounded-lg ${includeAll === all ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-500"}`}
                  >
                    {all ? <Boxes size={16} /> : <ListChecks size={16} />}
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="block font-semibold text-slate-800">
                      {all ? "Todos los productos" : "Personalizada"}
                    </span>
                    <span className="mt-1 block leading-relaxed text-slate-500">
                      {all
                        ? `Copia los precios generales de ${enServidor ? "todos los" : `los ${products.length}`} productos activos. Después podés ajustarlos.`
                        : "Elegís los productos que querés incluir. Los demás mantienen su precio general al vender."}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          </form>
          {avisoDeLaVentana}
        </Dialogo>
      )}
      {modal === "add" && (
        <Dialogo
          titulo="Agregar productos"
          icono={<PackagePlus size={18} />}
          onClose={cerrarVentana}
          pie={
            <>
              {cancelar}
              <Boton
                variante="primario"
                icono={<Plus size={15} />}
                disabled={!addIds.length}
                onClick={() => {
                  for (const id of addIds) {
                    const price = productoConocido(id)?.prices[0]?.amountMinor;
                    if (price !== undefined) changePrice(id, price);
                  }
                  setModal(null);
                }}
              >
                {addIds.length
                  ? `Agregar ${addIds.length.toLocaleString("es-AR")} a los cambios`
                  : "Agregar a los cambios"}
              </Boton>
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex h-10 min-w-0 flex-[1_1_240px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 shadow-sm focus-within:ring-2 focus-within:ring-teal-500">
              <Search size={16} className="shrink-0 text-teal-600" />
              <input
                aria-label="Buscar productos para agregar"
                className="h-full min-h-0! w-full min-w-0 border-0! bg-transparent! p-0! text-sm! shadow-none! outline-none!"
                placeholder="Buscar productos para agregar"
                value={addQuery}
                onChange={(e) => setAddQuery(e.target.value)}
              />
            </label>
            <Boton
              icono={<ListChecks size={15} />}
              onClick={() =>
                setAddIds(
                  (candidatos ?? [])
                    .filter((p) => p.prices[0])
                    .map((p) => p.id),
                )
              }
            >
              {enServidor ? "Elegir los que se ven" : "Elegir los filtrados"}
            </Boton>
          </div>
          {/* Alto fijo: la ventana no salta al llegar o al buscar. */}
          <div className="mt-4 h-80 max-h-[45dvh] overflow-auto rounded-xl border border-slate-200">
            {/* Hasta 200 a la vista (SISTEMA-175): dibujar miles de renglones
                trababa la ventana. Buscar acota el resto. */}
            {errorAlBuscar ? (
              <p
                role="alert"
                className="py-6 text-center text-sm text-rose-700"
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
            <div className="divide-y divide-slate-100">
              {candidatos?.slice(0, RENGLONES_A_LA_VISTA).map((product) => (
                <label
                  key={product.id}
                  className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-teal-700"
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
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-slate-800">
                      {product.name}
                    </span>
                    {product.presentation && (
                      <span className="block text-xs text-slate-500">
                        {product.presentation}
                      </span>
                    )}
                  </span>
                  <span className="whitespace-nowrap font-semibold tabular-nums text-slate-800">
                    {money(product.prices[0]?.amountMinor)}
                  </span>
                </label>
              ))}
            </div>
          </div>
          {avisoDeLaVentana}
        </Dialogo>
      )}
      {modal === "increase" && (
        <Dialogo
          titulo="Ajuste de precios"
          icono={<TrendingUp size={18} />}
          ancho="detalle"
          onClose={cerrarVentana}
          pie={
            <>
              <p className="mr-auto max-w-sm self-center text-xs leading-relaxed text-slate-500">
                Se guarda enseguida, en todos los productos a la vez. Necesita
                conexión.
              </p>
              {cancelar}
              <Boton
                variante="primario"
                icono={
                  direction === "DOWN" ? (
                    <TrendingDown size={15} />
                  ) : (
                    <TrendingUp size={15} />
                  )
                }
                disabled={
                  !preview?.cambian || busy || previewLoading || !!previewError
                }
                onClick={() => void guardarAjuste()}
              >
                {busy
                  ? "Guardando…"
                  : `${direction === "DOWN" ? "Bajar" : "Aumentar"} ${
                      preview?.cambian
                        ? preview.cambian === 1
                          ? "1 precio"
                          : `${preview.cambian.toLocaleString("es-AR")} precios`
                        : "precios"
                    }`}
              </Boton>
            </>
          }
        >
          <p className="mb-4 text-sm text-slate-500">
            {cantidadElegida === 0 ? (
              "Ningún producto con esa elección en "
            ) : (
              <>
                Ajustá{" "}
                <strong className="font-semibold tabular-nums text-slate-800">
                  {cantidadElegida === 1
                    ? "1 producto"
                    : `${cantidadElegida.toLocaleString("es-AR")} productos`}
                </strong>{" "}
                de{" "}
              </>
            )}
            <strong className="font-semibold text-slate-800">
              {selected?.name}
            </strong>
            {cantidadElegida === 0
              ? "."
              : ". Revisá la vista previa: al guardar se cambian todos juntos."}
            {alcance &&
            sonSueltos(alcance) &&
            // Desde el botón de una fila es ese producto, no los tildados.
            !alcance.soloIds?.some((id) => !seleccionados.has(id))
              ? t(
                  " Son los que tildaste: para elegir por categoría o laboratorio, destildalos primero.",
                )
              : null}
          </p>
          {/* En la PC, qué y cuánto a la izquierda y cómo queda a la derecha:
              entra todo sin desplazar. La vista previa llega hasta donde
              termina la izquierda, sin un hueco abajo. */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,378px)_minmax(0,1fr)]">
            <div className="space-y-4">
              {alcance && !sonSueltos(alcance) && (
                <AjusteMasivoAlcance
                  alcance={alcance}
                  categorias={categories}
                  laboratorios={laboratories}
                  disabled={busy}
                  onCambiar={setAlcance}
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
            </div>
            <div className="flex min-w-0 flex-col">
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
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
                {conAjuste ? (
                  <span
                    className={`rounded-md px-2 py-1 text-xs font-semibold ${direction === "DOWN" ? "bg-orange-50 text-orange-800" : "bg-teal-50 text-teal-800"}`}
                  >
                    {preview!.cambian.toLocaleString("es-AR")} precios a{" "}
                    {direction === "DOWN" ? "bajar" : "aumentar"}
                  </span>
                ) : (
                  <span className="py-1 text-xs text-slate-500">
                    Ingresá cuánto ajustar para ver el precio nuevo.
                  </span>
                )}
              </div>
              {previewError && (
                <p role="alert" className="mt-2 text-sm text-rose-700">
                  {previewError}
                </p>
              )}
              <div
                aria-busy={previewLoading}
                className={`mt-2 h-72 overflow-auto rounded-xl border border-slate-200 transition-opacity lg:h-auto lg:min-h-72 lg:flex-[1_0_0px] ${previewLoading && preview ? "opacity-60 delay-500" : ""}`}
              >
                <table className="w-full text-sm tabular-nums">
                  <thead className="sticky top-0 z-10 bg-niebla-973 text-xs uppercase tracking-wide text-slate-500">
                    <tr className="text-left">
                      <th className="px-3 py-2.5 font-semibold">Producto</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                        Actual
                      </th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                        Nuevo
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {/* Unos ejemplos (SISTEMA-175): el ajuste vale para todos. */}
                    {(preview?.ejemplos ?? []).map((change) => (
                      <tr key={change.productId}>
                        <td className="px-3 py-2.5 text-slate-700">
                          {change.name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-500">
                          {money(change.expectedMinor)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold ${change.amountMinor === change.expectedMinor ? "text-slate-600" : direction === "DOWN" ? "text-orange-700" : "text-teal-700"}`}
                        >
                          {conAjuste ? money(change.amountMinor) : "—"}
                        </td>
                      </tr>
                    ))}
                    {preview?.cantidad === 0 && (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-3 py-8 text-center text-slate-500"
                        >
                          No hay productos con esa elección.
                        </td>
                      </tr>
                    )}
                    {!preview && (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-3 py-8 text-center text-slate-500"
                        >
                          {previewLoading ? (
                            <Espera>Buscando los productos…</Espera>
                          ) : (
                            "No se pudieron mostrar los productos."
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {preview?.listaActualizada &&
                preview.cantidad > preview.ejemplos.length ? (
                  <p className="border-t border-slate-100 px-3 py-2.5 text-xs text-slate-500">
                    Y{" "}
                    {(
                      preview.cantidad - preview.ejemplos.length
                    ).toLocaleString("es-AR")}{" "}
                    productos más{conAjuste ? " con el mismo ajuste" : ""}.
                  </p>
                ) : null}
              </div>
              {esGeneral && preview && preview.pasanAMano > 0 && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {textoQuedanAMano(preview.pasanAMano)}
                </p>
              )}
              {esGeneral && (preview?.siguenAlPvp ?? 0) > 0 && (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {textoSiguenAlPvp(preview!.siguenAlPvp!)}
                </p>
              )}
            </div>
          </div>
        </Dialogo>
      )}
      {modal === "export" && (
        <Dialogo
          titulo="Exportar lista en PDF"
          icono={<Download size={18} />}
          onClose={cerrarVentana}
          pie={
            <>
              {cancelar}
              <Boton
                variante="primario"
                icono={<Download size={15} />}
                disabled={busy || !name.trim()}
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
                Descargar PDF
              </Boton>
            </>
          }
        >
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
            Subtítulo o vigencia (opcional)
            <input
              className={`${field} mt-1`}
              value={subtitle}
              maxLength={140}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ej. Vigencia septiembre 2026"
            />
          </label>
          <p className="mt-4 text-sm text-slate-500">
            Incluye los {cantidadDeLaLista.toLocaleString("es-AR")} productos
            guardados de esta lista, agrupados por categoría. Los precios
            inferiores al general se destacan como oferta. La vigencia es
            informativa; no programa cambios.
          </p>
          {avisoDeLaVentana}
        </Dialogo>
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
