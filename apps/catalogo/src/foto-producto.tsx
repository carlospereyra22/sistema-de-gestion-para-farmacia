import { useState } from "react";
import { Package, Pill } from "lucide-react";

import { imagenDeProducto } from "./lib/api";
import { iniciales } from "./lib/carrito";
import { conMedicamentos } from "./lib/palabras";

/**
 * Foto del producto. Sin foto (o si no carga), un recuadro suave con las
 * iniciales del producto: se ve prolijo aunque la farmacia no cargue fotos.
 */
export function FotoProducto({
  slug,
  productId,
  name,
  hasImage,
  version,
  foto,
  className,
  chica = false,
  enFicha = false,
}: {
  slug: string;
  productId: string;
  name: string;
  hasImage: boolean;
  version?: string | null;
  /** Otra de sus fotos, en vez de la principal (SISTEMA-184). */
  foto?: string;
  className: string;
  chica?: boolean;
  /** En la ficha se pide ya mismo, antes que las demás. */
  enFicha?: boolean;
}) {
  const [rota, setRota] = useState(false);
  // Sin foto (SISTEMA-124): un ícono chico sobre fondo suave, en vez de iniciales
  // gigantes que se comían la tarjeta.
  if (!hasImage || rota) {
    // La pastilla, sólo donde se venden medicamentos (SISTEMA-204).
    const Icono = conMedicamentos() ? Pill : Package;
    return (
      <div
        aria-hidden
        className={`${className} relative flex flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-teal-50/80 via-white to-slate-50`}
      >
        {chica ? (
          <span className="text-sm font-bold tracking-wide text-teal-700/45">
            {iniciales(name)}
          </span>
        ) : (
          <>
            <span className="absolute -right-8 -top-8 size-28 rounded-full bg-teal-100/40" />
            <span className="absolute -bottom-10 -left-6 size-24 rounded-full bg-slate-100/70" />
            <span className="relative flex size-14 items-center justify-center rounded-2xl bg-white text-teal-600/70 shadow-sm ring-1 ring-teal-100">
              <Icono size={26} strokeWidth={1.75} />
            </span>
            <span className="relative text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700/40">
              {iniciales(name)}
            </span>
          </>
        )}
      </div>
    );
  }
  return (
    <div className={`${className} bg-white`}>
      <img
        src={imagenDeProducto(slug, productId, version, foto)}
        alt=""
        loading={enFicha ? "eager" : "lazy"}
        fetchPriority={enFicha ? "high" : undefined}
        decoding="async"
        onError={() => setRota(true)}
        className={`size-full object-contain ${chica ? "p-1" : "p-3"}`}
      />
    </div>
  );
}
