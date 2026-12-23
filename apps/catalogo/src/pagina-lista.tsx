import { palabra } from "./lib/palabras";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useSearchParams } from "react-router-dom";
import {
  BadgePercent,
  ChevronRight,
  FilterX,
  Heart,
  List,
  Minus,
  PackageCheck,
  Plus,
  Search,
  X,
} from "lucide-react";

import { conAviso } from "./lib/aviso";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";
import { BarraCarrito } from "./barra-carrito";
import type { ContextoCatalogo } from "./catalogo";
import { CarritoLateral } from "./carrito-lateral";
import { SelectorLaboratorio } from "./columna-filtros";
import { DetalleProducto } from "./detalle-producto";
import { BotonFiltros, HojaFiltros } from "./hoja-filtros";
import { FotoProducto } from "./foto-producto";
import { Paginador } from "./pagina-productos";
import { useOpcionesDeFiltro } from "./lib/usar-opciones-de-filtro";
import { SelectorCategoria } from "./selector-categoria";
import { SelectorFiltro } from "./selector-filtro";
import { SemaforoStock } from "./semaforo-stock";
import {
  getProductosCatalogo,
  IngresoRequeridoError,
  marcarFavorito,
  type NivelStock,
  type OfertaDelProducto,
  type ProductoCatalogo,
} from "./lib/api";
import {
  altoBarraCarrito,
  fijarEnCarrito,
  pesos,
  totalEstimado,
  unidadesEnCarrito,
} from "./lib/carrito";
import {
  hayFiltros,
  leerFiltros,
  paramsDeFiltros,
  SIN_FILTROS,
  type Filtros,
} from "./lib/filtros";
import { textoHasta } from "./lib/lista";
import { usePuestoDeProductos } from "./lib/al-volver";
import { PRODUCTOS_POR_PAGINA, totalDePaginas } from "./lib/paginas";
import { cortaParaTarjeta } from "./lib/oferta-corta";

/**
 * Columnas de la tabla en pantallas anchas: favorito, foto, producto,
 * laboratorio, precio, oferta, stock y cantidad. Es la venta al público de la
 * farmacia: sin PVP de referencia, descuento sobre el PVP ni costos. El
 * encabezado y las filas usan la misma plantilla, así quedan alineados.
 * Producto, laboratorio y oferta crecen hasta un tope; el resto es fijo, para
 * que en pantallas muy anchas no queden huecos grandes entre columnas.
 */
const COLUMNAS =
  "xl:grid-cols-[2.25rem_3rem_minmax(14rem,1fr)_minmax(7rem,12rem)_7.5rem_minmax(10rem,14rem)_7rem_8rem] 2xl:grid-cols-[2.25rem_3rem_minmax(18rem,1fr)_minmax(9rem,16rem)_8.5rem_minmax(12rem,16rem)_7.5rem_9rem]";

type RespuestaProductos = Awaited<ReturnType<typeof getProductosCatalogo>>;

/**
 * Lista de Productos del catálogo (SISTEMA-133, de DRO-34 y DRO-36 de la
 * droguería): lo mismo que el Catálogo, pero en renglones para comparar
 * rápido. Sólo lo que sirve para la venta al público: el precio, la oferta
 * con su fecha de fin, el semáforo de stock (nunca las unidades) y los
 * favoritos de quien inició sesión. Los filtros van arriba, a lo ancho.
 */
export function CatalogoPublicoLista({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug, portada, carrito, setCarrito, recargar, cotizacion } = contexto;
  // Los mismos filtros en la dirección que el Catálogo (SISTEMA-124).
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  // La página y los interruptores: al volver de otra página siguen como se los
  // dejó; con otros filtros se vuelve a la primera (SISTEMA-194).
  const [{ pagina, conStock, conOferta, soloFavoritos }, cambiarPuesto] =
    usePuestoDeProductos(
      `${filtros.q}|${filtros.categoria}|${filtros.laboratorio}|${filtros.oferta}|${filtros.productos}`,
      { pagina: 1, conStock: false, conOferta: false, soloFavoritos: false },
    );
  const setConStock = (nuevo: boolean) =>
    cambiarPuesto(() => ({ conStock: nuevo, pagina: 1 }));
  const setConOferta = (nuevo: boolean) =>
    cambiarPuesto(() => ({ conOferta: nuevo, pagina: 1 }));
  const setSoloFavoritos = (nuevo: boolean) =>
    cambiarPuesto(() => ({ soloFavoritos: nuevo, pagina: 1 }));
  const conUsuario = Boolean(portada.user);
  // Lo último que se vio con estos filtros (SISTEMA-133): al volver, sin esqueletos.
  const usuario = portada.user?.email;
  const inicial = recordado<RespuestaProductos>(
    claveDeRecuerdo(
      slug,
      usuario,
      "lista",
      filtros.q,
      filtros.categoria,
      filtros.laboratorio,
      filtros.oferta,
      filtros.productos,
      pagina,
      conStock,
      conOferta,
      soloFavoritos && conUsuario,
    ),
  );
  const [busqueda, setBusqueda] = useState(filtros.q);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const cerrarFiltros = useCallback(() => setFiltrosAbiertos(false), []);
  const { categorias, laboratorios, ofertas, esperandoOpciones } =
    useOpcionesDeFiltro(slug, usuario);
  const [productos, setProductos] = useState<ProductoCatalogo[]>(
    () => inicial?.items ?? [],
  );
  // Favoritos tocados en esta página, antes de volver a pedir la lista.
  const [favoritos, setFavoritos] = useState<Record<string, boolean>>({});
  const [total, setTotal] = useState(() => inicial?.total ?? 0);
  const [porPagina, setPorPagina] = useState(
    () => inicial?.porPagina ?? PRODUCTOS_POR_PAGINA,
  );
  const [cargando, setCargando] = useState(() => !inicial);
  // De qué búsqueda y página es lo que se está viendo: el texto de arriba
  // cambia junto con los productos, no antes (SISTEMA-194).
  // Sin otro filtro, una lista de favoritos vacía es que no marcó ninguno.
  const sinFavoritos =
    soloFavoritos && !conStock && !conOferta && !hayFiltros(filtros);
  const [visto, setVisto] = useState(() =>
    inicial ? { q: filtros.q, pagina, sinFavoritos } : undefined,
  );
  const [falla, setFalla] = useState("");
  const [ampliado, setAmpliado] = useState<ProductoCatalogo>();
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  // "Con stock" sólo si la farmacia muestra también lo que no tiene: si no,
  // todo lo que se ve ya tiene stock.
  const filtroDeStock = Boolean(portada.showOutOfStock);

  const cambiarFiltros = useCallback(
    (nuevos: Filtros, reemplazar = false) => {
      setParams(paramsDeFiltros(nuevos), { replace: reemplazar });
    },
    [setParams],
  );

  useEffect(() => {
    setBusqueda(filtros.q);
  }, [filtros.q]);

  // La búsqueda espera a que se deje de escribir.
  useEffect(() => {
    const texto = busqueda.trim();
    if (texto === filtros.q) return;
    const espera = window.setTimeout(
      () => cambiarFiltros({ ...filtros, q: texto }, true),
      300,
    );
    return () => window.clearTimeout(espera);
  }, [busqueda, filtros, cambiarFiltros]);

  useEffect(() => {
    let vigente = true;
    const clave = claveDeRecuerdo(
      slug,
      usuario,
      "lista",
      filtros.q,
      filtros.categoria,
      filtros.laboratorio,
      filtros.oferta,
      filtros.productos,
      pagina,
      conStock,
      conOferta,
      soloFavoritos && conUsuario,
    );
    // Ya vista: se muestra tal cual y se actualiza sin atenuar la lista.
    const previa = recordado<RespuestaProductos>(clave);
    if (previa) {
      setProductos(previa.items);
      setTotal(previa.total);
      setPorPagina(previa.porPagina);
      setVisto({ q: filtros.q, pagina, sinFavoritos });
    } else setCargando(true);
    void getProductosCatalogo(slug, {
      q: filtros.q,
      categoria: filtros.categoria,
      laboratorio: filtros.laboratorio,
      oferta: filtros.oferta,
      productos: filtros.productos,
      pagina,
      soloOfertas: conOferta,
      soloConStock: conStock,
      soloFavoritos: soloFavoritos && conUsuario,
    })
      .then((datos) => {
        if (!vigente) return;
        recordar(clave, datos);
        setProductos(datos.items);
        setFavoritos({});
        setTotal(datos.total);
        setPorPagina(datos.porPagina);
        setVisto({ q: filtros.q, pagina, sinFavoritos });
        setFalla("");
      })
      .catch((cause: unknown) => {
        if (!vigente) return;
        if (cause instanceof IngresoRequeridoError) void recargar();
        setFalla(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [
    slug,
    usuario,
    filtros.q,
    filtros.categoria,
    filtros.laboratorio,
    filtros.oferta,
    filtros.productos,
    pagina,
    conStock,
    conOferta,
    soloFavoritos,
    sinFavoritos,
    conUsuario,
    recargar,
  ]);

  const irA = (nueva: number) => {
    cambiarPuesto(() => ({ pagina: nueva }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const cantidadDe = (id: string) =>
    carrito.find((r) => r.productId === id)?.quantity ?? 0;
  const esPedible = (producto: ProductoCatalogo) =>
    producto.inStock || portada.pedirSinStock !== false;
  const fijarCantidad = (producto: ProductoCatalogo, pedida: number) =>
    setCarrito(fijarEnCarrito(carrito, producto, pedida));
  const esFavorito = (producto: ProductoCatalogo) =>
    favoritos[producto.id] ?? producto.favorito ?? false;
  const alternarFavorito = (producto: ProductoCatalogo) => {
    const nuevo = !esFavorito(producto);
    setFavoritos((antes) => ({ ...antes, [producto.id]: nuevo }));
    void marcarFavorito(slug, producto.id, nuevo).catch((cause: unknown) => {
      // No se guardó: vuelve a como estaba y se avisa.
      setFavoritos((antes) => ({ ...antes, [producto.id]: !nuevo }));
      setFalla(cause instanceof Error ? cause.message : String(cause));
    });
  };
  const cerrarAmpliado = useCallback(() => setAmpliado(undefined), []);
  const cerrarCarrito = useCallback(() => setCarritoAbierto(false), []);

  const paginas = totalDePaginas(total, porPagina);
  const unidades = unidadesEnCarrito(carrito);
  const estimado = cotizacion?.totalMinor ?? totalEstimado(carrito);
  const conFiltros =
    hayFiltros(filtros) ||
    Boolean(filtros.q) ||
    conStock ||
    conOferta ||
    soloFavoritos;
  const cantidadDeFiltros =
    Number(!!filtros.categoria) +
    Number(!!filtros.laboratorio) +
    Number(!!filtros.oferta) +
    Number(conStock) +
    Number(conOferta) +
    Number(soloFavoritos && conUsuario);
  const limpiar = () => {
    setBusqueda("");
    setConStock(false);
    setConOferta(false);
    setSoloFavoritos(false);
    cambiarFiltros(SIN_FILTROS);
  };

  const titulo = (
    <div className="flex h-12 items-center gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100">
        <List size={21} aria-hidden />
      </span>
      <div>
        <h1 className="text-xl font-bold leading-6 text-slate-900">
          Productos
        </h1>
        <p
          className="whitespace-nowrap text-sm leading-5 tabular-nums text-slate-500"
          aria-live="polite"
        >
          {!visto ? (
            cargando ? (
              <span className="aparece-si-tarda">Buscando…</span>
            ) : (
              "\u00a0"
            )
          ) : total === 1 ? (
            "1 producto"
          ) : (
            `${total.toLocaleString("es-AR")} productos`
          )}
        </p>
      </div>
    </div>
  );
  return (
    <div
      className={`flex flex-col gap-4 ${altoBarraCarrito(unidades, Boolean(portada.minimumOrderMinor))}`}
    >
      <div className="min-[1700px]:hidden">{titulo}</div>

      {/* Filtros arriba y a lo ancho, como en la gestión: la tabla necesita
          todo el ancho de la pantalla. */}
      {/* En el celular no queda fija al bajar: taparía media pantalla. */}
      <div className="relative z-20 -mx-4 flex flex-col gap-2 bg-slate-50/95 px-4 pb-3 pt-1 backdrop-blur-md md:sticky md:top-16 lg:mx-0 lg:px-0">
        <div className="flex flex-wrap gap-2">
          {/* Con lugar, el título va en la misma fila y la lista sube. */}
          <div className="mr-4 hidden min-[1700px]:block">{titulo}</div>
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 shadow-sm focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-100 md:h-12 md:min-w-64">
            <Search size={18} className="shrink-0 text-slate-400" aria-hidden />
            <input
              type="search"
              enterKeyHint="search"
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder={palabra("Producto, droga, laboratorio o código")}
              aria-label="Buscar productos"
              className="w-full min-w-0 bg-transparent text-[15px] outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
            />
            {busqueda ? (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => setBusqueda("")}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={16} aria-hidden />
              </button>
            ) : null}
          </label>
          {/* En el celular (SISTEMA-133), un botón de filtros al lado del buscador
              abre la hoja con todos los filtros: en la barra ocupaban media
              pantalla. */}
          <BotonFiltros
            activos={cantidadDeFiltros}
            onAbrir={() => setFiltrosAbiertos(true)}
            className="md:hidden"
          />
          <div className="relative hidden md:contents">
            {/* Su lugar mientras llegan: el buscador no cambia de ancho. */}
            {esperandoOpciones
              ? Array.from({ length: portada.hayOfertas ? 3 : 2 }, (_, i) => (
                  <span
                    key={i}
                    aria-hidden
                    className={`${CLASE_SELECTOR} h-12 animate-pulse rounded-2xl border border-slate-200 bg-white`}
                  />
                ))
              : null}
            {categorias.length ? (
              <SelectorCategoria
                className={CLASE_SELECTOR}
                listaClassName={CLASE_LISTA}
                value={filtros.categoria}
                options={[
                  { value: "", label: "Todas" },
                  ...categorias.map((c) => ({ value: c.id, label: c.name })),
                ]}
                onChange={(valor) =>
                  cambiarFiltros({ ...filtros, categoria: valor })
                }
              />
            ) : null}
            {laboratorios.length ? (
              <SelectorLaboratorio
                className={CLASE_SELECTOR}
                listaClassName={CLASE_LISTA}
                laboratorios={laboratorios}
                value={filtros.laboratorio}
                onChange={(id) =>
                  cambiarFiltros({ ...filtros, laboratorio: id })
                }
              />
            ) : null}
            {ofertas.length ? (
              <SelectorFiltro
                className={CLASE_SELECTOR}
                listaClassName={CLASE_LISTA}
                etiqueta="Oferta"
                icono={<BadgePercent size={17} aria-hidden />}
                value={filtros.oferta}
                options={[
                  { value: "", label: "Todas" },
                  ...ofertas.map((o) => ({ value: o.id, label: o.name })),
                ]}
                onChange={(id) => cambiarFiltros({ ...filtros, oferta: id })}
              />
            ) : null}
          </div>
          {/* En pantallas grandes, todo en una fila; si no, abajo. */}
          <div className="hidden basis-full gap-2 md:flex 2xl:basis-auto">
            <div className="flex h-12 min-w-0 flex-1 divide-x divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:flex-none">
              {filtroDeStock ? (
                <FiltroRapido
                  activo={conStock}
                  onCambiar={setConStock}
                  icono={<PackageCheck size={17} aria-hidden />}
                >
                  Con stock
                </FiltroRapido>
              ) : null}
              {portada.hayOfertas ? (
                <FiltroRapido
                  activo={conOferta}
                  onCambiar={setConOferta}
                  icono={<BadgePercent size={17} aria-hidden />}
                >
                  Con oferta
                </FiltroRapido>
              ) : null}
              {conUsuario ? (
                <FiltroRapido
                  activo={soloFavoritos}
                  onCambiar={setSoloFavoritos}
                  icono={<Heart size={17} aria-hidden />}
                >
                  Favoritos
                </FiltroRapido>
              ) : null}
            </div>
            {conFiltros ? (
              <button
                type="button"
                aria-label="Limpiar filtros"
                {...conAviso("Limpiar filtros")}
                onClick={limpiar}
                className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:border-teal-300 hover:text-teal-700"
              >
                <FilterX size={17} aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {falla ? (
        <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
          {falla}
        </p>
      ) : null}

      <div
        className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-opacity ${
          cargando && productos.length ? "opacity-50 delay-500" : ""
        }`}
      >
        <div
          className={`hidden items-center gap-x-3 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 xl:grid 2xl:gap-x-4 ${COLUMNAS}`}
        >
          {/* Cada título ocupa su celda: con "sr-only" en la celda misma, la
              celda sale de la grilla y los títulos se corren. */}
          <span>
            <span className="sr-only">Favorito</span>
          </span>
          <span>
            <span className="sr-only">Foto</span>
          </span>
          <span>Producto</span>
          {/* Todas centradas menos el producto (pedido del usuario). */}
          <span className="text-center">{palabra("Laboratorio")}</span>
          <span className="text-center">Precio</span>
          <span className="text-center">Oferta</span>
          <span className="text-center">Stock</span>
          <span className="text-center">Cantidad</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {cargando && !visto
            ? Array.from({ length: 8 }, (_, i) => <RenglonCargando key={i} />)
            : productos.map((producto) => (
                <Renglon
                  key={producto.id}
                  slug={slug}
                  producto={producto}
                  cantidad={cantidadDe(producto.id)}
                  pedible={esPedible(producto)}
                  favorito={conUsuario ? esFavorito(producto) : null}
                  onCantidad={(cantidad) => fijarCantidad(producto, cantidad)}
                  onFavorito={() => alternarFavorito(producto)}
                  onAmpliar={() => setAmpliado(producto)}
                />
              ))}
        </ul>
        {visto && !productos.length && !falla ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              {visto.sinFavoritos ? (
                <Heart size={22} aria-hidden />
              ) : (
                <Search size={22} aria-hidden />
              )}
            </span>
            <p className="font-medium text-slate-700">
              {visto.sinFavoritos
                ? "Todavía no marcaste favoritos."
                : `No encontramos productos${visto.q ? ` para “${visto.q}”` : ""}.`}
            </p>
            <p className="text-sm text-slate-500">
              {visto.sinFavoritos
                ? "Tocá el corazón de un producto para tenerlo a mano."
                : "Probá con otra palabra o quitá algún filtro."}
            </p>
          </div>
        ) : null}
      </div>

      {paginas > 1 ? (
        <Paginador pagina={pagina} paginas={paginas} onPagina={irA} />
      ) : null}

      {unidades ? <div className="h-[var(--barra-carrito)]" /> : null}
      {unidades ? (
        <BarraCarrito
          portada={portada}
          unidades={unidades}
          estimado={estimado}
          onAbrir={() => setCarritoAbierto(true)}
        />
      ) : null}
      {filtrosAbiertos ? (
        <HojaFiltros
          filtros={filtros}
          onFiltros={cambiarFiltros}
          categorias={categorias}
          laboratorios={laboratorios}
          ofertas={ofertas}
          interruptores={[
            ...(filtroDeStock
              ? [
                  {
                    texto: "Sólo con stock",
                    detalle: "Lo que hay hoy en el local",
                    icono: <PackageCheck size={17} aria-hidden />,
                    activo: conStock,
                    onCambiar: setConStock,
                  },
                ]
              : []),
            ...(portada.hayOfertas
              ? [
                  {
                    texto: "Con oferta",
                    detalle: "Sólo los productos en oferta",
                    icono: <BadgePercent size={17} aria-hidden />,
                    activo: conOferta,
                    onCambiar: setConOferta,
                  },
                ]
              : []),
            ...(conUsuario
              ? [
                  {
                    texto: "Favoritos",
                    detalle: "Los que marcaste con el corazón",
                    icono: <Heart size={17} aria-hidden />,
                    activo: soloFavoritos,
                    onCambiar: setSoloFavoritos,
                  },
                ]
              : []),
          ]}
          onLimpiar={() => {
            setConStock(false);
            setConOferta(false);
            setSoloFavoritos(false);
            cambiarFiltros({ ...SIN_FILTROS, q: filtros.q });
          }}
          total={total}
          cargando={cargando}
          onCerrar={cerrarFiltros}
        />
      ) : null}
      {carritoAbierto ? (
        <CarritoLateral contexto={contexto} onCerrar={cerrarCarrito} />
      ) : null}
      {ampliado ? (
        <DetalleProducto
          slug={slug}
          producto={ampliado}
          cotizacion={cotizacion}
          cantidad={cantidadDe(ampliado.id)}
          pedible={esPedible(ampliado)}
          onCantidad={(cantidad) => fijarCantidad(ampliado, cantidad)}
          onCerrar={cerrarAmpliado}
        />
      ) : null}
    </div>
  );
}

const CLASE_SELECTOR = "min-w-36 flex-1 max-md:static md:w-56 md:flex-none";
const CLASE_LISTA = "inset-x-0";

/** Un filtro de sí o no; van juntos en una misma caja. */
function FiltroRapido({
  activo,
  onCambiar,
  icono,
  children,
}: {
  activo: boolean;
  onCambiar: (activo: boolean) => void;
  icono: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={() => onCambiar(!activo)}
      className={`flex min-w-0 flex-1 items-center justify-center gap-2 px-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 md:flex-none md:px-4 ${
        activo
          ? "bg-teal-50 text-teal-800"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <span
        className={`shrink-0 ${activo ? "text-teal-700" : "text-teal-600"}`}
      >
        {icono}
      </span>
      <span className="truncate text-sm font-medium">{children}</span>
    </button>
  );
}

type PropsRenglon = {
  slug: string;
  producto: ProductoCatalogo;
  cantidad: number;
  pedible: boolean;
  /** Null: sin sesión, no hay favoritos. */
  favorito: boolean | null;
  onCantidad: (cantidad: number) => void;
  onFavorito: () => void;
  onAmpliar: () => void;
};

/**
 * Stock sin el semáforo (SISTEMA-133): el semáforo tiene su propio interruptor;
 * apagado, la lista dice sólo si hay o no, sin niveles.
 */
function HayStock({ hay, chico = false }: { hay: boolean; chico?: boolean }) {
  return (
    <span
      className={`whitespace-nowrap ${chico ? "text-xs" : "text-sm"} ${
        hay ? "text-emerald-600" : "text-rose-600"
      }`}
    >
      {hay ? "Con stock" : "Sin stock"}
    </span>
  );
}

/**
 * Un producto de la lista: en pantallas anchas, una fila de la tabla; en las
 * angostas, un renglón compacto con lo mismo.
 */
function Renglon(props: PropsRenglon) {
  const { slug, producto, cantidad, onAmpliar } = props;
  // Sin el semáforo (tiene su propio interruptor) no hay nivel: sólo si hay.
  const nivel: NivelStock | undefined = producto.stock;
  const oferta = producto.ofertas[0];
  const laboratorio = producto.laboratorio ?? producto.brand;
  const foto = (
    <button
      type="button"
      aria-label={`Ver ${producto.name}`}
      onClick={onAmpliar}
      className="shrink-0 cursor-zoom-in overflow-hidden rounded-lg ring-1 ring-slate-200"
    >
      <FotoProducto
        slug={slug}
        productId={producto.id}
        name={producto.name}
        hasImage={producto.hasImage}
        version={producto.imageVersion}
        className="size-12"
        chica
      />
    </button>
  );
  const nombre = (
    <button
      type="button"
      onClick={onAmpliar}
      className="line-clamp-2 text-left text-sm font-medium leading-snug text-slate-900 hover:text-teal-800"
    >
      {producto.name}
    </button>
  );
  return (
    <li className={cantidad ? "bg-teal-50/60" : "hover:bg-slate-50/80"}>
      {/* Tabla (pantallas anchas). */}
      <div
        className={`hidden items-center gap-x-3 px-4 py-2.5 xl:grid 2xl:gap-x-4 ${COLUMNAS}`}
      >
        <BotonFavorito {...props} />
        {foto}
        <div className="min-w-0">
          {nombre}
          {producto.presentation || producto.receta ? (
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
              {producto.receta ? <MarcaReceta /> : null}
              <span className="truncate">{producto.presentation}</span>
            </p>
          ) : null}
        </div>
        <p className="truncate text-center text-sm text-slate-600">
          {laboratorio ?? "—"}
        </p>
        <p className="text-center text-base font-bold tabular-nums text-slate-900">
          {producto.priceMinor ? pesos(producto.priceMinor) : "—"}
        </p>
        <div className="flex min-w-0 justify-center">
          <CeldaOferta
            oferta={oferta}
            otras={producto.ofertas.length - 1}
            onAmpliar={onAmpliar}
          />
        </div>
        <div className="flex justify-center">
          {nivel ? (
            <SemaforoStock nivel={nivel} />
          ) : (
            <HayStock hay={producto.inStock} />
          )}
        </div>
        <div className="flex justify-center">
          <ControlCantidad {...props} />
        </div>
      </div>

      {/* Renglón compacto (celular, tablet y compus chicas), SISTEMA-133, pedido
          del usuario: "más minimalista, lindo y cómodo". Al lado de la foto:
          el nombre; el laboratorio con los círculos del stock; el precio y la
          cantidad; la oferta en una línea que abre la ficha (ahí está el
          detalle y hasta cuándo vale). */}
      <div className="flex gap-3 px-4 py-3 xl:hidden">
        <div className="shrink-0 self-start">{foto}</div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-1">
            <div className="min-w-0 flex-1">{nombre}</div>
            {/* Sin agrandar el piso del nombre. */}
            <div className="-my-2 -mr-2 shrink-0">
              <BotonFavorito {...props} />
            </div>
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            {producto.receta ? <MarcaReceta /> : null}
            <p className="min-w-0 flex-1 truncate text-xs text-slate-500">
              {[laboratorio, producto.presentation].filter(Boolean).join(" · ")}
            </p>
            {nivel ? (
              <SemaforoStock nivel={nivel} chico soloCirculos />
            ) : producto.inStock ? null : (
              <HayStock hay={false} chico />
            )}
          </div>
          <div className="mt-2 flex items-end justify-between gap-3">
            <p className="min-w-0 whitespace-nowrap text-base font-bold leading-tight tabular-nums text-slate-900">
              {producto.priceMinor ? pesos(producto.priceMinor) : "—"}
            </p>
            <ControlCantidad {...props} />
          </div>
          {oferta ? (
            <OfertaEnLinea
              oferta={oferta}
              otras={producto.ofertas.length - 1}
              onAmpliar={onAmpliar}
            />
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** Venta bajo receta (SISTEMA-127): se pide igual y se presenta al retirar. */
function MarcaReceta() {
  return (
    <span
      {...conAviso("Venta bajo receta: la presentás al retirar o recibir")}
      className="shrink-0 rounded-full bg-sky-600 px-1.5 py-px text-[10px] font-semibold leading-4 text-white"
    >
      Receta
    </span>
  );
}

/**
 * Corazón de favorito, con el color de la farmacia (teal sigue a su paleta).
 * Al marcarlo late y suelta una onda; al quitarlo sólo se apaga. Cada marca
 * cambia la clave y reinicia la animación.
 */
function BotonFavorito({ producto, favorito, onFavorito }: PropsRenglon) {
  const [latido, setLatido] = useState(0);
  if (favorito === null) return <span />;
  return (
    <button
      type="button"
      aria-pressed={favorito}
      aria-label={
        favorito
          ? `Quitar ${producto.name} de favoritos`
          : `Marcar ${producto.name} como favorito`
      }
      {...conAviso(favorito ? "Quitar de favoritos" : "Marcar como favorito")}
      onClick={() => {
        if (!favorito) setLatido((n) => n + 1);
        onFavorito();
      }}
      className={`relative flex size-9 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-teal-500 ${
        favorito
          ? "text-teal-600 hover:bg-teal-50"
          : "text-slate-400 hover:bg-teal-50 hover:text-teal-600"
      }`}
    >
      {latido && favorito ? (
        <span
          key={`onda-${latido}`}
          aria-hidden
          className="favorito-onda pointer-events-none absolute inset-0 rounded-full bg-teal-400"
        />
      ) : null}
      <Heart
        key={`corazon-${latido}`}
        size={18}
        aria-hidden
        className={`relative transition-[fill] duration-200 ${
          favorito ? "fill-current" : "fill-transparent"
        } ${latido && favorito ? "favorito-late" : ""}`}
      />
    </button>
  );
}

/**
 * La oferta en una línea, para el renglón del celular (SISTEMA-133): la etiqueta
 * corta y el precio por unidad. Tocarla abre la ficha con el detalle.
 */
function OfertaEnLinea({
  oferta,
  otras,
  onAmpliar,
}: {
  oferta: OfertaDelProducto;
  otras: number;
  onAmpliar: () => void;
}) {
  const precio = oferta.escalones?.length
    ? null
    : (oferta.precioOfertaMinor ?? oferta.porCantidad?.precioUnitarioMinor);
  return (
    <button
      type="button"
      onClick={onAmpliar}
      className="mt-2 flex min-w-0 items-center gap-1.5 self-start text-left text-xs text-oferta-700"
    >
      <BadgePercent size={14} className="shrink-0" aria-hidden />
      <span className="truncate">
        <span className="font-semibold">{cortaParaTarjeta(oferta.corta)}</span>
        {precio ? (
          <span className="tabular-nums">
            {" "}
            · {pesos(precio)}
            {oferta.porCantidad ? " c/u" : ""}
          </span>
        ) : null}
        {otras > 0 ? (
          <span className="text-slate-500">
            {" "}
            · {otras === 1 ? "1 más" : `${otras} más`}
          </span>
        ) : null}
      </span>
      <ChevronRight
        size={14}
        className="shrink-0 text-oferta-400"
        aria-hidden
      />
    </button>
  );
}

/** Escalones que se ven en la fila; con más, "Ver más" abre la ficha. */
const ESCALONES_A_LA_VISTA = 4;

/**
 * La oferta principal, discreta (pedido del usuario): la etiqueta en el color
 * de las ofertas y abajo, en gris, el precio con la oferta y hasta cuándo
 * vale. Sin caja: alcanza con que se entienda.
 */
function CeldaOferta({
  oferta,
  otras,
  onAmpliar,
  enLinea = false,
}: {
  oferta: OfertaDelProducto | undefined;
  otras: number;
  onAmpliar: () => void;
  enLinea?: boolean;
}) {
  if (!oferta) return <span className="text-sm text-slate-300">—</span>;
  // La etiqueta ya dice desde cuántas ("Llevando 12: -10%"): acá sólo el precio.
  const precio =
    oferta.precioOfertaMinor ?? oferta.porCantidad?.precioUnitarioMinor;
  const hasta = textoHasta(oferta.hasta);
  // Escalonada: todos los escalones, cada uno con su precio. Si son muchos,
  // los primeros y el resto en la ficha.
  if (oferta.escalones?.length) {
    const ocultos = oferta.escalones.length - ESCALONES_A_LA_VISTA;
    return (
      <div
        className={`flex min-w-0 flex-col gap-0.5 text-xs leading-tight ${
          enLinea ? "items-start" : "items-center"
        }`}
      >
        <ul
          {...conAviso({
            titulo: "Oferta por cantidad",
            renglones: oferta.escalones.map((e) => [
              `Llevando ${e.cantidad} o más`,
              `${e.descuento} · ${pesos(e.precioUnitarioMinor)} c/u`,
            ]),
          })}
          className="grid grid-cols-[auto_auto_auto] gap-x-2 gap-y-1 text-xs leading-4 tabular-nums 2xl:gap-x-3 2xl:text-[13px]"
        >
          {oferta.escalones.slice(0, ESCALONES_A_LA_VISTA).map((e) => (
            <li
              key={e.cantidad}
              className="col-span-3 grid grid-cols-subgrid text-right"
            >
              <span className="text-slate-500">
                <span aria-hidden>{e.cantidad}+</span>
                <span className="sr-only">Llevando {e.cantidad} o más:</span>
              </span>
              <span className="font-medium text-oferta-700">{e.descuento}</span>
              <span className="font-medium text-slate-800">
                {pesos(e.precioUnitarioMinor)}
              </span>
            </li>
          ))}
        </ul>
        {hasta || ocultos > 0 || otras > 0 ? (
          <span className="text-[11px] text-slate-500">
            {hasta}
            {hasta && (ocultos > 0 || otras > 0) ? " · " : ""}
            {ocultos > 0 || otras > 0 ? (
              <button
                type="button"
                onClick={onAmpliar}
                className="font-medium text-teal-700 hover:underline"
              >
                Ver más
              </button>
            ) : null}
          </span>
        ) : null}
      </div>
    );
  }
  return (
    <div
      className={`flex min-w-0 flex-col gap-0.5 leading-tight ${
        enLinea ? "items-start" : "items-center text-center"
      }`}
    >
      <span
        {...conAviso(oferta.detalle.join(". "))}
        className="inline-flex items-center gap-1 text-xs font-semibold text-oferta-700"
      >
        <BadgePercent size={14} className="shrink-0" aria-hidden />
        {oferta.corta}
      </span>
      <span className="text-xs text-slate-500">
        {precio ? (
          <>
            <span className="font-semibold tabular-nums text-slate-700">
              {pesos(precio)}
            </span>
            {oferta.porCantidad ? " c/u" : ""}
          </>
        ) : null}
        {precio && hasta ? " · " : ""}
        {hasta ? hasta.replace("Hasta", "hasta") : null}
        {otras > 0 ? (
          <>
            {" · "}
            <button
              type="button"
              onClick={onAmpliar}
              className="font-medium text-teal-700 hover:underline"
            >
              {otras === 1 ? "1 más" : `${otras} más`}
            </button>
          </>
        ) : null}
      </span>
    </div>
  );
}

/**
 * Cantidad del producto en el carrito: con − y +, o escribiéndola. Nunca más
 * de lo disponible si la farmacia no deja pedir sin stock (lo topa
 * `fijarEnCarrito` y, al pedir, la API).
 */
function ControlCantidad({
  producto,
  cantidad,
  pedible,
  onCantidad,
}: PropsRenglon) {
  const [texto, setTexto] = useState(cantidad ? String(cantidad) : "");
  useEffect(() => {
    setTexto(cantidad ? String(cantidad) : "");
  }, [cantidad]);
  const tope = producto.disponible != null && cantidad >= producto.disponible;
  if (!pedible && !cantidad)
    return (
      <span className="inline-flex h-9 w-32 items-center justify-center gap-1.5 rounded-lg bg-slate-100 text-slate-500">
        <PackageCheck size={15} aria-hidden />
        <span className="text-xs font-semibold">Sin stock</span>
      </span>
    );
  const confirmar = () => {
    const pedida = Number.parseInt(texto, 10);
    const nueva = Number.isFinite(pedida) && pedida > 0 ? pedida : 0;
    if (nueva !== cantidad) onCantidad(nueva);
    else setTexto(cantidad ? String(cantidad) : "");
  };
  return (
    <div
      className={`flex h-9 w-32 items-stretch overflow-hidden rounded-lg border bg-white ${
        cantidad ? "border-teal-500" : "border-slate-300"
      }`}
    >
      <button
        type="button"
        aria-label={`Quitar uno de ${producto.name}`}
        disabled={!cantidad}
        onClick={() => onCantidad(cantidad - 1)}
        className="flex w-9 shrink-0 items-center justify-center border-r border-slate-200 text-slate-600 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
      >
        <Minus size={15} aria-hidden />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={texto}
        placeholder="0"
        aria-label={`Cantidad de ${producto.name}`}
        onChange={(event) =>
          setTexto(event.target.value.replace(/\D/g, "").slice(0, 5))
        }
        onBlur={confirmar}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="w-full min-w-0 bg-transparent text-center text-sm font-semibold tabular-nums text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 focus:bg-teal-50"
      />
      <button
        type="button"
        aria-label={`Agregar uno de ${producto.name}`}
        {...conAviso(tope ? "No hay más disponibles" : undefined)}
        disabled={!pedible || tope}
        onClick={() => onCantidad(cantidad + 1)}
        className="flex w-9 shrink-0 items-center justify-center bg-teal-700 text-white hover:bg-teal-800 disabled:bg-slate-300"
      >
        <Plus size={15} aria-hidden />
      </button>
    </div>
  );
}

function RenglonCargando() {
  return (
    <li className="flex animate-pulse items-center gap-3 px-4 py-3">
      <div className="size-12 rounded-lg bg-slate-100" />
      <div className="flex flex-1 flex-col gap-2">
        <div className="h-4 w-2/5 rounded bg-slate-100" />
        <div className="h-3 w-1/4 rounded bg-slate-100" />
      </div>
      <div className="h-9 w-32 rounded-xl bg-slate-100" />
    </li>
  );
}
