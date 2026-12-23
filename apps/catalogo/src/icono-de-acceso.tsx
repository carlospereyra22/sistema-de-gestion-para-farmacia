import type { IconoDiseno } from "@gestion/contracts";
import { Banknote, FileText, type LucideIcon } from "lucide-react";

import { ICONO_DISENO } from "./iconos-diseno";

/** Los que rellenos no se entienden: otro dibujo de lo mismo (SISTEMA-189). */
const MACIZOS: Partial<Record<IconoDiseno, LucideIcon>> = {
  receta: FileText,
  billetera: Banknote,
};
/** Los de líneas abiertas: no se rellenan, van con la línea gruesa. */
const DE_LINEA: readonly IconoDiseno[] = [
  "reloj",
  "bebe",
  "estetoscopio",
  "jeringa",
  "termometro",
  "sol",
  "camion",
  "porcentaje",
];

/** El ícono de un acceso, en línea fina o relleno. */
export function IconoDeAcceso({
  icono,
  macizo,
  size,
}: {
  icono: IconoDiseno;
  macizo: boolean;
  size: number;
}) {
  const relleno = macizo && !DE_LINEA.includes(icono);
  const Icono = (relleno && MACIZOS[icono]) || ICONO_DISENO[icono];
  return (
    <Icono
      size={size}
      strokeWidth={relleno ? 1.25 : macizo ? 2.5 : 1.75}
      className={relleno ? "icono-macizo" : ""}
      aria-hidden
    />
  );
}

/** La bolsa del carrito, rellena: la de línea rellena pierde la manija. */
export function BolsaRellena({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5.2 8h13.6a1 1 0 0 1 1 .9l1.1 11a1.5 1.5 0 0 1-1.5 1.6H4.6a1.5 1.5 0 0 1-1.5-1.6l1.1-11a1 1 0 0 1 1-.9Z"
        fill="currentColor"
      />
      <path
        d="M8 8V6.5a4 4 0 0 1 8 0V8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M8 8.6v2.6M16 8.6v2.6"
        stroke="var(--fondo-catalogo, white)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
