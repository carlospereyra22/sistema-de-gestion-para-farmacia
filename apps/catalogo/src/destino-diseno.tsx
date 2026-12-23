import type { CSSProperties, ReactNode } from "react";
import type { DestinoPublicoDiseno } from "@gestion/contracts";

/** Un enlace de verdad si va a otra página web; si no, un botón. */
export function EnlaceDeDestino({
  destino,
  onAbrir,
  className,
  style,
  children,
}: {
  destino: DestinoPublicoDiseno;
  onAbrir: (destino: DestinoPublicoDiseno) => void;
  className: string;
  style?: CSSProperties;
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
    >
      {children}
    </button>
  );
}
