import { useState, type ReactNode } from "react";
import {
  Check,
  Leaf,
  LayoutTemplate,
  ShoppingCart,
  Store,
  TrendingUp,
  X,
} from "lucide-react";
import type { BaseDisenoCatalogo } from "@gestion/contracts";

import { Boton } from "./boton";
import { NOMBRE_DE_BASE } from "./lib/catalogo-diseno";
import { VentanaPopup } from "./ventana-popup";

/** Lo que se muestra de cada diseño de partida. */
const BASES: {
  base: BaseDisenoCatalogo;
  descripcion: string;
  icono: ReactNode;
}[] = [
  {
    base: "SIEMPRE",
    descripcion:
      "La tienda de siempre: banners arriba, buscador y todos los productos con filtros y ofertas destacadas al costado. Simple y directo, para encontrar rápido lo que se busca.",
    icono: <Store size={16} aria-hidden />,
  },
  {
    base: "EJEMPLO",
    descripcion:
      "Pensado para vender más, como las grandes cadenas: accesos rápidos, categorías en mosaico, marcas líderes y vidrieras de productos y ofertas.",
    icono: <TrendingUp size={16} aria-hidden />,
  },
  {
    base: "BIENESTAR",
    descripcion:
      "Cálido y elegante: títulos con serifa, una bienvenida en degradé, compras por necesidad y rutinas de cuidado. Ideal para dermocosmética y perfumería.",
    icono: <Leaf size={16} aria-hidden />,
  },
  {
    base: "TIENDA",
    descripcion:
      "Una tienda online completa: logo grande, todas las categorías a mano, promos y medios de pago a la vista, productos con cantidad y Comprar, y un pie con contacto y novedades.",
    icono: <ShoppingCart size={16} aria-hidden />,
  },
];

/**
 * "Empezar con un diseño" (SISTEMA-140): los diseños de partida para
 * cargar en el editor (no se publican solos) y el switch para marcar el
 * predeterminado, que es al que vuelve "Volver al de siempre".
 */
export function ElegirBaseDiseno({
  predeterminada,
  onPredeterminada,
  onUsar,
  onCerrar,
}: {
  predeterminada: BaseDisenoCatalogo;
  onPredeterminada: (base: BaseDisenoCatalogo) => void;
  onUsar: (base: BaseDisenoCatalogo) => void;
  onCerrar: () => void;
}) {
  const [elegida, setElegida] = useState<BaseDisenoCatalogo>(predeterminada);
  const nombre = NOMBRE_DE_BASE[elegida];

  return (
    <VentanaPopup
      titulo="Empezar con un diseño"
      subtitulo="Elegí uno para tomar de base y cambiale lo que quieras. Marcá como predeterminado al que querés volver con “Volver al de siempre”."
      icono={<LayoutTemplate size={20} />}
      ancho="1480px"
      onCerrar={onCerrar}
      pie={
        <>
          <Boton icono={<X size={15} />} tecla="Esc" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton
            variante="primario"
            icono={<Check size={15} />}
            onClick={() => onUsar(elegida)}
          >
            {`Usar ${nombre}`}
          </Boton>
        </>
      }
    >
      <div
        role="radiogroup"
        aria-label="Diseños"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {BASES.map(({ base, descripcion, icono }) => {
          const nombre = NOMBRE_DE_BASE[base];
          const marcada = elegida === base;
          const esPredeterminada = predeterminada === base;
          return (
            <div
              key={base}
              className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition-all ${
                marcada
                  ? "border-teal-600 shadow-[0_12px_32px_-12px_rgba(15,60,80,.35)] ring-2 ring-teal-600/25"
                  : "border-slate-200 hover:border-slate-300 hover:shadow-md"
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={marcada}
                aria-label={nombre}
                onClick={() => setElegida(base)}
                className="relative block w-full bg-slate-100 p-3 text-left"
              >
                <Miniatura base={base} />
                {marcada ? (
                  <span className="absolute right-5 top-5 grid size-7 place-items-center rounded-full bg-teal-600 text-white shadow-md">
                    <Check size={16} strokeWidth={3} aria-hidden />
                  </span>
                ) : null}
              </button>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setElegida(base)}
                  className="flex flex-1 items-start gap-3 text-left"
                >
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                      marcada
                        ? "bg-teal-600 text-white"
                        : "bg-marca-970 text-marca-535"
                    }`}
                  >
                    {icono}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800">
                      {nombre}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                      {descripcion}
                    </span>
                  </span>
                </button>
                <Predeterminado
                  nombre={nombre}
                  valor={esPredeterminada}
                  disabled={esPredeterminada && base === "SIEMPRE"}
                  onCambiar={(valor) =>
                    onPredeterminada(valor ? base : "SIEMPRE")
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
        Reemplaza lo que tenés armado en el editor por {nombre}. Tus clientes no
        ven nada nuevo hasta que publiques. Si querés conservar tu diseño,
        guardalo antes en Mis diseños.
      </p>
    </VentanaPopup>
  );
}

/** El switch de "Predeterminado" de cada tarjeta. */
function Predeterminado({
  nombre,
  valor,
  disabled,
  onCambiar,
}: {
  nombre: string;
  valor: boolean;
  disabled: boolean;
  onCambiar: (valor: boolean) => void;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ${
        valor ? "border-marca-908 bg-marca-970" : "border-slate-200 bg-slate-50"
      }`}
    >
      <span className="min-w-0">
        <span
          className={`block text-xs font-semibold ${valor ? "text-marca-535" : "text-slate-700"}`}
        >
          Predeterminado
        </span>
        <span className="block text-[11px] text-slate-500">
          {valor
            ? "“Volver al de siempre” vuelve a éste"
            : "Marcalo para volver a éste"}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={valor}
        aria-label={`${nombre} predeterminado`}
        disabled={disabled}
        onClick={() => onCambiar(!valor)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-default ${
          valor ? "bg-teal-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 size-5 rounded-full bg-blanco shadow transition-all ${
            valor ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

// --- Miniaturas: cada diseño dibujado en chiquito, como una ventana --------

function Ventana({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none flex aspect-[16/11] flex-col overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition-transform duration-300 group-hover:-translate-y-0.5"
    >
      <div className="flex h-3.5 shrink-0 items-center gap-1 bg-slate-200/80 px-2">
        <span className="size-1.5 rounded-full bg-rose-300" />
        <span className="size-1.5 rounded-full bg-amber-300" />
        <span className="size-1.5 rounded-full bg-emerald-300" />
        <span className="ml-2 h-1.5 w-16 rounded-full bg-blanco/80" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

/** Rayitas de texto. */
function Raya({ className }: { className: string }) {
  return <span className={`block h-1 rounded-full ${className}`} />;
}

function Producto({ oferta = false }: { oferta?: boolean }) {
  return (
    <span className="flex flex-col gap-0.5 rounded-[3px] border border-slate-100 bg-white p-0.5">
      <span className="relative block aspect-square rounded-[2px] bg-slate-100">
        {oferta ? (
          <span className="absolute left-0.5 top-0.5 h-1 w-2 rounded-sm bg-rose-400" />
        ) : null}
      </span>
      <Raya className="w-4/5 bg-slate-200" />
      <Raya className="w-1/2 bg-teal-600/60" />
    </span>
  );
}

function Miniatura({ base }: { base: BaseDisenoCatalogo }) {
  if (base === "SIEMPRE")
    return (
      <Ventana>
        <div className="flex h-4 shrink-0 items-center gap-1 border-b border-slate-100 px-1.5">
          <span className="size-2 rounded-full bg-teal-700" />
          <Raya className="w-8 bg-slate-300" />
          <span className="ml-auto flex items-center gap-1">
            <Raya className="w-3 bg-slate-200" />
            <Raya className="w-3 bg-slate-200" />
            <Raya className="w-3 bg-slate-200" />
            <span className="h-2 w-5 rounded-sm bg-teal-700" />
          </span>
        </div>
        <div className="h-1.5 shrink-0 bg-teal-700" />
        <div className="flex min-h-0 flex-1 gap-1 p-1">
          <div className="flex w-[18%] flex-col gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="flex flex-col gap-0.5 rounded-[3px] border border-slate-100 p-0.5"
              >
                <Raya className="w-3/4 bg-slate-300" />
                <Raya className="w-full bg-slate-100" />
                <Raya className="w-2/3 bg-slate-100" />
              </span>
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="relative block h-[34%] overflow-hidden rounded-[4px] bg-gradient-to-r from-teal-700 to-teal-500">
              <span className="absolute left-1.5 top-1.5 h-1.5 w-1/3 rounded-full bg-blanco/80" />
              <span className="absolute left-1.5 top-4 h-1 w-1/4 rounded-full bg-blanco/50" />
              <span className="absolute bottom-1 right-1.5 flex gap-0.5">
                <span className="size-3 rounded-sm bg-blanco/90" />
                <span className="size-3 rounded-sm bg-blanco/90" />
              </span>
            </span>
            <span className="h-2 rounded-[3px] border border-slate-200" />
            <div className="grid grid-cols-5 gap-0.5">
              {Array.from({ length: 10 }, (_, i) => (
                <Producto key={i} oferta={i % 3 === 2} />
              ))}
            </div>
          </div>
          <div className="flex w-[20%] flex-col gap-0.5">
            <span className="h-2 rounded-t-[3px] bg-orange-500" />
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="flex gap-0.5 rounded-[2px] border border-slate-100 p-0.5"
              >
                <span className="size-2.5 shrink-0 rounded-[2px] bg-slate-100" />
                <span className="flex flex-1 flex-col justify-center gap-0.5">
                  <Raya className="w-full bg-slate-200" />
                  <span className="h-1 rounded-sm bg-rose-500" />
                </span>
              </span>
            ))}
          </div>
        </div>
      </Ventana>
    );

  if (base === "EJEMPLO")
    return (
      <Ventana>
        <div className="flex h-4 shrink-0 items-center gap-1.5 px-1.5">
          <span className="size-2 rounded-full bg-teal-700" />
          <span className="mx-auto h-2 w-1/2 rounded-full border border-slate-200 bg-slate-50" />
          <span className="size-2 rounded-full bg-slate-200" />
          <span className="size-2 rounded-full bg-teal-700" />
        </div>
        <div className="flex h-2.5 shrink-0 items-center justify-end gap-1 bg-teal-50 px-1.5">
          <Raya className="w-3 bg-rose-400" />
          <Raya className="w-4 bg-teal-700/40" />
          <Raya className="w-3 bg-teal-700/40" />
        </div>
        <span className="relative block h-[24%] shrink-0 bg-gradient-to-r from-teal-800 via-teal-700 to-teal-500">
          <span className="absolute left-3 top-2 h-1.5 w-1/4 rounded-full bg-blanco/85" />
          <span className="absolute left-3 top-4.5 h-1 w-1/6 rounded-full bg-blanco/50" />
        </span>
        <div className="flex min-h-0 flex-1 flex-col gap-1 px-3 py-1">
          <div className="grid grid-cols-5 gap-0.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="flex items-center gap-0.5 rounded-[2px] border border-slate-100 p-0.5 shadow-sm"
              >
                <span className="size-1.5 rounded-full bg-teal-600" />
                <Raya className="flex-1 bg-slate-200" />
              </span>
            ))}
          </div>
          <span className="mx-auto h-1 w-8 rounded-full bg-slate-300" />
          <div className="grid grid-cols-5 gap-0.5">
            {Array.from({ length: 10 }, (_, i) => (
              <span
                key={i}
                className={`aspect-square rounded-[3px] ${
                  i % 2 ? "bg-teal-700" : "bg-orange-400"
                }`}
              />
            ))}
          </div>
          <div className="flex justify-between gap-1 px-1">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Raya key={i} className="w-4 bg-slate-300" />
            ))}
          </div>
        </div>
      </Ventana>
    );

  if (base === "TIENDA")
    return (
      <Ventana>
        <div className="flex h-2 shrink-0 items-center justify-between bg-slate-500 px-1.5">
          <Raya className="w-6 bg-blanco/60" />
          <Raya className="w-8 bg-blanco/80" />
          <span className="flex gap-0.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-1 rounded-full bg-blanco/70" />
            ))}
          </span>
        </div>
        <div className="flex h-6 shrink-0 items-center gap-2 px-2">
          <span className="h-3.5 w-9 rounded-[3px] bg-teal-700" />
          <span className="mx-auto flex h-2.5 w-1/2 overflow-hidden rounded-[2px] border border-slate-200">
            <span className="ml-auto h-full w-4 bg-teal-700" />
          </span>
          <span className="size-2 rounded-full bg-slate-300" />
          <span className="size-2 rounded-full bg-teal-700" />
        </div>
        <div className="flex h-3 shrink-0 items-end gap-1.5 bg-teal-700 px-2">
          <span className="grid h-2.5 w-9 place-items-center rounded-t-[2px] bg-white">
            <Raya className="w-6 bg-teal-700" />
          </span>
          {[0, 1, 2, 3].map((i) => (
            <Raya key={i} className="mb-1 w-4 bg-blanco/70" />
          ))}
        </div>
        <span className="block h-[16%] shrink-0 bg-gradient-to-r from-teal-600 to-teal-300" />
        <div className="relative mt-1 flex h-[8%] shrink-0 px-2">
          <span className="flex-1 bg-teal-700" />
          <span className="flex-1 bg-orange-400" />
          <span className="absolute left-1/2 top-1/2 h-1.5 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
        </div>
        <div className="flex min-h-0 flex-1 gap-1 px-2 py-1">
          <span className="w-[17%] rounded-[3px] bg-gradient-to-b from-teal-700 to-teal-500" />
          <div className="grid flex-1 grid-cols-4 gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="flex flex-col items-center gap-0.5">
                <span className="relative block w-full flex-1 rounded-[2px] bg-slate-100">
                  <span className="absolute left-0.5 top-0.5 h-1.5 w-2.5 rounded-[1px] bg-rose-500" />
                </span>
                <Raya className="w-4/5 bg-slate-200" />
                <Raya className="w-1/2 bg-slate-500" />
                <span className="flex w-full gap-0.5">
                  <span className="h-1.5 w-1/3 rounded-[1px] border border-slate-200" />
                  <span className="h-1.5 flex-1 rounded-[1px] bg-teal-700" />
                </span>
              </span>
            ))}
          </div>
        </div>
        <div className="grid shrink-0 grid-cols-3 gap-2 bg-slate-800 px-2 py-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="flex flex-col gap-0.5">
              <Raya className="w-1/2 bg-blanco/70" />
              <Raya className="w-3/4 bg-blanco/25" />
            </span>
          ))}
        </div>
      </Ventana>
    );

  return (
    <Ventana>
      <div className="flex h-4 shrink-0 items-center gap-1.5 px-1.5">
        <span className="size-2 rounded-full bg-teal-700" />
        <span className="mx-auto h-2 w-1/2 rounded-full border border-slate-200" />
        <span className="size-2 rounded-full bg-teal-700" />
      </div>
      <div className="flex h-2.5 shrink-0 items-center justify-center gap-1.5 bg-teal-700">
        <Raya className="w-3 bg-rose-400" />
        <Raya className="w-4 bg-blanco/50" />
        <Raya className="w-3 bg-blanco/50" />
        <Raya className="w-3 bg-blanco/50" />
      </div>
      <span className="block h-[20%] shrink-0 bg-gradient-to-br from-teal-700 to-teal-500" />
      <div className="flex shrink-0 flex-col gap-0.5 bg-gradient-to-r from-teal-800 via-teal-700 to-teal-600 px-3 py-1.5">
        <span className="block h-1.5 w-1/2 rounded-full bg-blanco/90" />
        <Raya className="w-2/3 bg-blanco/40" />
        <span className="mt-0.5 h-1.5 w-6 rounded-full bg-white" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 px-3 py-1">
        <div className="flex justify-center gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="grid size-3 place-items-center rounded-full bg-teal-50 ring-1 ring-teal-100"
            >
              <span className="size-1 rounded-full bg-teal-600" />
            </span>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`flex aspect-[3/4] items-end rounded-md p-0.5 ${
                i % 2 ? "bg-orange-100" : "bg-teal-50"
              }`}
            >
              <Raya className="w-3/4 bg-slate-400/60" />
            </span>
          ))}
        </div>
      </div>
      <div className="h-2 shrink-0 bg-slate-800" />
    </Ventana>
  );
}
