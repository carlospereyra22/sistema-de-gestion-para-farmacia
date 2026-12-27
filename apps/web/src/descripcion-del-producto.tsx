import { useId } from "react";
import { AlignLeft } from "lucide-react";

const LARGO_MAXIMO = 2000;

/**
 * Lo que se lee al tocar la foto del producto, en la gestión y en el catálogo
 * online (SISTEMA-204; en toda la gestión desde SISTEMA-207). No es la nota
 * interna del producto, que nunca se publica.
 */
export function DescripcionDelProducto({
  valor,
  onCambiar,
}: {
  valor: string;
  onCambiar: (valor: string) => void;
}) {
  const id = useId();
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <label
        htmlFor={id}
        className="flex items-center gap-2.5 text-sm font-semibold text-slate-700"
      >
        <AlignLeft size={17} className="text-teal-700" aria-hidden />
        Descripción del producto
      </label>
      <p id={`${id}-ayuda`} className="mt-1 text-xs text-slate-500">
        Opcional. Se lee al tocar la foto, en Productos, en Ventas y en el
        catálogo online: también la ven tus clientes.
      </p>
      <textarea
        id={id}
        aria-describedby={`${id}-ayuda`}
        value={valor}
        onChange={(event) => onCambiar(event.target.value)}
        rows={4}
        maxLength={LARGO_MAXIMO}
        placeholder="Ej. Para qué sirve, qué trae, medidas o materiales."
        className="mt-3 w-full resize-y rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400"
      />
      {valor.length > LARGO_MAXIMO - 200 ? (
        <p className="mt-1 text-right text-xs tabular-nums text-slate-500">
          {valor.length} de {LARGO_MAXIMO}
        </p>
      ) : null}
    </section>
  );
}
