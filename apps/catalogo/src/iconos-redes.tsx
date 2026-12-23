import type { ReactElement } from "react";
import type { RedesDiseno } from "@gestion/contracts";

import { hayRedes, REDES, TRAZOS } from "./lib/redes";

/** Las redes de la farmacia, en fila; sólo las que cargó. */
export function EnlacesDeRedes({
  redes,
  size = 17,
  className = "",
}: {
  redes: RedesDiseno | undefined;
  size?: number;
  className?: string;
}): ReactElement | null {
  if (!redes || !hayRedes(redes)) return null;
  return (
    <ul className={`flex items-center ${className}`}>
      {REDES.filter((red) => redes[red]).map((red) => (
        <li key={red}>
          <a
            href={redes[red]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={TRAZOS[red].nombre}
            className="flex rounded-md p-1 opacity-90 transition-opacity hover:opacity-100"
          >
            <svg
              width={size}
              height={size}
              viewBox="0 0 24 24"
              fill="currentColor"
              fillRule="evenodd"
              aria-hidden="true"
            >
              <path d={TRAZOS[red].trazo} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
