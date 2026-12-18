import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";

import {
  formatearMesAnio,
  leerMesAnio,
  mesAnioDe,
  MESES_CORTOS,
  sumarMesesA,
  textoMesAnio,
  ultimoDiaDelMes,
  type MesAnio,
} from "./lib/vencimiento-mes";

const ANCHO = 240;
const ALTO = 232;

function esteMes(): MesAnio {
  const ahora = new Date();
  return { anio: ahora.getFullYear(), mes: ahora.getMonth() + 1 };
}

const igual = (a: MesAnio | null, b: MesAnio | null) =>
  Boolean(a && b && a.anio === b.anio && a.mes === b.mes);

/**
 * Vencimiento de un lote por mes y año (SISTEMA-163): se tipea "0527" y queda
 * "05/2027", o se elige el mes en un calendario propio. El valor es el último
 * día del mes ("2027-05-31"), o "" sin vencimiento.
 */
export function SelectorVencimiento({
  label,
  value,
  onChange,
  readOnly = false,
  title,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** El vencimiento de un lote que ya existe: se ve, no se cambia. */
  readOnly?: boolean;
  title?: string;
  className?: string;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState(() => textoMesAnio(value));
  const [editando, setEditando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<CSSProperties>({});
  const elegido = mesAnioDe(value);
  const [foco, setFoco] = useState<MesAnio>(() => elegido ?? esteMes());
  const actual = esteMes();

  // Lo que cambia desde afuera (elegir un lote existente) se ve en el campo.
  useEffect(() => {
    if (!editando) setTexto(textoMesAnio(value));
  }, [value, editando]);

  const confirmar = (escrito: string) => {
    if (!escrito.trim()) {
      if (value) onChange("");
      setTexto("");
      return;
    }
    const leido = leerMesAnio(escrito);
    if (leido) {
      const nuevo = ultimoDiaDelMes(leido);
      if (!igual(leido, elegido)) onChange(nuevo);
      setTexto(textoMesAnio(nuevo));
    } else setTexto(textoMesAnio(value));
  };

  const abrir = () => {
    const bounds = root.current?.getBoundingClientRect();
    if (!bounds) return;
    const margen = 8;
    const caja = root.current
      ?.closest("dialog, [role='dialog'], [aria-modal='true']")
      ?.getBoundingClientRect();
    const limite = {
      left: Math.max(caja?.left ?? 0, 0),
      right: Math.min(caja?.right ?? window.innerWidth, window.innerWidth),
      top: Math.max(caja?.top ?? 0, 0),
      bottom: Math.min(caja?.bottom ?? window.innerHeight, window.innerHeight),
    };
    const izquierda = Math.max(
      limite.left + margen,
      Math.min(bounds.left, limite.right - margen - ANCHO),
    );
    const abajo = limite.bottom - bounds.bottom - margen;
    const encima = bounds.top - limite.top - margen;
    setPosicion(
      abajo < ALTO && (encima >= ALTO || encima > abajo)
        ? { left: izquierda, bottom: window.innerHeight - bounds.top + 6 }
        : { left: izquierda, top: bounds.bottom + 6 },
    );
    setFoco(leerMesAnio(texto) ?? elegido ?? actual);
    setAbierto(true);
  };

  const dentro = (nodo: EventTarget | null) =>
    nodo instanceof Node &&
    Boolean(root.current?.contains(nodo) || panel.current?.contains(nodo));

  const elegir = (mes: MesAnio | null) => {
    const nuevo = mes ? ultimoDiaDelMes(mes) : "";
    onChange(nuevo);
    setTexto(textoMesAnio(nuevo));
    setAbierto(false);
    campo.current?.focus();
  };

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (event: PointerEvent) => {
      if (!dentro(event.target)) setAbierto(false);
    };
    const alDesplazar = (event: Event) => {
      if (!dentro(event.target)) setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrar);
    window.addEventListener("scroll", alDesplazar, true);
    window.addEventListener("resize", alDesplazar);
    return () => {
      document.removeEventListener("pointerdown", cerrar);
      window.removeEventListener("scroll", alDesplazar, true);
      window.removeEventListener("resize", alDesplazar);
    };
  }, [abierto]);

  // El mes con foco recibe el foco del teclado al moverse con las flechas.
  useEffect(() => {
    if (!abierto) return;
    panel.current
      ?.querySelector<HTMLButtonElement>(
        `[data-mes="${foco.anio}-${foco.mes}"]`,
      )
      ?.focus();
  }, [abierto, foco]);

  const teclas = (event: KeyboardEvent) => {
    const mover: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -3,
      ArrowDown: 3,
      PageUp: -12,
      PageDown: 12,
    };
    const meses = mover[event.key];
    if (meses) {
      event.preventDefault();
      setFoco(sumarMesesA(foco, meses));
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setAbierto(false);
      campo.current?.focus();
    }
  };

  if (readOnly)
    return (
      <input
        aria-label={label}
        readOnly
        title={title}
        value={textoMesAnio(value)}
        placeholder="Sin vencimiento"
        className={`${className} bg-slate-50! text-slate-500! tabular-nums`}
      />
    );

  return (
    <div
      ref={root}
      className="relative min-w-0"
      onBlur={(event) => {
        if (!dentro(event.relatedTarget)) setAbierto(false);
      }}
    >
      <input
        ref={campo}
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        placeholder="MM/AAAA"
        title={title}
        value={texto}
        onFocus={() => setEditando(true)}
        onChange={(event) => {
          const nuevo = formatearMesAnio(event.target.value);
          setTexto(nuevo);
          // Con el año completo ya vale; con dos cifras, al salir del campo.
          if (nuevo.length === 7) confirmar(nuevo);
        }}
        onBlur={() => {
          setEditando(false);
          confirmar(texto);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") confirmar(texto);
          else if (event.key === "ArrowDown" && event.altKey) {
            event.preventDefault();
            abrir();
          }
        }}
        className={`${className} pr-9 tabular-nums`}
      />
      <button
        type="button"
        aria-label={`Elegir el mes de ${label.toLocaleLowerCase("es-AR")}`}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-md text-teal-600 hover:bg-teal-50"
      >
        <CalendarDays size={16} aria-hidden />
      </button>
      {abierto &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={`Elegir ${label.toLocaleLowerCase("es-AR")}`}
            onKeyDown={teclas}
            style={{ ...posicion, width: ANCHO }}
            className="fixed z-[90] rounded-xl border border-slate-200 bg-white p-2.5 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]"
          >
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                aria-label="Año anterior"
                onClick={() => setFoco({ ...foco, anio: foco.anio - 1 })}
                className="grid size-7 place-items-center rounded-lg text-teal-700 hover:bg-teal-50"
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <p
                aria-live="polite"
                className="text-sm font-semibold text-slate-800 tabular-nums"
              >
                {foco.anio}
              </p>
              <button
                type="button"
                aria-label="Año siguiente"
                onClick={() => setFoco({ ...foco, anio: foco.anio + 1 })}
                className="grid size-7 place-items-center rounded-lg text-teal-700 hover:bg-teal-50"
              >
                <ChevronRight size={16} aria-hidden />
              </button>
            </div>
            <div role="grid" className="grid grid-cols-3 gap-1">
              {MESES_CORTOS.map((nombre, indice) => {
                const mes = { anio: foco.anio, mes: indice + 1 };
                const esElegido = igual(mes, elegido);
                const esActual = igual(mes, actual);
                const vencido =
                  mes.anio * 12 + mes.mes < actual.anio * 12 + actual.mes;
                return (
                  <button
                    key={nombre}
                    type="button"
                    role="gridcell"
                    data-mes={`${mes.anio}-${mes.mes}`}
                    tabIndex={igual(mes, foco) ? 0 : -1}
                    aria-selected={esElegido}
                    aria-label={`${nombre} ${mes.anio}${vencido ? ", ya vencido" : ""}`}
                    onClick={() => elegir(mes)}
                    className={`h-9 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
                      esElegido
                        ? "bg-teal-700 text-white shadow-sm"
                        : esActual
                          ? "text-teal-700 ring-1 ring-inset ring-teal-300 hover:bg-teal-50"
                          : vencido
                            ? "text-slate-300 hover:bg-slate-50"
                            : "text-slate-700 hover:bg-teal-50 hover:text-teal-800"
                    }`}
                  >
                    <span
                      className={`text-[13px] ${esElegido || esActual ? "font-semibold" : ""}`}
                    >
                      {nombre}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5">
              <p className="px-1 text-[11px] text-slate-400">
                Vence el último día del mes
              </p>
              <button
                type="button"
                onClick={() => elegir(null)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-500 hover:bg-slate-50 hover:text-rose-700"
              >
                <X size={12} aria-hidden />
                <span className="text-xs font-medium">Borrar</span>
              </button>
            </div>
          </div>,
          root.current?.closest("dialog") ?? document.body,
        )}
    </div>
  );
}
