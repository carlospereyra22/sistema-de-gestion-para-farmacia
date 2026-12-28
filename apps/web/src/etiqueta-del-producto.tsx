import type { PlantillaDeEtiqueta } from "@gestion/contracts";
import { BadgePercent, Printer } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Boton } from "./boton";
import { FilaConLlave } from "./fila-con-llave";
import {
  BARRA_MINIMA,
  barraMasFina,
  etiquetasDeProductosHtml,
  medidasDeEtiqueta,
  muestraDeEtiquetaHtml,
  porHoja,
  type NegocioDeEtiqueta,
  type ProductoDeEtiqueta,
} from "./lib/barcode-labels";
import { printTicketFrame } from "./lib/browser-ticket-print";

const MAXIMO = 210;
/** Lugar de la vista previa, en píxeles. */
const VISTA = { ancho: 280, alto: 200 };
const PX_POR_MM = 96 / 25.4;

/**
 * Vista previa e impresión de las etiquetas de un producto, con el diseño que
 * la empresa configuró en «Imprimir etiquetas» (SISTEMA-208).
 */
export function EtiquetaDelProducto({
  producto,
  plantilla,
  negocio,
  ocupado = false,
  onError,
}: {
  producto: ProductoDeEtiqueta;
  plantilla: PlantillaDeEtiqueta;
  negocio: NegocioDeEtiqueta;
  ocupado?: boolean;
  onError: (mensaje: string) => void;
}) {
  const { tamano } = plantilla;
  const cada = porHoja(tamano, plantilla);
  const { ancho, alto } = medidasDeEtiqueta(tamano, plantilla);
  const [elegidas, setElegidas] = useState<number>();
  // La franja de oferta la decide la persona, como en la impresión de varios.
  const [franja, setFranja] = useState<boolean>();
  const conFranja = franja ?? plantilla.oferta?.visible ?? false;
  const [cargado, setCargado] = useState<string>();
  const marco = useRef<HTMLIFrameElement>(null);
  const copias = elegidas ?? Math.min(MAXIMO, cada);
  const valida = Number.isInteger(copias) && copias >= 1 && copias <= MAXIMO;
  const { nombre, codigo, presentacion, marca, precioMinor } = producto;
  const una = useMemo(
    () => ({
      nombre,
      codigo,
      presentacion,
      marca,
      precioMinor,
      oferta: conFranja,
    }),
    [nombre, codigo, presentacion, marca, precioMinor, conFranja],
  );
  const muestra = useMemo(
    () =>
      muestraDeEtiquetaHtml(
        una,
        tamano,
        plantilla,
        negocio,
        Math.min(
          (VISTA.ancho - 16) / (ancho * PX_POR_MM),
          (VISTA.alto - 16) / (alto * PX_POR_MM),
          2,
        ),
      ),
    [una, tamano, plantilla, negocio, ancho, alto],
  );
  const html = useMemo(
    () =>
      valida
        ? etiquetasDeProductosHtml(
            [{ ...una, copias }],
            tamano,
            plantilla,
            negocio,
          )
        : "",
    [valida, una, copias, tamano, plantilla, negocio],
  );
  const faltaPrecio =
    !Number(precioMinor) &&
    plantilla.bloques.some((b) => b.tipo === "precio" && b.visible);
  // Un código largo ocupa más: en una etiqueta chica no se leería.
  const barrasFinas =
    (barraMasFina(tamano, plantilla, codigo) ?? BARRA_MINIMA) < BARRA_MINIMA;
  const hojas = valida ? Math.ceil(copias / cada) : 0;
  return (
    <>
      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-slate-500">
          Vista previa de una etiqueta
        </p>
        <div className="mx-auto grid max-w-72 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
          <iframe
            title={`Etiqueta de ${nombre || "producto sin nombre"}, código ${codigo}`}
            sandbox=""
            srcDoc={muestra}
            scrolling="no"
            tabIndex={-1}
            style={{ width: VISTA.ancho, height: VISTA.alto }}
            className="pointer-events-none max-w-full border-0"
          />
        </div>
        <p className="mt-3 text-center text-xs text-slate-500">
          Es el diseño de tu empresa. Se cambia en Productos → Imprimir →
          Etiquetas → Configurar etiqueta.
        </p>
      </div>
      {faltaPrecio && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          El producto no tiene precio: la etiqueta sale sin él.
        </p>
      )}
      {barrasFinas && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Las barras salen muy finas y muchos lectores no las leen: usá una
          etiqueta más ancha.
        </p>
      )}
      <div className="mb-4 rounded-xl border border-slate-200 px-3">
        <FilaConLlave
          icono={<BadgePercent size={18} />}
          texto="Franja de oferta"
          valor={conFranja}
          onCambio={setFranja}
        />
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Cantidad de etiquetas
          <input
            type="number"
            min={1}
            max={MAXIMO}
            step={1}
            value={copias || ""}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
            onChange={(event) => setElegidas(Number(event.target.value))}
            className="mt-1 block h-10 w-24 rounded-lg border px-3"
          />
        </label>
        <p className="min-w-0 flex-1 basis-32 text-xs text-slate-500">
          {ancho.toLocaleString("es-AR")} × {alto.toLocaleString("es-AR")} mm ·{" "}
          {cada} por hoja
          {hojas > 0 && ` · ${hojas} ${hojas === 1 ? "hoja" : "hojas"} A4`}
        </p>
        <Boton
          variante="primario"
          icono={<Printer size={15} />}
          disabled={ocupado || !html || cargado !== html}
          onClick={() => {
            if (marco.current)
              void printTicketFrame(marco.current).catch((causa) =>
                onError(
                  causa instanceof Error
                    ? causa.message
                    : "No se pudo imprimir.",
                ),
              );
          }}
        >
          Imprimir
        </Boton>
      </div>
      {!valida && (
        <p role="alert" className="mb-3 text-sm text-rose-700">
          Elegí de 1 a {MAXIMO} etiquetas.
        </p>
      )}
      <p className="mb-3 text-xs text-slate-500">
        Papel A4 común para recortar. Imprimí al 100%, sin ajustar a página ni
        encabezados. Probá una etiqueta antes de imprimir muchas.
      </p>
      {html && (
        <iframe
          ref={marco}
          title="Documento de impresión de etiquetas A4"
          aria-hidden="true"
          tabIndex={-1}
          srcDoc={html}
          onLoad={() => setCargado(html)}
          className="pointer-events-none fixed h-px w-px opacity-0"
        />
      )}
    </>
  );
}
