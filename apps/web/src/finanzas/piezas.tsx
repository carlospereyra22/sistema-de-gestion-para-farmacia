import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Info,
  MoreVertical,
  TriangleAlert,
  X,
} from "lucide-react";
import { Ayuda } from "../ayuda";
import { useAvisoFlotante } from "../aviso-flotante";
import { usePestanaALaVista } from "../use-pestana-a-la-vista";
import { ContenidoAviso } from "../contenido-aviso";

/** Piezas comunes de Tesorería y Contabilidad (SISTEMA-151). */

type OpcionDePestana = {
  label: string;
  icono: ReactNode;
  ayuda?: string;
  /**
   * Numerito al lado del nombre (SISTEMA-209). `nuevo` es lo que falta ver, en
   * ámbar como en el menú; si no, es sólo cuántos hay.
   */
  contador?: { texto: string; nuevo: boolean } | null;
};

export function Pestanas<T extends string>({
  etiqueta,
  valor,
  opciones,
  onChange,
}: {
  etiqueta: string;
  valor: T;
  opciones: ({ id: T } & OpcionDePestana)[];
  onChange: (valor: T) => void;
}) {
  const activa = opciones.find((opcion) => opcion.id === valor);
  const lista = usePestanaALaVista(valor);
  return (
    <div className="inline-flex max-w-full items-center gap-2">
      <div
        ref={lista}
        role="tablist"
        aria-label={etiqueta}
        className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm sin-barra"
      >
        {opciones.map((opcion) => (
          <Pestana
            key={opcion.id}
            opcion={opcion}
            activa={valor === opcion.id}
            onElegir={() => onChange(opcion.id)}
          />
        ))}
      </div>
      {/* Con mouse la explicación ya sale al pasar por la pestaña: el «?» queda
          para el celular y la tablet, y en la PC deja lugar a los botones. */}
      {activa?.ayuda && (
        <span className="lg:hidden">
          <Ayuda titulo={activa.label}>{activa.ayuda}</Ayuda>
        </span>
      )}
    </div>
  );
}

/**
 * Pestañas a la izquierda y botones a la derecha, en una sola fila (SISTEMA-191,
 * pedido del usuario: los botones ocupaban un renglón aparte casi vacío). Cuando
 * no entran, los secundarios quedan en ícono (`soloIcono` de Boton); recién si ni
 * así alcanza bajan a otro renglón, ya con su texto.
 */
export function BarraDeSeccion({
  pestanas,
  children,
}: {
  pestanas: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="@container">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {pestanas}
        <div className="flex flex-wrap gap-2">{children}</div>
      </div>
    </div>
  );
}

/** Una pestaña; con `ayuda`, explica la sección al pasar el mouse. */
function Pestana({
  opcion,
  activa,
  onElegir,
}: {
  opcion: OpcionDePestana;
  activa: boolean;
  onElegir: () => void;
}) {
  const { disparadores, ocultar, aviso } = useAvisoFlotante();
  return (
    <>
      <button
        type="button"
        role="tab"
        aria-selected={activa}
        aria-description={opcion.ayuda}
        {...(opcion.ayuda ? disparadores : {})}
        onClick={() => {
          ocultar();
          onElegir();
        }}
        className={`flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-3 transition-colors ${
          activa
            ? "bg-teal-700 text-white shadow-sm"
            : "text-slate-600 hover:bg-marca-970 hover:text-marca-535"
        }`}
      >
        <span aria-hidden className="grid place-items-center">
          {opcion.icono}
        </span>
        <span className="text-sm font-semibold">{opcion.label}</span>
        {opcion.contador && (
          <span
            className={`rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
              opcion.contador.nuevo
                ? "bg-amber-100 text-amber-800"
                : activa
                  ? "bg-blanco/20"
                  : "bg-slate-100 text-slate-600"
            }`}
          >
            {opcion.contador.texto}
            {opcion.contador.nuevo && <span className="sr-only"> sin ver</span>}
          </span>
        )}
      </button>
      {opcion.ayuda &&
        aviso(
          <ContenidoAviso titulo={opcion.label}>{opcion.ayuda}</ContenidoAviso>,
        )}
    </>
  );
}

/**
 * Ventana del sistema: velo, bordes redondeados y título con ícono teal. Si no
 * entra en la pantalla se recorre, y los botones quedan siempre a la vista.
 */
export function Dialogo({
  titulo,
  icono,
  ancho = "md",
  onClose,
  children,
  pie,
}: {
  titulo: string;
  icono: ReactNode;
  /** `xl`: alto fijo; el pie queda siempre a la vista y se recorre lo del medio. */
  ancho?: "sm" | "md" | "lg" | "detalle" | "xl";
  onClose: () => void;
  children: ReactNode;
  pie?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  useEffect(() => {
    const dialogo = ref.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);
  const anchos = {
    sm: "w-[min(440px,calc(100vw-2rem))]",
    md: "w-[min(600px,calc(100vw-2rem))]",
    lg: "w-[min(900px,calc(100vw-2rem))]",
    // El mismo que `VentanaDeDetalle` (SISTEMA-211).
    detalle: "w-[min(1080px,calc(100vw-2rem))]",
    xl: "w-[min(1200px,calc(100vw-2rem))] max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none",
  };
  const grande = ancho === "xl";
  return (
    <dialog
      ref={ref}
      data-product-editor-body
      aria-labelledby={tituloId}
      onCancel={(evento) => {
        evento.preventDefault();
        onClose();
      }}
      className={`m-auto ${anchos[ancho]} ${grande ? "h-[min(860px,92dvh)] flex-col overflow-hidden open:flex" : "max-h-[90dvh] overflow-auto"} rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-2xl backdrop:bg-velo/40`}
    >
      <header className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <h2 id={tituloId} className="flex items-center gap-2 font-semibold">
          <span className="grid size-9 place-items-center rounded-xl bg-marca-970 text-teal-700">
            {icono}
          </span>
          {titulo}
        </h2>
        <button
          type="button"
          aria-label="Cerrar ventana"
          onClick={onClose}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
        >
          <X size={18} />
        </button>
      </header>
      {grande ? <div className="min-h-0 flex-1">{children}</div> : children}
      {pie ? (
        <footer
          className={`${grande ? "mt-4 shrink-0" : "mt-5 bg-white sm:sticky sm:-bottom-5 sm:z-10 sm:-mx-5 sm:-mb-5 sm:px-5 sm:pb-5"} flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4`}
        >
          {pie}
        </footer>
      ) : null}
    </dialog>
  );
}

const ESTILO_AVISO = {
  error: {
    icono: CircleAlert,
    sello: "bg-rose-50 text-rose-600",
    borde: "border-rose-200",
  },
  ok: {
    icono: CircleCheck,
    sello: "bg-emerald-50 text-emerald-700",
    borde: "border-slate-200",
  },
  atencion: {
    icono: TriangleAlert,
    sello: "bg-amber-50 text-amber-600",
    borde: "border-amber-200",
  },
  info: {
    icono: Info,
    sello: "bg-marca-970 text-marca-535",
    borde: "border-slate-200",
  },
} as const;

/**
 * Aviso del sistema: tarjeta blanca con el ícono en su recuadro de color (como
 * las tarjetas de datos), un título opcional en negrita, el detalle y, si hace
 * falta, las acciones a mano para resolverlo.
 */
export function Aviso({
  tono = "error",
  titulo,
  acciones,
  onCerrar,
  children,
}: {
  tono?: "error" | "ok" | "atencion" | "info";
  titulo?: string;
  /** Botones para resolver el aviso, debajo del detalle. */
  acciones?: ReactNode;
  /** Con esto, el aviso se puede cerrar con una X. */
  onCerrar?: () => void;
  children?: ReactNode;
}) {
  const estilo = ESTILO_AVISO[tono];
  const Icono = estilo.icono;
  return (
    <div
      role={tono === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border bg-white p-3 text-sm shadow-sm ${estilo.borde}`}
    >
      <span
        aria-hidden
        className={`grid size-8 shrink-0 place-items-center rounded-lg ${estilo.sello}`}
      >
        <Icono size={16} />
      </span>
      <div className={`min-w-0 flex-1 ${titulo ? "" : "self-center"}`}>
        {titulo && <p className="font-semibold text-slate-800">{titulo}</p>}
        {children && (
          <div className={titulo ? "mt-0.5 text-slate-600" : "text-slate-700"}>
            {children}
          </div>
        )}
        {acciones && (
          <div className="mt-2.5 flex flex-wrap gap-2">{acciones}</div>
        )}
      </div>
      {onCerrar && (
        <button
          type="button"
          aria-label={titulo ? `Cerrar: ${titulo}` : "Cerrar el aviso"}
          onClick={onCerrar}
          className="grid size-7 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

/** Dato grande con su etiqueta, como las tarjetas de Caja. */
export function TarjetaDato({
  etiqueta,
  valor,
  icono,
  tono = "neutro",
  ayuda,
}: {
  etiqueta: string;
  valor: string;
  icono: ReactNode;
  tono?: "neutro" | "entrada" | "salida";
  /** Qué significa el dato: un «?» al lado de la etiqueta. */
  ayuda?: string;
}) {
  const color = {
    neutro: "bg-marca-970 text-marca-535",
    entrada: "bg-emerald-50 text-emerald-700",
    salida: "bg-rose-50 text-rose-700",
  }[tono];
  return (
    <article
      data-matiz={
        { neutro: "azul", entrada: "esmeralda", salida: "rosa" }[tono]
      }
      className="tarjeta-matiz rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        <span className={`grid size-6 place-items-center rounded-md ${color}`}>
          {icono}
        </span>
        {etiqueta}
        {ayuda && <Ayuda titulo={etiqueta}>{ayuda}</Ayuda>}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-800">
        {valor}
      </p>
    </article>
  );
}

/** Menú de tres puntos con acciones; flota sobre todo. */
export function MenuAcciones({
  etiqueta,
  acciones,
}: {
  etiqueta: string;
  acciones: {
    label: string;
    icono: ReactNode;
    onClick: () => void;
    peligro?: boolean;
    oculta?: boolean;
    /** Qué hace, en una línea debajo del nombre. */
    detalle?: string;
  }[];
}) {
  const [abierto, setAbierto] = useState<{ top: number; left: number }>();
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Sin lugar abajo se abre hacia arriba; sin lugar en ninguno, queda dentro
  // de la pantalla y se desplaza por dentro (se cortaba, SISTEMA-160).
  const [lugar, setLugar] = useState<{ top: number; maxHeight?: number }>();
  useLayoutEffect(() => {
    const caja = boton.current?.getBoundingClientRect();
    const alto = menu.current?.scrollHeight;
    if (!abierto || !caja || !alto) {
      setLugar(undefined);
      return;
    }
    const margen = 8;
    const abajo = window.innerHeight - caja.bottom - 6 - margen;
    const arriba = caja.top - 6 - margen;
    if (alto <= abajo) setLugar({ top: caja.bottom + 6 });
    else if (alto <= arriba) setLugar({ top: caja.top - 6 - alto });
    else if (arriba > abajo)
      setLugar({ top: margen, maxHeight: caja.top - 6 - margen });
    else setLugar({ top: caja.bottom + 6, maxHeight: abajo });
  }, [abierto]);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = () => setAbierto(undefined);
    window.addEventListener("resize", cerrar);
    window.addEventListener("scroll", cerrar, true);
    return () => {
      window.removeEventListener("resize", cerrar);
      window.removeEventListener("scroll", cerrar, true);
    };
  }, [abierto]);
  const visibles = acciones.filter((accion) => !accion.oculta);
  if (!visibles.length) return null;
  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={Boolean(abierto)}
        onClick={() => {
          const caja = boton.current?.getBoundingClientRect();
          if (!caja) return;
          setAbierto(
            abierto
              ? undefined
              : {
                  top: caja.bottom + 6,
                  left: Math.max(8, caja.right - 272),
                },
          );
        }}
        className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      >
        <MoreVertical size={16} />
      </button>
      {abierto &&
        createPortal(
          <>
            <button
              type="button"
              aria-label="Cerrar menú"
              className="fixed inset-0 z-[60] cursor-default"
              onClick={() => setAbierto(undefined)}
            />
            <div
              role="menu"
              onKeyDown={(evento) => {
                if (evento.key === "Escape") setAbierto(undefined);
              }}
              ref={menu}
              className="fixed z-[61] w-68 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]"
              style={{
                top: lugar?.top ?? abierto.top,
                left: abierto.left,
                maxHeight: lugar?.maxHeight,
                // Hasta medirlo no se ve: no salta de abajo a arriba.
                visibility: lugar ? "visible" : "hidden",
              }}
            >
              {visibles.map((accion) => (
                <button
                  key={accion.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAbierto(undefined);
                    accion.onClick();
                  }}
                  className={`flex w-full gap-2 rounded-lg px-2.5 py-2 text-left ${accion.detalle ? "items-start" : "items-center"} ${
                    accion.peligro
                      ? "text-rose-700 hover:bg-rose-50"
                      : "text-slate-700 hover:bg-marca-970 hover:text-marca-535"
                  }`}
                >
                  <span aria-hidden className="grid size-5 place-items-center">
                    {accion.icono}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm">{accion.label}</span>
                    {accion.detalle && (
                      <span className="mt-0.5 block text-xs leading-4 text-slate-500">
                        {accion.detalle}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

export function Paginador({
  pagina,
  porPagina,
  total,
  onChange,
}: {
  pagina: number;
  porPagina: number;
  total: number;
  onChange: (pagina: number) => void;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (total <= porPagina) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-sm text-slate-500">
      <span className="tabular-nums">
        {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de{" "}
        {total}
      </span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Página anterior"
          disabled={pagina <= 1}
          onClick={() => onChange(pagina - 1)}
          className="grid size-8 place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-40"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="tabular-nums">
          {pagina} / {paginas}
        </span>
        <button
          type="button"
          aria-label="Página siguiente"
          disabled={pagina >= paginas}
          onClick={() => onChange(pagina + 1)}
          className="grid size-8 place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-40"
        >
          <ChevronRight size={16} />
        </button>
      </span>
    </div>
  );
}

/** Campo de texto del sistema (h-10). */
export const campo =
  "h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50 disabled:bg-slate-50";

/** Buscador de una fila de filtros (h-12). */
export function Buscador({
  valor,
  etiqueta,
  placeholder,
  onChange,
}: {
  valor: string;
  etiqueta: string;
  placeholder: string;
  onChange: (valor: string) => void;
}) {
  return (
    // Ocupa lo que dejan los demás filtros, sin achicarse de más (SISTEMA-191).
    <label className="relative block min-w-44 flex-1">
      <span className="sr-only">{etiqueta}</span>
      <input
        type="search"
        aria-label={etiqueta}
        value={valor}
        placeholder={placeholder}
        onChange={(evento) => onChange(evento.target.value)}
        className="h-12 w-full text-ellipsis rounded-xl border border-slate-200 bg-white px-4 text-sm shadow-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
      />
    </label>
  );
}

/** Texto con un «?» que explica qué significa (títulos, etiquetas de campos). */
export function ConAyuda({
  children,
  titulo,
  ayuda,
}: {
  children: ReactNode;
  titulo: string;
  ayuda: string;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <Ayuda titulo={titulo}>{ayuda}</Ayuda>
    </span>
  );
}
