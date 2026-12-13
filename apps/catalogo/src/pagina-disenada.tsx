import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import type {
  DestinoPublicoDiseno,
  DisenoPublicoCatalogo,
  EstiloDiseno,
  OrigenProductosDiseno,
  PasaSolaDiseno,
  SeccionPublicaDiseno,
} from "@gestion/contracts";

import type { ContextoCatalogo } from "./catalogo";
import { BarraCarrito } from "./barra-carrito";
import { CarritoLateral } from "./carrito-lateral";
import { CarruselBanners } from "./carrusel-banners";
import { DetalleProducto } from "./detalle-producto";
import { ICONO_DISENO } from "./iconos-diseno";
import { CatalogoPublicoProductos } from "./pagina-productos";
import { Tarjeta, TarjetaCargando } from "./tarjeta-producto";
import { compraDe } from "./lib/compra";
import {
  getProductosCatalogo,
  imagenDeDiseno,
  IngresoRequeridoError,
  type BannerCatalogo,
  type ProductoCatalogo,
} from "./lib/api";
import { totalEstimado, unidadesEnCarrito } from "./lib/carrito";
import {
  accionDeDestino,
  ALTO_CARRUSEL,
  bajarAlCatalogo,
  ID_CATALOGO,
  ALTO_ESPACIO,
  ANCHO_CONTENIDO,
  MARGEN_LATERAL,
  colorDeTarjeta,
  COLUMNAS_BANNERS,
  COLUMNAS_MOSAICO,
  MEDIO_BANNERS,
  MEDIO_MOSAICO,
  ULTIMO_AL_MEDIO,
  ENCUADRE_IMAGEN,
  ESPACIO_SECCION,
  filtrosDeOrigen,
  fondoDeSeccion,
  FORMA_MOSAICO,
  parrafos,
  PROPORCION_BANNER,
  rutaConFiltros,
} from "./lib/diseno";
import { paramsDeFiltros, SIN_FILTROS, type Filtros } from "./lib/filtros";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";

type Abrir = (destino: DestinoPublicoDiseno) => void;
/** Sección que se está editando en la gestión (vista previa): se remarca. */
const Marcada = createContext<string | null>(null);
const AbrirDestino = createContext<Abrir>(() => undefined);
/** El catálogo que se muestra, para las imágenes de fondo de las secciones. */
const SlugCatalogo = createContext("");

/**
 * El estilo del fondo de una sección: el color y, si la farmacia subió una,
 * la imagen encima, recortada para llenar la franja.
 */
function estiloDeFondo(
  seccion: SeccionPublicaDiseno,
  slug: string,
): CSSProperties | undefined {
  const color = fondoDeSeccion(seccion.fondo).estilo;
  if (!seccion.fondoImagen) return color;
  return {
    ...color,
    backgroundImage: `url("${imagenDeDiseno(slug, seccion.fondoImagen)}")`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };
}

/**
 * Inicio con el diseño propio de la farmacia (SISTEMA-139, "Opciones
 * avanzadas"): las secciones que armó en la gestión, una abajo de la otra.
 * Cada sección es una franja de lado a lado con su fondo; el contenido va al
 * ancho elegido en el estilo. La tarjeta del carrito, el carrito lateral y la
 * ficha de un producto son de la página (el catálogo incrustado no los pone).
 */
export function PaginaDisenada({
  contexto,
  diseno,
  marcada = null,
}: {
  contexto: ContextoCatalogo;
  diseno: DisenoPublicoCatalogo;
  /**
   * Vista previa del editor (SISTEMA-139): la sección que se está editando,
   * para remarcarla y bajar hasta ella.
   */
  marcada?: string | null;
}) {
  const { slug, portada, carrito, cotizacion } = contexto;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [ampliado, setAmpliado] = useState<ProductoCatalogo>();
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const [ventana, setVentana] = useState<{ titulo: string; texto: string }>();
  const { conCatalogo } = diseno;

  // Sin el catálogo incrustado, la ficha que pide el chat (?ver=<id>) la abre
  // esta página (con el catálogo, la abre él).
  const ver = conCatalogo ? null : params.get("ver");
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

  const filtrar = useCallback(
    (filtros: Filtros) => {
      if (!conCatalogo) {
        navigate(rutaConFiltros(slug, filtros, false));
        return;
      }
      setParams(paramsDeFiltros(filtros));
      bajarAlCatalogo();
    },
    [conCatalogo, navigate, setParams, slug],
  );

  const abrir = useCallback<Abrir>(
    (destino) => {
      const accion = accionDeDestino(slug, destino, conCatalogo);
      if (!accion) return;
      switch (accion.tipo) {
        case "IR":
          navigate(accion.ruta);
          return;
        case "FILTRAR":
          filtrar(accion.filtros);
          return;
        case "TEXTO":
          setVentana({ titulo: accion.titulo, texto: accion.texto });
          return;
        case "ENLACE":
          window.open(accion.url, "_blank", "noopener,noreferrer");
          return;
        case "PRODUCTO": {
          // Si ya no se puede ver (sin precio), se lo busca por nombre.
          const buscar = () => filtrar({ ...SIN_FILTROS, q: accion.nombre });
          void getProductosCatalogo(slug, { ids: [accion.id] })
            .then(({ items }) => {
              if (items[0]) setAmpliado(items[0]);
              else buscar();
            })
            .catch(buscar);
        }
      }
    },
    [conCatalogo, filtrar, navigate, slug],
  );

  // Baja hasta la sección que se está editando (debajo del encabezado).
  useEffect(() => {
    if (!marcada) return;
    const espera = window.setTimeout(() => {
      const elemento = document.querySelector<HTMLElement>(
        `[data-seccion="${CSS.escape(marcada)}"]`,
      );
      if (!elemento) return;
      const y = elemento.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    }, 80);
    return () => window.clearTimeout(espera);
  }, [marcada]);

  const { cantidadDe, esPedible, fijarCantidad } = compraDe(contexto);
  const cerrarAmpliado = useCallback(() => setAmpliado(undefined), []);
  const cerrarCarrito = useCallback(() => setCarritoAbierto(false), []);
  const cerrarVentana = useCallback(() => setVentana(undefined), []);
  const unidades = unidadesEnCarrito(carrito);
  const estimado = cotizacion?.totalMinor ?? totalEstimado(carrito);

  return (
    <AbrirDestino.Provider value={abrir}>
      <SlugCatalogo.Provider value={slug}>
        <Marcada.Provider value={marcada}>
          <div className="flex flex-col">
            {diseno.secciones.map((seccion) => (
              <SeccionDisenada
                key={seccion.id}
                seccion={seccion}
                estilo={diseno.estilo}
                contexto={contexto}
                onAmpliar={setAmpliado}
                onFiltrar={filtrar}
              />
            ))}
            {!diseno.secciones.length ? (
              <p className="px-4 py-16 text-center text-sm text-slate-500">
                Esta página todavía no tiene secciones.
              </p>
            ) : null}
          </div>

          {/* Espacio para que la tarjeta del carrito no tape el final. */}
          {unidades ? <div className="h-[var(--barra-carrito)]" /> : null}
          {unidades ? (
            <BarraCarrito
              portada={portada}
              unidades={unidades}
              estimado={estimado}
              onAbrir={() => setCarritoAbierto(true)}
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
          {ventana ? (
            <VentanaTexto
              titulo={ventana.titulo}
              texto={ventana.texto}
              onCerrar={cerrarVentana}
            />
          ) : null}
        </Marcada.Provider>
      </SlugCatalogo.Provider>
    </AbrirDestino.Provider>
  );
}

function SeccionDisenada({
  seccion,
  estilo,
  contexto,
  onAmpliar,
  onFiltrar,
}: {
  seccion: SeccionPublicaDiseno;
  estilo: EstiloDiseno;
  contexto: ContextoCatalogo;
  onAmpliar: (producto: ProductoCatalogo) => void;
  onFiltrar: (filtros: Filtros) => void;
}) {
  const { slug } = contexto;
  const oscuro = fondoDeSeccion(seccion.fondo).oscuro;
  switch (seccion.tipo) {
    case "CARRUSEL":
      return (
        <SeccionCarrusel
          seccion={seccion}
          estilo={estilo}
          contexto={contexto}
        />
      );
    case "ACCESOS":
      return (
        <Marco seccion={seccion} estilo={estilo}>
          <ul
            className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] lg:gap-4 ${ULTIMO_AL_MEDIO.SM}`}
          >
            {seccion.items.map((item, i) => {
              const Icono = ICONO_DISENO[item.icono];
              return (
                <li key={i} className="flex">
                  <ConDestino
                    destino={item.destino}
                    etiqueta={item.titulo}
                    className={`flex w-full ${
                      seccion.estilo === "TARJETA"
                        ? "items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left text-slate-900 transition-shadow hover:shadow-md md:p-4"
                        : "flex-col items-center gap-2 p-2 text-center transition-transform hover:-translate-y-0.5"
                    }`}
                  >
                    <span
                      className={`flex shrink-0 items-center justify-center ${
                        seccion.estilo === "CIRCULO"
                          ? `size-16 rounded-full md:size-20 ${oscuro ? "bg-white/15 text-white" : "bg-teal-700 text-white shadow-sm"}`
                          : seccion.estilo === "TARJETA"
                            ? "size-11 rounded-xl bg-teal-50 text-teal-700"
                            : oscuro
                              ? "text-white"
                              : "text-teal-700"
                      }`}
                    >
                      {item.imagenIcono ? (
                        // El ícono que subió la farmacia (SISTEMA-139).
                        <img
                          src={imagenDeDiseno(slug, item.imagenIcono)}
                          alt=""
                          loading="lazy"
                          className={`object-contain ${
                            seccion.estilo === "TARJETA"
                              ? "size-7"
                              : seccion.estilo === "CIRCULO"
                                ? "size-9 md:size-11"
                                : "size-9"
                          }`}
                        />
                      ) : (
                        <Icono
                          size={seccion.estilo === "TARJETA" ? 22 : 30}
                          strokeWidth={1.75}
                          aria-hidden
                        />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-snug md:text-[15px]">
                        {item.titulo}
                      </span>
                      {item.texto ? (
                        <span
                          className={`mt-0.5 block text-xs leading-snug ${
                            seccion.estilo !== "TARJETA" && oscuro
                              ? "text-white/80"
                              : "text-slate-500"
                          }`}
                        >
                          {item.texto}
                        </span>
                      ) : null}
                    </span>
                  </ConDestino>
                </li>
              );
            })}
          </ul>
        </Marco>
      );
    case "MOSAICO":
      return (
        <Marco seccion={seccion} estilo={estilo}>
          <ul
            className={`grid gap-3 md:gap-4 ${COLUMNAS_MOSAICO[seccion.columnas] ?? COLUMNAS_MOSAICO[4]} ${MEDIO_MOSAICO[seccion.columnas] ?? ""}`}
          >
            {seccion.items.map((item, i) => (
              <li key={i}>
                <TarjetaMosaico
                  slug={slug}
                  item={item}
                  forma={seccion.forma}
                  textoEn={seccion.textoEn}
                />
              </li>
            ))}
          </ul>
        </Marco>
      );
    case "MARCAS": {
      const logos = seccion.items.map((item, i) => (
        <li
          key={i}
          className={
            seccion.modo === "CARRUSEL"
              ? "w-36 shrink-0 snap-start md:w-44"
              : ""
          }
        >
          <ConDestino
            destino={item.destino}
            etiqueta={item.nombre}
            className="flex h-20 w-full items-center justify-center rounded-2xl border border-slate-200 bg-white p-3 text-slate-700 transition-shadow hover:shadow-md md:h-24"
          >
            {item.imagen ? (
              <img
                src={imagenDeDiseno(slug, item.imagen)}
                alt={item.nombre}
                loading="lazy"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-center text-sm font-semibold">
                {item.nombre}
              </span>
            )}
          </ConDestino>
        </li>
      ));
      return (
        <Marco seccion={seccion} estilo={estilo}>
          {seccion.modo === "CARRUSEL" && seccion.pasaSola !== "NO" ? (
            <CintaSinFin pasaSola={seccion.pasaSola}>{logos}</CintaSinFin>
          ) : seccion.modo === "CARRUSEL" ? (
            // Si entran todas, centradas (los márgenes automáticos no
            // rompen el deslizamiento cuando no entran).
            <FilaDeslizable clase="flex gap-3 md:gap-4 [&>li:first-child]:ml-auto [&>li:last-child]:mr-auto">
              {logos}
            </FilaDeslizable>
          ) : (
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:gap-4 lg:grid-cols-6">
              {logos}
            </ul>
          )}
        </Marco>
      );
    }
    case "BANNERS":
      return (
        <Marco seccion={seccion} estilo={estilo}>
          <ul
            className={`grid gap-3 md:gap-4 ${COLUMNAS_BANNERS[seccion.columnas] ?? COLUMNAS_BANNERS[2]} ${MEDIO_BANNERS[seccion.columnas] ?? ""}`}
          >
            {seccion.items.map((item, i) => (
              <li key={i}>
                <ConDestino
                  destino={item.destino}
                  etiqueta={item.titulo}
                  className={`group block w-full overflow-hidden rounded-2xl bg-slate-100 ${PROPORCION_BANNER[seccion.proporcion]}`}
                >
                  <img
                    src={imagenDeDiseno(slug, item.imagen)}
                    alt={item.titulo}
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </ConDestino>
              </li>
            ))}
          </ul>
        </Marco>
      );
    case "PRODUCTOS":
      return (
        <SeccionProductos
          seccion={seccion}
          estilo={estilo}
          contexto={contexto}
          onAmpliar={onAmpliar}
          onFiltrar={onFiltrar}
        />
      );
    case "IMAGEN_TEXTO":
      return (
        <Marco seccion={seccion} estilo={estilo} sinTitulo>
          <div
            className={`grid items-center gap-6 md:gap-10 ${seccion.imagen ? "md:grid-cols-2" : ""}`}
          >
            {seccion.imagen ? (
              <img
                src={imagenDeDiseno(slug, seccion.imagen)}
                alt=""
                loading="lazy"
                className={`aspect-[4/3] w-full rounded-2xl object-cover ${
                  seccion.lado === "DERECHA" ? "md:order-last" : ""
                }`}
              />
            ) : null}
            <div className="flex flex-col items-start gap-3">
              {seccion.titulo ? (
                <h2 className="titulo-diseno text-2xl font-bold leading-tight md:text-3xl">
                  {seccion.titulo}
                </h2>
              ) : null}
              {seccion.subtitulo ? (
                <p className={oscuro ? "text-white/80" : "text-slate-500"}>
                  {seccion.subtitulo}
                </p>
              ) : null}
              <Parrafos texto={seccion.texto} oscuro={oscuro} />
              {seccion.boton?.texto ? (
                <ConDestino
                  destino={seccion.boton.destino}
                  etiqueta={seccion.boton.texto}
                  className={`mt-1 inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold shadow-sm transition-colors ${
                    oscuro
                      ? "bg-white text-teal-800 hover:bg-teal-50"
                      : "bg-teal-700 text-white hover:bg-teal-800"
                  }`}
                >
                  {seccion.boton.texto}
                  <ArrowRight size={16} aria-hidden />
                </ConDestino>
              ) : null}
            </div>
          </div>
        </Marco>
      );
    case "TEXTO":
      return (
        <Marco seccion={seccion} estilo={estilo}>
          <div
            className={`max-w-3xl ${seccion.alineacion === "CENTRO" ? "mx-auto text-center" : ""}`}
          >
            <Parrafos texto={seccion.texto} oscuro={oscuro} />
          </div>
        </Marco>
      );
    case "CATALOGO":
      return (
        <Marco seccion={seccion} estilo={estilo} id={ID_CATALOGO}>
          <CatalogoPublicoProductos
            contexto={contexto}
            incrustado={{
              filtros: seccion.filtros,
              destacadas: seccion.destacadas,
            }}
          />
        </Marco>
      );
    case "ESPACIO":
      return (
        <EspacioMarcable seccion={seccion}>
          <div
            aria-hidden
            className={`flex items-center ${fondoDeSeccion(seccion.fondo).clase} ${ALTO_ESPACIO[seccion.alto]}`}
            style={estiloDeFondo(seccion, slug)}
          >
            {seccion.linea ? (
              <hr
                className={`mx-auto w-full border-slate-200 ${MARGEN_LATERAL[estilo.margenes ?? "NORMALES"]} ${ANCHO_CONTENIDO[estilo.anchoContenido]}`}
              />
            ) : null}
          </div>
        </EspacioMarcable>
      );
  }
}

/** El espacio también se remarca al editarlo. */
function EspacioMarcable({
  seccion,
  children,
}: {
  seccion: SeccionPublicaDiseno;
  children: ReactNode;
}) {
  const marcada = useContext(Marcada) === seccion.id;
  return (
    <div
      data-seccion={seccion.id}
      data-etiqueta={marcada ? "Espacio" : undefined}
      className={`relative ${marcada ? "seccion-marcada" : ""}`}
    >
      {children}
    </div>
  );
}

/**
 * La franja de una sección: fondo de lado a lado, el contenido al ancho del
 * estilo (o de lado a lado) y el título con el estilo elegido.
 */
function Marco({
  seccion,
  estilo,
  children,
  accion,
  sinTitulo = false,
  sinMargen = false,
  id,
}: {
  seccion: SeccionPublicaDiseno;
  estilo: EstiloDiseno;
  children: ReactNode;
  /** Algo al lado del título ("Ver todos"). */
  accion?: ReactNode;
  /** El título lo pone la sección adentro (imagen con texto). */
  sinTitulo?: boolean;
  /** De borde a borde, sin márgenes a los costados (carrusel completo). */
  sinMargen?: boolean;
  id?: string;
}) {
  const fondo = fondoDeSeccion(seccion.fondo);
  const slug = useContext(SlugCatalogo);
  const marcada = useContext(Marcada) === seccion.id;
  const completo = seccion.ancho === "COMPLETO";
  const ancho = completo
    ? ""
    : `mx-auto ${ANCHO_CONTENIDO[estilo.anchoContenido]}`;
  const margen = MARGEN_LATERAL[estilo.margenes ?? "NORMALES"];
  const conTitulo = !sinTitulo && (seccion.titulo || seccion.subtitulo);
  return (
    <section
      id={id}
      aria-label={seccion.titulo || undefined}
      data-seccion={seccion.id}
      data-etiqueta={marcada ? seccion.titulo || "Esta sección" : undefined}
      className={`relative w-full scroll-mt-20 ${fondo.clase} ${ESPACIO_SECCION[seccion.espacio]} ${
        marcada ? "seccion-marcada" : ""
      }`}
      style={estiloDeFondo(seccion, slug)}
    >
      {conTitulo || accion ? (
        <div className={`${ancho} ${margen}`}>
          <TituloSeccion
            titulo={seccion.titulo}
            subtitulo={seccion.subtitulo}
            estilo={estilo}
            oscuro={fondo.oscuro}
            accion={accion}
          />
        </div>
      ) : null}
      <div className={`${ancho} ${sinMargen ? "" : margen}`}>{children}</div>
    </section>
  );
}

function TituloSeccion({
  titulo,
  subtitulo,
  estilo,
  oscuro,
  accion,
}: {
  titulo: string;
  subtitulo: string;
  estilo: EstiloDiseno;
  oscuro: boolean;
  accion?: ReactNode;
}) {
  const centro = estilo.alineacionTitulos === "CENTRO";
  const marca = oscuro ? "bg-white" : "bg-teal-600";
  const linea = oscuro ? "bg-white/30" : "bg-slate-300";
  const texto = (
    <h2 className="titulo-diseno text-xl font-bold leading-tight md:text-2xl">
      {titulo}
    </h2>
  );
  let cabeza: ReactNode = texto;
  if (titulo && estilo.titulos === "GUIONES")
    cabeza = (
      <div className="flex w-full items-center gap-4">
        {centro ? (
          <span aria-hidden className={`h-px flex-1 ${linea}`} />
        ) : null}
        {texto}
        <span aria-hidden className={`h-px flex-1 ${linea}`} />
      </div>
    );
  if (titulo && estilo.titulos === "SUBRAYADO")
    cabeza = (
      <div className={`flex flex-col gap-2 ${centro ? "items-center" : ""}`}>
        {texto}
        <span aria-hidden className={`h-1 w-12 rounded-full ${marca}`} />
      </div>
    );
  if (titulo && estilo.titulos === "BARRA")
    cabeza = (
      <div className="flex items-center gap-3">
        <span aria-hidden className={`h-7 w-1.5 rounded-full ${marca}`} />
        {texto}
      </div>
    );
  return (
    <div
      className={`mb-4 flex flex-wrap items-end gap-x-4 gap-y-2 md:mb-5 ${
        centro ? "flex-col items-center text-center" : "justify-between"
      }`}
    >
      <div
        className={`flex min-w-0 flex-col gap-1 ${centro ? "w-full items-center" : "flex-1"}`}
      >
        {titulo ? cabeza : null}
        {subtitulo ? (
          <p
            className={`text-sm md:text-[15px] ${oscuro ? "text-white/80" : "text-slate-500"}`}
          >
            {subtitulo}
          </p>
        ) : null}
      </div>
      {accion}
    </div>
  );
}

/** Elemento que lleva a algún lado (o nada, si no tiene destino). */
function ConDestino({
  destino,
  etiqueta,
  className,
  style,
  children,
}: {
  destino: DestinoPublicoDiseno;
  etiqueta: string;
  className: string;
  /** Un color propio de la farmacia (SISTEMA-140). */
  style?: CSSProperties;
  children: ReactNode;
}) {
  const abrir = useContext(AbrirDestino);
  if (!destino)
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  // Otra página web: un enlace de verdad, en otra pestaña.
  if (destino.tipo === "ENLACE")
    return (
      <a
        href={destino.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${className} cursor-pointer`}
        style={style}
      >
        {children}
      </a>
    );
  return (
    <button
      type="button"
      onClick={() => abrir(destino)}
      aria-label={etiqueta ? `${etiqueta}: ver ${destino.etiqueta}` : undefined}
      className={`${className} cursor-pointer`}
      style={style}
    >
      {children}
    </button>
  );
}

function TarjetaMosaico({
  slug,
  item,
  forma,
  textoEn,
}: {
  slug: string;
  item: Extract<SeccionPublicaDiseno, { tipo: "MOSAICO" }>["items"][number];
  forma: keyof typeof FORMA_MOSAICO;
  textoEn: "ARRIBA" | "ABAJO" | "CENTRO";
}) {
  const encuadre = item.encuadre ?? "CENTRO";
  const foto = item.imagen ? (
    <img
      src={imagenDeDiseno(slug, item.imagen)}
      alt=""
      loading="lazy"
      className={`absolute inset-0 size-full ${ENCUADRE_IMAGEN[encuadre]} transition-transform duration-500 group-hover:scale-105`}
    />
  ) : null;
  // Entera (SISTEMA-143): lo que sobra se llena con la misma foto agrandada
  // y desenfocada, en vez de franjas del color de la tarjeta.
  const imagen =
    foto && item.imagen && encuadre === "ENTERA" ? (
      <>
        <img
          src={imagenDeDiseno(slug, item.imagen)}
          alt=""
          aria-hidden
          loading="lazy"
          className="absolute inset-0 size-full scale-125 object-cover blur-2xl"
        />
        {foto}
      </>
    ) : (
      foto
    );
  // En círculo, el nombre va debajo (como los íconos de categorías).
  if (forma === "CIRCULO")
    return (
      <ConDestino
        destino={item.destino}
        etiqueta={item.titulo}
        className="group flex w-full flex-col items-center gap-2 text-center"
      >
        <span
          className={`relative block w-full overflow-hidden ${FORMA_MOSAICO.CIRCULO} ${colorDeTarjeta(item.color).clase}`}
          style={colorDeTarjeta(item.color).estilo}
        >
          {imagen}
        </span>
        <span className="text-sm font-semibold leading-snug">
          {item.titulo}
        </span>
      </ConDestino>
    );
  const lugar =
    textoEn === "ARRIBA"
      ? "justify-start"
      : textoEn === "CENTRO"
        ? "justify-center text-center items-center"
        : "justify-end";
  // Sobre una foto, el texto va en blanco con una sombra del lado del texto.
  const velo =
    textoEn === "ARRIBA"
      ? "bg-gradient-to-b from-slate-900/60 via-slate-900/10 to-transparent"
      : textoEn === "CENTRO"
        ? "bg-slate-900/35"
        : "bg-gradient-to-t from-slate-900/60 via-slate-900/10 to-transparent";
  return (
    <ConDestino
      destino={item.destino}
      etiqueta={item.titulo}
      className={`group relative flex w-full overflow-hidden text-left transition-shadow hover:shadow-lg ${FORMA_MOSAICO[forma]} ${colorDeTarjeta(item.color).clase}`}
      style={colorDeTarjeta(item.color).estilo}
    >
      {imagen}
      {imagen && item.titulo ? (
        <span aria-hidden className={`absolute inset-0 ${velo}`} />
      ) : null}
      {item.titulo ? (
        <span
          className={`relative flex size-full flex-col p-3 md:p-4 ${lugar} ${imagen ? "text-white" : ""}`}
        >
          <span className="titulo-diseno text-base font-bold leading-tight drop-shadow-sm md:text-lg">
            {item.titulo}
          </span>
        </span>
      ) : null}
    </ConDestino>
  );
}

function SeccionCarrusel({
  seccion,
  estilo,
  contexto,
}: {
  seccion: Extract<SeccionPublicaDiseno, { tipo: "CARRUSEL" }>;
  estilo: EstiloDiseno;
  contexto: ContextoCatalogo;
}) {
  const abrir = useContext(AbrirDestino);
  const banners = contexto.portada.banners ?? [];
  if (!banners.length) return null;
  const completo = seccion.ancho === "COMPLETO";
  const abrirBanner = (banner: BannerCatalogo) => {
    const d = banner.destino;
    if (!d) return;
    abrir({
      tipo: d.tipo,
      valor: d.valor,
      valores: d.valores ?? (d.valor ? [d.valor] : []),
      etiqueta: d.etiqueta,
    });
  };
  return (
    <Marco seccion={seccion} estilo={estilo} sinMargen={completo}>
      {/* En el celular siempre de borde a borde (SISTEMA-140): gana alto. */}
      <div
        className={
          completo
            ? ""
            : estilo.margenes === "CHICOS"
              ? "max-md:-mx-3"
              : "max-md:-mx-4"
        }
      >
        <CarruselBanners
          slug={contexto.slug}
          banners={banners}
          onAbrir={abrirBanner}
          forma={`${ALTO_CARRUSEL[seccion.alto]} max-h-[560px] ${
            completo ? "" : "rounded-2xl border border-slate-200 shadow-sm"
          }`}
          bordesCelular=""
        />
      </div>
    </Marco>
  );
}

type RespuestaProductos = Awaited<ReturnType<typeof getProductosCatalogo>>;

function SeccionProductos({
  seccion,
  estilo,
  contexto,
  onAmpliar,
  onFiltrar,
}: {
  seccion: Extract<SeccionPublicaDiseno, { tipo: "PRODUCTOS" }>;
  estilo: EstiloDiseno;
  contexto: ContextoCatalogo;
  onAmpliar: (producto: ProductoCatalogo) => void;
  onFiltrar: (filtros: Filtros) => void;
}) {
  const { slug, portada, recargar } = contexto;
  const navigate = useNavigate();
  const usuario = portada.user?.email;
  const { filtros, soloOfertas } = filtrosDeOrigen(seccion.origen);
  const consulta = JSON.stringify(seccion.origen);
  const clave = claveDeRecuerdo(slug, usuario, "diseno-productos", consulta);
  const [productos, setProductos] = useState<ProductoCatalogo[] | undefined>(
    () => recordado<RespuestaProductos>(clave)?.items,
  );
  useEffect(() => {
    let vigente = true;
    const origen = filtrosDeOrigen(
      JSON.parse(consulta) as OrigenProductosDiseno,
    );
    void getProductosCatalogo(slug, {
      q: origen.filtros.q,
      categoria: origen.filtros.categoria,
      laboratorio: origen.filtros.laboratorio,
      oferta: origen.filtros.oferta,
      productos: origen.filtros.productos,
      soloOfertas: origen.soloOfertas,
    })
      .then((datos) => {
        recordar(clave, datos);
        if (vigente) setProductos(datos.items);
      })
      .catch((cause: unknown) => {
        if (cause instanceof IngresoRequeridoError) void recargar();
        if (vigente) setProductos([]);
      });
    return () => {
      vigente = false;
    };
  }, [slug, clave, consulta, recargar]);
  const { cantidadDe, esPedible, fijarCantidad } = compraDe(contexto);

  // Sin productos (se terminó la oferta, no hay stock): la sección no se ve.
  if (productos && !productos.length) return null;
  const visibles = productos?.slice(0, seccion.cantidad);
  const oscuro = fondoDeSeccion(seccion.fondo).oscuro;
  const verTodos = seccion.verTodos ? (
    <button
      type="button"
      onClick={() =>
        soloOfertas ? navigate(`/${slug}/ofertas`) : onFiltrar(filtros)
      }
      className={`inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline ${
        oscuro ? "text-white" : "text-teal-700"
      }`}
    >
      Ver todos <ArrowRight size={16} aria-hidden />
    </button>
  ) : undefined;
  const tarjetas = visibles
    ? visibles.map((producto) => (
        <Tarjeta
          key={producto.id}
          slug={slug}
          producto={producto}
          cantidad={cantidadDe(producto.id)}
          pedible={esPedible(producto)}
          onCantidad={(cantidad) => fijarCantidad(producto, cantidad)}
          onAmpliar={() => onAmpliar(producto)}
        />
      ))
    : Array.from({ length: Math.min(seccion.cantidad, 6) }, (_, i) => (
        <TarjetaCargando key={i} />
      ));
  return (
    <Marco seccion={seccion} estilo={estilo} accion={verTodos}>
      {seccion.modo === "CARRUSEL" ? (
        // De a 2 en el celular, hasta 6 en pantallas grandes; se desliza.
        <FilaDeslizable
          pasaSola={seccion.pasaSola}
          clase="grid auto-cols-[46%] grid-flow-col gap-3 sm:auto-cols-[31.5%] sm:gap-4 md:auto-cols-[23.5%] lg:auto-cols-[18.8%] 2xl:auto-cols-[15.6%] [&>li]:snap-start"
        >
          {tarjetas}
        </FilaDeslizable>
      ) : (
        <div className="@container">
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 @min-[36rem]:grid-cols-3 @min-[50rem]:grid-cols-4 @min-[64rem]:grid-cols-5 @min-[82rem]:grid-cols-6">
            {tarjetas}
          </ul>
        </div>
      )}
    </Marco>
  );
}

/** Segundos que tarda en pasar cada logo por la cinta sin fin. */
const SEGUNDOS_POR_LOGO: Record<Exclude<PasaSolaDiseno, "NO">, number> = {
  LENTO: 4.5,
  NORMAL: 3,
  RAPIDO: 1.8,
};
/** Logos que tiene que tener media cinta para cubrir una pantalla ancha. */
const LOGOS_MEDIA_CINTA = 14;

/**
 * Las marcas en una cinta sin fin (SISTEMA-139, pedido del usuario): pasan
 * siempre, entren o no en la pantalla, como la franja de avisos. Se frena con
 * el mouse encima o el foco adentro. La copia que completa la vuelta no se
 * lee ni recibe el foco.
 */
function CintaSinFin({
  pasaSola,
  children,
}: {
  pasaSola: Exclude<PasaSolaDiseno, "NO">;
  children: ReactNode[];
}) {
  const repeticiones = Math.max(
    1,
    Math.ceil(LOGOS_MEDIA_CINTA / Math.max(1, children.length)),
  );
  // Media cinta: los logos una vez (se leen) y sus repeticiones; la otra
  // media es una copia igual. Cada lista suma su espacio al final, así las
  // dos mitades miden lo mismo y la vuelta no salta.
  const repetidos = Array.from(
    { length: repeticiones - 1 },
    () => children,
  ).flat();
  const copia = Array.from({ length: repeticiones }, () => children).flat();
  const estilo = {
    "--duracion-cinta": `${Math.round(copia.length * SEGUNDOS_POR_LOGO[pasaSola])}s`,
  } as CSSProperties;
  const lista = "flex shrink-0 gap-3 pr-3 md:gap-4 md:pr-4";
  return (
    <div className="cinta-marcas-marco sin-barra overflow-hidden">
      <div className="cinta-marcas flex w-max" style={estilo}>
        <ul className={lista}>{children}</ul>
        {repetidos.length ? (
          <ul aria-hidden inert className={lista}>
            {repetidos}
          </ul>
        ) : null}
        <ul aria-hidden inert className={lista}>
          {copia}
        </ul>
      </div>
    </div>
  );
}

/** Cada cuánto avanza sola una fila, según la velocidad elegida. */
const ESPERA_PASA_SOLA: Record<PasaSolaDiseno, number> = {
  NO: 0,
  LENTO: 6000,
  NORMAL: 4000,
  RAPIDO: 2500,
};
/** Después de tocarla con el dedo, cuánto espera para seguir sola. */
const PAUSA_AL_TOCAR_MS = 6000;

/**
 * Fila que se desliza con el dedo, con flechas en la compu. Si la farmacia
 * quiere (SISTEMA-139), avanza sola de a una tarjeta y al final vuelve al
 * principio; se frena con el mouse encima, con el foco adentro, un rato
 * después de tocarla o con la pestaña oculta.
 */
function FilaDeslizable({
  clase,
  pasaSola = "NO",
  children,
}: {
  clase: string;
  pasaSola?: PasaSolaDiseno;
  children: ReactNode;
}) {
  const fila = useRef<HTMLUListElement>(null);
  const [encima, setEncima] = useState(false);
  const [tocada, setTocada] = useState(false);
  const reloj = useRef<number>(undefined);
  const [pestanaVisible, setPestanaVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );
  useEffect(() => {
    const cambio = () => setPestanaVisible(!document.hidden);
    document.addEventListener("visibilitychange", cambio);
    return () => {
      document.removeEventListener("visibilitychange", cambio);
      window.clearTimeout(reloj.current);
    };
  }, []);
  const espera = ESPERA_PASA_SOLA[pasaSola];
  useEffect(() => {
    // Anda aunque el sistema pida menos animaciones (como la franja de
    // avisos, SISTEMA-137): la farmacia eligió que pase sola.
    if (!espera || encima || tocada || !pestanaVisible) return;
    const vuelta = window.setInterval(() => {
      const el = fila.current;
      if (!el) return;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) {
        el.scrollTo({ left: 0, behavior: "smooth" });
        return;
      }
      // De a una tarjeta: lo que hay de una al comienzo de la siguiente.
      const [primera, segunda] = Array.from(el.children) as HTMLElement[];
      const paso =
        primera && segunda
          ? segunda.offsetLeft - primera.offsetLeft
          : el.clientWidth * 0.85;
      el.scrollBy({ left: paso, behavior: "smooth" });
    }, espera);
    return () => window.clearInterval(vuelta);
  }, [espera, encima, tocada, pestanaVisible]);
  const alTocar = () => {
    if (!espera) return;
    setTocada(true);
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(
      () => setTocada(false),
      PAUSA_AL_TOCAR_MS,
    );
  };
  const [bordes, setBordes] = useState({ inicio: true, fin: true });
  const medir = useCallback(() => {
    const el = fila.current;
    if (!el) return;
    setBordes({
      inicio: el.scrollLeft <= 4,
      fin: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  }, []);
  useEffect(() => {
    medir();
    const el = fila.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [medir, children]);
  const mover = (sentido: 1 | -1) => {
    const el = fila.current;
    if (el)
      el.scrollBy({
        left: sentido * el.clientWidth * 0.85,
        behavior: "smooth",
      });
  };
  const flecha =
    "absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-700 shadow-md ring-1 ring-slate-200 transition-opacity hover:bg-slate-50 sm:flex";
  return (
    <div
      className="relative"
      onMouseEnter={() => setEncima(true)}
      onMouseLeave={() => setEncima(false)}
      onFocusCapture={() => setEncima(true)}
      onBlurCapture={() => setEncima(false)}
      onTouchStart={alTocar}
    >
      <ul
        ref={fila}
        onScroll={medir}
        className={`sin-barra snap-x snap-mandatory overflow-x-auto pb-1 ${clase}`}
      >
        {children}
      </ul>
      {!bordes.inicio ? (
        <button
          type="button"
          aria-label="Anterior"
          onClick={() => mover(-1)}
          className={`${flecha} -left-3`}
        >
          <ChevronLeft size={20} aria-hidden />
        </button>
      ) : null}
      {!bordes.fin ? (
        <button
          type="button"
          aria-label="Siguiente"
          onClick={() => mover(1)}
          className={`${flecha} -right-3`}
        >
          <ChevronRight size={20} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function Parrafos({ texto, oscuro }: { texto: string; oscuro: boolean }) {
  return (
    <div
      className={`flex flex-col gap-3 text-[15px] leading-relaxed ${oscuro ? "text-white/90" : "text-slate-700"}`}
    >
      {parrafos(texto).map((parrafo, i) => (
        <p key={i} className="whitespace-pre-line">
          {parrafo}
        </p>
      ))}
    </div>
  );
}

/** Ventanita con un texto (métodos de pago, envíos, preguntas frecuentes). */
export function VentanaTexto({
  titulo,
  texto,
  onCerrar,
}: {
  titulo: string;
  texto: string;
  onCerrar: () => void;
}) {
  useEffect(() => {
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    document.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onCerrar]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={onCerrar}
      className="velo-carrito fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="pie-seguro flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
      >
        <header className="flex items-center gap-3 border-b border-teal-100 bg-gradient-to-r from-teal-50 to-white px-5 py-4">
          <h2 className="titulo-diseno min-w-0 flex-1 text-lg font-semibold text-slate-900">
            {titulo}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="flex size-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">
          <Parrafos texto={texto} oscuro={false} />
        </div>
        <footer className="border-t border-slate-100 px-5 py-3">
          <button
            type="button"
            onClick={onCerrar}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Entendido
          </button>
        </footer>
      </div>
    </div>
  );
}
