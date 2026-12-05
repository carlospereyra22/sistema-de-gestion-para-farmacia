import type { ReactNode } from "react";

/**
 * Semáforo de stock del catálogo online (SISTEMA-133, de DRO-34 de la
 * droguería), en Catálogo online → Configuración: se despliega debajo de su
 * interruptor (pedido del usuario: en el espacio de arriba, no en una tarjeta
 * aparte) y arma la escala que ve el cliente (Sin stock, Bajo, Medio, Alto),
 * con los dos cortes escritos adentro de su nivel. Los cuatro en un renglón
 * (pedido del usuario: "más chico"). Es aparte de la lista de
 * Productos (pedido del usuario): se puede tener uno sin el otro.
 */
export function CatalogoSemaforoStock({
  bajoHasta,
  medioHasta,
  onBajoHasta,
  onMedioHasta,
}: {
  bajoHasta: number;
  medioHasta: number;
  onBajoHasta: (valor: number) => void;
  onMedioHasta: (valor: number) => void;
}) {
  const cortesMal = bajoHasta < 1 || medioHasta <= bajoHasta;
  return (
    <div className="pb-3">
      <ol
        aria-label="Cortes del semáforo de stock"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        <Nivel nombre="Sin stock" llenos={0} color="rose" detalle="unidades">
          0
        </Nivel>
        <Nivel nombre="Bajo" llenos={1} color="orange" detalle="de 1 hasta">
          <Corte
            etiqueta="Stock bajo hasta (unidades)"
            valor={bajoHasta}
            onCambio={onBajoHasta}
          />
        </Nivel>
        <Nivel
          nombre="Medio"
          llenos={2}
          color="yellow"
          detalle={`de ${bajoHasta ? miles(bajoHasta + 1) : "…"} hasta`}
        >
          <Corte
            etiqueta="Stock medio hasta (unidades)"
            valor={medioHasta}
            onCambio={onMedioHasta}
          />
        </Nivel>
        <Nivel nombre="Alto" llenos={3} color="emerald" detalle="más de">
          {medioHasta ? miles(medioHasta) : "…"}
        </Nivel>
      </ol>
      {cortesMal ? (
        <p className="mt-2 text-xs text-amber-700">
          El stock bajo va desde 1 unidad y el medio tiene que ser mayor que el
          bajo.
        </p>
      ) : null}
    </div>
  );
}

/** Colores de cada nivel: los mismos círculos que ve el cliente. */
const COLORES = {
  rose: { lleno: "", vacio: "bg-rose-300", texto: "text-rose-600" },
  orange: {
    lleno: "bg-orange-500",
    vacio: "bg-slate-200",
    texto: "text-orange-600",
  },
  yellow: {
    lleno: "bg-yellow-400",
    vacio: "bg-slate-200",
    texto: "text-yellow-600",
  },
  emerald: {
    lleno: "bg-emerald-500",
    vacio: "bg-slate-200",
    texto: "text-emerald-600",
  },
} as const;

function Nivel({
  nombre,
  llenos,
  color,
  detalle,
  children,
}: {
  nombre: string;
  llenos: number;
  color: keyof typeof COLORES;
  /** Lo que va arriba del número: "de 1 hasta", "más de"… */
  detalle: string;
  /** El número o el campo para escribirlo. */
  children: ReactNode;
}) {
  const estilo = COLORES[color];
  return (
    // Todos con la misma forma (pedido del usuario: que no quede desparejo):
    // el nivel, el texto chico y el número o el campo, centrados.
    <li className="flex min-w-0 flex-col items-center rounded-lg border border-slate-200 bg-white px-2.5 py-2.5 text-center">
      <span
        className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-xs font-semibold ${estilo.texto}`}
      >
        <span aria-hidden className="flex gap-0.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`size-2 rounded-full ${i < llenos ? estilo.lleno : estilo.vacio}`}
            />
          ))}
        </span>
        {nombre}
      </span>
      <span className="mt-1.5 truncate text-[11px] leading-4 text-slate-500">
        {detalle}
      </span>
      <span className="mt-1 flex h-8 w-full items-center justify-center text-sm font-semibold tabular-nums text-slate-900">
        {children}
      </span>
    </li>
  );
}

/** Unidades con punto de miles: 1000000 → "1.000.000". */
const miles = (valor: number) => valor.toLocaleString("es-AR");

function Corte({
  etiqueta,
  valor,
  onCambio,
}: {
  etiqueta: string;
  valor: number;
  onCambio: (valor: number) => void;
}) {
  return (
    <input
      aria-label={etiqueta}
      inputMode="numeric"
      value={valor ? miles(valor) : ""}
      placeholder="0"
      onChange={(event) =>
        onCambio(Number(event.target.value.replace(/\D/g, "").slice(0, 7)))
      }
      className="h-8 w-full min-w-0 max-w-28 rounded-md border border-slate-300 bg-white px-1.5 text-center text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
    />
  );
}
