import { useEffect, useState } from "react";
import type { ConstanciaArca } from "@gestion/contracts";
import { Download, FileCheck2, FileText, Info } from "lucide-react";
import { Boton } from "./boton";
import { Espera } from "./espera";
import { pesoLegible } from "./lib/archivos-chat";
import { formatearCuit } from "./lib/cuit";
import { fechaDelInstante } from "./lib/finanzas";
import { PayableDialog } from "./supplier-payables/dialog";

/** Constancias que subió la empresa (SISTEMA-207), para abrirlas acá mismo. */
export function ListaDeConstancias({
  constancias,
  cuit,
  cargar,
}: {
  constancias: readonly ConstanciaArca[];
  /** El que tiene cargado hoy la empresa. */
  cuit: string;
  cargar: (id: string) => Promise<Blob>;
}) {
  const [abierta, setAbierta] = useState<ConstanciaArca>();
  return (
    <>
      <ul className="divide-y divide-slate-100">
        {constancias.map((constancia) => (
          <li
            key={constancia.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div className="min-w-0 flex-1 basis-40 text-sm">
              <p className="break-words font-semibold text-slate-800">
                {constancia.nombre}
              </p>
              <p className="mt-0.5 text-slate-500">
                {fechaDelInstante(constancia.fecha)} ·{" "}
                {pesoLegible(constancia.tamano)}
                {constancia.cuit !== cuit && " · de otro CUIT"}
              </p>
            </div>
            <Boton
              icono={<FileText size={15} />}
              onClick={() => setAbierta(constancia)}
            >
              Ver
            </Boton>
          </li>
        ))}
      </ul>
      {abierta && (
        <VerConstancia
          constancia={abierta}
          cuit={cuit}
          cargar={() => cargar(abierta.id)}
          onClose={() => setAbierta(undefined)}
        />
      )}
    </>
  );
}

/**
 * La constancia a la vista, sin bajarla. El servidor ya controló que sea un PDF
 * o una foto; acá sólo se muestran esos dos tipos.
 */
function VerConstancia({
  constancia,
  cuit,
  cargar,
  onClose,
}: {
  constancia: ConstanciaArca;
  cuit: string;
  cargar: () => Promise<Blob>;
  onClose: () => void;
}) {
  const [archivo, setArchivo] = useState<{ url: string; tipo: string }>();
  const [error, setError] = useState("");
  // La ventana se abre para una constancia: `cargar` no cambia mientras está.
  const [pedir] = useState(() => cargar);
  useEffect(() => {
    let activo = true;
    let url = "";
    pedir()
      .then((contenido) => {
        if (!activo) return;
        url = URL.createObjectURL(contenido);
        setArchivo({ url, tipo: contenido.type });
      })
      .catch((causa: unknown) => {
        if (activo)
          setError(
            causa instanceof Error
              ? causa.message
              : "No se pudo traer el archivo.",
          );
      });
    return () => {
      activo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [pedir]);
  const esImagen = archivo?.tipo.startsWith("image/");
  const esPdf = archivo?.tipo.startsWith("application/pdf");
  return (
    <PayableDialog
      amplio
      title={constancia.nombre}
      icono={<FileCheck2 size={20} />}
      onClose={onClose}
    >
      {constancia.cuit !== cuit && (
        <p className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
          Se subió cuando la empresa tenía cargado otro CUIT (
          {formatearCuit(constancia.cuit)}). Para el actual hace falta otra.
        </p>
      )}
      <div className="grid h-[62dvh] place-items-center overflow-auto rounded-xl border border-slate-200 bg-slate-100">
        {error ? (
          <p role="alert" className="px-4 text-center text-sm text-rose-800">
            {error}
          </p>
        ) : !archivo ? (
          <Espera>Abriendo la constancia…</Espera>
        ) : esImagen ? (
          <img
            src={archivo.url}
            alt={`Constancia ${constancia.nombre}`}
            className="max-w-full"
          />
        ) : esPdf ? (
          <iframe
            src={archivo.url}
            title={`Constancia ${constancia.nombre}`}
            className="size-full border-0"
          />
        ) : (
          <p className="px-4 text-center text-sm text-slate-600">
            No se puede mostrar acá. Descargala para verla.
          </p>
        )}
      </div>
      <footer className="mt-4 flex justify-end">
        <Boton
          icono={<Download size={15} />}
          disabled={!archivo}
          onClick={() => {
            if (!archivo) return;
            const enlace = document.createElement("a");
            enlace.href = archivo.url;
            enlace.download = constancia.nombre;
            enlace.click();
          }}
        >
          Descargar
        </Boton>
      </footer>
    </PayableDialog>
  );
}
