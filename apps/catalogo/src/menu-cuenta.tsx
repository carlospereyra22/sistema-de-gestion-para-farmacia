import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { LogOut, Package, Wallet } from "lucide-react";

import { iniciales } from "./lib/carrito";

const RENGLON =
  "flex h-11 w-full items-center gap-3 md:h-10 rounded-lg px-2.5 text-left text-sm font-medium transition-colors [&_svg]:size-[18px] [&_svg]:shrink-0";

/**
 * El menú que se abre desde las iniciales: los enlaces que la farmacia sacó de
 * la barra (SISTEMA-143) y los de la cuenta, en una sola lista; Salir, aparte
 * (SISTEMA-216).
 */
export function MenuCuenta({
  inicio,
  extra,
  nombre,
  email,
  onSalir,
}: {
  inicio: string;
  extra: {
    clave: string;
    to: string;
    icono: ReactNode;
    texto: string;
    end?: boolean;
  }[];
  nombre: string;
  email: string;
  onSalir: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (event: PointerEvent) => {
      if (!raiz.current?.contains(event.target as Node)) setAbierto(false);
    };
    const tecla = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAbierto(false);
      boton.current?.focus();
    };
    document.addEventListener("pointerdown", cerrar);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", cerrar);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);
  const enlaces = [
    ...extra,
    // Mi cuenta es para todos los clientes (SISTEMA-139): ahí están todos sus
    // movimientos, tengan o no cuenta corriente o puntos.
    {
      clave: "CUENTA",
      to: `${inicio}/cuenta`,
      icono: <Wallet />,
      texto: "Mi cuenta",
      end: false,
    },
    {
      clave: "PEDIDOS",
      to: `${inicio}/pedidos`,
      icono: <Package />,
      texto: "Mis pedidos",
      end: false,
    },
  ];
  return (
    <div ref={raiz} className="relative">
      <button
        ref={boton}
        type="button"
        aria-label="Tu cuenta"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
        className={`flex size-10 items-center justify-center rounded-full bg-teal-100 text-sm font-semibold text-teal-800 outline-none ring-teal-600 hover:ring-2 focus-visible:ring-2 ${
          abierto ? "ring-2" : ""
        }`}
      >
        {iniciales(nombre)}
      </button>
      {abierto ? (
        <div className="absolute right-0 top-full z-40 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
            <p className="truncate text-sm font-semibold text-slate-900">
              {nombre}
            </p>
            <p className="truncate text-xs text-slate-500">{email}</p>
          </div>
          <div className="p-1.5">
            {enlaces.map((e) => (
              <NavLink
                key={e.clave}
                to={e.to}
                end={e.end}
                onClick={() => setAbierto(false)}
                className={({ isActive }) =>
                  `${RENGLON} ${
                    isActive
                      ? "bg-teal-50 text-teal-800"
                      : "text-slate-700 hover:bg-slate-100 [&_svg]:text-slate-500"
                  }`
                }
              >
                <span aria-hidden className="contents">
                  {e.icono}
                </span>
                {e.texto}
              </NavLink>
            ))}
          </div>
          <div className="border-t border-slate-100 p-1.5">
            <button
              type="button"
              onClick={onSalir}
              className={`${RENGLON} text-slate-700 hover:bg-slate-100 [&_svg]:text-slate-500`}
            >
              <LogOut aria-hidden /> Salir
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
