import { useEffect, useId, useRef, useState } from "react";
import type { ThermalTicket } from "@gestion/contracts";
import {
  Eye,
  FileText,
  ImageOff,
  Maximize2,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { A4PreviewDialog } from "./a4-preview-dialog";
import { a4DocumentHtml } from "./lib/a4-document";
import { getTicketHeader } from "./lib/api";
import {
  comercioDelEncabezado,
  comprobanteDeEjemplo,
} from "./lib/comprobante-de-ejemplo";
import {
  getDocumentTemplate,
  saveDocumentLogo,
  saveDocumentTemplate,
} from "./lib/document-template-api";
import { StatusToast } from "./status-toast";
import { HojaA4EnChico } from "./vista-previa-comprobante";
import { prepareProductImage } from "./lib/prepare-product-image";
import { SinRespuesta } from "./sin-respuesta";
import { useEnPantalla, useMarcaEnPantalla } from "./lib/en-pantalla";

const ACCENTS = [
  "#087f70",
  "#0369a1",
  "#4f46e5",
  "#be123c",
  "#b45309",
  "#334155",
];
const FOOTER_MAX = 600;

type Draft = {
  accentColor: string;
  footerText: string;
  logo: string | null;
  logoChanged: boolean;
};

export function OrganizationDocumentTemplate({
  token,
  organizationId,
}: {
  token: string;
  organizationId: string;
}) {
  const formId = useId();
  // Lo cambiado sin guardar sigue al ir a otra pantalla y volver (SISTEMA-194).
  const dirty = useMarcaEnPantalla("plantilla-a4.tocada");
  const [draft, setDraft] = useEnPantalla<Draft | undefined>(
    "plantilla-a4",
    undefined,
  );
  const [store, setStore] = useEnPantalla<ThermalTicket["store"]>(
    "plantilla-a4.comercio",
    { name: "" },
  );
  // Sin uno propio, el comprobante sale con el de los tickets y la cabecera.
  const [logoDelTicket, setLogoDelTicket] = useEnPantalla<string | null>(
    "plantilla-a4.logo-del-ticket",
    null,
  );
  const [message, setMessage] = useState("");
  const [intento, setIntento] = useState(0);
  const [guardado, setGuardado] = useState("");
  const [busy, setBusy] = useState(false);
  const [fullPreview, setFullPreview] = useState(false);
  const [fecha] = useState(() => new Date().toISOString());
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    void Promise.all([
      getDocumentTemplate(token, organizationId),
      getTicketHeader(token, organizationId),
    ])
      .then(([template, header]) => {
        if (!active) return;
        // El A4 toma nombre y datos del encabezado del ticket.
        setStore(comercioDelEncabezado(header));
        setLogoDelTicket(header.logoImage ?? null);
        if (!dirty.current)
          setDraft({
            accentColor: template.accentColor,
            footerText: template.footerText,
            logo: template.logoPropio === false ? null : template.logo,
            logoChanged: false,
          });
      })
      .catch((cause: unknown) => {
        if (active)
          setMessage(
            cause instanceof Error ? cause.message : "No se pudo cargar.",
          );
      });
    return () => {
      active = false;
    };
  }, [
    token,
    organizationId,
    intento,
    dirty,
    setDraft,
    setStore,
    setLogoDelTicket,
  ]);
  const change = (next: Partial<Draft>) => {
    dirty.current = true;
    setMessage("");
    setDraft((current) => (current ? { ...current, ...next } : current));
  };
  const save = async () => {
    if (!draft || pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (draft.logoChanged)
        await saveDocumentLogo(token, organizationId, draft.logo);
      const saved = await saveDocumentTemplate(token, organizationId, {
        accentColor: draft.accentColor,
        footerText: draft.footerText,
      });
      setDraft({ ...draft, ...saved, logoChanged: false });
      dirty.current = false;
      setGuardado(
        "Plantilla A4 guardada. Se usa en los próximos comprobantes.",
      );
    } catch (cause) {
      setMessage(
        cause instanceof Error ? cause.message : "No se pudo guardar.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const logo = draft?.logo ?? logoDelTicket;
  const muestra = draft
    ? a4DocumentHtml(comprobanteDeEjemplo(store, fecha), { ...draft, logo })
    : "";
  return (
    // Mientras llega se guarda su lugar, como en los tickets (SISTEMA-194).
    <section
      className={`mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 ${
        draft || message
          ? ""
          : "min-h-[81rem] sm:min-h-[89rem] lg:min-h-[57rem]"
      }`}
    >
      <header className="flex items-start gap-3 border-b border-slate-100 pb-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
          <FileText size={21} />
        </span>
        <div>
          <h2 className="font-semibold text-slate-800">Comprobante A4</h2>
          <p className="mt-1 text-sm text-slate-500">
            Plantilla de hoja A4 para facturas y comprobantes internos. Usa los
            datos del encabezado de arriba; el ticket térmico no cambia.
          </p>
        </div>
      </header>
      {draft ? (
        <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px] 2xl:grid-cols-[minmax(0,1fr)_520px]">
          <form
            id={formId}
            className="space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-teal-200 bg-teal-50/30 p-4 text-sm">
              <span className="grid h-16 w-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                {logo ? (
                  <img
                    src={logo}
                    alt="Logo del comprobante A4"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <ImageOff size={22} className="text-slate-300" />
                )}
              </span>
              <span className="min-w-0 flex-1 basis-36">
                <span className="font-semibold text-slate-700">
                  Logo a color
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">
                  {logo && !draft.logo
                    ? "Es el mismo de tus tickets y la cabecera. Si querés, subí otro sólo para la hoja."
                    : "PNG, JPG o WebP · Se optimiza para la hoja. Sin logo se muestra solo el nombre del comercio."}
                </span>
              </span>
              <span className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-medium text-teal-700 focus-within:ring-2 focus-within:ring-teal-600">
                  <Upload size={15} />
                  {logo ? "Cambiar logo" : "Subir logo"}
                  <input
                    aria-label="Logo a color del comprobante A4"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={busy}
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file || pending.current) return;
                      pending.current = true;
                      setBusy(true);
                      void prepareProductImage(file)
                        .then((logo) => change({ logo, logoChanged: true }))
                        .catch((cause: unknown) =>
                          setMessage(
                            cause instanceof Error
                              ? cause.message
                              : "No se pudo leer la imagen.",
                          ),
                        )
                        .finally(() => {
                          pending.current = false;
                          setBusy(false);
                        });
                    }}
                  />
                </label>
                {draft.logo && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => change({ logo: null, logoChanged: true })}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:border-rose-200 hover:text-rose-700"
                  >
                    <Trash2 size={15} />{" "}
                    {logoDelTicket ? "Usar el del ticket" : "Quitar"}
                  </button>
                )}
              </span>
            </div>
            <fieldset>
              <legend className="mb-2 text-xs font-semibold tracking-wide text-teal-800">
                Color de acento
              </legend>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENTS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Usar color ${color}`}
                    aria-pressed={draft.accentColor === color}
                    disabled={busy}
                    onClick={() => change({ accentColor: color })}
                    style={{ backgroundColor: color }}
                    className={`size-8 rounded-full border-2 ${draft.accentColor === color ? "border-slate-900 ring-2 ring-white ring-offset-1" : "border-white shadow-sm"}`}
                  />
                ))}
                <label className="ml-2 inline-flex items-center gap-2 text-xs text-slate-600">
                  Otro
                  <input
                    type="color"
                    aria-label="Elegir otro color de acento"
                    disabled={busy}
                    value={draft.accentColor}
                    onChange={(event) =>
                      change({ accentColor: event.target.value.toLowerCase() })
                    }
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white"
                  />
                </label>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Se usa en la línea superior, los títulos de la tabla y el total.
              </p>
            </fieldset>
            <label className="block text-xs font-semibold tracking-wide text-teal-800">
              Pie de página
              <textarea
                rows={4}
                maxLength={FOOTER_MAX}
                disabled={busy}
                value={draft.footerText}
                placeholder="Ej.: Gracias por tu compra · Atención de lunes a sábado de 8 a 21 · WhatsApp …"
                onChange={(event) => change({ footerText: event.target.value })}
                className="mt-2 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal tracking-normal text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
              <span className="mt-1 block text-right font-normal tracking-normal text-slate-400">
                {draft.footerText.length} / {FOOTER_MAX}
              </span>
            </label>
          </form>
          <div className="space-y-4">
            <aside className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Eye size={17} className="text-teal-700" />
                Vista previa A4
              </p>
              <p className="mb-4 text-xs leading-5 text-slate-500">
                Comprobante de ejemplo con tus datos. Los cambios se ven antes
                de guardar.
              </p>
              <div className="mx-auto max-w-[480px] overflow-hidden rounded border border-slate-200 bg-white shadow-sm">
                <HojaA4EnChico
                  titulo="Vista previa del comprobante A4"
                  html={muestra}
                />
              </div>
              <button
                type="button"
                onClick={() => setFullPreview(true)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-marca-619 bg-white px-4 py-2 text-sm font-semibold text-marca-535 hover:bg-teal-50"
              >
                <Maximize2 size={15} /> Ver en tamaño real · PDF
              </button>
            </aside>
            {fullPreview && (
              <A4PreviewDialog
                title="Comprobante A4 de ejemplo"
                html={muestra}
                onClose={() => setFullPreview(false)}
              />
            )}
            <button
              type="submit"
              form={formId}
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Save size={16} />
              {busy ? "Guardando…" : "Guardar plantilla A4"}
            </button>
          </div>
        </div>
      ) : message ? (
        <p className="mt-6 text-center">
          <SinRespuesta
            onReintentar={() => {
              setMessage("");
              setIntento((n) => n + 1);
            }}
          />
        </p>
      ) : (
        <p className="aparece-si-tarda mt-4 text-sm">Cargando plantilla…</p>
      )}
      {message && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {message}
        </p>
      )}
      {/* Lo guardado se avisa como en el resto del sistema (SISTEMA-125). */}
      {guardado && (
        <StatusToast
          key={guardado}
          message={guardado}
          onClose={() => setGuardado("")}
        />
      )}
    </section>
  );
}
