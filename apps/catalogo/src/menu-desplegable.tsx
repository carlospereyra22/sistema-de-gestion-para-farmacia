import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, Menu, X } from "lucide-react";
import type { DestinoPublicoDiseno } from "@gestion/contracts";

import { EnlaceDeDestino } from "./destino-diseno";
import { getCategoriasCatalogo } from "./lib/api";
import { bajarAlCatalogo, rutaConFiltros } from "./lib/diseno";
import { filtrosDeDestino, SIN_FILTROS } from "./lib/filtros";

const CELULAR = "(max-width: 767px)";

/**
 * Un botón que abre una lista (SISTEMA-189): el submenú de un enlace o las
 * categorías. En la compu sale debajo del botón; en el celular, como una hoja
 * desde abajo. Va al <body> porque la barra del menú se desliza de costado y
 * cortaría lo que sobresale.
 */
function Desplegable({
  titulo,
  className,
  boton,
  ancho = "w-60",
  onAbrir,
  children,
}: {
  titulo: string;
  className: string;
  boton: ReactNode;
  ancho?: string;
  onAbrir?: () => void;
  children: (cerrar: () => void) => ReactNode;
}) {
  const ancla = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [lugar, setLugar] = useState<{ x: number; y: number } | "HOJA">();
  const cerrar = useCallback(() => setLugar(undefined), []);
  const abrir = () => {
    if (lugar) return cerrar();
    onAbrir?.();
    if (window.matchMedia?.(CELULAR).matches) return setLugar("HOJA");
    const caja = ancla.current?.getBoundingClientRect();
    if (!caja) return;
    // Que no se salga por la derecha (el panel más ancho mide 288 px).
    setLugar({
      x: Math.max(8, Math.min(caja.left, window.innerWidth - 296)),
      y: caja.bottom,
    });
  };
  useEffect(() => {
    if (!lugar) return;
    const afuera = (event: PointerEvent) => {
      const donde = event.target as Node;
      if (!panel.current?.contains(donde) && !ancla.current?.contains(donde))
        cerrar();
    };
    const tecla = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      cerrar();
      ancla.current?.focus();
    };
    // Al bajar la página el botón se corre: se cierra (menos la hoja).
    const correr = (event: Event) => {
      if (lugar !== "HOJA" && !panel.current?.contains(event.target as Node))
        cerrar();
    };
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", tecla);
    window.addEventListener("scroll", correr, true);
    window.addEventListener("resize", cerrar);
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("scroll", correr, true);
      window.removeEventListener("resize", cerrar);
    };
  }, [lugar, cerrar]);

  const lista = lugar ? (
    lugar === "HOJA" ? (
      <div className="velo-carrito fixed inset-0 z-[60] flex items-end bg-slate-900/60">
        <div
          ref={panel}
          role="dialog"
          aria-label={titulo}
          className="hoja-filtros pie-seguro flex max-h-[80dvh] w-full flex-col rounded-t-3xl bg-white"
        >
          <div className="flex items-center border-b border-slate-100 py-2.5 pl-5 pr-3">
            <p className="titulo-diseno flex-1 text-base font-bold text-slate-900">
              {titulo}
            </p>
            <button
              type="button"
              aria-label="Cerrar"
              onClick={cerrar}
              className="flex size-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto py-1">{children(cerrar)}</div>
        </div>
      </div>
    ) : (
      <div
        ref={panel}
        aria-label={titulo}
        role="group"
        style={{
          left: lugar.x,
          top: lugar.y,
          maxHeight: `calc(100dvh - ${lugar.y + 12}px)`,
        }}
        className={`fixed z-40 ${ancho} overflow-y-auto rounded-b-xl border border-slate-200 bg-white py-1 shadow-xl`}
      >
        {children(cerrar)}
      </div>
    )
  ) : null;

  return (
    <>
      <button
        ref={ancla}
        type="button"
        aria-expanded={Boolean(lugar)}
        onClick={abrir}
        className={className}
      >
        {boton}
      </button>
      {lista ? createPortal(lista, document.body) : null}
    </>
  );
}

const RENGLON =
  "flex w-full items-center justify-between gap-3 px-5 py-3 text-left text-[15px] text-slate-700 hover:bg-teal-50 hover:text-teal-800 md:px-4 md:py-2.5 md:text-sm";

/** Un enlace del menú que abre otros. */
export function Submenu({
  texto,
  icono,
  className,
  enlaces,
  onAbrir,
}: {
  texto: string;
  icono: ReactNode;
  className: string;
  enlaces: { texto: string; destino: DestinoPublicoDiseno }[];
  onAbrir: (destino: DestinoPublicoDiseno) => void;
}) {
  return (
    <Desplegable
      titulo={texto}
      className={className}
      boton={
        <>
          {icono}
          {texto}
          <ChevronDown size={15} aria-hidden />
        </>
      }
    >
      {(cerrar) => (
        <ul>
          {enlaces.map((enlace, i) => (
            <li key={i}>
              <EnlaceDeDestino
                destino={enlace.destino}
                onAbrir={(destino) => {
                  cerrar();
                  onAbrir(destino);
                }}
                className={RENGLON}
              >
                {enlace.texto}
              </EnlaceDeDestino>
            </li>
          ))}
        </ul>
      )}
    </Desplegable>
  );
}

/**
 * La pestaña "Categorías" de la barra del menú: todas las categorías con
 * productos a la vista. Se piden recién al abrirla.
 */
export function MenuDeCategorias({
  slug,
  conCatalogo,
  texto,
  oscuro,
}: {
  slug: string;
  conCatalogo: boolean;
  texto: string;
  /** La barra es de un color fuerte: la pestaña va en blanco. */
  oscuro: boolean;
}) {
  const navigate = useNavigate();
  const [categorias, setCategorias] =
    useState<{ id: string; name: string }[]>();
  const [falla, setFalla] = useState(false);
  const traer = () => {
    if (categorias) return;
    setFalla(false);
    void getCategoriasCatalogo(slug)
      .then(setCategorias)
      .catch(() => setFalla(true));
  };
  return (
    <Desplegable
      titulo={texto}
      ancho="w-72"
      onAbrir={traer}
      className={`mr-1 inline-flex h-8 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold md:-my-1.5 md:mr-2 md:h-12 md:rounded-none md:px-4 md:text-sm ${
        oscuro
          ? "bg-white text-teal-700 hover:bg-teal-50"
          : "bg-teal-700 text-white hover:bg-teal-800"
      }`}
      boton={
        <>
          <Menu size={17} strokeWidth={2.5} aria-hidden />
          {texto}
        </>
      }
    >
      {(cerrar) =>
        !categorias ? (
          <p
            className={`px-5 py-3 text-sm text-slate-500 ${falla ? "" : "aparece-si-tarda"}`}
          >
            {falla ? "No se pudieron ver. Probá otra vez." : "Cargando…"}
          </p>
        ) : !categorias.length ? (
          <p className="px-5 py-3 text-sm text-slate-500">
            Todavía no hay categorías.
          </p>
        ) : (
          <ul>
            <li className="border-b border-slate-100">
              <button
                type="button"
                onClick={() => {
                  cerrar();
                  navigate(rutaConFiltros(slug, SIN_FILTROS, conCatalogo));
                  if (conCatalogo) bajarAlCatalogo();
                }}
                className={`${RENGLON} font-semibold`}
              >
                Ver todo
                <ChevronRight
                  size={15}
                  aria-hidden
                  className="shrink-0 text-slate-400"
                />
              </button>
            </li>
            {categorias.map((categoria) => (
              <li key={categoria.id}>
                <button
                  type="button"
                  onClick={() => {
                    cerrar();
                    navigate(
                      rutaConFiltros(
                        slug,
                        filtrosDeDestino({
                          tipo: "CATEGORY",
                          valor: categoria.id,
                          valores: [categoria.id],
                        }),
                        conCatalogo,
                      ),
                    );
                    if (conCatalogo) bajarAlCatalogo();
                  }}
                  className={RENGLON}
                >
                  {categoria.name}
                  <ChevronRight
                    size={15}
                    aria-hidden
                    className="shrink-0 text-slate-400"
                  />
                </button>
              </li>
            ))}
          </ul>
        )
      }
    </Desplegable>
  );
}
