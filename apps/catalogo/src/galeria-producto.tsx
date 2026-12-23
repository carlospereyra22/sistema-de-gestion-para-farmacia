import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { FotoProducto } from "./foto-producto";
import type { ProductoCatalogo } from "./lib/api";

/**
 * Fotos del producto ampliado (SISTEMA-184): empieza por la principal y se
 * pasan tocando la foto, con las flechas, deslizando el dedo o el teclado.
 */
export function GaleriaProducto({
  slug,
  producto,
  className,
}: {
  slug: string;
  producto: ProductoCatalogo;
  className: string;
}) {
  const fotos = [undefined, ...(producto.fotos ?? [])];
  const total = fotos.length;
  const [indice, setIndice] = useState(0);
  const desde = useRef<number | undefined>(undefined);
  const deslizo = useRef(false);
  const pasar = (paso: number) =>
    setIndice((actual) => (actual + paso + total) % total);
  useEffect(() => {
    if (total < 2) return;
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") setIndice((i) => (i + 1) % total);
      if (event.key === "ArrowLeft") setIndice((i) => (i - 1 + total) % total);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [total]);
  const ver = (foto: string | undefined, clases: string, chica = false) => (
    <FotoProducto
      key={foto ?? "principal"}
      slug={slug}
      productId={producto.id}
      name={producto.name}
      hasImage={producto.hasImage}
      version={producto.imageVersion}
      foto={foto}
      chica={chica}
      // La grande se pide antes que las miniaturas (SISTEMA-189).
      enFicha={!chica}
      className={clases}
    />
  );
  if (total < 2) return ver(undefined, className);
  return (
    <div className={`relative flex flex-col bg-white ${className}`}>
      <button
        type="button"
        aria-label={`Foto ${indice + 1} de ${total}. Ver la siguiente`}
        onClick={() => {
          // Deslizar ya la pasó: el toque que queda no la pasa de nuevo.
          if (!deslizo.current) pasar(1);
          deslizo.current = false;
        }}
        onTouchStart={(event) => {
          desde.current = event.touches[0]?.clientX;
          deslizo.current = false;
        }}
        onTouchEnd={(event) => {
          const hasta = event.changedTouches[0]?.clientX;
          if (desde.current === undefined || hasta === undefined) return;
          const recorrido = hasta - desde.current;
          if (Math.abs(recorrido) < 40) return;
          deslizo.current = true;
          pasar(recorrido < 0 ? 1 : -1);
          event.preventDefault();
        }}
        className="min-h-0 w-full flex-1 cursor-pointer"
      >
        {ver(fotos[indice], "size-full")}
      </button>
      {(
        [
          [-1, "Foto anterior", "left-2", ChevronLeft],
          [1, "Foto siguiente", "right-2", ChevronRight],
        ] as const
      ).map(([paso, texto, donde, Icono]) => (
        <button
          key={texto}
          type="button"
          aria-label={texto}
          onClick={() => pasar(paso)}
          className={`absolute top-[calc(50%-2rem)] flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow ring-1 ring-slate-200 hover:text-teal-700 ${donde}`}
        >
          <Icono size={20} aria-hidden />
        </button>
      ))}
      <div className="flex shrink-0 justify-center gap-2 overflow-x-auto px-3 pb-3 pt-1">
        {fotos.map((foto, i) => (
          <button
            key={foto ?? "principal"}
            type="button"
            aria-label={`Ver foto ${i + 1}`}
            aria-current={i === indice}
            onClick={() => setIndice(i)}
            className={`size-12 shrink-0 overflow-hidden rounded-lg border bg-white ${i === indice ? "border-teal-600 ring-2 ring-teal-200" : "border-slate-200"}`}
          >
            {ver(foto, "size-full", true)}
          </button>
        ))}
      </div>
    </div>
  );
}
