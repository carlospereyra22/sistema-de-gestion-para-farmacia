import { useState, type ReactNode } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { Boton } from "./boton";
import { useUnaVez } from "./lib/una-vez";
import { PayableDialog } from "./supplier-payables/dialog";

/**
 * Ventana que muestra cómo va a quedar algo antes de hacerlo (SISTEMA-207):
 * aprobar una empresa, activar la facturación, frenarla. Si falla queda abierta
 * con el motivo; si sale bien, se cierra.
 */
export function ConfirmarConResumen({
  titulo,
  icono,
  renglones = [],
  children,
  motivo,
  boton,
  iconoDelBoton = <Check size={15} />,
  peligro = false,
  bloqueado = false,
  onConfirm,
  onClose,
}: {
  titulo: string;
  icono: ReactNode;
  renglones?: [etiqueta: string, valor: ReactNode][];
  children?: ReactNode;
  /** Pide escribir algo, de al menos `minimo` letras. */
  motivo?: { etiqueta: string; ejemplo: string; minimo: number };
  boton: string;
  iconoDelBoton?: ReactNode;
  peligro?: boolean;
  /** Todavía falta algo para confirmar: una casilla o una consulta. */
  bloqueado?: boolean;
  onConfirm: (motivo: string) => Promise<void>;
  onClose: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const { enviando, unaVez } = useUnaVez();
  const escrito = texto.trim();
  const listo = !bloqueado && (!motivo || escrito.length >= motivo.minimo);
  const cerrar = () => {
    if (!enviando) onClose();
  };
  return (
    <PayableDialog title={titulo} icono={icono} onClose={cerrar}>
      <form
        onSubmit={(evento) => {
          evento.preventDefault();
          if (!listo) return;
          void unaVez(async () => {
            setError("");
            try {
              await onConfirm(escrito);
              onClose();
            } catch (causa) {
              setError(
                causa instanceof Error
                  ? causa.message
                  : "No se pudo completar. Probá de nuevo.",
              );
            }
          });
        }}
      >
        <div className="space-y-3 text-sm leading-6 text-slate-600">
          {children}
        </div>
        {renglones.length > 0 && (
          <dl className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm">
            {renglones.map(([etiqueta, valor]) => (
              <div
                key={etiqueta}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5"
              >
                <dt className="text-slate-500">{etiqueta}</dt>
                <dd className="min-w-0 break-words font-semibold text-slate-800 sm:text-right">
                  {valor}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {motivo && (
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {motivo.etiqueta}
            <textarea
              rows={3}
              maxLength={300}
              required
              disabled={enviando}
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
              placeholder={motivo.ejemplo}
              className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white p-3 text-sm font-normal text-slate-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-50"
            />
            <span className="mt-1 block text-sm font-normal text-slate-500">
              Al menos {motivo.minimo} letras.
            </span>
          </label>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          >
            {error}
          </p>
        )}
        <footer className="mt-6 flex flex-wrap justify-end gap-2">
          <Boton
            icono={<ArrowLeft size={15} />}
            tecla="Esc"
            disabled={enviando}
            onClick={cerrar}
          >
            Volver
          </Boton>
          <Boton
            type="submit"
            variante={peligro ? "peligro" : "primario"}
            icono={iconoDelBoton}
            disabled={enviando || !listo}
          >
            {enviando ? "Un momento…" : boton}
          </Boton>
        </footer>
      </form>
    </PayableDialog>
  );
}
