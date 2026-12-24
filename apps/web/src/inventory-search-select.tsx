import { useTextosDelRubro } from "./lib/empresas";
import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { ChevronDown } from "lucide-react";
import {
  filterInventoryOptions,
  inventoryEnterOption,
  type InventoryOption,
} from "./lib/inventory-search";
import { useEstadoDeBusqueda, type AlEscribir } from "./lib/buscar-al-escribir";
import { SinCoincidencias } from "./sin-coincidencias";

export function InventorySearchSelect({
  label,
  value,
  options,
  onChange,
  inputRef,
  placeholder: propio,
  disabled = false,
  labelClassName = "block text-sm",
  className = "mt-4",
  icono,
  onQueryChange,
  onEnterSinOpcion,
}: {
  label: string;
  /** Para igualar las etiquetas del formulario donde se usa. */
  labelClassName?: string;
  value: string;
  options: InventoryOption[];
  /** `escrito`: lo que había en el campo al elegir (un código escaneado). */
  onChange: (value: string, escrito?: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
  disabled?: boolean;
  /** Dónde va el campo: por defecto, debajo de otro. */
  className?: string;
  /** Adentro del campo, a la izquierda. */
  icono?: ReactNode;
  /** Lo que se escribe, para buscar en el servidor (SISTEMA-177). */
  onQueryChange?: AlEscribir;
  /**
   * Enter sin una opción para elegir: el lector es más rápido que el servidor.
   * Si devuelve true lo toma quien usa el campo, que queda vacío para el próximo.
   */
  onEnterSinOpcion?: (texto: string) => boolean;
}) {
  const t = useTextosDelRubro();
  const placeholder = propio ?? t("Nombre, laboratorio o código…");
  const id = useId();
  const ownInput = useRef<HTMLInputElement>(null);
  const input = inputRef ?? ownInput;
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [query, setQuery] = useState("");
  const { estado, seguir } = useEstadoDeBusqueda();
  const [active, setActive] = useState(-1);
  const matches = filterInventoryOptions(options, query);
  const results = matches.slice(0, 30);
  const selected = options.find((option) => option.value === value);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = input.current?.getBoundingClientRect();
      if (rect)
        setAbove(window.innerHeight - rect.bottom < 280 && rect.top > 280);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, input]);
  useEffect(() => {
    input.current?.setCustomValidity(
      selected ? "" : "Seleccioná una opción de los resultados.",
    );
  }, [selected, input]);
  useLayoutEffect(() => {
    const item = list.current?.children[active] as HTMLElement | undefined;
    if (!item || !list.current) return;
    if (item.offsetTop < list.current.scrollTop)
      list.current.scrollTop = item.offsetTop;
    else if (
      item.offsetTop + item.offsetHeight >
      list.current.scrollTop + list.current.clientHeight
    )
      list.current.scrollTop =
        item.offsetTop + item.offsetHeight - list.current.clientHeight;
  }, [active, open, query]);
  function choose(option: InventoryOption) {
    setOpen(false);
    setQuery("");
    setActive(-1);
    onChange(option.value, query);
  }
  return (
    <div
      className={`relative ${className}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setQuery("");
          setActive(-1);
        }
      }}
    >
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <div className="relative mt-1">
        {icono ? (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-700">
            {icono}
          </span>
        ) : null}
        <input
          id={id}
          ref={input}
          required={!selected}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-results`}
          aria-describedby={selected ? `${id}-detail` : undefined}
          aria-activedescendant={
            open && results[active] ? `${id}-${active}` : undefined
          }
          autoComplete="off"
          value={open ? query : (selected?.label ?? "")}
          placeholder={placeholder}
          disabled={disabled}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActive(-1);
          }}
          onClick={() => {
            if (!open) {
              setOpen(true);
              setQuery("");
              setActive(-1);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            seguir(onQueryChange?.(event.target.value));
            setOpen(true);
            setActive(-1);
            if (value) onChange("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              setQuery("");
            }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              setActive((index) =>
                Math.max(
                  0,
                  Math.min(
                    results.length - 1,
                    index + (event.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            }
            if (event.key === "Enter") {
              event.preventDefault();
              event.stopPropagation();
              if (open) {
                const option = inventoryEnterOption(matches, active);
                if (option) choose(option);
                else if (onEnterSinOpcion?.(query.trim())) {
                  setOpen(false);
                  setQuery("");
                }
              }
            }
          }}
          className={`h-10 w-full rounded-lg border bg-white pr-8 text-sm disabled:cursor-not-allowed disabled:bg-slate-50 ${icono ? "pl-10" : "pl-3"}`}
        />
        <ChevronDown
          size={14}
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        {open && (
          <div
            className={`absolute inset-x-0 z-30 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg ${above ? "bottom-full mb-1" : "top-full mt-1"}`}
          >
            <ul
              ref={list}
              id={`${id}-results`}
              role="listbox"
              aria-label={label}
              style={{ scrollbarWidth: "thin" }}
              className="relative max-h-56 overflow-y-auto overscroll-contain"
            >
              {results.map((option, index) => (
                <li
                  id={`${id}-${index}`}
                  key={option.value}
                  role="option"
                  aria-selected={active === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                  className={`cursor-pointer rounded-lg px-3 py-2 text-sm hover:bg-teal-50 ${active === index ? "bg-teal-50" : ""}`}
                >
                  <span className="block break-words font-medium text-slate-800">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block break-words text-xs leading-4 text-slate-500">
                    {option.detail}
                  </span>
                </li>
              ))}
            </ul>
            {!results.length && (
              <p role="status" className="px-3 py-3 text-sm text-slate-500">
                <SinCoincidencias
                  estado={estado}
                  {...(onQueryChange && !query.trim()
                    ? { texto: "Escribí para buscar." }
                    : {})}
                />
              </p>
            )}
            {matches.length > 30 && (
              <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
                Mostrando 30 de {matches.length}. Escribí para precisar.
              </p>
            )}
          </div>
        )}
      </div>
      {/* Flota en el espacio entre campos: elegir no mueve el formulario. */}
      {selected && (
        <p
          id={`${id}-detail`}
          title={selected.detail}
          className="absolute inset-x-0 top-full mt-0.5 truncate text-xs leading-4 text-slate-500"
        >
          {selected.detail}
        </p>
      )}
    </div>
  );
}
