import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Gift,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";

import { BarraMinimo } from "./barra-minimo";
import type { ContextoCatalogo } from "./catalogo";
import { FotoConFicha } from "./foto-con-ficha";
import { textoPuntos } from "./lib/puntos";
import {
  avanceAlMinimo,
  cambiarCantidad,
  pesos,
  totalEstimado,
  unidadesEnCarrito,
} from "./lib/carrito";

/**
 * Carrito lateral (SISTEMA-124, pedido del usuario con Farmacity de referencia):
 * se abre desde la barra "Ver carrito" sin salir del catálogo, para revisar
 * y cambiar cantidades. Confirmar el pedido sigue en la página del carrito
 * (el botón Carrito de arriba lleva directo ahí).
 */
export function CarritoLateral({
  contexto,
  onCerrar,
}: {
  contexto: ContextoCatalogo;
  onCerrar: () => void;
}) {
  const { slug, portada, carrito, setCarrito, cotizacion } = contexto;
  const cerrar = useRef<HTMLButtonElement>(null);
  const [vaciando, setVaciando] = useState(false);

  // Escape cierra; el fondo no se desplaza mientras está abierto.
  useEffect(() => {
    // Sin el anillo negro del navegador al abrir tocando (SISTEMA-133); con el
    // teclado se sigue viendo el foco.
    const sinAnillo: FocusOptions & { focusVisible?: boolean } = {
      focusVisible: false,
    };
    cerrar.current?.focus(sinAnillo);
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    const desborde = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", tecla);
    return () => {
      document.body.style.overflow = desborde;
      document.removeEventListener("keydown", tecla);
    };
  }, [onCerrar]);

  const unidades = unidadesEnCarrito(carrito);
  const total = cotizacion?.totalMinor ?? totalEstimado(carrito);
  const ahorro = BigInt(cotizacion?.ahorroMinor ?? "0");
  const subtotal = total !== null ? (BigInt(total) + ahorro).toString() : null;
  const deRenglon = (productId: string) =>
    cotizacion?.items.find((item) => item.productId === productId);
  // Si el mínimo es sólo para el envío, todavía no se sabe cómo lo recibe:
  // se informa pero no se frena (SISTEMA-125).
  const soloEnvio = portada.minimumOrderScope === "DELIVERY";
  const faltaMinimo =
    !soloEnvio &&
    avanceAlMinimo(total, portada.minimumOrderMinor)?.alcanzado === false;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Cerrar el carrito"
        tabIndex={-1}
        onClick={onCerrar}
        className="velo-carrito absolute inset-0 cursor-default bg-slate-900/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-carrito-lateral"
        className="carrito-lateral pie-seguro relative flex h-full w-full max-w-md flex-col bg-slate-100 shadow-2xl"
      >
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <h2
            id="titulo-carrito-lateral"
            className="text-lg font-bold text-slate-900"
          >
            Mi carrito
          </h2>
          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-200">
            {unidades === 1 ? "1 unidad" : `${unidades} unidades`}
          </span>
          <button
            ref={cerrar}
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="ml-auto rounded-xl p-2 text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <X size={20} aria-hidden />
          </button>
        </header>

        {carrito.length ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain p-3">
            <ul className="flex flex-col gap-2">
              {carrito.map((r) => {
                const renglon = deRenglon(r.productId);
                const conDescuento =
                  renglon !== undefined && renglon.discountMinor !== "0";
                return (
                  <li
                    key={r.productId}
                    className="flex gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/70"
                  >
                    <FotoConFicha
                      contexto={contexto}
                      productId={r.productId}
                      name={r.name}
                      hasImage={r.hasImage}
                      version={r.imageVersion}
                      className="size-16 shrink-0 overflow-hidden rounded-xl border border-slate-100"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <p className="line-clamp-2 text-sm font-medium leading-snug text-slate-800">
                        {r.name}
                      </p>
                      {renglon?.labels.length ? (
                        <p className="flex flex-wrap gap-1">
                          {renglon.labels.map((label) => (
                            <span
                              key={label}
                              className="rounded-md bg-oferta-600 px-1.5 py-0.5 text-[11px] font-bold text-white"
                            >
                              {label}
                            </span>
                          ))}
                        </p>
                      ) : null}
                      <div className="mt-auto flex items-end justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Quitar ${r.name} del carrito`}
                            onClick={() =>
                              setCarrito(
                                cambiarCantidad(carrito, r.productId, 0),
                              )
                            }
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <Trash2 size={16} aria-hidden />
                          </button>
                          <div className="flex h-8 items-center rounded-lg border border-slate-200">
                            <button
                              type="button"
                              aria-label={`Quitar uno de ${r.name}`}
                              onClick={() =>
                                setCarrito(
                                  cambiarCantidad(
                                    carrito,
                                    r.productId,
                                    r.quantity - 1,
                                  ),
                                )
                              }
                              className="flex h-full w-8 items-center justify-center text-slate-600 hover:bg-slate-50"
                            >
                              <Minus size={14} aria-hidden />
                            </button>
                            <span className="min-w-7 text-center text-sm font-semibold tabular-nums">
                              {r.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Agregar uno de ${r.name}`}
                              onClick={() =>
                                setCarrito(
                                  cambiarCantidad(
                                    carrito,
                                    r.productId,
                                    r.quantity + 1,
                                  ),
                                )
                              }
                              className="flex h-full w-8 items-center justify-center text-slate-600 hover:bg-slate-50"
                            >
                              <Plus size={14} aria-hidden />
                            </button>
                          </div>
                        </div>
                        <p className="text-right tabular-nums leading-tight">
                          {conDescuento ? (
                            <span className="block text-xs text-slate-400 line-through">
                              {pesos(
                                BigInt(renglon.totalMinor) +
                                  BigInt(renglon.discountMinor),
                              )}
                            </span>
                          ) : null}
                          <span className="text-base font-bold text-slate-900">
                            {renglon
                              ? pesos(renglon.totalMinor)
                              : r.priceMinor !== null
                                ? pesos(
                                    BigInt(r.priceMinor) * BigInt(r.quantity),
                                  )
                                : ""}
                          </span>
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex justify-end px-1 pt-1">
              {vaciando ? (
                <span className="flex items-center gap-3 text-sm">
                  <span className="text-slate-600">¿Vaciás el carrito?</span>
                  <button
                    type="button"
                    onClick={() => setVaciando(false)}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={() => setCarrito([])}
                    className="font-semibold text-rose-700 hover:text-rose-800"
                  >
                    Sí, vaciar
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setVaciando(true)}
                  className="text-sm font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900"
                >
                  Vaciar carrito
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-teal-700 ring-1 ring-slate-200">
              <ShoppingBag size={26} aria-hidden />
            </span>
            <p className="font-semibold text-slate-800">
              Tu carrito está vacío
            </p>
            <button
              type="button"
              onClick={onCerrar}
              className="text-sm font-medium text-teal-700 hover:underline"
            >
              Seguir comprando
            </button>
          </div>
        )}

        {carrito.length ? (
          <footer className="flex flex-col gap-3 border-t border-slate-200 bg-white px-5 py-4">
            <BarraMinimo
              totalMinor={total}
              minimoMinor={portada.minimumOrderMinor}
              soloEnvio={soloEnvio}
            />
            <dl className="flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">
                  {subtotal !== null ? pesos(subtotal) : "—"}
                </dd>
              </div>
              {ahorro > 0n ? (
                <div className="flex justify-between font-medium text-emerald-700">
                  <dt>Ahorrás con ofertas</dt>
                  <dd className="tabular-nums">-{pesos(ahorro)}</dd>
                </div>
              ) : null}
              <div className="mt-1 flex items-baseline justify-between border-t border-slate-100 pt-2.5">
                <dt className="font-semibold text-slate-900">Total</dt>
                <dd className="text-xl font-bold tabular-nums text-slate-900">
                  {total !== null ? pesos(total) : "—"}
                </dd>
              </div>
            </dl>
            {/* Puntos (SISTEMA-129): sólo con sesión y el canal activo. */}
            {cotizacion?.puntos && cotizacion.puntos.aSumar > 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-900">
                <Gift
                  size={16}
                  aria-hidden
                  className="shrink-0 text-teal-700"
                />
                <span>
                  Con esta compra sumás {textoPuntos(cotizacion.puntos.aSumar)}
                  {cotizacion.puntos.saldo > 0 ? (
                    <span className="block text-xs font-normal text-teal-800">
                      Tenés {textoPuntos(cotizacion.puntos.saldo)}
                    </span>
                  ) : null}
                </span>
              </p>
            ) : null}
            <Link
              to={`/${slug}/carrito`}
              onClick={onCerrar}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-[15px] font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.99]"
            >
              {faltaMinimo ? "Ver el carrito" : "Finalizar pedido"}
              <ArrowRight size={18} aria-hidden />
            </Link>
            <button
              type="button"
              onClick={onCerrar}
              className="text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Seguir comprando
            </button>
          </footer>
        ) : null}
      </aside>
    </div>
  );
}
