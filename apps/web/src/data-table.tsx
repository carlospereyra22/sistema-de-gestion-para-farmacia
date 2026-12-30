import type { ReactNode } from "react";
import { ReportHelp } from "./report-states";

// Estilo único de tablas del sistema. Productos es el modelo; el resto de las
// tablas se pasa a este componente de a poco.
// Escala: 14 px para el dato principal, 12 px para lo secundario y encabezados.
// Con large: 16 px y 14 px, para las pantallas que ya se agrandaron.

type Align = "left" | "right" | "center";

const alignClass: Record<Align, string> = {
  left: "text-left",
  right: "text-right",
  center: "text-center",
};

export type DataTableColumn = {
  label: ReactNode;
  align?: Align;
  className?: string;
  // Explicación de la columna con el mismo ícono y globo de ayuda de Reportes.
  hint?: { title: string; text: string };
};

export function DataTable({
  label,
  columns,
  minWidthClass = "",
  large = false,
  maxHeightClass = "",
  footer,
  busy = false,
  atenuar = true,
  llena = false,
  children,
}: {
  label: string;
  columns: DataTableColumn[];
  // Clase de Tailwind con el ancho mínimo antes de desplazar, por ejemplo "min-w-235".
  minWidthClass?: string;
  large?: boolean;
  /**
   * Alto máximo (clase de Tailwind, por ejemplo "max-h-96"): con muchos
   * renglones la tabla se desplaza adentro y el encabezado queda fijo (SISTEMA-124).
   */
  maxHeightClass?: string;
  footer?: ReactNode;
  /** Llega otra página del servidor: las filas actuales se atenúan (SISTEMA-177). */
  busy?: boolean;
  /** Mantener la opacidad al actualizar datos en segundo plano. */
  atenuar?: boolean;
  /** Ocupa el alto que le queda en su columna, con el pie abajo de todo. */
  llena?: boolean;
  children: ReactNode;
}) {
  return (
    // @container: las columnas pueden acomodarse al lugar que le queda a la
    // tabla (con el menú abierto o cerrado), no al ancho de la ventana
    // (SISTEMA-182).
    <section
      className={`@container overflow-hidden rounded-xl border border-slate-200 bg-white ${llena ? "flex shrink-0 grow flex-col" : ""}`}
    >
      {/* Sin overscroll-contain (SISTEMA-188): el alto máximo puede no aplicar en
          una pantalla ancha, y entonces la tabla se quedaba con la ruedita del
          mouse y la página no bajaba. */}
      <div
        // Con desplazamiento propio: al volver a la pantalla sigue donde estaba.
        data-posicion={maxHeightClass ? `tabla:${label}` : undefined}
        className={`${maxHeightClass ? `overflow-auto ${maxHeightClass}` : "overflow-x-auto"} ${llena ? "shrink-0 grow" : ""}`}
      >
        <table
          aria-label={label}
          aria-busy={busy || undefined}
          className={`w-full ${large ? "text-base" : "text-sm"} text-slate-700 ${minWidthClass}`}
        >
          <thead
            className={`${maxHeightClass ? "sticky top-0 z-10 " : ""}border-b border-slate-200 bg-niebla-973 ${large ? "text-sm" : "text-xs"} font-semibold uppercase tracking-wide text-slate-500`}
          >
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  className={`whitespace-nowrap px-4 py-3 ${alignClass[column.align ?? "left"]} ${column.className ?? ""}`}
                >
                  {column.label}
                  {column.hint ? (
                    // El encabezado va en mayúsculas; el globo, en texto normal.
                    <span className="ml-1 inline-flex align-middle normal-case tracking-normal whitespace-normal">
                      {/* Fijo a la ventana: la tabla desplaza y no debe recortarlo
                          ni agrandarse por él. */}
                      <ReportHelp {...column.hint} floating />
                    </span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            className={`divide-y divide-slate-100 ${atenuar ? "transition-opacity" : ""} ${atenuar && busy ? "opacity-50" : ""}`}
          >
            {children}
          </tbody>
        </table>
      </div>
      {footer}
    </section>
  );
}

// Con onToggle, tocar cualquier parte de la fila despliega su detalle, salvo
// botones, enlaces, campos y celdas marcadas con ignoreRowClick.
export function DataTableRow({
  onToggle,
  children,
}: {
  onToggle?: () => void;
  children: ReactNode;
}) {
  return (
    <tr
      className={`hover:bg-slate-50 ${onToggle ? "cursor-pointer" : ""}`}
      onClick={
        onToggle
          ? (event) => {
              const target = event.target as Element;
              if (
                target.closest(
                  "button, a, input, select, textarea, label, [data-row-ignore]",
                ) ||
                window.getSelection()?.toString()
              )
                return;
              onToggle();
            }
          : undefined
      }
    >
      {children}
    </tr>
  );
}

export function DataTableCell({
  align = "left",
  numeric = false,
  className = "",
  ignoreRowClick = false,
  children,
}: {
  align?: Align;
  // Números con ancho parejo para que las columnas se lean alineadas.
  numeric?: boolean;
  className?: string;
  ignoreRowClick?: boolean;
  children: ReactNode;
}) {
  return (
    <td
      data-row-ignore={ignoreRowClick || undefined}
      className={`px-4 py-3 align-middle ${alignClass[align]} ${numeric ? "whitespace-nowrap tabular-nums" : ""} ${className}`}
    >
      {children}
    </td>
  );
}

// Dato principal con una línea secundaria opcional debajo.
export function CellText({
  primary,
  secondary,
  large = false,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
  large?: boolean;
}) {
  return (
    <>
      <span
        className={`block ${large ? "font-semibold" : "font-medium"} text-slate-800`}
      >
        {primary}
      </span>
      {secondary ? (
        <span
          className={`mt-0.5 block ${large ? "text-sm" : "text-xs"} text-slate-500`}
        >
          {secondary}
        </span>
      ) : null}
    </>
  );
}

export type StatusTone = "ok" | "warning" | "info" | "danger" | "muted";

const statusDot: Record<StatusTone, string> = {
  ok: "bg-emerald-500",
  warning: "bg-amber-500",
  // En curso: ya resuelto, falta terminarlo (SISTEMA-119).
  info: "bg-sky-500",
  danger: "bg-rose-500",
  muted: "bg-slate-400",
};

export function StatusLabel({
  tone,
  large = false,
  children,
}: {
  tone: StatusTone;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap ${large ? "text-sm" : "text-xs"} font-medium text-slate-600`}
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${statusDot[tone]}`}
      />
      {children}
    </span>
  );
}

// Fila que se despliega debajo de otra con información de detalle.
export function DataTableDetailRow({
  id,
  colSpan,
  sangria = "pl-24",
  children,
}: {
  id: string;
  colSpan: number;
  /** Margen izquierdo (clases): hasta dónde empieza el nombre de la fila. */
  sangria?: string;
  children: ReactNode;
}) {
  return (
    <tr id={id} className="bg-slate-50/80">
      <td colSpan={colSpan} className={`py-2 pr-4 ${sangria}`}>
        {children}
      </td>
    </tr>
  );
}

const actionTone = {
  edit: "bg-teal-50 text-teal-700 hover:bg-teal-100",
  neutral: "bg-slate-100 text-slate-600 hover:bg-slate-200",
  danger: "bg-rose-50 text-rose-500 hover:bg-rose-100",
} as const;

// Botón de ícono para la columna Acciones, con el mismo estilo que
// Categorías y laboratorios. label va al lector de pantalla y al tooltip.
export function RowIconAction({
  label,
  title,
  tone,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  title: string;
  tone: keyof typeof actionTone;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={onClick}
      data-signo={tone === "edit" ? "editar" : undefined}
      className={`rounded-lg p-2 transition-colors disabled:opacity-40 ${actionTone[tone]}`}
    >
      {children}
    </button>
  );
}

/**
 * Las filas grises de la primera carga (SISTEMA-194): guardan el lugar sin
 * decir nada. Un «Cargando…» o un «No hay…» que dura un instante se ve como
 * un titileo. Sólo se usan cuando todavía no hubo ningún dato: después, lo
 * último que se vio queda hasta que llega lo nuevo.
 */
export function DataTableEsperando({
  filas,
  columnas,
  alto = "h-[73px]",
  conFoto = false,
}: {
  filas: number;
  columnas: number;
  /** El alto de una fila real (clase de Tailwind). */
  alto?: string;
  /** La primera columna es una foto. */
  conFoto?: boolean;
}) {
  return (
    <>
      {Array.from({ length: filas }, (_, fila) => (
        <tr key={fila} className={alto} aria-hidden>
          {Array.from({ length: columnas }, (_, columna) => (
            <td key={columna} className="px-4">
              <div
                className={
                  conFoto && columna === 0
                    ? "size-12 rounded-xl bg-slate-100"
                    : "h-3 max-w-40 rounded bg-slate-100"
                }
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function DataTableEmpty({
  colSpan,
  children,
}: {
  colSpan: number;
  children: ReactNode;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-slate-500">
        {children}
      </td>
    </tr>
  );
}
