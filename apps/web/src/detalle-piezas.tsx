import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

import { TAPADA, TaparDetalle, useVentanaQueSeTapa } from "./lib/tapar-detalle";

/**
 * Molde de las ventanas de detalle (SISTEMA-211): el de una venta del
 * historial y el de un pedido del catálogo online. Encabezado con ícono y
 * estado, los datos arriba, los productos con su total y las acciones al pie.
 */
export function VentanaDeDetalle({
  icono,
  titulo,
  marcas,
  subtitulo,
  pie,
  onClose,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  /** Estado al lado del título, con `Marca`. */
  marcas?: ReactNode;
  subtitulo?: ReactNode;
  pie?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const { tapada, tapar } = useVentanaQueSeTapa(dialog);
  useEffect(() => {
    const element = dialog.current;
    return () => element?.close();
  }, []);
  return (
    <TaparDetalle.Provider value={tapar}>
      <dialog
        ref={dialog}
        tabIndex={-1}
        aria-labelledby={`${id}-titulo`}
        onCancel={(event) => {
          // El Esc de una ventana abierta encima (la nota de crédito) llega hasta
          // acá por React: cerraba las dos.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          onClose();
        }}
        className={`m-auto max-h-[92dvh] w-[min(1080px,calc(100%-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl outline-none open:flex open:flex-col ${tapada ? TAPADA : "backdrop:bg-velo/40"}`}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535"
            >
              {icono}
            </span>
            <div className="min-w-0">
              <h2
                id={`${id}-titulo`}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-semibold text-slate-900"
              >
                {titulo}
                {marcas}
              </h2>
              {subtitulo ? (
                <p className="mt-0.5 text-sm text-slate-500">{subtitulo}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-600"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {children}
        </div>
        {pie ? (
          <footer className="shrink-0 border-t border-slate-100 px-5 py-3">
            {pie}
          </footer>
        ) : null}
      </dialog>
    </TaparDetalle.Provider>
  );
}

const TONOS_DE_MARCA = {
  verde: "bg-emerald-50 text-emerald-700",
  ambar: "bg-amber-50 text-amber-700",
  rojo: "bg-rose-50 text-rose-700",
  gris: "bg-slate-100 text-slate-600",
};

export function Marca({
  tono,
  children,
}: {
  tono: keyof typeof TONOS_DE_MARCA;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${TONOS_DE_MARCA[tono]}`}
    >
      {children}
    </span>
  );
}

/** Las tarjetas de arriba: tres en una fila, una abajo de otra en el celular. */
export function Datos({ children }: { children: ReactNode }) {
  return <dl className="grid gap-3 sm:grid-cols-3">{children}</dl>;
}

export function Dato({
  icono,
  titulo,
  detalle,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  detalle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535"
      >
        {icono}
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-[11px] text-slate-500">{titulo}</dt>
        <dd className="break-words text-sm font-semibold text-slate-800">
          {children}
        </dd>
        {detalle ? (
          <dd className="text-xs text-slate-500 tabular-nums">{detalle}</dd>
        ) : null}
      </div>
    </div>
  );
}

const TONOS_DE_AVISO = {
  atencion: "border-amber-200 bg-amber-50 text-amber-900",
  bien: "border-emerald-100 bg-emerald-50 text-emerald-800",
  mal: "border-rose-100 bg-rose-50 text-rose-800",
  marca: "border-marca-908 bg-marca-970 text-marca-535",
  neutro: "border-slate-200 bg-slate-50 text-slate-600",
};
export type TonoDeAviso = keyof typeof TONOS_DE_AVISO;

export function AvisoDeDetalle({
  tono,
  icono,
  accion,
  role,
  children,
}: {
  tono: TonoDeAviso;
  icono?: ReactNode;
  accion?: ReactNode;
  role?: "status" | "alert";
  children: ReactNode;
}) {
  return (
    <div
      role={role}
      className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm ${TONOS_DE_AVISO[tono]}`}
    >
      {icono ? <span className="shrink-0">{icono}</span> : null}
      <div className="min-w-0 flex-1 basis-40">{children}</div>
      {accion}
    </div>
  );
}

const COLUMNAS =
  "grid grid-cols-[minmax(0,1fr)_2.5rem_7rem] items-center gap-3 px-4 sm:grid-cols-[minmax(0,1fr)_3.5rem_7rem_9rem] lg:grid-cols-[minmax(0,1fr)_6rem_9rem_11rem]";

/** Productos con su total al pie. Los renglones van con `RenglonDeDetalle`. */
export function ProductosDeDetalle({
  label,
  renglones,
  unidades,
  totales,
  children,
}: {
  label: string;
  renglones: number;
  unidades: number;
  /** `FilaTotal` y `TotalFinal`. */
  totales: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="overflow-hidden rounded-xl border border-slate-200"
    >
      <div
        aria-hidden
        className={`${COLUMNAS} border-b border-slate-100 bg-slate-50 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500`}
      >
        <span>Producto</span>
        <span className="text-center">Cant.</span>
        <span className="hidden text-right sm:block">Precio</span>
        <span className="text-right">Importe</span>
      </div>
      {/* La lista tiene su scroll: con muchos productos el total sigue a la
          vista. */}
      <ul className="max-h-[max(9rem,36dvh)] divide-y divide-slate-100 overflow-y-auto">
        {children}
      </ul>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-xs text-slate-500">
          {renglones} {renglones === 1 ? "renglón" : "renglones"} · {unidades}{" "}
          {unidades === 1 ? "unidad" : "unidades"}
        </p>
        <dl className="ml-auto grid min-w-56 gap-1 text-sm tabular-nums">
          {totales}
        </dl>
      </div>
    </section>
  );
}

export function RenglonDeDetalle({
  nombre,
  debajo,
  cantidad,
  unitario,
  importe,
  antes,
  ahorro,
}: {
  nombre: string;
  /** Segunda línea: el código, la oferta o un aviso. */
  debajo?: ReactNode;
  cantidad: number;
  unitario: string;
  importe: string;
  /** Importe sin descuento, tachado. */
  antes?: string;
  /** Ícono con el detalle del descuento. */
  ahorro?: ReactNode;
}) {
  return (
    <li className={`${COLUMNAS} py-2.5 text-sm`}>
      <span className="min-w-0">
        <span
          className="block truncate font-medium text-slate-800"
          title={nombre}
        >
          {nombre}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
          {debajo}
          <span className="tabular-nums sm:hidden">{unitario} c/u</span>
        </span>
      </span>
      <span className="text-center tabular-nums">{cantidad}</span>
      <span className="hidden text-right text-slate-500 tabular-nums sm:block">
        {unitario}
      </span>
      <span className="text-right tabular-nums">
        <span className="flex items-center justify-end gap-1 font-semibold text-slate-900">
          {ahorro}
          {importe}
        </span>
        {antes ? (
          <span className="block text-xs text-slate-400 line-through">
            {antes}
          </span>
        ) : null}
      </span>
    </li>
  );
}

export function FilaTotal({
  que,
  ahorro = false,
  info,
  children,
}: {
  que: string;
  ahorro?: boolean;
  info?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex justify-between gap-6 ${ahorro ? "text-rose-700" : "text-slate-600"}`}
    >
      <dt className="flex items-center gap-1">
        {que}
        {info}
      </dt>
      <dd className={ahorro ? "font-semibold" : ""}>{children}</dd>
    </div>
  );
}

export function TotalFinal({
  vigente = true,
  titulo = "Total",
  children,
}: {
  titulo?: string;
  /** Anulado o cancelado: el total queda tachado. */
  vigente?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <dt className="font-semibold text-slate-700">{titulo}</dt>
      <dd
        className={`text-2xl font-bold tracking-tight ${vigente ? "text-marca-535" : "text-slate-400 line-through"}`}
      >
        {children}
      </dd>
    </div>
  );
}
