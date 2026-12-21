import { useRef, useState } from "react";
import {
  Check,
  CircleCheck,
  Copy,
  FileText,
  Landmark,
  Paperclip,
  X,
} from "lucide-react";

import type { CuentaTransferida, DatosDeTransferencia } from "./lib/api";
import {
  ACEPTA_COMPROBANTE,
  encabezadoDeCuentas,
  esLaCuentaTransferida,
  filasDeTransferencia,
  problemaDeComprobante,
  tituloDeCuenta,
} from "./lib/formas-de-pago";

/**
 * A qué cuentas transferir (SISTEMA-179): una o varias (su banco, su
 * Mercado Pago…). Cada cuenta es un solo bloque con el banco de título y
 * «Copiar» en lo que se pega en la app del banco.
 */
export function CuentasDeTransferencia({
  cuentas,
  importe,
  transferida,
  onElegir,
  eligiendo = false,
}: {
  cuentas: readonly DatosDeTransferencia[];
  /** El total a transferir, ya formateado; sin él no se muestra. */
  importe?: string | null;
  /** La cuenta que ya quedó indicada en el pedido. */
  transferida?: CuentaTransferida | null;
  /** Con varias cuentas, el cliente indica a cuál transfirió. */
  onElegir?: (posicion: number) => void;
  eligiendo?: boolean;
}) {
  const [copiado, setCopiado] = useState<string | null>(null);
  const copiar = (clave: string, texto: string) => {
    void navigator.clipboard
      ?.writeText(texto)
      .then(() => {
        setCopiado(clave);
        window.setTimeout(
          () => setCopiado((actual) => (actual === clave ? null : actual)),
          2000,
        );
      })
      .catch(() => undefined);
  };
  if (!cuentas.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-slate-800">
        {encabezadoDeCuentas(cuentas.length, importe)}
      </p>
      {cuentas.map((cuenta, indice) => {
        const titulo = tituloDeCuenta(cuenta, indice, cuentas.length);
        const esta = esLaCuentaTransferida(cuenta, transferida);
        const elegible = Boolean(onElegir) && cuentas.length > 1;
        return (
          <div
            key={`${cuenta.cbu ?? ""}|${cuenta.alias ?? ""}|${indice}`}
            className={`overflow-hidden rounded-2xl border bg-white ${
              elegible && esta
                ? "border-teal-600 ring-1 ring-teal-600"
                : "border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-1.5">
              <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800">
                <Landmark
                  size={16}
                  className="shrink-0 text-teal-700"
                  aria-hidden
                />
                <span className="truncate">{titulo}</span>
              </p>
              {elegible ? (
                esta ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-teal-700">
                    <CircleCheck size={15} aria-hidden /> Transferiste acá
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={eligiendo}
                    onClick={() => onElegir!(indice)}
                    className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-teal-700 hover:border-teal-300 hover:bg-teal-50 disabled:opacity-60"
                  >
                    Transferí a esta cuenta
                  </button>
                )
              ) : null}
            </div>
            <dl className="divide-y divide-slate-100">
              {filasDeTransferencia(cuenta).map((fila) => {
                const clave = `${indice}|${fila.etiqueta}`;
                return (
                  <div
                    key={fila.etiqueta}
                    className="flex items-center justify-between gap-3 px-3 py-1.5"
                  >
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-500">
                        {fila.etiqueta}
                      </dt>
                      <dd className="truncate text-sm font-semibold tabular-nums text-slate-900">
                        {fila.valor}
                      </dd>
                    </div>
                    {fila.copiar ? (
                      <button
                        type="button"
                        onClick={() => copiar(clave, fila.copiar!)}
                        aria-label={`Copiar ${fila.etiqueta} de ${titulo}`}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-teal-700 hover:bg-teal-50"
                      >
                        {copiado === clave ? (
                          <>
                            <Check size={15} aria-hidden /> Copiado
                          </>
                        ) : (
                          <>
                            <Copy size={15} aria-hidden /> Copiar
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </dl>
            {cuenta.nota ? (
              <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
                {cuenta.nota}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Elegir el comprobante de la transferencia (opcional): foto o PDF de hasta
 * 10 MB. Avisa antes de subir si el archivo no va.
 */
export function ElegirComprobante({
  archivo,
  onArchivo,
  disabled = false,
  texto = "Adjuntar comprobante (opcional)",
}: {
  archivo: File | null;
  onArchivo: (archivo: File | null) => void;
  disabled?: boolean;
  texto?: string;
}) {
  const selector = useRef<HTMLInputElement>(null);
  const [problema, setProblema] = useState("");
  return (
    <div className="flex flex-col gap-1.5">
      <input
        ref={selector}
        type="file"
        accept={ACEPTA_COMPROBANTE}
        className="hidden"
        aria-label="Elegir el comprobante"
        onChange={(event) => {
          const elegido = event.target.files?.[0] ?? null;
          event.target.value = "";
          if (!elegido) return;
          const falla = problemaDeComprobante(elegido);
          setProblema(falla ?? "");
          if (!falla) onArchivo(elegido);
        }}
      />
      {archivo ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <FileText size={17} className="shrink-0 text-teal-700" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm">
            {archivo.name}
          </span>
          <button
            type="button"
            onClick={() => onArchivo(null)}
            disabled={disabled}
            aria-label="Quitar el comprobante"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => selector.current?.click()}
          disabled={disabled}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-700 disabled:opacity-50"
        >
          <Paperclip size={17} aria-hidden />
          {texto}
        </button>
      )}
      <p className="text-xs text-slate-500">Foto o PDF, hasta 10 MB.</p>
      {problema ? (
        <p role="alert" className="text-xs text-rose-700">
          {problema}
        </p>
      ) : null}
    </div>
  );
}
