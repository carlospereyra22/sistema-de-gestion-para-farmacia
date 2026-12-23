import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const MARGEN = 8;

/** Se corre lo justo para no salirse de la pantalla; la flechita no se mueve. */
export function Globito({
  left,
  top,
  children,
}: {
  left: number;
  top: number;
  children: ReactNode;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [corrido, setCorrido] = useState(0);
  useLayoutEffect(() => {
    const medio = (caja.current?.offsetWidth ?? 0) / 2;
    const ancho = document.documentElement.clientWidth;
    setCorrido(
      Math.max(
        MARGEN + medio - left,
        Math.min(0, ancho - MARGEN - medio - left),
      ),
    );
  }, [left, children]);
  return (
    <div
      ref={caja}
      role="tooltip"
      style={{ left: left + corrido, top }}
      className="pointer-events-none fixed z-[100] w-max max-w-[min(18rem,calc(100vw-1rem))] -translate-x-1/2 -translate-y-full rounded-[9px] border border-marca-907 bg-white px-3 py-2 text-left shadow-[0_4px_16px_rgb(15_23_42_/_12%)]"
    >
      {children}
      <span
        aria-hidden
        style={{ left: `calc(50% - ${corrido}px)` }}
        className="absolute top-full size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-b border-r border-marca-907 bg-white"
      />
    </div>
  );
}
