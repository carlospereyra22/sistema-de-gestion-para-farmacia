import type { CSSProperties, ReactNode } from "react";
import type { DestinoPublicoDiseno } from "@gestion/contracts";

/** Un enlace de verdad si va a otra página web; si no, un botón. */
export function EnlaceDeDestino({
  destino,
  onAbrir,
  className,
  style,
  tabIndex,
  children,
}: {
  destino: DestinoPublicoDiseno;
  onAbrir: (destino: DestinoPublicoDiseno) => void;
  className: string;
  style?: CSSProperties;
  /** -1 en las copias de una cinta: el teclado pasa una sola vez. */
  tabIndex?: number;
  children: ReactNode;
}) {
  if (destino?.tipo === "ENLACE")
    return (
      <a
        href={destino.url}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        style={style}
        tabIndex={tabIndex}
      >
        {children}
      </a>
    );
  if (!destino)
    return (
      <span className={className} style={style}>
        {children}
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => onAbrir(destino)}
      className={className}
      style={style}
      tabIndex={tabIndex}
    >
      {children}
    </button>
  );
}
