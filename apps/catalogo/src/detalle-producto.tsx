import { conMedicamentos, palabra } from "./lib/palabras";
import { useEffect } from "react";
import { Minus, Plus, Sparkles, X } from "lucide-react";

import { GaleriaProducto } from "./galeria-producto";
import { conAviso } from "./lib/aviso";
import { PildoraOferta, PrecioConOferta } from "./oferta-ui";
import { SemaforoStock } from "./semaforo-stock";
import type { Cotizacion, ProductoCatalogo } from "./lib/api";
import { pesos } from "./lib/carrito";

/** Datos de la ficha que se muestran, sólo los cargados (SISTEMA-127). */
function datosDeLaFicha(producto: ProductoCatalogo) {
  const f = producto.ficha;
  return (
    [
      // Sin medicamentos, el laboratorio es la marca: no se repite.
      ["Marca", conMedicamentos() || !f?.laboratorio ? f?.marca : null],
      ["Presentación", producto.presentation],
      [palabra("Laboratorio"), f?.laboratorio],
      ["Categoría", f?.categoria],
      ["Talle", f?.talle],
      ["Color", f?.color],
      ["Concentración", f?.concentracion],
      ["Forma farmacéutica", f?.forma],
      ["Principio activo", f?.droga],
      ["Código de barras", f?.codigo],
      ["Código", f?.codigoInterno],
    ] as const
  ).flatMap(([etiqueta, valor]) =>
    valor?.trim() ? [{ etiqueta, valor: valor.trim() }] : [],
  );
}

/**
 * Producto ampliado al tocar su foto (SISTEMA-107). En el celular sube desde
 * abajo; en la compu se abre centrado. Se cierra con la X, tocando afuera o Esc.
 * Desde SISTEMA-127, con el formato de la ficha de la gestión: el nombre
 * arriba, la foto a la izquierda y, a la derecha, el precio destacado con el
 * stock, los datos en dos columnas, las ofertas y el botón del carrito.
 */
export function DetalleProducto({
  slug,
  producto,
  cotizacion,
  cantidad,
  pedible = true,
  onCantidad,
  onCerrar,
}: {
  slug: string;
  producto: ProductoCatalogo;
  cotizacion: Cotizacion | null;
  cantidad: number;
  /** Sin stock y la farmacia no deja pedirlo (SISTEMA-127). */
  pedible?: boolean;
  onCantidad: (cantidad: number) => void;
  onCerrar: () => void;
}) {
  const enCarrito = cotizacion?.items.find((i) => i.productId === producto.id);
  const tope =
    producto.disponible != null &&
    cantidad > 0 &&
    cantidad >= producto.disponible;
  const sugerencia = cotizacion?.sugerencias.find((s) =>
    s.productIds.includes(producto.id),
  );
  const datos = datosDeLaFicha(producto);
  // El número exacto sólo cuando importa: si no se puede pedir sin stock.
  const stock = !producto.inStock
    ? "Sin stock"
    : producto.disponible != null
      ? `${producto.disponible} disponible${producto.disponible === 1 ? "" : "s"}`
      : "Hay stock";
  useEffect(() => {
    const tecla = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Esc cierra sólo la ficha, no el carrito lateral de atrás (SISTEMA-133).
      event.stopPropagation();
      onCerrar();
    };
    document.addEventListener("keydown", tecla, true);
    // Mientras está abierto, la página de atrás no se mueve.
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla, true);
      document.body.style.overflow = antes;
    };
  }, [onCerrar]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={producto.name}
      // Sin desenfoque, sombra grande, degradados ni fundidos (SISTEMA-189): la
      // primera vez el navegador prepara cada efecto y la apertura se trababa. En
      // el celular tampoco se recortan las esquinas: las redondea la cabecera.
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 sm:items-center sm:p-6"
      onClick={onCerrar}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="ficha-producto pie-seguro flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-white sm:max-w-4xl sm:overflow-hidden lg:max-w-5xl sm:rounded-3xl"
      >
        {/* En el celular (SISTEMA-133): la manija de la hoja y el nombre a la
            izquierda con todo el ancho; en la compu, centrado. */}
        <header className="relative grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-t-3xl border-b border-teal-100 bg-teal-50 px-4 pb-3 pt-4 sm:rounded-none sm:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] sm:py-3.5">
          <span
            aria-hidden
            className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-slate-300 sm:hidden"
          />
          <span aria-hidden className="hidden sm:block" />
          <h2 className="break-words text-left text-base font-semibold leading-snug text-slate-900 sm:text-center sm:text-lg">
            {producto.name}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="flex size-10 items-center justify-center rounded-full text-slate-500 hover:bg-white hover:text-slate-900"
          >
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:grid sm:grid-cols-2 sm:grid-rows-[minmax(0,1fr)] sm:overflow-hidden lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="relative shrink-0 border-b border-slate-100 sm:border-b-0 sm:border-r">
            <GaleriaProducto
              slug={slug}
              producto={producto}
              className={`w-full sm:aspect-square sm:h-full sm:max-h-none ${
                // Sin foto, en el celular el lugar vacío es más bajo (SISTEMA-133).
                producto.hasImage
                  ? "aspect-square max-h-[40dvh]"
                  : "aspect-[2/1] max-h-[24dvh]"
              }`}
            />
            {producto.ofertas[0] ? (
              <span className="absolute left-3 top-3">
                <PildoraOferta oferta={producto.ofertas[0]} />
              </span>
            ) : null}
          </div>
          <div className="flex flex-col gap-4 p-5 sm:overflow-y-auto sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Precio
                </p>
                <PrecioConOferta
                  priceMinor={producto.priceMinor}
                  oferta={producto.ofertas[0]}
                  grande
                />
              </div>
              {producto.stock ? (
                // Con el semáforo prendido, el nivel, nunca las
                // unidades (SISTEMA-133).
                <span className="rounded-full bg-white px-3 py-1 text-sm font-medium text-slate-700">
                  <SemaforoStock nivel={producto.stock} conPalabraStock chico />
                </span>
              ) : (
                <span
                  className={`rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${
                    producto.inStock
                      ? "bg-white text-slate-700"
                      : "bg-slate-900/75 text-white"
                  }`}
                >
                  {stock}
                </span>
              )}
            </div>
            {producto.receta ? (
              <p className="-mt-1 rounded-lg bg-sky-50 px-3 py-2 text-sm font-medium text-sky-800">
                Venta bajo receta: lo podés pedir y presentás la receta al
                retirarlo o recibirlo.
              </p>
            ) : null}
            {!producto.inStock ? (
              <p className="-mt-1 text-sm text-amber-700">
                {pedible
                  ? "Sin stock por ahora: si lo pedís, el local te confirma si lo consigue."
                  : "Sin stock por ahora: todavía no se puede pedir."}
              </p>
            ) : null}
            {datos.length ? (
              <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
                {datos.map((dato) => (
                  <div
                    key={dato.etiqueta}
                    className={
                      dato.valor.length > 26 ? "col-span-2" : undefined
                    }
                  >
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {dato.etiqueta}
                    </dt>
                    <dd className="break-words text-sm font-medium text-slate-800">
                      {dato.valor}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {producto.ofertas.length ? (
              <div className="flex flex-col gap-2.5 rounded-2xl border border-oferta-100 bg-oferta-50/70 p-3">
                {producto.ofertas.map((oferta) => (
                  <div
                    key={oferta.id}
                    className="flex flex-col items-start gap-1"
                  >
                    <PildoraOferta oferta={oferta} />
                    {oferta.detalle.map((linea) => (
                      <p key={linea} className="text-sm text-slate-700">
                        {linea}
                      </p>
                    ))}
                  </div>
                ))}
                {sugerencia ? (
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-oferta-700">
                    <Sparkles size={15} aria-hidden /> {sugerencia.mensaje}
                  </p>
                ) : null}
              </div>
            ) : null}
            {enCarrito && enCarrito.discountMinor !== "0" ? (
              <p className="text-sm font-medium text-emerald-700">
                Con {enCarrito.quantity} en el carrito ahorrás{" "}
                {pesos(enCarrito.discountMinor)}
              </p>
            ) : null}
            {producto.descripcion ? (
              <section aria-label="Descripción">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Descripción
                </h3>
                <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">
                  {producto.descripcion}
                </p>
              </section>
            ) : null}
            {/* El carrito, siempre al pie de la columna de datos: queda fijo
                abajo mientras se leen (SISTEMA-133), también en la compu,
                donde una descripción larga lo empujaba (SISTEMA-204). */}
            <div className="sticky bottom-0 -mx-5 -mb-5 mt-auto border-t border-slate-100 bg-white px-5 py-3 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:border-0 sm:px-6 sm:pb-6 sm:pt-2">
              {cantidad ? (
                <div className="flex h-12 items-center justify-between rounded-xl bg-teal-50 ring-1 ring-teal-200">
                  <button
                    type="button"
                    aria-label={`Quitar uno de ${producto.name}`}
                    onClick={() => onCantidad(cantidad - 1)}
                    className="flex h-full w-14 items-center justify-center rounded-l-xl text-teal-800 active:bg-teal-100"
                  >
                    <Minus size={18} aria-hidden />
                  </button>
                  <span className="text-base font-bold tabular-nums text-teal-900">
                    {tope
                      ? `${cantidad} · no hay más disponibles`
                      : `${cantidad} en el carrito`}
                  </span>
                  <button
                    type="button"
                    aria-label={`Agregar uno de ${producto.name}`}
                    {...conAviso(tope ? "No hay más disponibles" : undefined)}
                    disabled={!pedible || tope}
                    onClick={() => onCantidad(cantidad + 1)}
                    className="flex h-full w-14 items-center justify-center rounded-r-xl bg-teal-700 text-white active:bg-teal-800 disabled:bg-slate-300"
                  >
                    <Plus size={18} aria-hidden />
                  </button>
                </div>
              ) : !pedible ? (
                <span className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-slate-100 text-[15px] font-semibold text-slate-500">
                  Sin stock
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onCantidad(1)}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-[15px] font-semibold text-white hover:bg-teal-800"
                >
                  <Plus size={18} aria-hidden /> Agregar al carrito
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
