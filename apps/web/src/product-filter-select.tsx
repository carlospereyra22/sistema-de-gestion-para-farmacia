import {
  useEffect,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { selectListPlacement } from "./lib/select-list-placement";

export function ProductFilterSelect({
  label,
  value,
  options,
  icon,
  onChange,
  compact = false,
  disabled = false,
  flotante = false,
}: {
  label: string;
  value: string;
  /** `detalle`: se ve sólo en la lista, para elegir (el estado de una caja). */
  options: { value: string; label: string; detalle?: string }[];
  icon: ReactNode;
  onChange: (value: string) => void;
  compact?: boolean;
  disabled?: boolean;
  /**
   * La lista flota con posición fija (SISTEMA-127): dentro de una tabla con su
   * propio desplazamiento, la lista normal quedaba cortada.
   */
  flotante?: boolean;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [maxHeight, setMaxHeight] = useState<number>();
  const [fija, setFija] = useState<CSSProperties>();
  const [active, setActive] = useState(0);
  const search = useRef({ text: "", time: 0 });
  const selected = options.findIndex((option) => option.value === value);
  const show = () => {
    const bounds = root.current?.getBoundingClientRect();
    const body = root.current
      ?.closest("[data-product-editor-body]")
      ?.getBoundingClientRect();
    if (flotante && bounds) {
      // Con el lugar que queda en la ventana, abajo o arriba del campo.
      const abajo = window.innerHeight - bounds.bottom - 12;
      const arriba = bounds.top - 12;
      const haciaArriba = abajo < 160 && arriba > abajo;
      setFija({
        position: "fixed",
        left: bounds.left,
        width: bounds.width,
        ...(haciaArriba
          ? { bottom: window.innerHeight - bounds.top + 8 }
          : { top: bounds.bottom + 8 }),
      });
      setMaxHeight(Math.max(120, Math.min(256, haciaArriba ? arriba : abajo)));
      setAbove(haciaArriba);
      setActive(Math.max(0, selected));
      setOpen(true);
      return;
    }
    const placement =
      bounds && body
        ? selectListPlacement(
            options.length,
            body.bottom - bounds.bottom,
            bounds.top - body.top,
          )
        : undefined;
    setAbove(placement?.above ?? false);
    setMaxHeight(placement?.maxHeight);
    setActive(Math.max(0, selected));
    setOpen(true);
  };
  const choose = (index: number) => {
    if (options[index]) onChange(options[index]!.value);
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    // Flotando, si se desplaza lo de atrás la lista quedaría descolgada.
    const alDesplazar = (event: Event) => {
      if (event.target instanceof Node && list.current?.contains(event.target))
        return;
      setOpen(false);
    };
    if (flotante) window.addEventListener("scroll", alDesplazar, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", alDesplazar, true);
    };
  }, [open, flotante]);
  useLayoutEffect(() => {
    if (!open || !list.current) return;
    const item = list.current.children[active] as HTMLElement | undefined;
    const container = list.current;
    if (!item) return;
    if (item.offsetTop < container.scrollTop)
      container.scrollTop = item.offsetTop;
    else if (
      item.offsetTop + item.offsetHeight >
      container.scrollTop + container.clientHeight
    )
      container.scrollTop =
        item.offsetTop + item.offsetHeight - container.clientHeight;
  }, [active, open]);
  return (
    <div
      ref={root}
      className="product-catalog-filter relative min-w-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        role="combobox"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={
          open && options[active] ? `${id}-${active}` : undefined
        }
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(event) => {
          if (event.key === "Tab") {
            setOpen(false);
          } else if (event.key === "Escape") {
            if (open) event.preventDefault();
            setOpen(false);
            event.stopPropagation();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) show();
            else
              setActive((index) =>
                Math.max(
                  0,
                  Math.min(
                    options.length - 1,
                    index + (event.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
          } else if (open && (event.key === "Home" || event.key === "End")) {
            event.preventDefault();
            setActive(event.key === "Home" ? 0 : options.length - 1);
          } else if (open && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            choose(active);
          } else if (
            event.key.length === 1 &&
            !event.ctrlKey &&
            !event.metaKey &&
            event.key !== " "
          ) {
            const now = Date.now();
            search.current = {
              text:
                (now - search.current.time < 700 ? search.current.text : "") +
                event.key.toLocaleLowerCase("es"),
              time: now,
            };
            const found = options.findIndex((option) =>
              option.label
                .toLocaleLowerCase("es")
                .startsWith(search.current.text),
            );
            if (found >= 0) {
              setActive(found);
              setOpen(true);
            }
          }
        }}
        className={`flex ${compact ? "h-10" : "h-12"} w-full min-w-0 items-center gap-2 rounded-lg border bg-white px-3 text-left shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${disabled ? "cursor-not-allowed opacity-50" : ""} ${open ? "border-teal-400 ring-2 ring-teal-500/10" : "border-slate-200"}`}
      >
        {icon && (
          <span className="icono-suelto shrink-0 text-teal-600">{icon}</span>
        )}
        <span className="min-w-0 flex-1">
          <span
            className={
              compact
                ? "sr-only"
                : "block text-[13px] font-medium leading-4 text-slate-600"
            }
          >
            {label}
          </span>
          <span
            className={`block truncate text-sm ${compact ? "text-slate-700" : "font-medium leading-5 text-slate-800"}`}
          >
            {options[selected]?.label ?? "Seleccionar"}
          </span>
        </span>
        <ChevronDown
          size={15}
          className={`shrink-0 text-teal-700 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          style={flotante ? fija : undefined}
          className={`${flotante ? "" : `absolute inset-x-0 ${above ? "bottom-full mb-2" : "top-full mt-2"}`} z-50 min-w-0 rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]`}
        >
          <ul
            ref={list}
            id={id}
            role="listbox"
            aria-label={label}
            style={{ maxHeight }}
            className="product-filter-options relative max-h-64 overflow-y-auto overscroll-contain"
          >
            {options.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={option.value === value}
                onPointerMove={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
                className={`flex cursor-pointer items-center justify-between gap-3 break-words rounded-lg px-3 py-2.5 text-sm ${index === active ? "bg-teal-50 text-teal-800" : "text-slate-600"} ${option.value === value ? "font-semibold" : ""}`}
              >
                <span className="min-w-0">
                  {option.label}
                  {option.detalle ? (
                    <span className="block text-xs font-normal text-slate-500">
                      {option.detalle}
                    </span>
                  ) : null}
                </span>
                {option.value === value && (
                  <Check size={15} className="shrink-0 text-teal-600" />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
