import { useEffect, useLayoutEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

/** Un grupo para elegir: id y nombre. */
type OpcionDeGrupo = { id: string; name: string };
import { selectListPlacement } from "./lib/select-list-placement";

/**
 * A qué grupos de clientes va un banner (SISTEMA-127, de DRO-30 de la droguería). Sin ninguno
 * elegido, a todos; con uno o varios, sólo a esos.
 * Los grupos se arman en Catálogo online → Usuarios del portal → Grupos.
 *
 * Desplegable con selección múltiple (como en la droguería): con muchos grupos los botones
 * en fila no entraban. Mismo aspecto que `ProductFilterSelect`, pero la lista
 * queda abierta mientras se marcan grupos.
 */
export function ElegirGrupos({
  grupos,
  elegidos,
  onCambiar,
  etiqueta = "Qué clientes lo ven",
}: {
  grupos: readonly OpcionDeGrupo[];
  elegidos: readonly string[];
  onCambiar: (elegidos: string[]) => void;
  etiqueta?: string;
}) {
  const id = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [arriba, setArriba] = useState(false);
  const [altoMaximo, setAltoMaximo] = useState<number>();
  const [activo, setActivo] = useState(0);

  // Un grupo elegido que se dio de baja se sigue mostrando para poder sacarlo.
  const conocidos = new Set(grupos.map((g) => g.id));
  const opciones = [
    ...grupos,
    ...elegidos
      .filter((id) => !conocidos.has(id))
      .map((id) => ({ id, name: "Grupo dado de baja" })),
  ];
  // La primera fila es "Todos los clientes"; después, un grupo por fila.
  const filas = opciones.length + 1;
  const nombres = opciones
    .filter((grupo) => elegidos.includes(grupo.id))
    .map((grupo) => grupo.name);
  const resumen = !elegidos.length
    ? "Todos los clientes"
    : elegidos.length === 1
      ? nombres[0]
      : `${elegidos.length} grupos: ${nombres.join(", ")}`;

  const abrir = () => {
    const bordes = raiz.current?.getBoundingClientRect();
    const cuerpo = raiz.current
      ?.closest("[data-product-editor-body]")
      ?.getBoundingClientRect();
    const ubicacion =
      bordes && cuerpo
        ? selectListPlacement(
            filas,
            cuerpo.bottom - bordes.bottom,
            bordes.top - cuerpo.top,
          )
        : undefined;
    setArriba(ubicacion?.above ?? false);
    setAltoMaximo(ubicacion?.maxHeight);
    setActivo(0);
    setAbierto(true);
  };
  const alternar = (fila: number) => {
    if (fila === 0) {
      onCambiar([]);
      return;
    }
    const grupo = opciones[fila - 1];
    if (!grupo) return;
    onCambiar(
      elegidos.includes(grupo.id)
        ? elegidos.filter((id) => id !== grupo.id)
        : [...elegidos, grupo.id],
    );
  };

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (evento: PointerEvent) => {
      if (
        evento.target instanceof Node &&
        !raiz.current?.contains(evento.target)
      )
        setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [abierto]);
  useLayoutEffect(() => {
    if (!abierto || !lista.current) return;
    const item = lista.current.children[activo] as HTMLElement | undefined;
    const contenedor = lista.current;
    if (!item) return;
    if (item.offsetTop < contenedor.scrollTop)
      contenedor.scrollTop = item.offsetTop;
    else if (
      item.offsetTop + item.offsetHeight >
      contenedor.scrollTop + contenedor.clientHeight
    )
      contenedor.scrollTop =
        item.offsetTop + item.offsetHeight - contenedor.clientHeight;
  }, [activo, abierto]);

  const fila = (
    indice: number,
    marcado: boolean,
    texto: string,
    clave: string,
  ) => (
    <li
      key={clave}
      id={`${id}-${indice}`}
      role="option"
      aria-selected={marcado}
      onPointerMove={() => setActivo(indice)}
      onMouseDown={(evento) => evento.preventDefault()}
      onClick={() => alternar(indice)}
      className={`flex cursor-pointer items-center gap-3 break-words rounded-lg px-3 py-2.5 text-sm ${indice === activo ? "bg-teal-50 text-teal-800" : "text-slate-600"} ${marcado ? "font-semibold" : ""}`}
    >
      <span
        aria-hidden
        className={`flex size-4 shrink-0 items-center justify-center rounded border ${marcado ? "border-teal-600 bg-teal-600 text-white" : "border-slate-300 bg-white"}`}
      >
        {marcado ? <Check size={12} strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0">{texto}</span>
    </li>
  );

  return (
    <div>
      <div
        ref={raiz}
        className="relative min-w-0 max-w-md"
        onBlur={(evento) => {
          if (!evento.currentTarget.contains(evento.relatedTarget))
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
          aria-activedescendant={abierto ? `${id}-${activo}` : undefined}
          onClick={() => (abierto ? setAbierto(false) : abrir())}
          onKeyDown={(evento) => {
            if (evento.key === "Tab") {
              setAbierto(false);
            } else if (evento.key === "Escape") {
              if (abierto) evento.preventDefault();
              setAbierto(false);
              evento.stopPropagation();
            } else if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
              evento.preventDefault();
              if (!abierto) abrir();
              else
                setActivo((indice) =>
                  Math.max(
                    0,
                    Math.min(
                      filas - 1,
                      indice + (evento.key === "ArrowDown" ? 1 : -1),
                    ),
                  ),
                );
            } else if (
              abierto &&
              (evento.key === "Home" || evento.key === "End")
            ) {
              evento.preventDefault();
              setActivo(evento.key === "Home" ? 0 : filas - 1);
            } else if (
              abierto &&
              (evento.key === "Enter" || evento.key === " ")
            ) {
              evento.preventDefault();
              alternar(activo);
            }
          }}
          className={`flex h-10 w-full min-w-0 items-center gap-2 rounded-lg border bg-white px-3 text-left shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${abierto ? "border-teal-400 ring-2 ring-teal-500/10" : "border-slate-200"}`}
        >
          <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
            {resumen}
          </span>
          <ChevronDown
            size={15}
            className={`shrink-0 text-teal-700 transition-transform ${abierto ? "rotate-180" : ""}`}
          />
        </button>
        {abierto && (
          <div
            className={`absolute inset-x-0 z-50 min-w-0 rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)] ${arriba ? "bottom-full mb-2" : "top-full mt-2"}`}
          >
            <ul
              ref={lista}
              id={id}
              role="listbox"
              aria-label={etiqueta}
              aria-multiselectable
              style={{ maxHeight: altoMaximo }}
              className="product-filter-options relative max-h-64 overflow-y-auto overscroll-contain"
            >
              {fila(0, !elegidos.length, "Todos los clientes", "todas")}
              {opciones.map((grupo, indice) =>
                fila(
                  indice + 1,
                  elegidos.includes(grupo.id),
                  grupo.name,
                  grupo.id,
                ),
              )}
            </ul>
          </div>
        )}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {elegidos.length
          ? "Sólo lo ven los clientes de los grupos elegidos."
          : grupos.length
            ? "Lo ven todos. Elegí uno o varios grupos para que lo vean sólo esos."
            : "Lo ven todos. Los grupos se arman en Catálogo online → Usuarios del portal → Grupos."}
      </p>
    </div>
  );
}
