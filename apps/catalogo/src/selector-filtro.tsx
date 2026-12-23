import {
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export type OpcionFiltro = {
  value: string;
  label: string;
  /** Algo chico a la derecha, como la cantidad de productos. */
  extra?: string;
};

const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Selector del catálogo con el mismo diseño que los filtros de la gestión
 * (ProductFilterSelect): campo con ícono y etiqueta, lista flotante propia,
 * tilde en la elegida y teclado. Con `buscable`, un buscador arriba de la
 * lista para las largas (laboratorios, SISTEMA-124).
 */
export function SelectorFiltro({
  etiqueta,
  icono,
  value,
  options,
  onChange,
  buscable = false,
  className = "w-40 shrink-0 sm:w-64",
  listaClassName = "right-0 w-72 sm:w-full",
}: {
  etiqueta: string;
  icono: ReactNode;
  value: string;
  options: OpcionFiltro[];
  onChange: (value: string) => void;
  buscable?: boolean;
  className?: string;
  listaClassName?: string;
}) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const buscador = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const visibles = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    return texto
      ? options.filter((o) => normalizar(o.label).includes(texto))
      : options;
  }, [options, busqueda]);
  const elegida = options.find((o) => o.value === value) ?? options[0];
  const [activa, setActiva] = useState(0);

  const abrir = () => {
    setBusqueda("");
    setActiva(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setAbierto(true);
  };
  const elegir = (indice: number) => {
    const opcion = visibles[indice];
    if (opcion) onChange(opcion.value);
    setAbierto(false);
  };
  const mover = (paso: 1 | -1) =>
    setActiva((i) => Math.max(0, Math.min(visibles.length - 1, i + paso)));

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (event: PointerEvent) => {
      if (event.target instanceof Node && !raiz.current?.contains(event.target))
        setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrar);
    if (buscable) buscador.current?.focus();
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [abierto, buscable]);

  // La opción activa siempre a la vista al moverse con el teclado.
  useLayoutEffect(() => {
    const item = lista.current?.children[activa] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  }, [activa, abierto]);

  const teclas = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      setAbierto(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!abierto) abrir();
      else mover(event.key === "ArrowDown" ? 1 : -1);
    } else if (abierto && event.key === "Enter") {
      event.preventDefault();
      elegir(activa);
    }
  };

  const filtrando = value !== "";
  return (
    <div
      ref={raiz}
      className={`relative ${className}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setAbierto(false);
      }}
    >
      <button
        type="button"
        role="combobox"
        aria-label={etiqueta}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={id}
        aria-activedescendant={abierto ? `${id}-${activa}` : undefined}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        onKeyDown={(event) => {
          if (abierto && !buscable && event.key === " ") {
            event.preventDefault();
            elegir(activa);
          } else teclas(event);
        }}
        className={`flex h-12 w-full min-w-0 items-center gap-2 rounded-2xl border bg-white px-3 text-left shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50/40 focus-visible:outline-none ${
          abierto
            ? "border-teal-400 ring-2 ring-teal-500/10"
            : `focus-visible:ring-2 focus-visible:ring-teal-500 ${
                filtrando ? "border-teal-400" : "border-slate-200"
              }`
        }`}
      >
        <span className="shrink-0 text-teal-600">{icono}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium leading-3 text-slate-500">
            {etiqueta}
          </span>
          <span
            className={`block truncate text-sm leading-5 ${
              filtrando
                ? "font-semibold text-teal-800"
                : "font-medium text-slate-800"
            }`}
          >
            {elegida?.label ?? "Todos"}
          </span>
        </span>
        <ChevronDown
          size={15}
          aria-hidden
          className={`shrink-0 text-teal-700 transition-transform ${abierto ? "rotate-180" : ""}`}
        />
      </button>
      {abierto ? (
        <div
          className={`absolute top-full z-40 mt-2 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)] ${listaClassName}`}
        >
          {buscable ? (
            <label className="mb-1.5 flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-2.5 focus-within:border-teal-500">
              <Search size={15} className="text-slate-400" aria-hidden />
              <input
                ref={buscador}
                type="search"
                value={busqueda}
                onChange={(event) => {
                  setBusqueda(event.target.value);
                  setActiva(0);
                }}
                onKeyDown={teclas}
                placeholder={`Buscar ${etiqueta.toLowerCase()}`}
                aria-label={`Buscar ${etiqueta.toLowerCase()}`}
                className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
              />
            </label>
          ) : null}
          <ul
            ref={lista}
            id={id}
            role="listbox"
            aria-label={etiqueta}
            className="max-h-[min(20rem,60dvh)] overflow-y-auto overscroll-contain [scrollbar-width:thin]"
          >
            {visibles.map((opcion, indice) => (
              <li
                key={opcion.value || "todas"}
                id={`${id}-${indice}`}
                role="option"
                aria-selected={opcion.value === value}
                onPointerMove={() => setActiva(indice)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => elegir(indice)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                  indice === activa
                    ? "bg-teal-50 text-teal-800"
                    : "text-slate-600"
                } ${opcion.value === value ? "font-semibold" : ""}`}
              >
                <span className="min-w-0 flex-1 break-words">
                  {opcion.label}
                </span>
                {opcion.extra ? (
                  <span className="shrink-0 text-xs tabular-nums text-slate-400">
                    {opcion.extra}
                  </span>
                ) : null}
                {opcion.value === value ? (
                  <Check
                    size={15}
                    className="shrink-0 text-teal-600"
                    aria-hidden
                  />
                ) : null}
              </li>
            ))}
            {!visibles.length ? (
              <li className="px-3 py-2.5 text-sm text-slate-500">
                No hay resultados.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
