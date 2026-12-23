import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BadgePercent, Check, Plus } from "lucide-react";

import { conAviso } from "./lib/aviso";
import { FotoProducto } from "./foto-producto";
import {
  getProductosCatalogo,
  type OfertaDelProducto,
  type ProductoCatalogo,
} from "./lib/api";
import { pesos } from "./lib/carrito";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";

/** Una por fila: se reparten el alto de la pantalla. Siempre las 4 (SISTEMA-127, de DRO-29 de la droguería). */
const CUANTAS = 4;

/**
 * Columna de la derecha del catálogo (SISTEMA-124): algunos productos en oferta,
 * para agregarlos sin ir al apartado Ofertas. Sólo en pantallas muy anchas.
 */
export function OfertasDestacadas({
  slug,
  usuario,
  cantidadDe,
  pedible,
  onAgregar,
  onAmpliar,
}: {
  slug: string;
  /** Cambia al iniciar o cerrar sesión: los precios son del cliente. */
  usuario: string;
  cantidadDe: (id: string) => number;
  pedible: (producto: ProductoCatalogo) => boolean;
  onAgregar: (producto: ProductoCatalogo) => void;
  onAmpliar: (producto: ProductoCatalogo) => void;
}) {
  // Lo de la última vez, para que no desaparezca al cambiar de página.
  const clave = claveDeRecuerdo(slug, usuario, "destacadas");
  const [productos, setProductos] = useState<ProductoCatalogo[] | undefined>(
    () => recordado(clave),
  );

  useEffect(() => {
    let vigente = true;
    void getProductosCatalogo(slug, { soloOfertas: true, soloConStock: true })
      .then((datos) => {
        const primeras = datos.items.slice(0, CUANTAS);
        recordar(clave, primeras);
        if (vigente) setProductos(primeras);
      })
      // Si falla quedan las que se veían; sin ninguna, la columna no se dibuja.
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [slug, clave]);

  if (!productos?.length) return null;

  return (
    <section
      aria-labelledby="ofertas-destacadas"
      // Ocupa hasta abajo de la pantalla; las 4 filas se reparten el alto.
      // No se achica con productos en el carrito: la tarjeta de "Ver carrito"
      // pasa por encima (pedido del usuario, SISTEMA-124).
      // Alto: de top-20 (abajo del encabezado) hasta 1rem del borde de abajo al
      // bajar; antes sobraba espacio (SISTEMA-124). Es un mínimo: en una pantalla
      // muy baja crece lo necesario y nunca corta la cuarta oferta (SISTEMA-127, de DRO-29 de la droguería).
      className="flex min-h-[max(32rem,calc(100dvh-6rem))] flex-col overflow-hidden rounded-2xl border border-oferta-200 bg-white"
    >
      <header className="flex items-center gap-2.5 bg-gradient-to-r from-oferta-500 to-oferta-600 px-4 py-2.5 text-white">
        <BadgePercent size={20} aria-hidden />
        <h2 id="ofertas-destacadas" className="text-sm font-bold">
          Ofertas destacadas
        </h2>
      </header>
      {/* Una oferta por fila, todas del mismo alto (SISTEMA-124). Ninguna más chica
          que su contenido (SISTEMA-124: el nombre quedaba tapado por el precio).
          Siempre las 4 (SISTEMA-127, de DRO-29 de la droguería, pedido del usuario), con tarjetas compactas
          para que entren enteras. */}
      <ul className="grid flex-1 grid-rows-[repeat(4,minmax(min-content,1fr))] gap-1.5 p-1.5">
        {productos.map((producto) => {
          const cantidad = cantidadDe(producto.id);
          const oferta = producto.ofertas[0];
          return (
            <li
              key={producto.id}
              className={`flex gap-3 overflow-hidden rounded-xl border bg-white p-2 transition-shadow hover:shadow-md ${
                cantidad
                  ? "border-teal-400 ring-1 ring-teal-400"
                  : "border-slate-200"
              }`}
            >
              <button
                type="button"
                aria-label={`Ver ${producto.name}`}
                onClick={() => onAmpliar(producto)}
                className="w-20 shrink-0 self-stretch overflow-hidden rounded-lg border border-slate-100"
              >
                <FotoProducto
                  slug={slug}
                  productId={producto.id}
                  name={producto.name}
                  hasImage={producto.hasImage}
                  version={producto.imageVersion}
                  className="size-full min-h-20"
                  chica
                />
              </button>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                {oferta ? (
                  <span className="shrink-0 self-start rounded-md bg-oferta-100 px-1.5 py-0.5 text-[11px] font-bold leading-4 text-oferta-700">
                    {oferta.corta}
                  </span>
                ) : null}
                <button
                  type="button"
                  {...conAviso(producto.name)}
                  onClick={() => onAmpliar(producto)}
                  className="line-clamp-2 shrink-0 text-left text-[13px] font-medium leading-[18px] text-slate-800 hover:text-teal-800"
                >
                  {producto.name}
                </button>
                <div className="mt-auto shrink-0">
                  <PrecioDestacado
                    priceMinor={producto.priceMinor}
                    oferta={oferta}
                  />
                </div>
                <button
                  type="button"
                  aria-label={
                    cantidad
                      ? `${producto.name}: ${cantidad} en el carrito, agregar uno más`
                      : `Agregar ${producto.name} al carrito`
                  }
                  disabled={!pedible(producto)}
                  onClick={() => onAgregar(producto)}
                  className={`mt-1 flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold text-white transition-colors disabled:bg-slate-300 ${
                    cantidad ? "bg-teal-600" : "bg-teal-700 hover:bg-teal-800"
                  }`}
                >
                  {cantidad ? (
                    <>
                      <Check size={15} aria-hidden /> {cantidad} en el carrito
                    </>
                  ) : (
                    <>
                      <Plus size={15} aria-hidden /> Agregar
                    </>
                  )}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <Link
        to={`/${slug}/ofertas`}
        className="flex items-center justify-center gap-1.5 border-t border-slate-100 px-4 py-2 text-sm font-semibold text-oferta-700 hover:bg-oferta-50"
      >
        Ver todas las ofertas <ArrowRight size={16} aria-hidden />
      </Link>
    </section>
  );
}

/**
 * Precio de la tarjeta angosta:
 * - oferta desde 1 unidad: precio de lista tachado y el de la oferta;
 * - oferta por cantidad: el precio de lista y "Llevando N, cada uno:" con el
 *   precio de cada unidad en grande;
 * - sin oferta: sólo el precio.
 */
function PrecioDestacado({
  priceMinor,
  oferta,
}: {
  priceMinor: string | null;
  oferta: OfertaDelProducto | undefined;
}) {
  if (priceMinor === null) return null;
  if (oferta?.precioOfertaMinor)
    return (
      <div className="leading-tight">
        <p className="text-xs text-slate-400 line-through">
          {pesos(priceMinor)}
        </p>
        <p className="text-lg font-bold tabular-nums text-oferta-700">
          {pesos(oferta.precioOfertaMinor)}
        </p>
      </div>
    );
  if (oferta?.porCantidad)
    return (
      <div className="leading-tight">
        <p className="text-xs tabular-nums text-slate-500">
          {pesos(priceMinor)} c/u
        </p>
        <p className="text-[11px] font-semibold text-oferta-700">
          Llevando {oferta.porCantidad.cantidad}, cada uno:
        </p>
        <p className="text-lg font-bold tabular-nums text-oferta-700">
          {pesos(oferta.porCantidad.precioUnitarioMinor)}
        </p>
      </div>
    );
  return (
    <div className="leading-tight">
      <p className="text-lg font-bold tabular-nums text-slate-900">
        {pesos(priceMinor)}
      </p>
    </div>
  );
}
