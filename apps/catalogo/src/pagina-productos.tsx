import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  BadgePercent,
  ChevronLeft,
  ChevronRight,
  Expand,
  FlaskConical,
  LayoutGrid,
  Minus,
  Package,
  PackageCheck,
  Plus,
  Search,
  X,
} from "lucide-react";

import { conAviso } from "./lib/aviso";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";
import { EncabezadoOfertas } from "./bloques-vitrina";
import type { ContextoCatalogo } from "./catalogo";
import { BarraCarrito } from "./barra-carrito";
import { CarruselBanners } from "./carrusel-banners";
import { CarritoLateral } from "./carrito-lateral";
import { ColumnaFiltros } from "./columna-filtros";
import { DetalleProducto } from "./detalle-producto";
import { BotonFiltros, HojaFiltros } from "./hoja-filtros";
import { FotoProducto } from "./foto-producto";
import { OfertasDestacadas } from "./ofertas-destacadas";
import { PildoraOferta, PrecioConOferta } from "./oferta-ui";
import { SemaforoStock } from "./semaforo-stock";
import {
  getCategoriasCatalogo,
  getLaboratoriosCatalogo,
  getOfertasCatalogo,
  getProductosCatalogo,
  IngresoRequeridoError,
  type BannerCatalogo,
  type ProductoCatalogo,
} from "./lib/api";
import {
  agregarAlCarrito,
  altoBarraCarrito,
  cambiarCantidad,
  totalEstimado,
  unidadesEnCarrito,
  type RenglonCarrito,
} from "./lib/carrito";
import {
  filtrosDeDestino,
  hayFiltros,
  idsDe,
  leerFiltros,
  nombresDe,
  paramsDeFiltros,
  SIN_FILTROS,
  type Filtros,
} from "./lib/filtros";
import { paginasVisibles, totalDePaginas } from "./lib/paginas";

type RespuestaProductos = Awaited<ReturnType<typeof getProductosCatalogo>>;

/**
 * Catálogo de productos (SISTEMA-107): pensado primero para el celular. En
 * pantallas anchas (SISTEMA-124) suma la columna de filtros a la izquierda, el
 * carrusel de banners arriba y las ofertas destacadas a la derecha.
 */
export function CatalogoPublicoProductos({
  contexto,
  soloOfertas = false,
}: {
  contexto: ContextoCatalogo;
  /** Apartado Ofertas: sólo los productos con alguna oferta vigente. */
  soloOfertas?: boolean;
}) {
  const { slug, portada, carrito, setCarrito, recargar, cotizacion } = contexto;
  // Los filtros viven en la dirección (SISTEMA-124): un banner o un link los arma.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  // Lo último que se vio con estos filtros (SISTEMA-133): al volver, sin
  // esqueletos de carga.
  const usuario = portada.user?.email;
  const inicial = recordado<RespuestaProductos>(
    claveDeRecuerdo(
      slug,
      usuario,
      "productos",
      soloOfertas,
      filtros.q,
      filtros.categoria,
      filtros.laboratorio,
      filtros.oferta,
      filtros.productos,
      1,
      false,
    ),
  );
  const [busqueda, setBusqueda] = useState(filtros.q);
  // Filtro "Con stock" (SISTEMA-124): sólo si la farmacia muestra también
  // los productos sin stock; prendido, deja sólo lo que hay en la sucursal.
  const [conStock, setConStock] = useState(false);
  // Hoja de filtros del celular (SISTEMA-133).
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const cerrarFiltros = useCallback(() => setFiltrosAbiertos(false), []);
  const [categorias, setCategorias] = useState<{ id: string; name: string }[]>(
    () => recordado(claveDeRecuerdo(slug, usuario, "categorias")) ?? [],
  );
  const [laboratorios, setLaboratorios] = useState<
    { id: string; name: string; productos: number }[]
  >(() => recordado(claveDeRecuerdo(slug, usuario, "laboratorios")) ?? []);
  const [ofertas, setOfertas] = useState<{ id: string; name: string }[]>(
    () => recordado(claveDeRecuerdo(slug, usuario, "ofertas")) ?? [],
  );
  const [productos, setProductos] = useState<ProductoCatalogo[]>(
    () => inicial?.items ?? [],
  );
  const [total, setTotal] = useState(() => inicial?.total ?? 0);
  const [porPagina, setPorPagina] = useState(() => inicial?.porPagina ?? 40);
  const [pagina, setPagina] = useState(1);
  const [cargando, setCargando] = useState(() => !inicial);
  const [falla, setFalla] = useState("");
  const [ampliado, setAmpliado] = useState<ProductoCatalogo>();
  // Carrito lateral (SISTEMA-124): se abre desde la barra de abajo.
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const arriba = useRef<HTMLDivElement>(null);
  const grilla = useRef<HTMLDivElement>(null);

  const cambiarFiltros = useCallback(
    (nuevos: Filtros, reemplazar = false) => {
      setParams(paramsDeFiltros(nuevos), { replace: reemplazar });
    },
    [setParams],
  );

  // Si la búsqueda cambia desde afuera (banner, volver atrás), el campo la sigue.
  useEffect(() => {
    setBusqueda(filtros.q);
  }, [filtros.q]);

  // La ficha de un producto que abre un botón del asistente del chat
  // (SISTEMA-135): ?ver=<id>. Se saca de la dirección para que cerrar la ficha
  // no la vuelva a abrir.
  const ver = params.get("ver");
  useEffect(() => {
    if (!ver) return;
    void getProductosCatalogo(slug, { ids: [ver] })
      .then(({ items }) => {
        if (items[0]) setAmpliado(items[0]);
      })
      .catch(() => undefined);
    const sinVer = new URLSearchParams(params);
    sinVer.delete("ver");
    setParams(sinVer, { replace: true });
  }, [ver, slug, params, setParams]);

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

  // Con otros filtros se vuelve a la primera página.
  const claveFiltros = `${filtros.q}|${filtros.categoria}|${filtros.laboratorio}|${filtros.oferta}|${filtros.productos}|${conStock}`;
  useEffect(() => {
    setPagina(1);
  }, [claveFiltros]);

  useEffect(() => {
    const guardar =
      <T,>(nombre: string, poner: (valor: T) => void) =>
      (valor: T) => {
        recordar(claveDeRecuerdo(slug, usuario, nombre), valor);
        poner(valor);
      };
    void getCategoriasCatalogo(slug)
      .then(guardar("categorias", setCategorias))
      .catch(() => setCategorias([]));
    void getLaboratoriosCatalogo(slug)
      .then(guardar("laboratorios", setLaboratorios))
      .catch(() => setLaboratorios([]));
    void getOfertasCatalogo(slug)
      .then(guardar("ofertas", setOfertas))
      .catch(() => setOfertas([]));
  }, [slug, usuario]);

  useEffect(() => {
    let vigente = true;
    const clave = claveDeRecuerdo(
      slug,
      usuario,
      "productos",
      soloOfertas,
      filtros.q,
      filtros.categoria,
      filtros.laboratorio,
      filtros.oferta,
      filtros.productos,
      pagina,
      conStock,
    );
    // Ya vista: se muestra tal cual y se actualiza sin atenuar la grilla.
    const previa = recordado<RespuestaProductos>(clave);
    if (previa) {
      setProductos(previa.items);
      setTotal(previa.total);
      setPorPagina(previa.porPagina);
    } else setCargando(true);
    void getProductosCatalogo(slug, {
      q: filtros.q,
      categoria: filtros.categoria,
      laboratorio: filtros.laboratorio,
      oferta: filtros.oferta,
      productos: filtros.productos,
      pagina,
      soloOfertas,
      soloConStock: conStock,
    })
      .then((datos) => {
        if (!vigente) return;
        recordar(clave, datos);
        setProductos(datos.items);
        setTotal(datos.total);
        setPorPagina(datos.porPagina);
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
    soloOfertas,
    conStock,
    portada.user,
    recargar,
  ]);

  const subirA = (elemento: HTMLElement | null) => {
    const y =
      (elemento?.getBoundingClientRect().top ?? 0) + window.scrollY - 72;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  };
  const irA = (nueva: number) => {
    setPagina(nueva);
    // Al cambiar de página se vuelve al principio de la lista.
    subirA(grilla.current ?? arriba.current);
  };
  const abrirBanner = (banner: BannerCatalogo) => {
    const destino = banner.destino;
    if (!destino) return;
    // El apartado Ofertas completo, o la ficha de un producto solo.
    if (destino.tipo === "ALL_OFFERS") {
      navigate(`/${slug}/ofertas`);
      return;
    }
    // Un producto solo abre su ficha; varios, la lista (SISTEMA-125).
    if (
      destino.tipo === "PRODUCT" &&
      destino.valor &&
      (destino.valores?.length ?? 1) <= 1
    ) {
      void getProductosCatalogo(slug, { ids: [destino.valor] })
        .then(({ items }) => {
          if (items[0]) setAmpliado(items[0]);
          // Si ya no se puede ver (sin precio), se lo busca por nombre.
          else cambiarFiltros({ ...SIN_FILTROS, q: destino.etiqueta });
        })
        .catch(() => cambiarFiltros({ ...SIN_FILTROS, q: destino.etiqueta }));
      return;
    }
    cambiarFiltros(filtrosDeDestino(destino));
    window.setTimeout(() => subirA(grilla.current), 50);
  };

  const cantidadDe = (id: string) =>
    carrito.find((r) => r.productId === id)?.quantity ?? 0;
  // Sin pedir sin stock (SISTEMA-127, de DRO-9 de la droguería): lo que no
  // tiene stock se ve pero no se agrega, y nunca más de lo que hay.
  const esPedible = (producto: ProductoCatalogo) =>
    producto.inStock || portada.pedirSinStock !== false;
  const fijarCantidad = (producto: ProductoCatalogo, pedida: number) => {
    const cantidad =
      producto.disponible != null
        ? Math.min(pedida, producto.disponible)
        : pedida;
    const renglon: Omit<RenglonCarrito, "quantity"> = {
      productId: producto.id,
      name: producto.name,
      priceMinor: producto.priceMinor,
      hasImage: producto.hasImage,
      imageVersion: producto.imageVersion,
      presentation: producto.presentation,
    };
    setCarrito(
      carrito.some((r) => r.productId === producto.id)
        ? cambiarCantidad(carrito, producto.id, cantidad)
        : agregarAlCarrito(carrito, renglon, cantidad),
    );
  };
  const cerrarAmpliado = useCallback(() => setAmpliado(undefined), []);
  const cerrarCarrito = useCallback(() => setCarritoAbierto(false), []);
  const paginas = totalDePaginas(total, porPagina);
  const unidades = unidadesEnCarrito(carrito);
  // Con ofertas, el total lo da el servidor; mientras tanto, la estimación.
  const estimado = cotizacion?.totalMinor ?? totalEstimado(carrito);
  // Alto de la tarjeta del carrito: deja ese espacio al final de la lista
  // para que no tape el paginador. Las columnas de los costados no se
  // achican: la tarjeta pasa por encima (pedido del usuario, SISTEMA-124).
  const altoBarra = altoBarraCarrito(
    unidades,
    Boolean(portada.minimumOrderMinor),
  );

  const banners = portada.banners ?? [];
  const conCarrusel = !soloOfertas && banners.length > 0;
  const conDestacadas = !soloOfertas && portada.hayOfertas;
  // Lo que se está filtrando, a la vista y con su cruz para sacarlo.
  const activos = [
    filtros.oferta
      ? {
          clave: "oferta" as const,
          icono: <BadgePercent size={14} aria-hidden />,
          texto: nombresDe(ofertas, filtros.oferta) ?? "Ofertas",
        }
      : null,
    filtros.categoria
      ? {
          clave: "categoria" as const,
          icono: <LayoutGrid size={14} aria-hidden />,
          texto: nombresDe(categorias, filtros.categoria) ?? "Categorías",
        }
      : null,
    filtros.laboratorio
      ? {
          clave: "laboratorio" as const,
          icono: <FlaskConical size={14} aria-hidden />,
          texto: nombresDe(laboratorios, filtros.laboratorio) ?? "Laboratorios",
        }
      : null,
    filtros.productos
      ? {
          clave: "productos" as const,
          icono: <Package size={14} aria-hidden />,
          texto:
            idsDe(filtros.productos).length === 1
              ? "1 producto"
              : `${idsDe(filtros.productos).length} productos`,
        }
      : null,
  ].filter((a) => a !== null);
  const cantidadDeFiltros =
    Number(!!filtros.oferta) +
    Number(!!filtros.categoria) +
    Number(!!filtros.laboratorio) +
    Number(conStock);

  return (
    <div ref={arriba} className={`flex flex-col gap-4 lg:gap-5 ${altoBarra}`}>
      {soloOfertas ? (
        <EncabezadoOfertas
          nombre={portada.name}
          ofertas={ofertas}
          elegida={filtros.oferta}
          onElegir={(id) => cambiarFiltros({ ...filtros, oferta: id })}
        />
      ) : null}

      <div
        // En el celular, una columna que no se estira más que la pantalla.
        className={`grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] ${
          conDestacadas ? "xl:grid-cols-[16rem_minmax(0,1fr)_20rem]" : ""
        }`}
      >
        {/* Las columnas de los costados acompañan al bajar (SISTEMA-124): quedan
            arriba, alineadas, mientras se recorren los productos. Si los
            filtros no entran, se desplazan con la barra fina de la gestión. */}
        <aside className="hidden self-stretch lg:block">
          {/* Hasta 1rem del borde de abajo al bajar (SISTEMA-124). */}
          <div className="sticky top-20 h-[calc(100dvh-6rem)] min-h-[32rem]">
            <ColumnaFiltros
              filtros={filtros}
              onFiltros={(nuevos) => cambiarFiltros(nuevos)}
              categorias={categorias}
              laboratorios={laboratorios}
              ofertas={soloOfertas || !portada.hayOfertas ? [] : ofertas}
            />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {/* El carrusel va en la columna del centro: a todo lo ancho
              quedaba enorme en pantallas grandes. */}
          {conCarrusel ? (
            <CarruselBanners
              slug={slug}
              banners={banners}
              onAbrir={abrirBanner}
            />
          ) : null}
          <div ref={grilla} className="flex min-w-0 flex-col gap-4">
            {/* En el celular y la tableta (SISTEMA-133): el buscador y, al lado, el
                botón de filtros, que abre la hoja con categoría, laboratorio,
                ofertas y stock. Los selectores en la barra quedaban cortados. */}
            <div className="sticky top-16 z-20 -mx-4 flex gap-2 bg-slate-50/95 px-4 pb-2.5 pt-1 backdrop-blur-md lg:mx-0 lg:px-0 lg:pb-3">
              <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 shadow-sm focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-100 lg:h-12">
                <Search
                  size={18}
                  className="shrink-0 text-slate-400"
                  aria-hidden
                />
                <input
                  type="search"
                  enterKeyHint="search"
                  value={busqueda}
                  onChange={(event) => setBusqueda(event.target.value)}
                  placeholder="Producto, droga, laboratorio o código"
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

              <BotonFiltros
                activos={cantidadDeFiltros}
                onAbrir={() => setFiltrosAbiertos(true)}
                className="lg:hidden"
              />

              {portada.showOutOfStock ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={conStock}
                  onClick={() => setConStock((v) => !v)}
                  className={`hidden h-12 shrink-0 items-center gap-2.5 rounded-xl border bg-white px-3.5 text-sm font-medium shadow-sm hover:border-teal-300 lg:flex ${
                    conStock
                      ? "border-teal-300 text-teal-800"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`relative h-5 w-9 rounded-full transition-colors ${conStock ? "bg-teal-600" : "bg-slate-300"}`}
                  >
                    <span
                      className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${conStock ? "left-[1.125rem]" : "left-0.5"}`}
                    />
                  </span>
                  Con stock
                </button>
              ) : null}
            </div>

            <div className="-mt-2 flex flex-wrap items-center gap-2">
              <p className="text-xs text-slate-500">
                {cargando && !total
                  ? "Buscando productos…"
                  : `${total === 1 ? "1 producto" : `${total} productos`}${filtros.q ? ` para “${filtros.q}”` : ""}${
                      paginas > 1 ? ` · página ${pagina} de ${paginas}` : ""
                    }`}
              </p>
              {activos.map((activo) => (
                <button
                  key={activo.clave}
                  type="button"
                  aria-label={`Quitar el filtro ${activo.texto}`}
                  onClick={() =>
                    cambiarFiltros({ ...filtros, [activo.clave]: "" })
                  }
                  className="inline-flex max-w-64 items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 py-1 pl-2 pr-1.5 text-xs font-medium text-teal-800 hover:border-teal-400"
                >
                  {activo.icono}
                  <span className="truncate">{activo.texto}</span>
                  <X size={13} aria-hidden className="shrink-0" />
                </button>
              ))}
              {activos.length > 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    cambiarFiltros({ ...SIN_FILTROS, q: filtros.q })
                  }
                  className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
                >
                  Quitar todos
                </button>
              ) : null}
            </div>

            {falla ? (
              <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
                {falla}
              </p>
            ) : null}

            <ul
              className={`grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5 ${
                conDestacadas
                  ? "min-[1800px]:grid-cols-5"
                  : "min-[1800px]:grid-cols-6"
              } ${cargando && productos.length ? "opacity-50" : ""}`}
            >
              {cargando && !productos.length
                ? Array.from({ length: 8 }, (_, i) => (
                    <TarjetaCargando key={i} />
                  ))
                : productos.map((producto) => (
                    <Tarjeta
                      key={producto.id}
                      slug={slug}
                      producto={producto}
                      cantidad={cantidadDe(producto.id)}
                      pedible={esPedible(producto)}
                      onCantidad={(cantidad) =>
                        fijarCantidad(producto, cantidad)
                      }
                      onAmpliar={() => setAmpliado(producto)}
                    />
                  ))}
            </ul>

            {!cargando && !productos.length && !falla ? (
              <div className="flex flex-col items-center gap-2 py-16 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <Search size={22} aria-hidden />
                </span>
                <p className="font-medium text-slate-700">
                  No encontramos productos
                  {filtros.q ? ` para “${filtros.q}”` : ""}.
                </p>
                <p className="text-sm text-slate-500">
                  {hayFiltros(filtros)
                    ? "Probá con otra palabra o quitá algún filtro."
                    : "Probá con otra palabra o elegí otra categoría."}
                </p>
              </div>
            ) : null}

            {paginas > 1 ? (
              <Paginador
                pagina={pagina}
                paginas={paginas}
                deshabilitado={cargando}
                onPagina={irA}
              />
            ) : null}
          </div>
        </div>

        {conDestacadas ? (
          <aside className="hidden self-stretch xl:block">
            <div className="sticky top-20">
              <OfertasDestacadas
                slug={slug}
                usuario={portada.user?.email ?? ""}
                cantidadDe={cantidadDe}
                pedible={esPedible}
                onAgregar={(producto) =>
                  fijarCantidad(producto, cantidadDe(producto.id) + 1)
                }
                onAmpliar={setAmpliado}
              />
            </div>
          </aside>
        ) : null}
      </div>

      {/* Espacio para que la barra del carrito no tape el paginador. */}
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
          onFiltros={(nuevos) => cambiarFiltros(nuevos)}
          categorias={categorias}
          laboratorios={laboratorios}
          ofertas={portada.hayOfertas ? ofertas : []}
          interruptores={
            // "Con stock" sólo si la farmacia muestra también lo que no tiene.
            portada.showOutOfStock
              ? [
                  {
                    texto: "Sólo con stock",
                    detalle: "Lo que hay hoy en la farmacia",
                    icono: <PackageCheck size={17} aria-hidden />,
                    activo: conStock,
                    onCambiar: setConStock,
                  },
                ]
              : []
          }
          onLimpiar={() => {
            setConStock(false);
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

export function Paginador({
  pagina,
  paginas,
  deshabilitado,
  onPagina,
}: {
  pagina: number;
  paginas: number;
  deshabilitado: boolean;
  onPagina: (pagina: number) => void;
}) {
  const boton =
    "flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-sm font-medium transition-colors disabled:opacity-40";
  return (
    <nav
      aria-label="Páginas"
      className="flex items-center justify-center gap-1 pt-2"
    >
      <button
        type="button"
        aria-label="Página anterior"
        disabled={deshabilitado || pagina <= 1}
        onClick={() => onPagina(pagina - 1)}
        className={`${boton} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
      >
        <ChevronLeft size={18} aria-hidden />
      </button>
      {paginasVisibles(pagina, paginas).map((p, i) =>
        p === "…" ? (
          <span
            key={`salto-${i}`}
            className="w-6 text-center text-sm text-slate-400"
          >
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-label={`Página ${p}`}
            aria-current={p === pagina ? "page" : undefined}
            disabled={deshabilitado}
            onClick={() => p !== pagina && onPagina(p)}
            className={`${boton} ${
              p === pagina
                ? "bg-teal-700 font-semibold text-white"
                : "text-slate-700 hover:bg-white"
            }`}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        aria-label="Página siguiente"
        disabled={deshabilitado || pagina >= paginas}
        onClick={() => onPagina(pagina + 1)}
        className={`${boton} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
      >
        <ChevronRight size={18} aria-hidden />
      </button>
    </nav>
  );
}

function Tarjeta({
  slug,
  producto,
  cantidad,
  pedible,
  onCantidad,
  onAmpliar,
}: {
  slug: string;
  producto: ProductoCatalogo;
  cantidad: number;
  /** Sin stock y la farmacia no deja pedirlo: se ve, no se agrega (SISTEMA-127). */
  pedible: boolean;
  onCantidad: (cantidad: number) => void;
  onAmpliar: () => void;
}) {
  // Ya pidió todo lo que hay (sin pedir sin stock, SISTEMA-127).
  const tope =
    producto.disponible != null &&
    cantidad > 0 &&
    cantidad >= producto.disponible;
  return (
    <li
      className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition-shadow hover:shadow-md ${
        cantidad ? "border-teal-400 ring-1 ring-teal-400" : "border-slate-200"
      }`}
    >
      <button
        type="button"
        aria-label={`Ver ${producto.name}`}
        onClick={onAmpliar}
        className="relative block cursor-zoom-in"
      >
        <FotoProducto
          slug={slug}
          productId={producto.id}
          name={producto.name}
          hasImage={producto.hasImage}
          version={producto.imageVersion}
          className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-white/90 text-slate-600 opacity-0 shadow ring-1 ring-slate-200 transition-opacity group-hover:opacity-100">
          <Expand size={15} aria-hidden />
        </span>
        <span className="absolute left-2 top-2 flex max-w-[calc(100%-3rem)] flex-col items-start gap-1">
          {producto.ofertas[0] ? (
            <PildoraOferta oferta={producto.ofertas[0]} chica />
          ) : null}
          {/* Sin el semáforo prendido: el cartel de siempre. */}
          {!producto.stock && !producto.inStock ? (
            <span className="rounded-full bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
              Sin stock
            </span>
          ) : tope ? (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">
              No hay más disponibles
            </span>
          ) : null}
          {producto.receta ? (
            <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              Bajo receta
            </span>
          ) : null}
        </span>
        {cantidad ? (
          <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white shadow">
            {cantidad}
          </span>
        ) : null}
      </button>
      <div className="flex flex-1 flex-col gap-1 border-t border-slate-100 p-3">
        {producto.brand ? (
          <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-teal-700">
            {producto.brand}
          </p>
        ) : null}
        <button
          type="button"
          onClick={onAmpliar}
          className="line-clamp-2 text-left text-sm font-medium leading-snug text-slate-800 hover:text-teal-800"
        >
          {producto.name}
        </button>
        {producto.presentation ? (
          <p className="truncate text-xs text-slate-500">
            {producto.presentation}
          </p>
        ) : null}
        {/* Semáforo de stock (SISTEMA-133): con su interruptor prendido,
            reemplaza el "Sin stock" de la foto. */}
        {producto.stock ? (
          <SemaforoStock nivel={producto.stock} conPalabraStock chico />
        ) : null}
        <div className="mt-auto pt-1">
          <PrecioConOferta
            priceMinor={producto.priceMinor}
            oferta={producto.ofertas[0]}
          />
        </div>
        {cantidad ? (
          <div className="flex h-10 items-center justify-between rounded-xl bg-teal-50 ring-1 ring-teal-200">
            <button
              type="button"
              aria-label={`Quitar uno de ${producto.name}`}
              onClick={() => onCantidad(cantidad - 1)}
              className="flex h-full w-10 items-center justify-center rounded-l-xl text-teal-800 active:bg-teal-100"
            >
              <Minus size={16} aria-hidden />
            </button>
            <span className="text-sm font-bold tabular-nums text-teal-900">
              {cantidad}
            </span>
            <button
              type="button"
              aria-label={`Agregar uno de ${producto.name}`}
              {...conAviso(tope ? "No hay más disponibles" : undefined)}
              disabled={!pedible || tope}
              onClick={() => onCantidad(cantidad + 1)}
              className="flex h-full w-10 items-center justify-center rounded-r-xl bg-teal-700 text-white active:bg-teal-800 disabled:bg-slate-300"
            >
              <Plus size={16} aria-hidden />
            </button>
          </div>
        ) : !pedible ? (
          <span className="inline-flex h-10 items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-500">
            Sin stock
          </span>
        ) : (
          <button
            type="button"
            aria-label={`Agregar ${producto.name} al carrito`}
            onClick={() => onCantidad(1)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-teal-700 text-sm font-semibold text-white transition-colors hover:bg-teal-800 active:scale-[0.98]"
          >
            <Plus size={16} aria-hidden /> Agregar
          </button>
        )}
      </div>
    </li>
  );
}

function TarjetaCargando() {
  return (
    <li className="flex animate-pulse flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="aspect-[4/3] w-full bg-slate-100" />
      <div className="flex flex-col gap-2 p-3">
        <div className="h-3 w-1/3 rounded bg-slate-100" />
        <div className="h-4 w-5/6 rounded bg-slate-100" />
        <div className="h-5 w-1/2 rounded bg-slate-100" />
        <div className="h-10 rounded-xl bg-slate-100" />
      </div>
    </li>
  );
}
