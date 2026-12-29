import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import {
  aniosAlrededor,
  aTexto,
  comparar,
  desdeTexto,
  diaDeLaSemana,
  formatoCorto,
  formatoLargo,
  hoy as hoyDelDia,
  MESES_CORTOS,
  nombreDelMes,
  semanasDelMes,
  sumarDias,
  sumarMeses,
  type Dia,
} from "./lib/calendario";

const DIAS_SEMANA = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

/** Días de un mes, meses de un año o años: para llegar rápido a uno lejano. */
type Vista = "dias" | "meses" | "anios";
/** Un mes o un año para elegir. */
type Casillero = {
  texto: string;
  nombre: string;
  conFoco: boolean;
  elegido: boolean;
  actual: boolean;
  bloqueado: boolean;
  alElegir: () => void;
};
const CASILLERO =
  "grid place-items-center rounded-lg tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:text-slate-200";
const colorDe = (casillero: {
  elegido: boolean;
  actual: boolean;
  /** De otro mes: completa la semana. */
  apagado?: boolean;
}) =>
  casillero.elegido
    ? "bg-teal-700 font-semibold text-white shadow-sm"
    : casillero.actual
      ? "font-semibold text-teal-700 ring-1 ring-inset ring-teal-300 hover:bg-teal-50"
      : casillero.apagado
        ? "text-slate-300 hover:bg-slate-50"
        : "text-slate-700 hover:bg-teal-50 hover:text-teal-800";
/** Cuántos meses avanza cada flecha de arriba. */
const PASO: Record<Vista, number> = { dias: 1, meses: 12, anios: 144 };
const QUE_AVANZA: Record<Vista, [anterior: string, siguiente: string]> = {
  dias: ["Mes anterior", "Mes siguiente"],
  meses: ["Año anterior", "Año siguiente"],
  anios: ["Años anteriores", "Años siguientes"],
};

/**
 * Selector de fecha del sistema (SISTEMA-110). Reemplaza a <input type=date>:
 * mismo campo que ProductFilterSelect (blanco, ícono teal, etiqueta arriba y
 * valor abajo) y un calendario propio, en español y empezando el lunes. Tocando
 * el mes se elige primero el año y después el mes (SISTEMA-207).
 * El valor es el texto "AAAA-MM-DD" de siempre, o "" sin fecha.
 */
export function SelectorFecha({
  label,
  value,
  onChange,
  compact = false,
  disabled = false,
  min,
  max,
  vacio = "Sin fecha",
  permitirVacio = true,
  icon = <CalendarDays size={compact ? 16 : 18} aria-hidden />,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Para formularios y diálogos: h-10 y la etiqueta va afuera. */
  compact?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  /** Lo que se lee sin fecha elegida. */
  vacio?: string;
  /** Muestra "Borrar" para dejarlo sin fecha. */
  permitirVacio?: boolean;
  icon?: ReactNode;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const grilla = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const elegido = desdeTexto(value);
  const minimo = desdeTexto(min);
  const maximo = desdeTexto(max);
  const [abierto, setAbierto] = useState(false);
  // El calendario flota por encima de todo (fixed, en el diálogo abierto si
  // hay uno): así un diálogo con bordes recortados no lo corta.
  const [posicion, setPosicion] = useState<CSSProperties>({});
  const [foco, setFoco] = useState<Dia>(() => elegido ?? hoyDelDia());
  const [vista, setVista] = useState<Vista>("dias");
  const hoy = hoyDelDia();
  const fueraDeRango = (dia: Dia) =>
    (minimo && comparar(dia, minimo) < 0) ||
    (maximo && comparar(dia, maximo) > 0);

  const abrir = () => {
    const bounds = root.current?.getBoundingClientRect();
    if (!bounds) return;
    // Medidas del calendario (w-[16.5rem]) y margen al borde del bloque.
    const ANCHO = 264;
    const ALTO = 328;
    const margen = 8;
    // El calendario no sale del bloque donde está (el diálogo abierto o, si
    // no hay, la ventana).
    const caja = root.current
      ?.closest("dialog, [role='dialog'], [aria-modal='true']")
      ?.getBoundingClientRect();
    const limite = {
      left: Math.max(caja?.left ?? 0, 0),
      right: Math.min(caja?.right ?? window.innerWidth, window.innerWidth),
      top: Math.max(caja?.top ?? 0, 0),
      bottom: Math.min(caja?.bottom ?? window.innerHeight, window.innerHeight),
    };
    // Alineado con el campo; si no entra a la derecha, se corre adentro.
    const izquierda = Math.max(
      limite.left + margen,
      Math.min(bounds.left, limite.right - margen - ANCHO),
    );
    const abajo = limite.bottom - bounds.bottom - margen;
    const encima = bounds.top - limite.top - margen;
    // Abajo si entra; si no, arriba si entra o si hay más lugar.
    setPosicion(
      abajo < ALTO && (encima >= ALTO || encima > abajo)
        ? { left: izquierda, bottom: window.innerHeight - bounds.top + 6 }
        : { left: izquierda, top: bounds.bottom + 6 },
    );
    setFoco(elegido ?? hoy);
    setVista("dias");
    setAbierto(true);
  };
  const dentro = (nodo: EventTarget | null) =>
    nodo instanceof Node &&
    Boolean(root.current?.contains(nodo) || panel.current?.contains(nodo));
  const elegir = (dia: Dia | null) => {
    if (dia && fueraDeRango(dia)) return;
    onChange(dia ? aTexto(dia) : "");
    setAbierto(false);
    root.current?.querySelector<HTMLButtonElement>("button")?.focus();
  };

  useEffect(() => {
    if (!abierto) return;
    const cerrar = (event: PointerEvent) => {
      if (!dentro(event.target)) setAbierto(false);
    };
    // Flota fijo en la pantalla: si se desplaza la página, se cierra.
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
  // El casillero con foco recibe el del teclado al moverse con las flechas.
  useEffect(() => {
    if (!abierto) return;
    grilla.current?.querySelector<HTMLButtonElement>("[data-foco]")?.focus();
  }, [abierto, foco, vista]);

  /** De a un casillero: un día, un mes o un año. */
  const correr = (lugares: number) =>
    vista === "dias"
      ? sumarDias(foco, lugares)
      : sumarMeses(foco, vista === "meses" ? lugares : lugares * 12);
  const pasar = (paginas: number) => sumarMeses(foco, paginas * PASO[vista]);
  const teclas = (event: KeyboardEvent) => {
    const porFila = vista === "dias" ? 7 : 3;
    const mover: Record<string, () => Dia> = {
      ArrowLeft: () => correr(-1),
      ArrowRight: () => correr(1),
      ArrowUp: () => correr(-porFila),
      ArrowDown: () => correr(porFila),
      PageUp: () => pasar(-1),
      PageDown: () => pasar(1),
      ...(vista === "dias"
        ? {
            Home: () => sumarDias(foco, -diaDeLaSemana(foco)),
            End: () => sumarDias(foco, 6 - diaDeLaSemana(foco)),
          }
        : {}),
    };
    const siguiente = mover[event.key];
    if (siguiente) {
      event.preventDefault();
      setFoco(siguiente());
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setAbierto(false);
      root.current?.querySelector<HTMLButtonElement>("button")?.focus();
    }
  };

  const semanas = semanasDelMes(foco.anio, foco.mes);
  const anios = aniosAlrededor(foco.anio);
  const titulo =
    vista === "dias"
      ? nombreDelMes(foco.anio, foco.mes)
      : vista === "meses"
        ? String(foco.anio)
        : `${anios[0]} a ${anios.at(-1)}`;
  // Un mes o un año entero fuera de lo permitido no se puede elegir.
  const casilleros: Casillero[] =
    vista === "meses"
      ? MESES_CORTOS.map((texto, indice) => {
          const primero = { anio: foco.anio, mes: indice + 1, dia: 1 };
          const ultimo = sumarDias(sumarMeses(primero, 1), -1);
          return {
            texto,
            nombre: nombreDelMes(foco.anio, indice + 1),
            conFoco: foco.mes === indice + 1,
            elegido: elegido?.anio === foco.anio && elegido.mes === indice + 1,
            actual: hoy.anio === foco.anio && hoy.mes === indice + 1,
            bloqueado: Boolean(
              (minimo && comparar(ultimo, minimo) < 0) ||
              (maximo && comparar(primero, maximo) > 0),
            ),
            alElegir: () => {
              setFoco(sumarMeses(foco, indice + 1 - foco.mes));
              setVista("dias");
            },
          };
        })
      : anios.map((anio) => ({
          texto: String(anio),
          nombre: String(anio),
          conFoco: foco.anio === anio,
          elegido: elegido?.anio === anio,
          actual: hoy.anio === anio,
          bloqueado: Boolean(
            (minimo && anio < minimo.anio) || (maximo && anio > maximo.anio),
          ),
          alElegir: () => {
            setFoco(sumarMeses(foco, (anio - foco.anio) * 12));
            setVista("meses");
          },
        }));
  return (
    <div
      ref={root}
      className="selector-fecha relative min-w-0"
      onBlur={(event) => {
        if (!dentro(event.relatedTarget)) setAbierto(false);
      }}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label}: ${elegido ? formatoLargo(elegido) : vacio}`}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !abierto) {
            event.preventDefault();
            abrir();
          } else if (event.key === "Escape" && abierto) {
            event.preventDefault();
            event.stopPropagation();
            setAbierto(false);
          }
        }}
        className={`flex ${compact ? "h-10" : "h-12"} w-full min-w-0 items-center gap-2 rounded-lg border bg-white px-3 text-left shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${disabled ? "cursor-not-allowed opacity-50" : ""} ${abierto ? "border-teal-400 ring-2 ring-teal-500/10" : "border-slate-200"}`}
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
            className={`block truncate text-sm tabular-nums ${elegido ? (compact ? "text-slate-700" : "font-medium leading-5 text-slate-800") : "text-slate-400"}`}
          >
            {elegido ? formatoCorto(elegido) : vacio}
          </span>
        </span>
      </button>
      {abierto &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={`Elegir ${label.toLocaleLowerCase("es-AR")}`}
            onKeyDown={teclas}
            style={posicion}
            className="fixed z-[90] w-[16.5rem] rounded-xl border border-slate-200 bg-white p-2.5 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <button
                type="button"
                aria-label={QUE_AVANZA[vista][0]}
                onClick={() => setFoco(pasar(-1))}
                className="grid size-7 place-items-center rounded-lg text-teal-700 hover:bg-teal-50"
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <button
                type="button"
                aria-label={
                  vista === "anios"
                    ? "Volver a los días"
                    : `${titulo}: elegir otro año`
                }
                onClick={() => setVista(vista === "anios" ? "dias" : "anios")}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-slate-800 hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                <span aria-live="polite" className="text-sm font-semibold">
                  {titulo}
                </span>
                <ChevronDown
                  size={14}
                  aria-hidden
                  className={`text-teal-700 ${vista === "anios" ? "rotate-180" : ""}`}
                />
              </button>
              <button
                type="button"
                aria-label={QUE_AVANZA[vista][1]}
                onClick={() => setFoco(pasar(1))}
                className="grid size-7 place-items-center rounded-lg text-teal-700 hover:bg-teal-50"
              >
                <ChevronRight size={16} aria-hidden />
              </button>
            </div>
            <div
              ref={grilla}
              role="grid"
              aria-label={titulo}
              className={`grid h-[13.9375rem] gap-0.5 ${vista === "dias" ? "grid-cols-7" : "grid-cols-3 grid-rows-4"}`}
            >
              {vista !== "dias" &&
                casilleros.map((casillero) => (
                  <button
                    key={casillero.texto}
                    type="button"
                    role="gridcell"
                    data-foco={casillero.conFoco || undefined}
                    tabIndex={casillero.conFoco ? 0 : -1}
                    disabled={casillero.bloqueado}
                    aria-label={casillero.nombre}
                    aria-selected={casillero.elegido}
                    aria-current={casillero.actual ? "date" : undefined}
                    onClick={casillero.alElegir}
                    className={`${CASILLERO} text-sm ${colorDe(casillero)}`}
                  >
                    {casillero.texto}
                  </button>
                ))}
              {vista === "dias" &&
                DIAS_SEMANA.map((dia) => (
                  <span
                    key={dia}
                    role="columnheader"
                    className="pb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400"
                  >
                    {dia}
                  </span>
                ))}
              {vista === "dias" &&
                semanas.flat().map((dia) => {
                  const texto = aTexto(dia);
                  const delMes = dia.mes === foco.mes;
                  const esElegido = Boolean(
                    elegido && comparar(dia, elegido) === 0,
                  );
                  const esHoy = comparar(dia, hoy) === 0;
                  const conFoco = comparar(dia, foco) === 0;
                  return (
                    <button
                      key={texto}
                      type="button"
                      role="gridcell"
                      data-foco={conFoco || undefined}
                      tabIndex={conFoco ? 0 : -1}
                      disabled={Boolean(fueraDeRango(dia))}
                      aria-label={formatoLargo(dia)}
                      aria-selected={esElegido}
                      aria-current={esHoy ? "date" : undefined}
                      onClick={() => elegir(dia)}
                      className={`${CASILLERO} h-8 text-[13px] ${colorDe({ elegido: esElegido, actual: esHoy, apagado: !delMes })}`}
                    >
                      {dia.dia}
                    </button>
                  );
                })}
            </div>
            <div className="mt-1.5 flex items-center justify-between border-t border-slate-100 pt-1.5">
              <button
                type="button"
                disabled={Boolean(fueraDeRango(hoy))}
                onClick={() => elegir(hoy)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-40"
              >
                Hoy
              </button>
              {permitirVacio && (
                <button
                  type="button"
                  onClick={() => elegir(null)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-rose-700"
                >
                  <X size={12} aria-hidden /> Borrar
                </button>
              )}
            </div>
          </div>,
          // Dentro del diálogo abierto (capa superior) o en el cuerpo.
          root.current?.closest("dialog") ?? document.body,
        )}
    </div>
  );
}
