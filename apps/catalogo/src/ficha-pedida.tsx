import { X } from "lucide-react";

/** El aviso de que la ficha no se pudo abrir, arriba y a la vista. */
export function AvisoDeFicha({
  aviso,
  onCerrar,
}: {
  aviso: string;
  onCerrar: () => void;
}) {
  if (!aviso) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-4 top-24 z-[70] mx-auto flex w-fit max-w-md items-center gap-3 rounded-xl border border-teal-200 bg-white py-2 pl-4 pr-2 text-sm font-medium text-slate-800 shadow-lg"
    >
      {aviso}
      <button
        type="button"
        aria-label="Cerrar el aviso"
        onClick={onCerrar}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
