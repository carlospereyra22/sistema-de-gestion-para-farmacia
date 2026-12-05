import type { NivelStock } from "./lib/api";
import { TEXTO_STOCK } from "./lib/lista";

/** Círculos llenos y colores de cada nivel (SISTEMA-133). */
const ESTILO: Record<
  NivelStock,
  { llenos: number; lleno: string; vacio: string; texto: string }
> = {
  SIN: {
    llenos: 0,
    lleno: "",
    vacio: "bg-rose-300",
    texto: "text-rose-600",
  },
  BAJO: {
    llenos: 1,
    lleno: "bg-orange-500",
    vacio: "bg-slate-200",
    texto: "text-orange-600",
  },
  MEDIO: {
    llenos: 2,
    lleno: "bg-yellow-400",
    vacio: "bg-slate-200",
    texto: "text-yellow-600",
  },
  ALTO: {
    llenos: 3,
    lleno: "bg-emerald-500",
    vacio: "bg-slate-200",
    texto: "text-emerald-600",
  },
};

/**
 * Semáforo de stock (SISTEMA-133): tres círculos de color que se llenan según el
 * nivel y la palabra al lado, sin negrita y sin recuadro de fondo. La palabra
 * está siempre: se entiende también sin distinguir colores. En la lista va con
 * ancho fijo y alineado a la izquierda, para que los círculos queden siempre
 * en el mismo lugar, digan "Alto" o "Sin stock".
 */
export function SemaforoStock({
  nivel,
  conPalabraStock = false,
  chico = false,
  soloCirculos = false,
}: {
  nivel: NivelStock;
  /** "Stock alto" en vez de "Alto", donde no hay una columna que lo diga. */
  conPalabraStock?: boolean;
  /** Para las tarjetas del Catálogo. */
  chico?: boolean;
  /**
   * Sólo los círculos (renglón del celular, SISTEMA-133, pedido del usuario); la
   * palabra queda para el lector de pantalla y en la ficha.
   */
  soloCirculos?: boolean;
}) {
  const estilo = ESTILO[nivel];
  const palabra =
    conPalabraStock && nivel !== "SIN"
      ? `Stock ${TEXTO_STOCK[nivel].toLowerCase()}`
      : TEXTO_STOCK[nivel];
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap font-medium ${estilo.texto} ${
        chico ? "gap-1.5 text-xs" : "gap-2 text-sm"
      } ${conPalabraStock || soloCirculos ? "" : "w-[6.5rem]"}`}
    >
      <span aria-hidden className="flex shrink-0 gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`rounded-full ${chico ? "size-2" : "size-2.5"} ${
              i < estilo.llenos ? estilo.lleno : estilo.vacio
            }`}
          />
        ))}
      </span>
      {soloCirculos ? (
        <span className="sr-only">
          Stock {TEXTO_STOCK[nivel].toLowerCase()}
        </span>
      ) : (
        palabra
      )}
    </span>
  );
}
