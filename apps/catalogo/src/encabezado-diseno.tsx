import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import type {
  DisenoPublicoCatalogo,
  ColorPropioDiseno,
  FondoMenuDiseno,
  IconoDiseno,
} from "@gestion/contracts";

import { bajarAlCatalogo, fondoDeMenu, rutaConFiltros } from "./lib/diseno";
import { SIN_FILTROS } from "./lib/filtros";
import { imagenDeDiseno } from "./lib/api";
import { ICONO_DISENO } from "./iconos-diseno";
import { useAbrirDestino } from "./usar-destino";
import { MenuDeCategorias, Submenu } from "./menu-desplegable";

/**
 * Piezas del encabezado del diseño propio (SISTEMA-139): el buscador de la
 * disposición "Buscador" y la barra con el menú de la farmacia.
 */

/** Buscador del encabezado: lleva al catálogo con lo que se escribió. */
export function BuscadorEncabezado({
  slug,
  conCatalogo,
  forma = "REDONDO",
  ayuda,
}: {
  slug: string;
  conCatalogo: boolean;
  /** Redondo con la lupa, o rectangular con el botón "Buscar" (SISTEMA-189). */
  forma?: "REDONDO" | "BOTON";
  /** Lo que se lee vacío; sin él, el de siempre. */
  ayuda?: string;
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  // Lo que se está buscando en el catálogo (si se está en él).
  const enCatalogo =
    pathname === (conCatalogo ? `/${slug}` : `/${slug}/buscar`);
  const actual = enCatalogo ? (params.get("q") ?? "") : "";
  const [texto, setTexto] = useState(actual);
  useEffect(() => setTexto(actual), [actual]);
  const buscar = (event: FormEvent) => {
    event.preventDefault();
    navigate(
      rutaConFiltros(slug, { ...SIN_FILTROS, q: texto.trim() }, conCatalogo),
    );
    if (conCatalogo) bajarAlCatalogo();
  };
  const conBoton = forma === "BOTON";
  return (
    <form
      role="search"
      onSubmit={buscar}
      className={`flex h-10 min-w-0 flex-1 items-center gap-2 border border-slate-200 focus-within:border-teal-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-100 md:h-11 ${
        conBoton
          ? "overflow-hidden rounded-lg bg-white pl-3.5"
          : "rounded-full bg-slate-50 pl-4 pr-1"
      }`}
    >
      {conBoton ? (
        <Search
          size={17}
          aria-hidden
          className="shrink-0 text-slate-500 max-md:hidden"
        />
      ) : null}
      <input
        type="search"
        enterKeyHint="search"
        value={texto}
        onChange={(event) => setTexto(event.target.value)}
        placeholder={ayuda || "¿Qué estás buscando?"}
        aria-label="Buscar productos"
        className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-slate-400 md:text-[15px] [&::-webkit-search-cancel-button]:hidden"
      />
      {texto ? (
        <button
          type="button"
          aria-label="Borrar búsqueda"
          onClick={() => setTexto("")}
          className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={15} aria-hidden />
        </button>
      ) : null}
      <button
        type="submit"
        aria-label="Buscar"
        className={
          conBoton
            ? "flex h-full shrink-0 items-center bg-teal-700 px-3 text-sm font-bold text-white hover:bg-teal-800 md:px-5"
            : "flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-700 text-white hover:bg-teal-800 md:size-9"
        }
      >
        {conBoton ? (
          // En el celular, sólo la lupa: el lugar es para lo que se escribe.
          <>
            <Search size={18} aria-hidden className="md:hidden" />
            <span className="max-md:hidden">Buscar</span>
          </>
        ) : (
          <Search size={16} aria-hidden />
        )}
      </button>
    </form>
  );
}

/**
 * Barra del menú debajo del encabezado: los enlaces de siempre (en la
 * disposición "Buscador") y los de la farmacia. En el celular se desliza.
 * Con el menú "arriba" (disposición Clásica) la barra queda sólo para el
 * celular: en la compu los enlaces van en el encabezado (`EnlacesDelMenu`).
 */
export function BarraMenu({
  slug,
  diseno,
  enlaces,
  marcada = false,
  ancho = "max-w-[1920px] lg:px-8",
  soloCelular = false,
}: {
  slug: string;
  diseno: DisenoPublicoCatalogo;
  /** Los enlaces de siempre del catálogo, si van en esta barra. */
  enlaces?: ReactNode;
  /** Remarcada en la vista previa: la están editando en la gestión. */
  marcada?: boolean;
  /** Ancho y márgenes del encabezado, para que queden alineados. */
  ancho?: string;
  /** En la compu el menú va arriba, en el encabezado. */
  soloCelular?: boolean;
}) {
  const { menu, fondoMenu, alineacionMenu, categorias, mayusculas } =
    diseno.encabezado;
  const conCategorias = Boolean(categorias?.visible);
  if (!menu.length && !enlaces && !conCategorias) return null;
  const pintura = fondoDeMenu(fondoMenu);
  const marca = pintura.oscuro;
  return (
    <nav
      aria-label="Menú del local"
      data-menu={marca ? "marca" : "blanco"}
      data-etiqueta={marcada ? "Menú" : undefined}
      style={pintura.estilo}
      className={`relative border-b ${pintura.clase} ${
        marcada ? "seccion-marcada" : ""
      } ${soloCelular ? "md:hidden" : ""}`}
    >
      <div
        className={`sin-barra mx-auto flex ${ancho} overflow-x-auto px-3 py-2 md:px-4 md:py-1.5 ${
          mayusculas ? "menu-mayusculas" : ""
        }`}
      >
        {conCategorias ? (
          <MenuDeCategorias
            slug={slug}
            conCatalogo={diseno.conCatalogo}
            texto={categorias?.texto || "Categorías"}
            oscuro={marca}
          />
        ) : null}
        {/* Con margen automático y no "justify": si no entran, se deslizan
            sin cortarse del lado izquierdo. */}
        <div
          className={`flex w-max items-center gap-1 ${
            alineacionMenu === "DERECHA"
              ? "ml-auto"
              : alineacionMenu === "CENTRO"
                ? "mx-auto"
                : ""
          }`}
        >
          {enlaces}
          {/* Los enlaces de siempre van sólo en la compu (en el celular están
              en la barra de abajo): la rayita también, para que en el celular
              el menú no quede corrido con una raya suelta (SISTEMA-140). */}
          {enlaces && menu.length ? (
            <span
              aria-hidden
              className={`mx-1 hidden h-5 w-px shrink-0 md:block ${marca ? "bg-white/30" : "bg-slate-200"}`}
            />
          ) : null}
          <EnlacesDelMenu slug={slug} diseno={diseno} fondo={fondoMenu} />
        </div>
      </div>
    </nav>
  );
}

/**
 * Los enlaces que armó la farmacia, como botones: en la barra del menú o, con
 * el menú "arriba", dentro del encabezado (sobre blanco). Un texto se abre en
 * una ventanita; un enlace externo, en otra pestaña.
 */
export function EnlacesDelMenu({
  slug,
  diseno,
  fondo,
}: {
  slug: string;
  diseno: DisenoPublicoCatalogo;
  /** El color sobre el que van (el encabezado es blanco). */
  fondo: FondoMenuDiseno | ColorPropioDiseno;
}) {
  const { menu } = diseno.encabezado;
  const { abrir, ventana } = useAbrirDestino(slug, diseno.conCatalogo);
  const marca = fondoDeMenu(fondo).oscuro;

  // En el celular, chips redondeados y un poco más chicos: con el alto de la
  // compu el resaltado tocaba los bordes de la barra (SISTEMA-140).
  const clase = (destacado: boolean) =>
    `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors md:h-9 md:rounded-lg md:px-3 md:text-sm ${
      destacado
        ? fondo === "ACENTO"
          ? // Sobre el color de ofertas, el resaltado va en blanco.
            "bg-white text-oferta-700 hover:bg-oferta-50"
          : marca
            ? "bg-oferta-600 text-white hover:bg-oferta-700"
            : "text-oferta-700 hover:bg-oferta-50"
        : marca
          ? "text-white/90 hover:bg-white/15 hover:text-white"
          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
    }`;

  return (
    <>
      {menu.map((item, i) =>
        item.hijos?.length ? (
          <Submenu
            key={i}
            texto={item.texto}
            icono={
              <IconoDelEnlace
                slug={slug}
                icono={item.icono}
                imagen={item.imagenIcono}
              />
            }
            className={clase(item.destacado)}
            enlaces={item.hijos}
            onAbrir={abrir}
          />
        ) : item.destino?.tipo === "ENLACE" ? (
          <a
            key={i}
            href={item.destino.url}
            target="_blank"
            rel="noopener noreferrer"
            className={clase(item.destacado)}
          >
            <IconoDelEnlace
              slug={slug}
              icono={item.icono}
              imagen={item.imagenIcono}
            />
            {item.texto}
          </a>
        ) : (
          <button
            key={i}
            type="button"
            disabled={!item.destino}
            onClick={() => abrir(item.destino)}
            className={clase(item.destacado)}
          >
            <IconoDelEnlace
              slug={slug}
              icono={item.icono}
              imagen={item.imagenIcono}
            />
            {item.texto}
          </button>
        ),
      )}
      {ventana}
    </>
  );
}

/**
 * El ícono de un enlace: el que subió la farmacia o uno de la lista (los
 * menús de antes no tienen).
 */
function IconoDelEnlace({
  slug,
  icono,
  imagen,
}: {
  slug: string;
  icono?: IconoDiseno | null;
  imagen?: string | null;
}) {
  if (imagen)
    return (
      <img
        src={imagenDeDiseno(slug, imagen)}
        alt=""
        className="size-5 shrink-0 object-contain"
      />
    );
  if (!icono) return null;
  const Icono = ICONO_DISENO[icono];
  return <Icono size={16} aria-hidden className="shrink-0" />;
}
