import { useState } from "react";
import type { AtencionDeMascota } from "@gestion/contracts";

import { fechaCorta } from "./lib/ficha-cliente";
import { pesoEnKilos, pesosDe } from "./lib/mascotas";

const ANCHO = 600;
const ALTO = 120;

/** Cómo viene el peso de un animal (SISTEMA-202). Con uno solo no hay curva. */
export function EvolucionDelPeso({
  atenciones,
}: {
  atenciones: readonly AtencionDeMascota[];
}) {
  const pesos = pesosDe(atenciones);
  const [visto, setVisto] = useState<number>();
  if (pesos.length < 2) return null;
  const dias = pesos.map((p) => Date.parse(`${p.fecha}T00:00:00Z`));
  const [desde, hasta] = [dias[0]!, dias.at(-1)!];
  const minimo = Math.min(...pesos.map((p) => p.gramos));
  const maximo = Math.max(...pesos.map((p) => p.gramos));
  // Con el mismo peso siempre, la línea va al medio y no pegada a un borde.
  const margen = (maximo - minimo) * 0.15 || maximo * 0.1;
  const puntos = pesos.map((p, i) => ({
    ...p,
    x: 1 + ((dias[i]! - desde) / (hasta - desde)) * 98,
    y:
      100 -
      ((p.gramos - minimo + margen) / (maximo - minimo + margen * 2)) * 100,
  }));
  const actual = puntos[visto ?? puntos.length - 1]!;
  return (
    <figure
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      aria-label={`Evolución del peso: de ${pesoEnKilos(pesos[0]!.gramos)} a ${pesoEnKilos(pesos.at(-1)!.gramos)}`}
    >
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-base font-semibold text-slate-800">
          Evolución del peso
        </span>
        <span className="text-sm tabular-nums text-slate-600">
          <strong className="font-semibold text-slate-900">
            {pesoEnKilos(actual.gramos)}
          </strong>{" "}
          el {fechaCorta(actual.fecha)}
        </span>
      </figcaption>
      <div
        className="relative h-28"
        onPointerLeave={() => setVisto(undefined)}
        onPointerMove={(evento) => {
          const caja = evento.currentTarget.getBoundingClientRect();
          const x = ((evento.clientX - caja.left) / caja.width) * 100;
          let cerca = 0;
          puntos.forEach((p, i) => {
            if (Math.abs(p.x - x) < Math.abs(puntos[cerca]!.x - x)) cerca = i;
          });
          setVisto(cerca);
        }}
      >
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          preserveAspectRatio="none"
          aria-hidden
          className="absolute inset-0 size-full"
        >
          <line
            x1="0"
            x2={ANCHO}
            y1={ALTO - 0.5}
            y2={ALTO - 0.5}
            className="stroke-slate-200"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points={puntos
              .map((p) => `${(p.x / 100) * ANCHO},${(p.y / 100) * ALTO}`)
              .join(" ")}
            fill="none"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className="stroke-teal-600"
          />
        </svg>
        <span
          aria-hidden
          className="absolute inset-y-0 w-px bg-slate-300"
          style={{ left: `${actual.x}%` }}
        />
        {puntos.map((p) => (
          <span
            key={p.fecha}
            aria-hidden
            className={`absolute -translate-1/2 rounded-full border-2 border-white bg-teal-600 ${p === actual ? "size-3.5" : "size-2.5"}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs tabular-nums text-slate-500">
        <span>{fechaCorta(pesos[0]!.fecha)}</span>
        <span>{fechaCorta(pesos.at(-1)!.fecha)}</span>
      </div>
    </figure>
  );
}
