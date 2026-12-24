import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  BadgePercent,
  Dices,
  Eye,
  House,
  List,
  LogIn,
  LogOut,
  MapPin,
  Package,
  Phone,
  ShoppingBag,
  Store,
  UserRound,
  Wallet,
} from "lucide-react";

import {
  cotizarCarrito,
  getPortada,
  getVistaPreviaDiseno,
  logoDelCatalogo,
  salirDelCatalogo,
  type Cotizacion,
  type PortadaCatalogo,
} from "./lib/api";
import { usePosicionAlVolver } from "./lib/al-volver";
import {
  guardarCarrito,
  iniciales,
  leerCarrito,
  unidadesEnCarrito,
  type EstadoDelCarrito,
  type RenglonCarrito,
} from "./lib/carrito";
import { fijarRubro } from "./lib/palabras";
import { aplicarPaleta, type Paleta } from "@gestion/tema";
import type {
  DisenoPublicoCatalogo,
  EnlaceFijoDiseno,
  EjemplosDiseno,
} from "@gestion/contracts";

import { ChatCatalogo } from "./chat-catalogo";
import { AvisoSucursalCercana, BotonEntrega } from "./boton-entrega";
import { PanelEntrega } from "./panel-entrega";
import { useEntrega } from "./use-entrega";
import { useEstadoDelCarrito } from "./use-estado-del-carrito";
import type {
  EleccionDeEntrega,
  ModoDeEntrega,
  SucursalPublica,
} from "./lib/sucursal";
import { alturaDelBoton, conLoDelChat } from "./lib/chat";
import { CatalogoPublicoCarrito } from "./pagina-carrito";
import {
  CatalogoPublicoComprobante,
  CatalogoPublicoRecibo,
} from "./pagina-comprobante";
import { CatalogoPublicoCuenta } from "./pagina-cuenta";
import { BarraSuperior } from "./barra-superior";
import { BotonSubir } from "./boton-subir";
import { BolsaRellena } from "./icono-de-acceso";
import { FranjaAvisos } from "./franja-avisos";
import { avisosDelCatalogo } from "./lib/ejemplos";
import { PieDelCatalogo } from "./pie-diseno";
import { VentanaEntrada } from "./ventana-entrada";
import { EstiloDeTarjeta, TARJETA_DE_SIEMPRE } from "./lib/tarjeta-diseno";
import { CatalogoPublicoIngresar } from "./pagina-ingresar";
import {
  CatalogoPublicoOlvide,
  CatalogoPublicoRestablecer,
} from "./pagina-contrasena";
import {
  CatalogoPublicoConfirmar,
  CatalogoPublicoRegistrarme,
} from "./pagina-registrarme";
import { CatalogoPublicoJuegos } from "./pagina-juegos";
import { CatalogoPublicoPedidos } from "./pagina-pedidos";
import { CatalogoPublicoProductos } from "./pagina-productos";
import { CatalogoPublicoLista } from "./pagina-lista";
import { PaginaDisenada } from "./pagina-disenada";
import {
  BarraMenu,
  BuscadorEncabezado,
  EnlacesDelMenu,
} from "./encabezado-diseno";
import {
  ANCHO_CONTENIDO,
  enlacesOcultos,
  fondoDeMenu,
  paletaDelCatalogo,
  MARGEN_LATERAL_COMPU,
  VARIABLES_DE_ESTILO,
  variablesDeEstilo,
} from "./lib/diseno";

const almacen = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

/** Lo que comparten las páginas del catálogo público. */
export type ContextoCatalogo = {
  slug: string;
  /** Dónde está el catálogo con filtros: el inicio o /buscar. */
  rutaCatalogo: string;
  portada: PortadaCatalogo;
  /** Banners y avisos de ejemplo del diseño (SISTEMA-194). */
  ejemplos?: EjemplosDiseno;
  carrito: RenglonCarrito[];
  setCarrito: (carrito: RenglonCarrito[]) => void;
  /** Precios y ofertas del carrito según el servidor (null: sin carrito). */
  cotizacion: Cotizacion | null;
  /** Stock, receta y disponibilidad de lo que hay en el carrito. */
  estadoDelCarrito: EstadoDelCarrito;
  /** Volver a pedir la portada (después de ingresar o si venció la sesión). */
  recargar: () => Promise<void>;
  /** Varias sucursales (SISTEMA-173): lo que eligió el cliente. */
  entrega: {
    modo: "UNICA" | "VARIAS";
    eleccion: EleccionDeEntrega | null;
    sucursal: SucursalPublica | null;
    /** Abre "¿Cómo querés recibir tu pedido?". */
    abrir: (inicial?: ModoDeEntrega) => void;
  };
};

/**
 * Catálogo online público de una farmacia (SISTEMA-107): <sitio>/<slug>.
 * Es un sitio aparte de la gestión: no tiene su código ni su sesión.
 */
export default function CatalogoPublico() {
  return (
    <Routes>
      <Route path="/:slug/*" element={<CatalogoDeFarmacia />} />
      <Route path="*" element={<NoDisponible />} />
    </Routes>
  );
}

function CatalogoDeFarmacia() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [portada, setPortada] = useState<PortadaCatalogo>();
  const [falla, setFalla] = useState("");
  const [carrito, setCarritoEstado] = useState<RenglonCarrito[]>(() =>
    leerCarrito(slug, almacen()),
  );

  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);

  const recargar = useCallback(async () => {
    try {
      const leida = await getPortada(slug);
      fijarRubro(leida.conMedicamentos !== false);
      setPortada(leida);
      setFalla("");
    } catch (cause) {
      setFalla(cause instanceof Error ? cause.message : String(cause));
    }
  }, [slug]);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  // Varias sucursales (SISTEMA-173): retiro o envío, y de qué sucursal.
  const entrega = useEntrega(slug, portada, recargar);
  const sucursalElegida = entrega.eleccion?.sucursalId ?? "todas";
  // El carrito se cotiza en el servidor (ofertas incluidas) cada vez que
  // cambia; espera un momento para no consultar en cada clic (la primera, no).
  const cotizado = useRef(false);
  const claveCarrito = carrito
    .map((r) => `${r.productId}:${r.quantity}`)
    .join(",");
  useEffect(() => {
    if (!claveCarrito) {
      setCotizacion(null);
      return;
    }
    let vigente = true;
    const espera = window.setTimeout(
      () => {
        void cotizarCarrito(
          slug,
          claveCarrito.split(",").map((parte) => {
            const [productId = "", cantidad = "0"] = parte.split(":");
            return { productId, quantity: Number(cantidad) };
          }),
        )
          .then((resultado) => {
            if (vigente) setCotizacion(resultado);
          })
          .catch(() => {
            if (vigente) setCotizacion(null);
          });
      },
      cotizado.current ? 250 : 0,
    );
    cotizado.current = true;
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [slug, claveCarrito, portada?.user?.email, sucursalElegida]);

  useEffect(() => {
    if (portada) document.title = portada.name;
  }, [portada]);

  // El ícono de la pestaña es el logo del catálogo (SISTEMA-125): el propio o
  // el de la farmacia. Sin logo, el ícono de siempre. Hasta que llega la
  // portada no se toca: antes ponía el de siempre y después cambiaba
  // (SISTEMA-127, de DRO-33 de la droguería).
  const iconoDePestana = !portada
    ? undefined
    : portada.hasLogo && slug
      ? logoDelCatalogo(slug, portada.logoVersion)
      : "/icons/pestana.png";
  useEffect(() => {
    if (!iconoDePestana) return;
    for (const enlace of document.querySelectorAll<HTMLLinkElement>(
      'link[rel="icon"]',
    )) {
      // El logo puede ser PNG o JPG: el navegador reconoce el formato solo.
      enlace.removeAttribute("type");
      enlace.href = iconoDePestana;
    }
    // Se recuerda para ponerlo apenas abre la próxima vez (index.html).
    try {
      localStorage.setItem(`catalogo-icono:${slug}`, iconoDePestana);
    } catch {
      // Sin almacenamiento: la próxima vez espera a la portada.
    }
  }, [iconoDePestana, slug]);

  // Vista previa del borrador del diseño propio (SISTEMA-139): la gestión abre
  // el catálogo con ?vista-previa=<código> y avisa cada vez que guarda.
  const codigoVista = useCodigoDeVistaPrevia(slug);
  const [borrador, setBorrador] = useState<DisenoPublicoCatalogo | null>(null);
  const [fallaVista, setFallaVista] = useState("");
  // El cartel "Vista previa" se ve unos segundos y se va (pedido del
  // usuario); un error de la vista previa queda a la vista.
  const [cartelVista, setCartelVista] = useState(true);
  useEffect(() => {
    const espera = window.setTimeout(() => setCartelVista(false), 4000);
    return () => window.clearTimeout(espera);
  }, []);
  // Lo que se está editando en la gestión: una sección o "encabezado".
  const [marcada, setMarcada] = useState<string | null>(null);
  useEffect(() => {
    if (!codigoVista) return;
    let vigente = true;
    const traer = () =>
      void getVistaPreviaDiseno(slug, codigoVista)
        .then((diseno) => {
          if (!vigente) return;
          setBorrador(diseno);
          setFallaVista("");
        })
        .catch((cause: unknown) => {
          if (!vigente) return;
          setFallaVista(cause instanceof Error ? cause.message : String(cause));
          // El código venció (o se abrió el editor en otra pestaña, que crea
          // otro): la gestión pide uno nuevo y recarga la vista (SISTEMA-140).
          // Sin datos del borrador: sólo el aviso.
          if (window.parent !== window)
            window.parent.postMessage(
              { tipo: "catalogo-vista-previa-vencida" },
              "*",
            );
        });
    traer();
    const aviso = (event: MessageEvent) => {
      const datos: unknown = event.data;
      if (
        typeof datos === "object" &&
        datos !== null &&
        (datos as { tipo?: unknown }).tipo === "catalogo-diseno-guardado"
      )
        traer();
      // Los avisos y los banners se guardan aparte (al momento): vienen en
      // la portada.
      if (
        typeof datos === "object" &&
        datos !== null &&
        (datos as { tipo?: unknown }).tipo === "catalogo-portada-cambiada"
      )
        void recargar();
      if (
        typeof datos === "object" &&
        datos !== null &&
        (datos as { tipo?: unknown }).tipo === "catalogo-diseno-marcar"
      ) {
        const id = (datos as { id?: unknown }).id;
        setMarcada(
          typeof id === "string" && /^[\w-]{1,64}$/.test(id) ? id : null,
        );
        if (
          id === "encabezado" ||
          id === "menu" ||
          id === "avisos" ||
          id === "barra"
        )
          window.scrollTo({ top: 0, behavior: "smooth" });
        if (id === "pie")
          window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: "smooth",
          });
      }
    };
    window.addEventListener("message", aviso);
    return () => {
      vigente = false;
      window.removeEventListener("message", aviso);
    };
  }, [slug, codigoVista, recargar]);
  const diseno: DisenoPublicoCatalogo | null = codigoVista
    ? borrador
    : (portada?.diseno ?? null);

  // Los colores de la farmacia (SISTEMA-124) tiñen todo el catálogo; si el
  // diseño tiene colores propios (SISTEMA-140), ésos van encima.
  const paletaGuardada = portada?.paleta;
  const clavePaleta = JSON.stringify(
    paletaDelCatalogo(paletaGuardada, diseno?.estilo.colores),
  );
  useEffect(() => {
    const paleta = JSON.parse(clavePaleta) as Paleta | null;
    aplicarPaleta(document, paleta);
    // La barra del navegador del celular, con el principal (SISTEMA-125).
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", paleta?.principal ?? "#0f766e");
  }, [clavePaleta]);

  // El estilo del diseño (letras, esquinas, fondo y tarjetas) va en el <html>.
  const estilo = diseno?.estilo;
  const claveEstilo = estilo ? JSON.stringify(estilo) : "";
  useEffect(() => {
    const html = document.documentElement;
    for (const variable of VARIABLES_DE_ESTILO)
      html.style.removeProperty(variable);
    delete html.dataset.tarjetas;
    if (!claveEstilo) return;
    const elegido = JSON.parse(claveEstilo) as DisenoPublicoCatalogo["estilo"];
    for (const [variable, valor] of Object.entries(variablesDeEstilo(elegido)))
      html.style.setProperty(variable, valor);
    html.dataset.tarjetas = elegido.tarjetas;
  }, [claveEstilo]);

  // Con el logo grande (SISTEMA-189) el encabezado es más alto: al bajar queda
  // la parte de abajo y el logo se achica. Va con un atributo y no con estado,
  // para no volver a dibujar el catálogo mientras se desliza.
  const cabecera = useRef<HTMLElement>(null);
  const logoGrande = diseno?.encabezado.tamanoLogo === "GRANDE";
  const listo = Boolean(portada);
  useEffect(() => {
    if (!logoGrande || !listo) return;
    const medir = () => {
      const el = cabecera.current;
      if (el) el.dataset.pegado = String(el.getBoundingClientRect().top < -8);
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    return () => window.removeEventListener("scroll", medir);
  }, [logoGrande, listo]);

  // Cada página nueva arranca arriba (en el celular se nota mucho); al volver
  // atrás, a la altura en la que se estaba (SISTEMA-194).
  usePosicionAlVolver();

  const setCarrito = (nuevo: RenglonCarrito[]) => {
    setCarritoEstado(nuevo);
    guardarCarrito(slug, nuevo, almacen());
  };
  const estadoDelCarrito = useEstadoDelCarrito({
    slug,
    carrito,
    onVigente: setCarrito,
    quien: `${portada?.user?.email ?? ""}|${sucursalElegida}`,
    enElCarrito: pathname === `/${slug}/carrito`,
  });

  if (falla && !portada) return <NoDisponible mensaje={falla} />;
  if (!portada) return <Cargando />;

  const raiz = `/${slug}`;
  // Inicio con diseño propio; sin la sección del catálogo, el catálogo con
  // filtros está en /buscar.
  const conCatalogo = diseno?.conCatalogo ?? true;
  const rutaCatalogo = conCatalogo ? raiz : `${raiz}/buscar`;
  const contexto: ContextoCatalogo = {
    slug,
    rutaCatalogo,
    portada,
    ejemplos: diseno?.ejemplos,
    carrito,
    setCarrito,
    cotizacion,
    estadoDelCarrito,
    recargar,
    entrega: {
      modo: entrega.modo,
      eleccion: entrega.eleccion,
      sucursal: entrega.sucursal,
      abrir: entrega.abrir,
    },
  };
  const conSucursales =
    entrega.modo === "VARIAS" && !bloqueadoAntes(portada, codigoVista);
  const botonEntrega = (ancho = false) => (
    <BotonEntrega
      eleccion={entrega.eleccion}
      sucursal={entrega.sucursal}
      onAbrir={() => entrega.abrir()}
      ancho={ancho}
    />
  );
  const unidades = unidadesEnCarrito(carrito);
  const salir = () =>
    void salirDelCatalogo(slug)
      .catch(() => undefined)
      .then(recargar)
      .then(() => navigate(raiz));
  // En la vista previa se ve el diseño aunque el catálogo pida ingresar.
  const bloqueado = portada.requireLogin && !portada.user && !codigoVista;
  const enInicioDisenado = Boolean(diseno) && !bloqueado && pathname === raiz;
  // Registro, confirmación y contraseña (SISTEMA-172): se llega también con
  // el catálogo cerrado a quien no ingresó (el link del correo, "Creá tu cuenta").
  const rutasDeCuenta = (
    <>
      <Route
        path="registrarme"
        element={<CatalogoPublicoRegistrarme contexto={contexto} />}
      />
      <Route
        path="confirmar"
        element={<CatalogoPublicoConfirmar contexto={contexto} />}
      />
      <Route
        path="olvide"
        element={<CatalogoPublicoOlvide contexto={contexto} />}
      />
      <Route
        path="restablecer"
        element={<CatalogoPublicoRestablecer contexto={contexto} />}
      />
    </>
  );
  const buscador = diseno?.encabezado.disposicion === "BUSCADOR";
  // Sin logo se muestra igual: el encabezado no puede quedar sin identidad.
  const conNombre =
    !portada.hasLogo || (diseno?.encabezado.mostrarNombre ?? true);
  // El encabezado y el pie tienen siempre el mismo ancho: no saltan al
  // cambiar de página (SISTEMA-124, pedido del usuario). Usan todo el ancho las
  // páginas de productos (SISTEMA-124), Mi cuenta y el carrito (SISTEMA-124, que
  // adentro se limita a 1440 px); el resto se centra. Con diseño propio
  // (SISTEMA-139), el ancho y los márgenes que elige la farmacia.
  const ancho = diseno
    ? `${ANCHO_CONTENIDO[diseno.estilo.anchoContenido]} ${
        MARGEN_LATERAL_COMPU[diseno.estilo.margenes ?? "NORMALES"]
      }`
    : "max-w-[1920px] lg:px-8";
  // De punta a punta (SISTEMA-189): el encabezado, el menú y el pie, aunque el
  // contenido sea más angosto. Igual en todas las páginas, así no saltan.
  const anchoMarco = diseno?.encabezado.anchoCompleto
    ? "max-w-none lg:px-4"
    : ancho;
  const anchoCompleto =
    !bloqueado &&
    (pathname === raiz ||
      pathname === `${raiz}/buscar` ||
      pathname === `${raiz}/productos` ||
      pathname === `${raiz}/ofertas` ||
      pathname === `${raiz}/cuenta` ||
      pathname === `${raiz}/carrito` ||
      // Juegos (SISTEMA-132): usa los costados, como el catálogo.
      pathname.startsWith(`${raiz}/juegos`));
  const anchoDelContenido = anchoCompleto ? ancho : "max-w-6xl";
  // Las páginas de productos muestran la tarjeta del carrito abajo a la
  // derecha: el botón del chat (SISTEMA-135) va arriba de ella.
  const conTarjetaCarrito =
    !bloqueado &&
    unidades > 0 &&
    (pathname === raiz ||
      pathname === `${raiz}/buscar` ||
      pathname === `${raiz}/productos` ||
      pathname === `${raiz}/ofertas`);

  // Los enlaces de siempre. Con diseño propio sin catálogo en el inicio,
  // "Inicio" y "Catálogo" (/buscar) van por separado.
  // Con diseño propio (SISTEMA-139): cada enlace fijo se puede sacar de la
  // barra (SISTEMA-143; Mis pedidos y Mi cuenta siguen en el menú de la
  // cuenta) y, en la disposición Clásica, el menú de la farmacia puede ir
  // arriba.
  const ocultos = enlacesOcultos(diseno?.encabezado);
  const menuArriba =
    Boolean(diseno) && !buscador && diseno?.encabezado.lugarMenu === "ARRIBA";
  // Los fijos que corresponden en este catálogo, en el orden de la barra.
  const fijos: {
    clave: EnlaceFijoDiseno;
    to: string;
    icono: ReactNode;
    texto: string;
    end?: boolean;
  }[] = [
    ...(diseno && !conCatalogo
      ? [
          {
            clave: "INICIO" as const,
            to: raiz,
            end: true,
            icono: <House size={18} />,
            texto: "Inicio",
          },
        ]
      : []),
    {
      clave: "CATALOGO",
      to: rutaCatalogo,
      end: true,
      icono: <Store size={18} />,
      texto: "Catálogo",
    },
    // Lista de Productos (SISTEMA-133): en renglones, con precio, oferta y
    // stock. La farmacia la prende o apaga en la configuración.
    ...(portada.productosHabilitado
      ? [
          {
            clave: "PRODUCTOS" as const,
            to: `${raiz}/productos`,
            icono: <List size={18} />,
            texto: "Productos",
          },
        ]
      : []),
    ...(portada.hayOfertas
      ? [
          {
            clave: "OFERTAS" as const,
            to: `${raiz}/ofertas`,
            icono: <BadgePercent size={18} />,
            texto: "Ofertas",
          },
        ]
      : []),
    ...(portada.hayJuegos
      ? [
          {
            clave: "JUEGOS" as const,
            to: `${raiz}/juegos`,
            icono: <Dices size={18} />,
            texto: "Juegos",
          },
        ]
      : []),
    ...(portada.user
      ? [
          {
            clave: "PEDIDOS" as const,
            to: `${raiz}/pedidos`,
            icono: <Package size={18} />,
            texto: "Mis pedidos",
          },
          {
            clave: "CUENTA" as const,
            to: `${raiz}/cuenta`,
            icono: <Wallet size={18} />,
            texto: "Mi cuenta",
          },
        ]
      : []),
  ];
  // Los que se sacaron de la barra pueden ir al menú de la cuenta
  // (SISTEMA-143); Mis pedidos y Mi cuenta ya están siempre ahí.
  const elegidosParaCuenta = new Set(diseno?.encabezado.enMenuCuenta ?? []);
  const enMenuCuenta = fijos.filter(
    (f) =>
      ocultos.has(f.clave) &&
      elegidosParaCuenta.has(f.clave) &&
      f.clave !== "PEDIDOS" &&
      f.clave !== "CUENTA",
  );
  const enlaces = (enBarraMarca = false) => (
    <>
      {fijos
        .filter((f) => !ocultos.has(f.clave))
        .map((f) => (
          <EnlaceArriba
            key={f.clave}
            to={f.to}
            end={f.end}
            icono={f.icono}
            enBarraMarca={enBarraMarca}
          >
            {f.texto}
          </EnlaceArriba>
        ))}
    </>
  );
  const iconosPlenos = buscador && Boolean(diseno?.encabezado.iconosPlenos);
  const cuenta = portada.user ? (
    <MenuCuenta
      inicio={raiz}
      extra={enMenuCuenta}
      nombre={portada.user.name}
      email={portada.user.email}
      onSalir={salir}
    />
  ) : bloqueado ? null : iconosPlenos ? (
    <NavLink
      to={`${raiz}/ingresar`}
      aria-label="Ingresar"
      title="Ingresar"
      className="hidden size-11 items-center justify-center rounded-xl text-teal-700 hover:bg-slate-100 md:inline-flex"
    >
      <UserRound
        size={30}
        strokeWidth={1.25}
        aria-hidden
        className="icono-macizo"
      />
    </NavLink>
  ) : (
    <NavLink
      to={`${raiz}/ingresar`}
      className="hidden h-10 items-center gap-2 rounded-xl bg-teal-700 px-3.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 md:inline-flex"
    >
      <LogIn size={17} aria-hidden /> Ingresar
    </NavLink>
  );
  const marca = (
    <NavLink
      to={raiz}
      end
      className={`flex items-center gap-3 ${buscador ? "shrink-0" : "min-w-0"}`}
    >
      <Logo portada={portada} slug={slug} grande={logoGrande} />
      {conNombre ? (
        <span className={`min-w-0 ${buscador ? "hidden lg:block" : ""}`}>
          <span className="titulo-diseno block truncate text-[15px] font-semibold leading-tight">
            {portada.name}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {portada.user
              ? `Hola, ${portada.user.name.split(" ")[0]}`
              : "Catálogo online"}
          </span>
        </span>
      ) : (
        <span className="sr-only">{portada.name}</span>
      )}
    </NavLink>
  );

  // Con el logo grande, en la compu el encabezado mide 7rem y al bajar quedan
  // a la vista 4rem, como el de siempre: todo lo que se ubica debajo sigue igual.
  const altoGrande = logoGrande ? "md:h-28" : "";
  const alBajar = logoGrande
    ? "transition-transform duration-200 md:group-data-[pegado=true]/cabecera:translate-y-6"
    : "";
  // La franja de avisos: debajo del menú o arriba de todo. Arriba, con la barra
  // a la vista, van juntas en una sola cinta (SISTEMA-200).
  const avisosDeLaFranja =
    !bloqueado && (diseno?.avisos?.visible ?? true)
      ? avisosDelCatalogo(portada, diseno?.ejemplos)
      : [];
  const franjaArriba = diseno?.avisos?.posicion === "ARRIBA";
  const franjaEnLaBarra =
    franjaArriba && Boolean(diseno?.barraSuperior?.visible);
  const franja = (
    <FranjaAvisos
      avisos={avisosDeLaFranja}
      separacion={portada.announcementSpacing}
      color={diseno?.avisos?.color}
      velocidad={diseno?.avisos?.velocidad}
      tamano={diseno?.avisos?.tamano}
      marcada={marcada === "avisos"}
    />
  );
  const contenido = (
    <div className="flex min-h-dvh flex-col bg-(--fondo-catalogo) text-slate-900">
      {diseno && !bloqueado ? (
        <BarraSuperior
          slug={slug}
          diseno={diseno}
          ancho={anchoMarco}
          avisos={franjaEnLaBarra ? avisosDeLaFranja : undefined}
          marcada={
            marcada === "barra" || (franjaEnLaBarra && marcada === "avisos")
          }
        />
      ) : null}
      {franjaArriba && !franjaEnLaBarra ? franja : null}
      {codigoVista ? (
        <div
          aria-hidden={!cartelVista && !fallaVista}
          className={`fixed left-3 top-3 z-[70] flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-sm transition-[opacity,transform] duration-500 ${
            cartelVista || fallaVista
              ? "opacity-100"
              : "pointer-events-none -translate-y-2 opacity-0"
          }`}
        >
          <Eye size={14} aria-hidden className="shrink-0" />
          <span className="truncate">
            {fallaVista || "Vista previa del borrador: los clientes no la ven"}
          </span>
        </div>
      ) : null}
      <header
        ref={cabecera}
        data-etiqueta={marcada === "encabezado" ? "Encabezado" : undefined}
        className={`group/cabecera sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md ${
          logoGrande ? "md:-top-12" : ""
        } ${marcada === "encabezado" ? "seccion-marcada" : ""}`}
      >
        {buscador && !bloqueado ? (
          // Disposición "Buscador" (SISTEMA-139): logo, buscador al centro y
          // cuenta y carrito a la derecha; los enlaces van en la barra de abajo.
          <div
            className={`mx-auto flex ${anchoMarco} items-center gap-3 px-4 md:gap-6 ${altoGrande} ${alBajar} ${
              // Con el logo grande, en el celular el buscador va abajo.
              logoGrande
                ? "max-md:flex-wrap max-md:justify-between max-md:gap-y-2 max-md:py-2"
                : "h-16"
            }`}
          >
            {marca}
            {conSucursales ? (
              <span className="hidden min-w-0 lg:flex">{botonEntrega()}</span>
            ) : null}
            <div
              className={`flex min-w-0 justify-center ${
                logoGrande
                  ? "max-md:order-last max-md:w-full md:flex-1"
                  : "flex-1"
              }`}
            >
              <div className="flex w-full max-w-2xl">
                <BuscadorEncabezado
                  slug={slug}
                  conCatalogo={conCatalogo}
                  forma={diseno?.encabezado.buscador}
                  ayuda={diseno?.encabezado.textoBuscador}
                />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {cuenta}
              <NavLink
                to={`${raiz}/carrito`}
                aria-label="Carrito"
                className={`relative hidden items-center justify-center rounded-xl hover:bg-slate-100 md:flex ${
                  iconosPlenos
                    ? "size-11 text-teal-700"
                    : "size-10 text-slate-700"
                }`}
              >
                {iconosPlenos ? (
                  <BolsaRellena size={30} />
                ) : (
                  <ShoppingBag size={21} aria-hidden />
                )}
                {unidades ? (
                  <span className="absolute -right-1 -top-1">
                    <Contador cantidad={unidades} />
                  </span>
                ) : null}
              </NavLink>
            </div>
          </div>
        ) : (
          <div
            className={`mx-auto flex h-16 ${anchoMarco} items-center gap-3 px-4 ${altoGrande} ${alBajar}`}
          >
            {marca}
            {conSucursales ? (
              <span className="hidden min-w-0 lg:flex">{botonEntrega()}</span>
            ) : null}

            {!bloqueado ? (
              <nav
                aria-label="Catálogo"
                // Si no entran (tableta, muchos enlaces) se deslizan: antes
                // el carrito quedaba tapado por la cuenta (SISTEMA-194).
                className="sin-barra ml-auto hidden min-w-0 items-center overflow-x-auto md:flex lg:gap-1"
              >
                {menuArriba && diseno ? (
                  <>
                    <EnlacesDelMenu
                      slug={slug}
                      diseno={diseno}
                      fondo="BLANCO"
                    />
                    <span
                      aria-hidden
                      className="mx-1 h-5 w-px shrink-0 bg-slate-200"
                    />
                  </>
                ) : null}
                {enlaces()}
              </nav>
            ) : null}

            <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
              {!bloqueado ? (
                <span className="hidden md:inline-flex">
                  <EnlaceArriba
                    to={`${raiz}/carrito`}
                    icono={<ShoppingBag size={18} aria-hidden />}
                    cantidad={unidades}
                    conIcono
                  >
                    <span className="max-lg:sr-only">Carrito</span>
                  </EnlaceArriba>
                </span>
              ) : null}
              {cuenta}
            </div>
          </div>
        )}
        {/* En pantallas angostas, la entrega va en su renglón (SISTEMA-173). */}
        {conSucursales ? (
          <div className={`mx-auto ${anchoMarco} px-4 pb-2 lg:hidden`}>
            {botonEntrega(true)}
          </div>
        ) : null}
      </header>

      {/* Menú de la farmacia (SISTEMA-139). En la disposición "Buscador"
          lleva también los enlaces de siempre (en la compu). */}
      {diseno && !bloqueado ? (
        <BarraMenu
          slug={slug}
          diseno={diseno}
          marcada={marcada === "menu"}
          ancho={anchoMarco}
          soloCelular={menuArriba}
          enlaces={
            buscador ? (
              <span className="hidden items-center gap-1 md:flex">
                {enlaces(fondoDeMenu(diseno.encabezado.fondoMenu).oscuro)}
              </span>
            ) : undefined
          }
        />
      ) : null}

      {/* Franjas de aviso de la farmacia, en cinta corrida (SISTEMA-124).
          Con diseño propio, la farmacia la apaga, le cambia el color o la
          pasa arriba de todo. */}
      {franjaArriba ? null : franja}

      <main
        className={
          // El inicio con diseño va de lado a lado: cada sección pone su ancho.
          enInicioDisenado
            ? "flex-1 pb-8 md:pb-12"
            : `mx-auto w-full flex-1 ${anchoDelContenido} px-4 pb-8 pt-4 md:pb-12 md:pt-6`
        }
      >
        {bloqueado ? (
          <Routes>
            {rutasDeCuenta}
            <Route
              path="*"
              element={<CatalogoPublicoIngresar contexto={contexto} />}
            />
          </Routes>
        ) : (
          // Al cambiar de sucursal (SISTEMA-173) las páginas vuelven a pedir
          // productos, stock y precios.
          <Routes key={sucursalElegida}>
            <Route
              index
              element={
                diseno ? (
                  <PaginaDisenada
                    contexto={contexto}
                    diseno={diseno}
                    marcada={codigoVista ? marcada : null}
                  />
                ) : (
                  <CatalogoPublicoProductos contexto={contexto} />
                )
              }
            />
            {/* El catálogo con filtros cuando el diseño propio no lo pone en
                el inicio (SISTEMA-139). Sin diseño, es el mismo inicio. */}
            <Route
              path="buscar"
              element={
                <CatalogoPublicoProductos
                  contexto={contexto}
                  opciones={diseno?.paginaCatalogo}
                />
              }
            />
            <Route
              path="productos"
              element={
                portada.productosHabilitado ? (
                  <CatalogoPublicoLista contexto={contexto} />
                ) : (
                  <NoDisponible mensaje="Esta página no está disponible." />
                )
              }
            />
            <Route
              path="ofertas"
              element={
                portada.hayOfertas ? (
                  <CatalogoPublicoProductos contexto={contexto} soloOfertas />
                ) : (
                  <NoDisponible mensaje="Por ahora no hay ofertas." />
                )
              }
            />
            <Route
              path="juegos/*"
              element={<CatalogoPublicoJuegos contexto={contexto} />}
            />
            <Route
              path="carrito"
              element={<CatalogoPublicoCarrito contexto={contexto} />}
            />
            <Route
              path="pedidos/*"
              element={<CatalogoPublicoPedidos contexto={contexto} />}
            />
            <Route
              path="cuenta"
              element={<CatalogoPublicoCuenta contexto={contexto} />}
            />
            <Route
              path="cuenta/comprobante/:saleId"
              element={<CatalogoPublicoComprobante contexto={contexto} />}
            />
            <Route
              path="cuenta/recibo/:movementId"
              element={<CatalogoPublicoRecibo contexto={contexto} />}
            />
            <Route
              path="ingresar"
              element={<CatalogoPublicoIngresar contexto={contexto} />}
            />
            {rutasDeCuenta}
            <Route
              path="*"
              element={<NoDisponible mensaje="No encontramos esa página." />}
            />
          </Routes>
        )}
      </main>

      {diseno?.pie?.visible && !bloqueado ? (
        <PieDelCatalogo
          slug={slug}
          portada={portada}
          diseno={diseno}
          pie={diseno.pie}
          ancho={anchoMarco}
          marcada={marcada === "pie"}
        />
      ) : (
        <footer
          className={`mx-auto mb-[calc(4rem+env(safe-area-inset-bottom))] flex w-full ${anchoMarco} flex-col gap-2 border-t border-slate-200 px-4 py-5 text-xs text-slate-500 md:mb-0 md:flex-row md:flex-wrap md:items-center md:justify-between md:py-6`}
        >
          <DatosFarmacia portada={portada} />
        </footer>
      )}
      {diseno && !bloqueado ? (
        <VentanaEntrada
          slug={slug}
          diseno={diseno}
          enVistaPrevia={Boolean(codigoVista)}
          editando={marcada === "entrada"}
        />
      ) : null}
      {diseno?.botonSubir && !bloqueado && pathname !== `${raiz}/carrito` ? (
        <BotonSubir
          abajo={alturaDelBoton(
            true,
            !conTarjetaCarrito
              ? "NINGUNA"
              : portada.minimumOrderMinor
                ? "CON_MINIMO"
                : "SIMPLE",
          )}
        />
      ) : null}

      {!bloqueado ? (
        <nav
          aria-label="Navegación"
          className="pie-seguro fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
        >
          <div
            className={`grid h-16 ${COLUMNAS_ABAJO[(diseno && !conCatalogo ? 1 : 0) + (portada.productosHabilitado ? 1 : 0) + (portada.hayOfertas ? 1 : 0) + (portada.hayJuegos ? 1 : 0) + (portada.user ? 1 : 0)]}`}
          >
            {diseno && !conCatalogo ? (
              <EnlaceAbajo to={raiz} end icono={<House size={22} />}>
                Inicio
              </EnlaceAbajo>
            ) : null}
            <EnlaceAbajo to={rutaCatalogo} end icono={<Store size={22} />}>
              Catálogo
            </EnlaceAbajo>
            {portada.productosHabilitado ? (
              <EnlaceAbajo to={`${raiz}/productos`} icono={<List size={22} />}>
                Productos
              </EnlaceAbajo>
            ) : null}
            {portada.hayOfertas ? (
              <EnlaceAbajo
                to={`${raiz}/ofertas`}
                icono={<BadgePercent size={22} />}
              >
                Ofertas
              </EnlaceAbajo>
            ) : null}
            {portada.hayJuegos ? (
              <EnlaceAbajo to={`${raiz}/juegos`} icono={<Dices size={22} />}>
                Juegos
              </EnlaceAbajo>
            ) : null}
            {portada.user ? (
              <EnlaceAbajo to={`${raiz}/pedidos`} icono={<Package size={22} />}>
                Pedidos
              </EnlaceAbajo>
            ) : (
              <EnlaceAbajo
                to={`${raiz}/ingresar`}
                icono={<UserRound size={22} />}
              >
                Ingresar
              </EnlaceAbajo>
            )}
            {portada.user ? (
              <EnlaceAbajo to={`${raiz}/cuenta`} icono={<Wallet size={22} />}>
                Cuenta
              </EnlaceAbajo>
            ) : null}
            <EnlaceAbajo
              to={`${raiz}/carrito`}
              icono={<ShoppingBag size={22} />}
              cantidad={unidades}
            >
              Carrito
            </EnlaceAbajo>
          </div>
        </nav>
      ) : null}

      {entrega.panel ? (
        <PanelEntrega
          slug={slug}
          eleccion={entrega.eleccion}
          inicial={entrega.panel.inicial}
          conEnvio={portada.deliveryEnabled}
          conRetiro={portada.pickupEnabled}
          onElegir={(nueva) => void entrega.cambiar(nueva)}
          onCerrar={entrega.cerrar}
        />
      ) : null}
      {entrega.avisoCercana ? (
        <AvisoSucursalCercana
          nombre={entrega.avisoCercana}
          onCambiar={() => {
            entrega.cerrarAviso();
            entrega.abrir();
          }}
          onCerrar={entrega.cerrarAviso}
        />
      ) : null}

      {/* Chat con la farmacia (SISTEMA-135): sólo con la sesión iniciada
          (la API no manda el chat sin sesión). No en el carrito, que tiene su
          propio botón abajo. */}
      {portada.chat && pathname !== `${raiz}/carrito` ? (
        <ChatCatalogo
          key={`${portada.user?.email ?? ""}:${sucursalElegida}`}
          sucursal={entrega.sucursal}
          conSucursales={entrega.modo === "VARIAS"}
          onElegirSucursal={() => entrega.abrir()}
          slug={slug}
          datos={portada.chat}
          nombre={portada.name}
          logo={<Logo portada={portada} slug={slug} />}
          conSesion={Boolean(portada.user)}
          conCatalogo={conCatalogo}
          onIngresar={() => navigate(`${raiz}/ingresar`)}
          onAgregarAlCarrito={(renglones) =>
            setCarrito(conLoDelChat(carrito, renglones))
          }
          abajo={alturaDelBoton(
            !bloqueado,
            !conTarjetaCarrito
              ? "NINGUNA"
              : portada.minimumOrderMinor
                ? "CON_MINIMO"
                : "SIMPLE",
          )}
        />
      ) : null}
    </div>
  );
  // La tarjeta de producto que eligió la farmacia, en todas las páginas.
  return (
    <EstiloDeTarjeta.Provider value={estilo?.tarjeta ?? TARJETA_DE_SIEMPRE}>
      {contenido}
    </EstiloDeTarjeta.Provider>
  );
}

function Logo({
  portada,
  slug,
  grande = false,
}: {
  portada: PortadaCatalogo;
  slug: string;
  /** Sin marco y más alto, para un logo con el nombre escrito (SISTEMA-189). */
  grande?: boolean;
}) {
  const [roto, setRoto] = useState(false);
  if (portada.hasLogo && !roto)
    return (
      <img
        src={logoDelCatalogo(slug, portada.logoVersion)}
        alt=""
        onError={() => setRoto(true)}
        className={
          grande
            ? "h-14 w-auto max-w-40 shrink-0 origin-left object-contain transition-transform duration-200 md:h-24 md:max-w-60 md:group-data-[pegado=true]/cabecera:scale-[.58]"
            : "size-10 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5"
        }
      />
    );
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-degrade-1 via-degrade-2 to-degrade-3 text-white shadow-sm">
      <Store size={20} aria-hidden />
    </span>
  );
}

/** Dirección y teléfono de la farmacia. */
export function DatosFarmacia({
  portada,
  className = "",
}: {
  portada: PortadaCatalogo;
  className?: string;
}) {
  return (
    <span
      className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}
    >
      {portada.address ? (
        <span className="inline-flex items-center gap-1.5">
          <MapPin size={14} aria-hidden /> {portada.address}
        </span>
      ) : null}
      {portada.phone ? (
        <a
          href={`tel:${portada.phone.replace(/[^\d+]/g, "")}`}
          className="inline-flex items-center gap-1.5 hover:underline"
        >
          <Phone size={14} aria-hidden /> {portada.phone}
        </a>
      ) : null}
    </span>
  );
}

function Contador({ cantidad }: { cantidad: number }) {
  if (!cantidad) return null;
  return (
    <span className="min-w-5 rounded-full bg-teal-600 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
      {cantidad > 99 ? "99+" : cantidad}
    </span>
  );
}

function EnlaceArriba({
  to,
  end,
  icono,
  cantidad = 0,
  enBarraMarca = false,
  conIcono = enBarraMarca,
  children,
}: {
  to: string;
  end?: boolean;
  icono: ReactNode;
  cantidad?: number;
  /** El ícono también en tabletas; si no, ahí queda sólo el texto. */
  conIcono?: boolean;
  /** En la barra del menú con el color de la farmacia (SISTEMA-139). */
  enBarraMarca?: boolean;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-2 text-sm font-medium transition-colors lg:px-3 ${
          enBarraMarca
            ? isActive
              ? "bg-white/20 text-white"
              : "text-white/85 hover:bg-white/15 hover:text-white"
            : isActive
              ? "bg-teal-50 text-teal-800"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        }`
      }
    >
      {conIcono ? (
        icono
      ) : (
        <span aria-hidden className="hidden lg:inline-flex">
          {icono}
        </span>
      )}
      {children}
      <Contador cantidad={cantidad} />
    </NavLink>
  );
}

function EnlaceAbajo({
  to,
  end,
  icono,
  cantidad = 0,
  children,
}: {
  to: string;
  end?: boolean;
  icono: ReactNode;
  cantidad?: number;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
          isActive ? "text-teal-700" : "text-slate-500"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span className="absolute top-0 h-0.5 w-10 rounded-full bg-teal-600" />
          ) : null}
          <span className="relative">
            {icono}
            {cantidad ? (
              <span className="absolute -right-2.5 -top-1.5">
                <Contador cantidad={cantidad} />
              </span>
            ) : null}
          </span>
          {children}
        </>
      )}
    </NavLink>
  );
}

/**
 * Columnas de la barra de abajo: 3 fijas, más Productos (SISTEMA-133), Ofertas,
 * Juegos y Cuenta si están, e Inicio con un diseño propio sin el catálogo en
 * el inicio (SISTEMA-139).
 */
const COLUMNAS_ABAJO = [
  "grid-cols-3",
  "grid-cols-4",
  "grid-cols-5",
  "grid-cols-6",
  "grid-cols-7",
  "grid-cols-8",
] as const;

function MenuCuenta({
  inicio,
  extra,
  nombre,
  email,
  onSalir,
}: {
  inicio: string;
  /** Enlaces sacados de la barra que la farmacia puso acá (SISTEMA-143). */
  extra: {
    clave: string;
    to: string;
    icono: ReactNode;
    texto: string;
    end?: boolean;
  }[];
  nombre: string;
  email: string;
  onSalir: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (event: PointerEvent) => {
      if (!raiz.current?.contains(event.target as Node)) setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [abierto]);
  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        aria-label="Tu cuenta"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        className="flex size-10 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800 ring-teal-600 hover:ring-2"
      >
        {iniciales(nombre)}
      </button>
      {abierto ? (
        <div className="absolute right-0 top-12 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-4">
            <p className="truncate text-sm font-semibold">{nombre}</p>
            <p className="truncate text-xs text-slate-500">{email}</p>
          </div>
          {extra.map((e) => (
            <NavLink
              key={e.clave}
              to={e.to}
              end={e.end}
              onClick={() => setAbierto(false)}
              className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50 [&_svg]:size-4"
            >
              <span aria-hidden className="contents">
                {e.icono}
              </span>
              {e.texto}
            </NavLink>
          ))}
          {extra.length ? (
            <div aria-hidden className="border-t border-slate-100" />
          ) : null}
          {/* Mi cuenta es para todos los clientes (SISTEMA-139): ahí están todos
              sus movimientos, tengan o no cuenta corriente o puntos. */}
          <NavLink
            to={`${inicio}/cuenta`}
            onClick={() => setAbierto(false)}
            className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50"
          >
            <Wallet size={16} aria-hidden /> Mi cuenta
          </NavLink>
          <NavLink
            to={`${inicio}/pedidos`}
            onClick={() => setAbierto(false)}
            className="flex w-full items-center gap-2 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50"
          >
            <Package size={16} aria-hidden /> Mis pedidos
          </NavLink>
          <button
            type="button"
            onClick={onSalir}
            className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-3 text-sm text-slate-700 hover:bg-slate-50"
          >
            <LogOut size={16} aria-hidden /> Salir
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Cargando() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50">
      <span className="aparece-si-tarda">
        <span className="block size-8 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
      </span>
    </div>
  );
}

function NoDisponible({
  mensaje = "Abrí el catálogo con el link que te pasó el local.",
}: {
  mensaje?: string;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
        <Store size={28} aria-hidden />
      </span>
      <p className="text-lg font-semibold text-slate-800">{mensaje}</p>
      <p className="text-sm text-slate-500">
        Si el link no funciona, consultá al local.
      </p>
    </div>
  );
}

/**
 * Código de la vista previa del diseño (SISTEMA-139): llega una vez en la
 * dirección (?vista-previa=) y se recuerda en la pestaña para seguir viendo
 * el borrador al navegar por el catálogo.
 */
function useCodigoDeVistaPrevia(slug: string): string | null {
  const { search } = useLocation();
  const [codigo] = useState(() => {
    const clave = `catalogo-vista-previa:${slug}`;
    const enDireccion = new URLSearchParams(search).get("vista-previa");
    try {
      if (enDireccion) window.sessionStorage.setItem(clave, enDireccion);
      return enDireccion ?? window.sessionStorage.getItem(clave);
    } catch {
      return enDireccion;
    }
  });
  return codigo && /^[A-Za-z0-9_-]{20,64}$/.test(codigo) ? codigo : null;
}

/** El catálogo pide ingresar y no hay sesión (fuera de la vista previa). */
function bloqueadoAntes(portada: PortadaCatalogo, codigoVista: string | null) {
  return portada.requireLogin && !portada.user && !codigoVista;
}
