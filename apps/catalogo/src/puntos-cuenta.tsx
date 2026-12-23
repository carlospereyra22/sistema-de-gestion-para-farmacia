import { useEffect, useState } from "react";
import { CalendarClock, Gift } from "lucide-react";

import { getMisPuntos, type MisPuntos } from "./lib/api";
import { useQueda } from "./lib/al-volver";
import { claveDeRecuerdo, recordado, recordar } from "./lib/recuerdo";
import { pesos } from "./lib/carrito";
import {
  comoSeSuman,
  textoPuntos,
  tituloMovimiento,
  valenEnPesos,
} from "./lib/puntos";

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });

/**
 * Apartado "Puntos" de Mi cuenta (SISTEMA-129): saldo, lo que vale, lo
 * apartado en pedidos, lo próximo a vencer y los últimos movimientos.
 */
export function PuntosDeLaCuenta({
  slug,
  usuario,
}: {
  slug: string;
  /** Quien está adentro: lo recordado es de cada cliente (SISTEMA-133). */
  usuario?: string;
}) {
  // Al volver se ven enseguida los de la última vez (SISTEMA-133).
  const clave = claveDeRecuerdo(slug, usuario, "puntos");
  const [puntos, setPuntos] = useState<MisPuntos | undefined>(() =>
    recordado(clave),
  );
  const [falla, setFalla] = useState("");
  const [todos, setTodos] = useQueda(`${clave}|todos`, false);

  useEffect(() => {
    let vigente = true;
    getMisPuntos(slug)
      .then((datos) => {
        recordar(clave, datos);
        if (vigente) setPuntos(datos);
      })
      .catch((causa: unknown) => {
        if (vigente)
          setFalla(causa instanceof Error ? causa.message : String(causa));
      });
    return () => {
      vigente = false;
    };
  }, [slug, clave]);

  if (falla)
    return (
      <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
        {falla}
      </p>
    );
  if (!puntos)
    return <div className="h-40 animate-pulse rounded-3xl bg-slate-200/70" />;

  const movimientos = todos
    ? puntos.movimientos
    : puntos.movimientos.slice(0, 5);
  return (
    <section
      aria-labelledby="mis-puntos"
      className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
    >
      <div>
        <h2
          id="mis-puntos"
          className="flex items-center gap-2 text-sm font-semibold text-slate-600"
        >
          <span className="grid size-8 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <Gift size={17} aria-hidden />
          </span>
          Mis puntos
        </h2>
        <p
          className={`mt-3 text-3xl font-bold tabular-nums ${puntos.saldo < 0 ? "text-rose-700" : "text-slate-900"}`}
        >
          {textoPuntos(puntos.saldo)}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Valen{" "}
          {puntos.disponibleMinor
            ? pesos(puntos.disponibleMinor)
            : valenEnPesos(puntos.disponible, puntos.valorPuntoMinor)}{" "}
          de descuento en tu próxima compra.
        </p>
        <ul className="mt-3 space-y-1 text-sm text-slate-500">
          {puntos.reservado ? (
            <li>{textoPuntos(puntos.reservado)} apartados en tus pedidos.</li>
          ) : null}
          {puntos.porVencer ? (
            <li className="flex items-center gap-1.5 text-amber-700">
              <CalendarClock size={15} aria-hidden />
              {textoPuntos(puntos.porVencer.puntos)} vencen el{" "}
              {fecha(puntos.porVencer.fecha)}.
            </li>
          ) : null}
          <li>{comoSeSuman(puntos)}</li>
          {puntos.minimo ? (
            <li>Se usan desde {textoPuntos(puntos.minimo)}.</li>
          ) : null}
        </ul>
      </div>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-600">
          Últimos movimientos
        </h3>
        {movimientos.length ? (
          <ul className="mt-2 divide-y divide-slate-100">
            {movimientos.map((movimiento) => (
              <li
                key={movimiento.id}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">
                    {tituloMovimiento(movimiento)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {fecha(movimiento.createdAt)}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${movimiento.points > 0 ? "text-emerald-700" : "text-slate-600"}`}
                >
                  {movimiento.points > 0 ? "+" : ""}
                  {movimiento.points.toLocaleString("es-AR")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            Todavía no sumaste puntos. Los sumás con cada compra.
          </p>
        )}
        {puntos.movimientos.length > 5 ? (
          <button
            type="button"
            onClick={() => setTodos(!todos)}
            className="mt-2 text-sm font-semibold text-teal-700 hover:underline"
          >
            {todos ? "Ver menos" : "Ver todos"}
          </button>
        ) : null}
      </div>
    </section>
  );
}
