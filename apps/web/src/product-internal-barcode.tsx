import { useEffect, useRef, useState } from "react";
import { Barcode, X } from "lucide-react";
import { ElegirTipoDeCodigo } from "./elegir-tipo-de-codigo";
import { EtiquetaDelProducto } from "./etiqueta-del-producto";
import {
  productInternalBarcode,
  proponerCodigoInterno,
  type PropuestaDeCodigo,
} from "./lib/api";
import { SinConexionError } from "./lib/api-fetch";
import type { ProductoDeEtiqueta } from "./lib/barcode-labels";
import type { TipoDeCodigo } from "./lib/etiquetas-internas";
import {
  useDisenoDeEtiqueta,
  useNegocioDeEtiqueta,
} from "./lib/use-etiqueta-de-la-empresa";

type DatosDeEtiqueta = Pick<
  ProductoDeEtiqueta,
  "presentacion" | "marca" | "precioMinor"
>;

/** Lo que ocupan la vista previa, la franja y la cantidad. */
const ALTO_DE_LA_ETIQUETA = "min-h-[30.5rem]";

export function ProductInternalBarcode({
  token,
  organizationId,
  productId,
  draftName,
  draftSaleUnit,
  datosGuardados,
  datosDelFormulario,
  codigoDelEnvase,
  tieneCodigo = false,
  pending,
  propuesta,
  onPendingChange,
}: {
  token: string;
  organizationId: string;
  productId?: string;
  draftName: string;
  draftSaleUnit: "BOX" | "BLISTER" | "UNIT";
  /** Lo demás que puede llevar la etiqueta, como está guardado. */
  datosGuardados?: DatosDeEtiqueta;
  /** Lo mismo, como está escrito: vale mientras el código no se guardó. */
  datosDelFormulario?: DatosDeEtiqueta;
  /** El de barras del producto: se imprime con el mismo diseño (SISTEMA-214). */
  codigoDelEnvase?: string;
  /** Ya se sabe que tiene código interno: se reserva el lugar de la etiqueta. */
  tieneCodigo?: boolean;
  pending: boolean;
  /** El código ya generado y todavía sin guardar. */
  propuesta?: PropuestaDeCodigo;
  onPendingChange: (pending: boolean, propuesta?: PropuestaDeCodigo) => void;
}) {
  const [open, setOpen] = useState(false);
  const [data, setData] =
    useState<Awaited<ReturnType<typeof productInternalBarcode>>>();
  const [tipo, setTipo] = useState<TipoDeCodigo>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const diseno = useDisenoDeEtiqueta(token, organizationId, open);
  const negocio = useNegocioDeEtiqueta(token, organizationId, open);
  const lock = useRef(false);
  const generation = useRef(0);
  useEffect(() => {
    const element = dialog.current;
    if (open) element?.showModal();
    return () => element?.close();
  }, [open]);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function load() {
    if (!productId) {
      setData({ name: draftName, saleUnit: draftSaleUnit, code: null });
      return;
    }
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const current = generation.current;
    try {
      const result = await productInternalBarcode(
        token,
        organizationId,
        productId,
      );
      if (current !== generation.current) return;
      setData(result);
    } catch (error) {
      if (current === generation.current)
        setError(
          error instanceof Error
            ? error.message
            : "No se pudo obtener el código.",
        );
    } finally {
      lock.current = false;
      if (current === generation.current) setBusy(false);
    }
  }
  // Se genera al momento para verlo e imprimirlo; recién se guarda con el
  // producto. Sin conexión queda pedido y se crea al guardar.
  async function generar() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const current = generation.current;
    try {
      const nueva = await proponerCodigoInterno(
        token,
        organizationId,
        productId,
      );
      if (current !== generation.current) return;
      onPendingChange(true, nueva);
    } catch (error) {
      if (current !== generation.current) return;
      if (error instanceof SinConexionError) onPendingChange(true);
      else
        setError(
          error instanceof Error
            ? error.message
            : "No se pudo generar el código.",
        );
    } finally {
      lock.current = false;
      if (current === generation.current) setBusy(false);
    }
  }
  const interno = data?.code ?? null;
  // Abre con el que tiene; si están los dos, con el interno.
  const conElDelEnvase =
    Boolean(codigoDelEnvase) &&
    (tipo ?? (tieneCodigo || interno || pending ? "interno" : "envase")) ===
      "envase";
  const guardado = conElDelEnvase
    ? Boolean(productId && data)
    : interno !== null;
  const code = conElDelEnvase
    ? codigoDelEnvase
    : (interno ?? (pending ? propuesta?.code : undefined));
  // Antes de guardar, la etiqueta sale con lo que se escribió en el formulario.
  const nombre = guardado ? data!.name : draftName.trim();
  const saleUnit = guardado ? data!.saleUnit : draftSaleUnit;
  const unit =
    saleUnit === "BLISTER" ? "Blíster" : saleUnit === "BOX" ? "Caja" : "Unidad";
  const datos = guardado ? datosGuardados : datosDelFormulario;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setTipo(undefined);
          setData(undefined);
          void load();
        }}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-teal-700 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
      >
        <Barcode size={17} />
        {pending && propuesta ? propuesta.code : "Códigos y etiquetas"}
      </button>
      <dialog
        ref={dialog}
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) setOpen(false);
        }}
        // Si Chrome lo cierra igual (Esc repetido), el estado lo acompaña.
        onClose={() => setOpen(false)}
        aria-labelledby="barcode-title"
        style={{ width: "min(560px, calc(100vw - 32px))" }}
        tabIndex={-1}
        className="m-auto max-h-[90dvh] overflow-y-auto rounded-2xl border-0 bg-white p-6 shadow-xl outline-none backdrop:bg-velo/40"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 id="barcode-title" className="text-lg font-semibold">
              Códigos y etiquetas
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {nombre || "Nuevo producto"} ·{" "}
              {guardado ? "Datos guardados" : "Sin guardar todavía"}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-label="Cerrar etiquetas"
            onClick={() => setOpen(false)}
            className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={20} />
          </button>
        </header>
        {codigoDelEnvase && (
          <div className="mt-4">
            <ElegirTipoDeCodigo
              valor={conElDelEnvase ? "envase" : "interno"}
              onCambio={setTipo}
            />
          </div>
        )}
        {conElDelEnvase ? (
          <div className="h-4" />
        ) : (
          <p className="my-4 text-sm leading-relaxed text-slate-500">
            Un código propio para escanear este producto, sin reemplazar el
            original ni cambiar precios o stock.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="my-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800"
          >
            {error}
            <button
              type="button"
              disabled={busy}
              onClick={() => void (data ? generar() : load())}
              className="ml-2 underline"
            >
              Reintentar
            </button>
          </p>
        )}
        {busy && (
          // Con el alto de lo que viene: la ventana no crece al llegar. Al
          // generar no ocupa lugar: crecía por el cartel y otra vez al llegar.
          <p
            role="status"
            className={
              data
                ? "sr-only"
                : `aparece-si-tarda text-sm ${tieneCodigo ? ALTO_DE_LA_ETIQUETA : "min-h-[14.125rem]"}`
            }
          >
            Preparando código…
          </p>
        )}
        {data && !code && !conElDelEnvase && (
          <div className="rounded-xl border border-dashed border-teal-200 bg-teal-50/50 p-5 text-center">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-teal-700">
              <Barcode size={28} aria-hidden="true" />
            </span>
            <p className="mb-1 font-medium text-slate-800">
              {pending
                ? "Código interno pendiente de guardar"
                : "Todavía no tiene código interno"}
            </p>
            <p className="mb-4 text-sm text-slate-500">
              {pending
                ? "Sin conexión no se puede mostrar el código: se crea al guardar el producto, y ahí podés imprimir las etiquetas."
                : "Generalo para verlo e imprimir las etiquetas. Se guarda junto con el producto."}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (pending) onPendingChange(false);
                else void generar();
              }}
              className="rounded-lg bg-teal-700 px-4 py-2 text-white disabled:opacity-40"
            >
              {pending ? "Descartar generación" : "Generar código interno"}
            </button>
          </div>
        )}
        {code && (!conElDelEnvase || data || error) && (
          <>
            {!guardado && !conElDelEnvase && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="min-w-0 flex-1 basis-40">
                  Este código se guarda cuando guardás el producto. Si cancelás,
                  se descarta y las etiquetas impresas no sirven.
                  {nombre
                    ? ""
                    : " Todavía no escribiste el nombre: la etiqueta sale sin él."}
                </p>
                <button
                  type="button"
                  onClick={() => onPendingChange(false)}
                  className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 hover:bg-amber-100"
                >
                  Descartar código
                </button>
              </div>
            )}
            {diseno.fallo && (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                No se pudo traer el diseño de la etiqueta
                {diseno.esElUltimoVisto
                  ? ": se usa el último visto."
                  : ": sale la de siempre."}
                <button
                  type="button"
                  onClick={diseno.reintentar}
                  className="ml-2 underline"
                >
                  Reintentar
                </button>
              </p>
            )}
            {diseno.listo ? (
              <EtiquetaDelProducto
                producto={{
                  nombre,
                  codigo: code,
                  marca: datos?.marca,
                  precioMinor: datos?.precioMinor,
                  // Sin presentación cargada, al menos dice caja, blíster o unidad.
                  presentacion: datos?.presentacion?.trim() || unit,
                }}
                plantilla={diseno.plantilla}
                negocio={negocio}
                ocupado={busy}
                onError={setError}
              />
            ) : (
              <p
                role="status"
                className={`aparece-si-tarda text-sm ${ALTO_DE_LA_ETIQUETA}`}
              >
                Trayendo el diseño de la etiqueta…
              </p>
            )}
          </>
        )}
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-400">
          {guardado
            ? "Se usan los datos guardados. Si cambiaste el nombre, el precio u otro dato, guardá el producto antes de imprimir."
            : conElDelEnvase
              ? "Sale con lo que escribiste en el formulario, todavía sin guardar."
              : "Podés cerrar esta ventana: el código queda en el formulario hasta que guardes o canceles el producto."}
        </p>
      </dialog>
    </>
  );
}
