import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";

import { pedirArrepentimiento } from "./lib/api";

const CAMPO =
  "h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-[15px] text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";

/**
 * Botón de arrepentimiento (SISTEMA-189): el cliente pide cancelar una compra y
 * recibe en el momento un código de trámite. El pedido le llega a la farmacia
 * en la gestión; no cancela ni devuelve nada solo.
 */
export function VentanaArrepentimiento({
  slug,
  usuario,
  onCerrar,
}: {
  slug: string;
  usuario: { name: string; email: string } | null;
  onCerrar: () => void;
}) {
  const [datos, setDatos] = useState({
    nombre: usuario?.name ?? "",
    mail: usuario?.email ?? "",
    telefono: "",
    pedido: "",
    detalle: "",
  });
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState("");
  const [codigo, setCodigo] = useState("");
  useEffect(() => {
    const tecla = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCerrar();
    };
    document.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onCerrar]);
  const poner = (cambio: Partial<typeof datos>) =>
    setDatos((d) => ({ ...d, ...cambio }));
  const enviar = (event: FormEvent) => {
    event.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setFalla("");
    void pedirArrepentimiento(slug, datos)
      .then((respuesta) => setCodigo(respuesta.codigo))
      .catch((cause: unknown) =>
        setFalla(cause instanceof Error ? cause.message : String(cause)),
      )
      .finally(() => setEnviando(false));
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Botón de arrepentimiento"
      className="velo-carrito fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/60 sm:items-center sm:p-6"
    >
      <div className="pie-seguro flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white text-slate-900 shadow-2xl sm:max-w-lg sm:rounded-3xl">
        <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <h2 className="titulo-diseno min-w-0 flex-1 text-lg font-semibold">
            Botón de arrepentimiento
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onCerrar}
            className="flex size-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
          >
            <X size={18} aria-hidden />
          </button>
        </header>
        {codigo ? (
          <div role="status" className="flex flex-col gap-3 px-5 py-6 text-sm">
            <p>Recibimos tu pedido. Tu código de trámite es:</p>
            <p className="select-all rounded-xl bg-teal-50 py-4 text-center text-2xl font-bold tracking-widest text-teal-900">
              {codigo}
            </p>
            <p className="text-slate-600">
              Guardalo: con ese código te vamos a responder por los datos que
              nos dejaste.
            </p>
            <button
              type="button"
              onClick={onCerrar}
              className="mt-2 h-11 rounded-xl bg-teal-700 font-semibold text-white hover:bg-teal-800"
            >
              Entendido
            </button>
          </div>
        ) : (
          <form
            onSubmit={enviar}
            className="flex flex-col gap-3 overflow-y-auto px-5 py-4 text-sm"
          >
            <p className="leading-relaxed text-slate-600">
              Si te arrepentiste de una compra hecha en este catálogo, dejanos
              tus datos y te contactamos para cancelarla.
            </p>
            <Campo etiqueta="Nombre y apellido">
              <input
                required
                maxLength={120}
                autoComplete="name"
                value={datos.nombre}
                onChange={(e) => poner({ nombre: e.target.value })}
                className={CAMPO}
              />
            </Campo>
            <Campo etiqueta="Mail">
              <input
                type="email"
                required
                maxLength={160}
                autoComplete="email"
                value={datos.mail}
                onChange={(e) => poner({ mail: e.target.value })}
                className={CAMPO}
              />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Teléfono (opcional)">
                <input
                  type="tel"
                  maxLength={40}
                  autoComplete="tel"
                  value={datos.telefono}
                  onChange={(e) => poner({ telefono: e.target.value })}
                  className={CAMPO}
                />
              </Campo>
              <Campo etiqueta="Número de pedido">
                <input
                  required
                  maxLength={40}
                  value={datos.pedido}
                  onChange={(e) => poner({ pedido: e.target.value })}
                  className={CAMPO}
                />
              </Campo>
            </div>
            <Campo etiqueta="Contanos algo más (opcional)">
              <textarea
                rows={3}
                maxLength={1000}
                value={datos.detalle}
                onChange={(e) => poner({ detalle: e.target.value })}
                className={`${CAMPO} h-auto py-2`}
              />
            </Campo>
            {falla ? (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 px-3 py-2 text-rose-800"
              >
                {falla}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={enviando}
              className="h-11 rounded-xl bg-teal-700 font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {enviando ? "Enviando…" : "Enviar pedido"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function Campo({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 font-medium text-slate-700">
      {etiqueta}
      {children}
    </label>
  );
}
