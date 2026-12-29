import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, ChevronRight, Wallet } from "lucide-react";
import { anticiparPantalla } from "../lib/pedidos-de-pantalla";
import { IconoImagen } from "../icono-imagen";

/**
 * Grupo "Finanzas" del menú lateral (SISTEMA-151): un solo renglón que abre
 * al costado Tesorería y Contabilidad. Activo si se está en alguna de las dos.
 */
export type SeccionFinanzas = "Tesorería" | "Contabilidad";

const DESCRIPCION: Record<SeccionFinanzas, string> = {
  Tesorería: "Cuentas, movimientos y cierres de caja",
  Contabilidad: "Libro diario, sumas y saldos y plan de cuentas",
};

export function MenuFinanzas({
  icono,
  secciones,
  activa,
  claseBoton,
  onElegir,
}: {
  icono: string;
  /** Las que el usuario puede abrir, en orden. */
  secciones: readonly SeccionFinanzas[];
  activa: SeccionFinanzas | null;
  claseBoton: (activo: boolean) => string;
  onElegir: (seccion: SeccionFinanzas) => void;
}) {
  const [sobreBoton, setSobreBoton] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [posicion, setPosicion] = useState<{ left: number; top: number }>();
  const anticipar = (sobreBoton || !!posicion) && secciones.length > 0;
  useEffect(() => {
    if (anticipar) return anticiparPantalla("Finanzas");
  }, [anticipar]);
  useEffect(() => {
    if (!posicion) return;
    const cerrar = () => setPosicion(undefined);
    const afuera = (evento: PointerEvent) => {
      const destino = evento.target as Node;
      if (
        !panel.current?.contains(destino) &&
        !boton.current?.contains(destino)
      )
        cerrar();
    };
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape") return;
      cerrar();
      boton.current?.focus();
    };
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", tecla);
    window.addEventListener("resize", cerrar);
    window.addEventListener("scroll", cerrar, true);
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("resize", cerrar);
      window.removeEventListener("scroll", cerrar, true);
    };
  }, [posicion]);
  if (!secciones.length) return null;
  const abrir = () => {
    const caja = boton.current?.getBoundingClientRect();
    if (!caja) return;
    setPosicion(
      posicion
        ? undefined
        : {
            left: caja.right + 8,
            top: Math.max(8, Math.min(caja.top, window.innerHeight - 150)),
          },
    );
  };
  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-label="Finanzas"
        data-matiz="esmeralda"
        aria-haspopup="menu"
        aria-expanded={Boolean(posicion)}
        aria-current={activa ? "page" : undefined}
        onPointerEnter={() => setSobreBoton(true)}
        onPointerLeave={() => setSobreBoton(false)}
        onFocus={() => setSobreBoton(true)}
        onBlur={() => setSobreBoton(false)}
        onClick={abrir}
        className={claseBoton(Boolean(activa))}
      >
        <span
          className={`-my-0.5 grid size-[25px] shrink-0 place-items-center rounded-md ${activa ? "bg-white text-marca-535 shadow-sm" : "text-slate-500"}`}
        >
          <IconoImagen url={icono} className="size-[25px]" />
        </span>
        {/* El segundo span se oculta con el menú contraído: lleva la flecha. */}
        <span className="flex flex-1 items-center justify-between gap-2">
          Finanzas
          <ChevronRight size={15} aria-hidden className="text-slate-400" />
        </span>
      </button>
      {posicion &&
        createPortal(
          <div
            ref={panel}
            role="menu"
            aria-label="Finanzas"
            data-matiz="esmeralda"
            className="fixed z-[70] w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(15,60,80,.25)]"
            style={posicion}
          >
            <p className="px-2.5 pb-1 pt-1.5 text-xs font-semibold tracking-wide text-slate-500">
              FINANZAS
            </p>
            {secciones.map((seccion) => {
              const actual = activa === seccion;
              return (
                <button
                  key={seccion}
                  type="button"
                  role="menuitem"
                  aria-current={actual ? "page" : undefined}
                  onClick={() => {
                    setPosicion(undefined);
                    onElegir(seccion);
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left ${actual ? "bg-marca-970 text-marca-535" : "text-slate-700 hover:bg-niebla-973"}`}
                >
                  <span className="mt-0.5 grid icono-matiz size-7 shrink-0 place-items-center rounded-lg bg-marca-970 text-marca-535">
                    {seccion === "Tesorería" ? (
                      <Wallet size={15} />
                    ) : (
                      <BookOpen size={15} />
                    )}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">
                      {seccion}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {DESCRIPCION[seccion]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
