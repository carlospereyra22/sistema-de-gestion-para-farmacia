import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Barcode, ClipboardList, Printer, X } from "lucide-react";
import { ImprimirEtiquetasDialog } from "./imprimir-etiquetas-dialog";
import { ImprimirProductosDialog } from "./imprimir-productos-dialog";
import { getDocumentTemplate } from "./lib/document-template-api";
import { useEmpresas } from "./lib/empresas";
import {
  guardarPlantillaDeEtiqueta,
  traerPlantillaDeEtiqueta,
} from "./lib/plantilla-etiqueta-api";
import { logoSinFondo } from "./lib/logo-sin-fondo";
import { useRecordado } from "./lib/recordado";
import type {
  CargaDeEtiquetas,
  FiltroDeEtiquetas,
} from "./lib/etiquetas-internas";

/**
 * «Imprimir» de Productos (SISTEMA-184, pedido del usuario): primero se elige
 * qué se imprime, el pedido de cotización o las etiquetas de códigos internos.
 */
export function ImprimirDeProductos({
  cargarEtiquetas,
  ramaDeCategoria,
  puedeConfigurarEtiqueta = false,
  ...cotizacion
}: ComponentProps<typeof ImprimirProductosDialog> & {
  cargarEtiquetas: (filtro: FiltroDeEtiquetas) => Promise<CargaDeEtiquetas>;
  /** Una categoría y las que tiene adentro. */
  ramaDeCategoria: (id: string) => ReadonlySet<string>;
  /** Con permiso de catálogo se cambia el diseño de la etiqueta (SISTEMA-208). */
  puedeConfigurarEtiqueta?: boolean;
}) {
  const [que, setQue] = useState<"cotizacion" | "etiquetas">();
  const volver = () => setQue(undefined);
  const { token, organizationId, branchName } = cotizacion;
  const { empresas, actualId } = useEmpresas();
  const nombre =
    empresas.find((e) => e.id === actualId)?.nombre ??
    empresas[0]?.nombre ??
    branchName;
  // Logo y color de los documentos; sin permiso para verlos, sale sin ellos.
  const [documentos, setDocumentos] = useRecordado<{
    logo: string | null;
    logoMacizo: boolean;
    color: string;
  }>("documentos-para-etiqueta", organizationId);
  useEffect(() => {
    if (que !== "etiquetas") return;
    let vigente = true;
    void getDocumentTemplate(token, organizationId)
      .then(async (plantilla) => {
        const logo = await logoSinFondo(plantilla.logo);
        if (vigente) setDocumentos({ ...logo, color: plantilla.accentColor });
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [que, token, organizationId, setDocumentos]);
  const negocio = useMemo(
    () => ({ nombre, ...documentos }),
    [nombre, documentos],
  );
  if (que === "cotizacion")
    return <ImprimirProductosDialog {...cotizacion} onVolver={volver} />;
  if (que === "etiquetas")
    return (
      <ImprimirEtiquetasDialog
        cargar={cargarEtiquetas}
        categorias={cotizacion.categorias}
        categoriaInicial={cotizacion.filtroInicial?.categoryId}
        ramaDeCategoria={ramaDeCategoria}
        claveDelDiseno={organizationId}
        traerDiseno={() => traerPlantillaDeEtiqueta(token, organizationId)}
        guardarDiseno={
          puedeConfigurarEtiqueta
            ? (plantilla) =>
                guardarPlantillaDeEtiqueta(token, organizationId, plantilla)
            : undefined
        }
        negocio={negocio}
        onVolver={volver}
        onClose={cotizacion.onClose}
      />
    );
  return <ElegirQueImprimir onElegir={setQue} onClose={cotizacion.onClose} />;
}

function ElegirQueImprimir({
  onElegir,
  onClose,
}: {
  onElegir: (que: "cotizacion" | "etiquetas") => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const opcion = (
    que: "cotizacion" | "etiquetas",
    icono: ReactNode,
    titulo: string,
    ayuda: string,
  ) => (
    <button
      type="button"
      onClick={() => onElegir(que)}
      className="group flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-marca-908 hover:bg-marca-970 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-970 text-marca-535 group-hover:bg-white">
        {icono}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-slate-800">
          {titulo}
        </span>
        <span className="mt-0.5 block text-sm text-slate-500">{ayuda}</span>
      </span>
      <ArrowRight
        size={18}
        aria-hidden
        className="shrink-0 text-slate-400 group-hover:text-marca-535"
      />
    </button>
  );
  const contenido = (
    <dialog
      ref={dialog}
      aria-labelledby="que-imprimir-titulo"
      onCancel={(evento) => {
        evento.preventDefault();
        onClose();
      }}
      onKeyDown={(evento) => {
        if (evento.key === "Escape") evento.stopPropagation();
      }}
      className="m-auto w-[min(560px,calc(100vw-32px))] max-w-none overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-velo/40"
    >
      <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-3">
        <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
          <Printer size={20} aria-hidden />
        </span>
        <h2
          id="que-imprimir-titulo"
          className="min-w-0 flex-1 text-lg font-semibold text-slate-800"
        >
          ¿Qué querés imprimir?
        </h2>
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"
        >
          <X size={19} />
        </button>
      </header>
      <div className="space-y-3 p-5">
        {opcion(
          "cotizacion",
          <ClipboardList size={22} aria-hidden />,
          "Lista de cotización",
          "Los productos que necesitás, para pedirle precio a un proveedor.",
        )}
        {opcion(
          "etiquetas",
          <Barcode size={22} aria-hidden />,
          "Códigos internos",
          "Etiquetas de varios productos juntas en hojas A4: todos o los que elijas.",
        )}
      </div>
    </dialog>
  );
  return typeof document === "undefined"
    ? contenido
    : createPortal(contenido, document.body);
}
