import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileText, Printer, ReceiptText } from "lucide-react";

import type { ContextoCatalogo } from "./catalogo";
import {
  getMiComprobante,
  getMiRecibo,
  type ComprobanteDeCuenta,
  type ReciboDeCuenta,
} from "./lib/api";
import { volverDelDocumento } from "./lib/cuenta";
import { documentoDeCuenta, documentoDeRecibo } from "./lib/documento";

type Documento = "remito" | "factura" | "interno";

const NOMBRE: Record<Documento, string> = {
  remito: "Remito",
  factura: "Factura",
  interno: "Comprobante",
};

/** Pide un dato del portal una vez por dirección. */
function useDato<T>(pedir: () => Promise<T>, clave: string) {
  const [dato, setDato] = useState<T>();
  const [falla, setFalla] = useState("");
  useEffect(() => {
    let vigente = true;
    setDato(undefined);
    setFalla("");
    void pedir()
      .then((resultado) => {
        if (vigente) setDato(resultado);
      })
      .catch((cause: unknown) => {
        if (vigente)
          setFalla(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide por clave
  }, [clave]);
  return { dato, falla };
}

/**
 * Remito o factura de un comprobante de "Mi cuenta" (SISTEMA-124). Desde SISTEMA-124 es
 * el mismo documento que imprime la gestión (diseño único, con la plantilla
 * de la droguería).
 */
export function CatalogoPublicoComprobante({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug } = contexto;
  const { saleId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const { dato: datos, falla } = useDato<ComprobanteDeCuenta>(
    () => getMiComprobante(slug, saleId),
    `${slug}/${saleId}`,
  );
  const doc = params.get("doc");
  // Abierto desde un pedido (SISTEMA-132): se conserva al cambiar de hoja.
  const pedidoId = params.get("pedido");
  const pedido: Documento =
    doc === "factura" || doc === "interno" ? doc : "remito";
  // Los que tiene esta venta (SISTEMA-129: el comprobante interno siempre).
  // Facturada, se ve la factura; si no, el comprobante interno (SISTEMA-129).
  const disponibles = (["remito", "interno", "factura"] as const).filter(
    (d) => datos?.[d] && !(d === "interno" && datos.factura),
  );
  const visible: Documento | null = !datos
    ? null
    : disponibles.includes(pedido)
      ? pedido
      : (disponibles[0] ?? null);
  const html = datos && visible ? documentoDeCuenta(datos, visible) : null;
  return (
    <VisorDeDocumento
      volver={volverDelDocumento(slug, pedidoId)}
      html={html}
      falla={falla}
      cargando={!datos && !falla}
      titulo={visible ? NOMBRE[visible] : "Comprobante"}
      clave={visible ?? ""}
      opciones={
        disponibles.length > 1 ? (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {disponibles.map((doc) => (
              <button
                key={doc}
                type="button"
                onClick={() =>
                  setParams(
                    {
                      ...(doc === "remito" ? {} : { doc }),
                      ...(pedidoId ? { pedido: pedidoId } : {}),
                    },
                    { replace: true },
                  )
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${
                  visible === doc
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {doc !== "factura" ? (
                  <FileText size={15} aria-hidden />
                ) : (
                  <ReceiptText size={15} aria-hidden />
                )}
                {NOMBRE[doc]}
              </button>
            ))}
          </div>
        ) : null
      }
    />
  );
}

/** Recibo de un pago de "Mi cuenta" (SISTEMA-124), igual al que imprime la gestión. */
export function CatalogoPublicoRecibo({
  contexto,
}: {
  contexto: ContextoCatalogo;
}) {
  const { slug } = contexto;
  const { movementId = "" } = useParams();
  const { dato, falla } = useDato<ReciboDeCuenta>(
    () => getMiRecibo(slug, movementId),
    `${slug}/${movementId}`,
  );
  return (
    <VisorDeDocumento
      volver={volverDelDocumento(slug, null)}
      html={dato ? documentoDeRecibo(dato) : null}
      falla={falla}
      cargando={!dato && !falla}
      titulo="Recibo"
      clave="recibo"
    />
  );
}

/**
 * El documento en un marco aparte (no hereda los estilos del catálogo) con el
 * botón para imprimirlo o guardarlo como PDF: se imprime sólo la hoja.
 */
function VisorDeDocumento({
  volver,
  html,
  falla,
  cargando,
  titulo,
  clave,
  opciones,
}: {
  volver: { ruta: string; texto: string };
  html: string | null;
  falla: string;
  cargando: boolean;
  titulo: string;
  clave: string;
  opciones?: ReactNode;
}) {
  const marco = useRef<HTMLIFrameElement>(null);
  const [alto, setAlto] = useState(1123);

  // El marco toma el alto de su documento: se desplaza la página, no el marco.
  const medir = () => {
    // El alto del contenido (el del documento nunca es menor que el marco).
    const cuerpo = marco.current?.contentDocument?.body;
    if (cuerpo) setAlto(Math.ceil(cuerpo.getBoundingClientRect().height));
  };
  useEffect(() => {
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  const imprimir = async () => {
    const documento = marco.current?.contentDocument;
    const ventana = marco.current?.contentWindow;
    if (!documento || !ventana) return;
    // El logo y la letra cargados antes de abrir la impresión.
    await Promise.all(
      Array.from(documento.images).map((i) => i.decode().catch(() => null)),
    );
    await documento.fonts?.ready;
    ventana.focus();
    ventana.print();
  };

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to={volver.ruta}
          className="mr-auto inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft size={16} aria-hidden /> {volver.texto}
        </Link>
        {opciones}
        {html ? (
          <button
            type="button"
            onClick={() => void imprimir()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <Printer size={16} aria-hidden /> Imprimir o guardar PDF
          </button>
        ) : null}
      </div>

      {falla ? (
        <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
          {falla}
        </p>
      ) : null}
      {cargando ? (
        <div className="aspect-[210/297] w-full animate-pulse rounded-lg bg-white shadow-sm" />
      ) : null}

      {html ? (
        <iframe
          key={clave}
          ref={marco}
          title={titulo}
          srcDoc={html}
          onLoad={medir}
          // Sólo el HTML que arma el propio sitio; sin scripts.
          sandbox="allow-same-origin allow-modals"
          style={{ height: alto }}
          className="w-full overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-slate-200"
        />
      ) : null}
    </div>
  );
}
