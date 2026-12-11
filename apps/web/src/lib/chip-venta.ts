// Chips de la tarjeta del producto elegido en Ventas (SISTEMA-137, pedido del
// usuario: "esta parte se tiene que ver ultra pulida"). Todas con el mismo
// alto, borde, radio y letra; cambia sólo el color según lo que hacen:
// información (prospecto, relacionados), acción (vender suelto, abrir) u
// oferta. La letra va en un span de adentro (`button { font: inherit }`).

const base =
  "inline-flex h-6 shrink-0 items-center gap-1 rounded-md border px-1.5 align-middle transition-colors";

/** Consultar algo del producto: neutro. */
export const chipInfo = `${base} border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800 [&>svg]:text-slate-400`;

/** Hacer algo con el producto (vender suelto, abrir): color de la farmacia. */
export const chipAccion = `${base} border-teal-200 bg-teal-50 text-teal-800 hover:border-teal-300 hover:bg-teal-100 [&>svg]:text-teal-600`;

/** Ofertas del producto. */
export const chipOferta = `${base} border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100`;

/** La letra de cualquier chip. */
export const chipTexto = "whitespace-nowrap text-xs font-medium leading-none";
