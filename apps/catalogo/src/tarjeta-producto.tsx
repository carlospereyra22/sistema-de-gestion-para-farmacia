import { Expand, Images, Minus, Plus } from "lucide-react";

import { conAviso } from "./lib/aviso";
import { FotoProducto } from "./foto-producto";
import { PildoraOferta, PrecioConOferta } from "./oferta-ui";
import { SemaforoStock } from "./semaforo-stock";
import type { ProductoCatalogo } from "./lib/api";

/**
 * Tarjeta de un producto (SISTEMA-107): la usan el catálogo con filtros y las
 * secciones de productos del diseño propio (SISTEMA-139). La clase
 * `tarjeta-catalogo` toma el estilo de tarjetas que elige la farmacia.
 */
export function Tarjeta({
  slug,
  producto,
  cantidad,
  pedible,
  onCantidad,
  onAmpliar,
}: {
  slug: string;
  producto: ProductoCatalogo;
  cantidad: number;
  /** Sin stock y la farmacia no deja pedirlo: se ve, no se agrega (SISTEMA-127). */
  pedible: boolean;
  onCantidad: (cantidad: number) => void;
  onAmpliar: () => void;
}) {
  // Ya pidió todo lo que hay (sin pedir sin stock, SISTEMA-127).
  const tope =
    producto.disponible != null &&
    cantidad > 0 &&
    cantidad >= producto.disponible;
  return (
    <li
      className={`tarjeta-catalogo group flex flex-col overflow-hidden rounded-2xl border bg-white transition-shadow hover:shadow-md ${
        cantidad ? "border-teal-400 ring-1 ring-teal-400" : "border-slate-200"
      }`}
    >
      <button
        type="button"
        aria-label={`Ver ${producto.name}`}
        onClick={onAmpliar}
        className="relative block cursor-zoom-in"
      >
        <FotoProducto
          slug={slug}
          productId={producto.id}
          name={producto.name}
          hasImage={producto.hasImage}
          version={producto.imageVersion}
          className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {producto.fotos?.length ? (
          <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 text-xs font-semibold tabular-nums text-slate-600 shadow ring-1 ring-slate-200">
            <Images size={13} aria-hidden /> {producto.fotos.length + 1}
          </span>
        ) : null}
        <span className="absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-white/90 text-slate-600 opacity-0 shadow ring-1 ring-slate-200 transition-opacity group-hover:opacity-100">
          <Expand size={15} aria-hidden />
        </span>
        <span className="absolute left-2 top-2 flex max-w-[calc(100%-3rem)] flex-col items-start gap-1">
          {producto.ofertas[0] ? (
            <PildoraOferta oferta={producto.ofertas[0]} chica />
          ) : null}
          {/* Sin el semáforo prendido: el cartel de siempre. */}
          {!producto.stock && !producto.inStock ? (
            <span className="rounded-full bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
              Sin stock
            </span>
          ) : tope ? (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">
              No hay más disponibles
            </span>
          ) : null}
          {producto.receta ? (
            <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[11px] font-semibold text-white">
              Bajo receta
            </span>
          ) : null}
        </span>
        {cantidad ? (
          <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-teal-600 text-xs font-bold text-white shadow">
            {cantidad}
          </span>
        ) : null}
      </button>
      <div className="flex flex-1 flex-col gap-1 border-t border-slate-100 p-3">
        {producto.brand ? (
          <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-teal-700">
            {producto.brand}
          </p>
        ) : null}
        <button
          type="button"
          onClick={onAmpliar}
          className="line-clamp-2 text-left text-sm font-medium leading-snug text-slate-800 hover:text-teal-800"
        >
          {producto.name}
        </button>
        {producto.presentation ? (
          <p className="truncate text-xs text-slate-500">
            {producto.presentation}
          </p>
        ) : null}
        {/* Semáforo de stock (SISTEMA-133): con su interruptor prendido,
            reemplaza el "Sin stock" de la foto. */}
        {producto.stock ? (
          <SemaforoStock nivel={producto.stock} conPalabraStock chico />
        ) : null}
        <div className="mt-auto pt-1">
          <PrecioConOferta
            priceMinor={producto.priceMinor}
            oferta={producto.ofertas[0]}
          />
        </div>
        {cantidad ? (
          <div className="flex h-10 items-center justify-between rounded-xl bg-teal-50 ring-1 ring-teal-200">
            <button
              type="button"
              aria-label={`Quitar uno de ${producto.name}`}
              onClick={() => onCantidad(cantidad - 1)}
              className="flex h-full w-10 items-center justify-center rounded-l-xl text-teal-800 active:bg-teal-100"
            >
              <Minus size={16} aria-hidden />
            </button>
            <span className="text-sm font-bold tabular-nums text-teal-900">
              {cantidad}
            </span>
            <button
              type="button"
              aria-label={`Agregar uno de ${producto.name}`}
              {...conAviso(tope ? "No hay más disponibles" : undefined)}
              disabled={!pedible || tope}
              onClick={() => onCantidad(cantidad + 1)}
              className="flex h-full w-10 items-center justify-center rounded-r-xl bg-teal-700 text-white active:bg-teal-800 disabled:bg-slate-300"
            >
              <Plus size={16} aria-hidden />
            </button>
          </div>
        ) : !pedible ? (
          <span className="inline-flex h-10 items-center justify-center rounded-xl bg-slate-100 text-sm font-semibold text-slate-500">
            Sin stock
          </span>
        ) : (
          <button
            type="button"
            aria-label={`Agregar ${producto.name} al carrito`}
            onClick={() => onCantidad(1)}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-teal-700 text-sm font-semibold text-white transition-colors hover:bg-teal-800 active:scale-[0.98]"
          >
            <Plus size={16} aria-hidden /> Agregar
          </button>
        )}
      </div>
    </li>
  );
}

export function TarjetaCargando() {
  return (
    <li className="tarjeta-catalogo flex animate-pulse flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="aspect-[4/3] w-full bg-slate-100" />
      <div className="flex flex-col gap-2 p-3">
        <div className="h-3 w-1/3 rounded bg-slate-100" />
        <div className="h-4 w-5/6 rounded bg-slate-100" />
        <div className="h-5 w-1/2 rounded bg-slate-100" />
        <div className="h-10 rounded-xl bg-slate-100" />
      </div>
    </li>
  );
}
