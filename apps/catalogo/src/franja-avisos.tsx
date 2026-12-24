import type {
  AvisosDiseno,
  ColorPropioDiseno,
  FondoMenuDiseno,
} from "@gestion/contracts";

import { CintaCorrida } from "./cinta-corrida";
import { esColorPropio, esOscuro } from "./lib/diseno";

/**
 * Franjas de aviso de la farmacia arriba del catálogo (SISTEMA-124): pasan en una
 * cinta corrida de derecha a izquierda, sin fin, con la separación que elige
 * la farmacia en Vitrina. Sigue andando con el mouse encima (pedido del
 * usuario), también si el sistema pide menos animaciones (SISTEMA-137,
 * index.css). Con diseño propio (SISTEMA-139) la farmacia elige su color.
 */
const COLOR_FRANJA: Record<FondoMenuDiseno, { clase: string; punto: string }> =
  {
    BLANCO: {
      clase: "border-b border-slate-200 bg-white text-slate-800",
      punto: "bg-slate-400",
    },
    SUAVE: { clase: "bg-teal-50 text-teal-900", punto: "bg-teal-700/50" },
    MARCA: { clase: "bg-teal-800 text-white", punto: "bg-white/60" },
    DEGRADE: {
      clase:
        "bg-gradient-to-r from-degrade-1 via-degrade-2 to-degrade-3 text-white",
      punto: "bg-white/60",
    },
    ACENTO: { clase: "bg-oferta-600 text-white", punto: "bg-white/60" },
    OSCURO: { clase: "bg-slate-900 text-white", punto: "bg-white/60" },
  };

export function FranjaAvisos({
  avisos,
  separacion,
  color = "MARCA",
  velocidad = "NORMAL",
  tamano = "NORMAL",
  marcada = false,
}: {
  avisos: readonly string[];
  /** COMPACT | NORMAL | WIDE | EXTRA. */
  separacion?: string;
  /** Color de la franja (diseño propio); sin diseño, el de siempre. */
  color?: FondoMenuDiseno | ColorPropioDiseno;
  velocidad?: AvisosDiseno["velocidad"];
  tamano?: AvisosDiseno["tamano"];
  /** Remarcada en la vista previa: la están editando en la gestión. */
  marcada?: boolean;
}) {
  const lista = avisos.filter((aviso) => aviso.trim());
  if (!lista.length) return null;
  // Un color propio (SISTEMA-140): de fondo, con el texto que mejor se lea.
  const pintura = esColorPropio(color)
    ? esOscuro(color)
      ? { clase: "text-white", punto: "bg-white/60" }
      : { clase: "text-slate-900", punto: "bg-slate-900/40" }
    : COLOR_FRANJA[color];
  const fondoPropio = esColorPropio(color)
    ? { backgroundColor: color }
    : undefined;
  return (
    <div
      role="region"
      aria-label="Avisos del local"
      data-etiqueta={marcada ? "Franja de avisos" : undefined}
      style={fondoPropio}
      className={`franja-avisos flex overflow-hidden font-semibold tracking-wide ${pintura.clase} ${
        marcada ? "seccion-marcada relative" : ""
      }`}
    >
      <CintaCorrida
        elementos={lista.map((texto) => ({ texto }))}
        separacion={separacion}
        velocidad={velocidad}
        tamano={tamano}
        punto={pintura.punto}
      />
    </div>
  );
}
