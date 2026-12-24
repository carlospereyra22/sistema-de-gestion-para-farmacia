import {
  useId,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type SyntheticEvent,
} from "react";
import {
  AlertTriangle,
  ChartNoAxesCombined,
  Info,
  RotateCcw,
} from "lucide-react";

export const reportCardClass =
  "rounded-xl border border-niebla-913 bg-white shadow-[0_3px_12px_rgb(25_56_74_/_3%)]";

/**
 * Icono de ayuda con tooltip del sistema (tarjeta blanca, como el del precio en
 * Ventas). Se abre al pasar el mouse o al enfocar con teclado; sin `title` nativo.
 */
export function ReportHelp({
  title = "Cómo se calcula",
  text,
  floating = false,
}: {
  title?: string;
  text: string;
  // Dentro de un contenedor con scroll, el globo se ubica respecto de la ventana
  // para que no quede recortado.
  floating?: boolean;
}): ReactElement {
  const id = useId();
  const [place, setPlace] = useState<CSSProperties>();
  // Siempre fijo a la ventana (SISTEMA-182): oculto y cerca del borde derecho
  // agrandaba la página y aparecía una barra de costado (Reportes,
  // Organización). `floating` queda por compatibilidad.
  void floating;
  const locate = (event: SyntheticEvent<HTMLElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPlace({
      position: "fixed",
      left: Math.max(8, Math.min(bounds.left - 8, window.innerWidth - 264)),
      transform: "none",
      marginTop: 0,
      ...(bounds.top > 120
        ? { top: "auto", bottom: window.innerHeight - bounds.top + 8 }
        : { top: bounds.bottom + 8 }),
    });
  };
  return (
    <span
      className="group relative inline-flex"
      onMouseEnter={locate}
      onFocus={locate}
    >
      <span
        tabIndex={0}
        aria-describedby={id}
        aria-label={title}
        className="inline-flex cursor-help rounded-full text-slate-400 outline-none hover:text-marca-535 focus-visible:text-marca-535 focus-visible:ring-2 focus-visible:ring-teal-500/30"
      >
        <Info size={13} aria-hidden />
      </span>
      <span
        id={id}
        role="tooltip"
        // Oculto ya va fijo a la ventana: si no, cerca del borde sobresale y
        // agranda el desplazamiento (de una tabla o de la página).
        style={place ?? { position: "fixed" }}
        className="pointer-events-none invisible absolute left-1/2 top-full z-30 mt-2 w-64 max-w-[70vw] -translate-x-1/2 whitespace-normal break-words rounded-lg border border-marca-907 bg-white px-3 py-2 text-left text-[11px] font-normal leading-4 text-slate-600 opacity-0 shadow-[0_4px_12px_rgb(15_23_42_/_10%)] transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        <strong className="mb-0.5 block font-semibold text-marca-511">
          {title}
        </strong>
        {text}
      </span>
    </span>
  );
}

/** Sin datos o dato no registrado: explica por que, nunca dibuja ceros ficticios. */
export function ReportEmptyState({
  title,
  description,
  icon = <ChartNoAxesCombined size={20} aria-hidden />,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
}): ReactElement {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center"
    >
      <span className="grid size-10 place-items-center rounded-full bg-marca-970 text-marca-535">
        {icon}
      </span>
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description ? (
        <p className="max-w-md text-xs leading-5 text-slate-500">
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function ReportErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}): ReactElement {
  return (
    <div
      role="alert"
      className={`${reportCardClass} flex flex-col items-center gap-3 px-4 py-8 text-center`}
    >
      <span className="grid size-10 place-items-center rounded-full bg-rose-50 text-rose-600">
        <AlertTriangle size={20} aria-hidden />
      </span>
      <p className="text-sm font-semibold text-slate-800">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-marca-908 bg-white px-3 text-sm font-semibold text-marca-535 hover:bg-teal-50"
      >
        <RotateCcw size={15} aria-hidden />
        Reintentar
      </button>
    </div>
  );
}

/** Bloques grises mientras carga, con la misma grilla que el contenido final. */
export function ReportSkeleton({
  cards = 4,
}: {
  cards?: number;
}): ReactElement {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando reportes"
      className="aparece-si-tarda space-y-4 [animation-delay:200ms]"
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: cards }, (_, index) => (
          <div key={index} className={`${reportCardClass} h-[104px] p-4`}>
            <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
            <div className="mt-4 h-6 w-32 animate-pulse rounded bg-slate-100" />
            <div className="mt-3 h-3 w-20 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className={`${reportCardClass} h-64 animate-pulse`} />
    </div>
  );
}

/**
 * Sin ventas, los gráficos se ven igual, en cero (SISTEMA-201, pedido del
 * usuario): antes un cartel los tapaba y parecía que a la empresa le faltaban.
 */
export function ReportSinVentas({ title }: { title: string }): ReactElement {
  return (
    <p
      role="status"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-marca-908 bg-marca-970 px-4 py-3 text-sm text-slate-600"
    >
      <ChartNoAxesCombined
        size={16}
        aria-hidden
        className="shrink-0 text-marca-535"
      />
      <span className="font-semibold text-slate-800">{title}.</span>
      Los gráficos se van completando solos con cada venta.
    </p>
  );
}
